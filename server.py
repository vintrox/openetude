#!/usr/bin/env python3
"""OpenEtude server.

Serves the app and keeps every profile and its progress in data/profiles.json, so nothing is lost
when a browser's site data is cleared. Standard library only; listens on this computer only.

Runs the same on macOS, Windows and Linux; on Windows type "py" or "python" where this says "python3",
or double-click one of the "Start OpenEtude ... (Windows).bat" files.

    python3 server.py [port]        (default port 8790)
    python3 server.py --lan         also lets other devices on the home network use it, at
                                    https://<this computer's address>:8791 (see lan_setup below)
    python3 server.py --remote      also makes it reachable from anywhere, e.g. a phone away from home,
                                    through a Cloudflare tunnel (see remote_setup below)
    python3 server.py 8800 --classroom --remote
                                    the classroom edition, from the project's folder: its own profiles
                                    (data/classroom) and stricter rules for classes; see CLASSROOM below. It can run
                                    alongside the home edition. A packaged copy is only ever one of them (edition.py).

Accounts are checked here, by the server (classroom.py, in both copies): a browser is sent only what the
signed-in person may see - never anyone's password hash, and never anyone else's progress unless they are that
person's teacher. The file holds first names, usernames, salted password hashes and lesson progress.
"""
import collections
import errno
import gzip
import json
import os
import re
import secrets
import shutil
import signal
import socket
import ssl
import subprocess
import sys
import threading
import time
sys.dont_write_bytecode = True                  # no __pycache__ folder next to the app
import edition                                  # noqa: E402  (home or classroom)
from classroom import APART, Classroom, StorageTrouble, all_in_one, progress_file, progress_record  # noqa: E402  (the server-checked accounts, in both copies)
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

ROOT = os.path.dirname(os.path.abspath(__file__))
# The classroom edition: a separate app for a teacher's classes, with its own profiles and stricter rules - no list of names on the sign-in screen, sign-up only through a teacher's invite link,
# teachers created by the admin, and passwords reset only by a student's teacher or the admin (see js/auth.js).
#
# A school's own copy can be set up by an optional settings.json next to this file (one that can't be read stops it):
#   {"port": 8790,                           the port to use (also: python3 server.py <port>, or PORT)
#    "data": "data",                         where profiles are kept, relative to this folder (also: MUSIC_TUTOR_DATA)
#    "listen": "127.0.0.1",                  "0.0.0.0" to accept connections from a reverse proxy or a container
#    "hosts": ["music.example-school.org"]}  the web addresses it may be reached at, besides this computer
#                                            (also: MUSIC_TUTOR_HOSTS, comma-separated; MUSIC_TUTOR_LISTEN)
SETTINGS = edition.read_settings()
EDITION, PACKAGED = edition.choose(sys.argv[1:], SETTINGS)
CLASSROOM = EDITION == "classroom"
WEB = edition.web(EDITION)                      # this edition's own guides, name and js/edition.js
OWN = ("guides", "manifest.json", "js/edition.js")      # the addresses that are served from there
DATA_DIR = (os.environ.get("MUSIC_TUTOR_DATA")                                   # the tests use a folder of their own
            or (os.path.join(ROOT, SETTINGS["data"]) if isinstance(SETTINGS.get("data"), str) and SETTINGS["data"].strip() else "")
            or os.path.join(ROOT, "data", "classroom" if "--classroom" in sys.argv and not PACKAGED else ""))
DATA_DIR = os.path.normpath(DATA_DIR)
LISTEN = os.environ.get("MUSIC_TUTOR_LISTEN") or str(SETTINGS.get("listen") or "127.0.0.1")
HOSTS = [h.strip().lower() for h in (os.environ.get("MUSIC_TUTOR_HOSTS", "").split(",") if os.environ.get("MUSIC_TUTOR_HOSTS") else SETTINGS.get("hosts") or []) if isinstance(h, str) and h.strip()]
FILE = os.path.join(DATA_DIR, "profiles.json")
BACKUPS = os.path.join(DATA_DIR, "backups")
PROGRESS = os.path.join(DATA_DIR, "progress")   # in a school: a file for each student (see classroom.py)
PAUSE = os.path.join(DATA_DIR, "paused-for-restore")       # put there while a backup is being put back (see _paused)
MAX_BODY = 5 * 1024 * 1024
KEEP_BACKUPS = 14
LOCK = threading.Lock()
FILE_LOCK = threading.RLock()                   # held while profiles.json or a student's file is being replaced (LOCK covers a whole change)
READ_PAUSES = (0.1, 0.3, 0.6)                   # seconds between tries when profiles.json can't be read
SWAP_PAUSES = (0.02, 0.05, 0.1, 0.2, 0.4)       # and, on Windows, when it can't be replaced
MANY = 3                                        # students' files that can't be read: after this many it is the disk, and the rest are not waited for
START_WAIT = 60                                 # how long to wait for the storage at start-up, in seconds
STORAGE = {"seen": False, "new": False, "trouble": None, "students": set(), "copy": 0}     # profiles.json has been read or written since the start; there was none; what was last said about it
# Sent with every page: where the app may load scripts, pictures and frames from. Scripts only from this server (no
# inline script), so a name or note that slipped past escaping still couldn't run; pictures only from this server too;
# frames only YouTube's privacy-enhanced player (lesson videos); and no other site may frame OpenEtude (stops a page
# tricking someone into clicking Delete on an invisible copy of it).
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' data: blob:; media-src 'self' blob:; "
       "connect-src 'self'; frame-src 'self' https://www.youtube-nocookie.com; worker-src 'self'; manifest-src 'self'; "
       "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'")
HIDDEN = ("data", "server.py", "classroom.py", "settings.json", "dist", "tools", "__pycache__", "openetude-service.py", "openetude-tools.py", "manager.py", "sysinfo.py", "lan_cert.py", "panel", "edition.py", "release.txt", "editions")  # never served as files, nor is anything whose name starts with a dot
LAN_HOSTS = set(HOSTS)                          # names/addresses other devices may use (settings.json "hosts", --lan, --remote)
LAN_PORT_OFFSET = 1
BUNDLE = {}                                     # the last js/bundle.js built (see Handler.bundle)
ROOM = None                                     # the server-checked accounts (classroom.py; home rules unless CLASSROOM)
TUNNEL = []                                     # the cloudflared process, when --remote (stopped with the server)
REPORTS = collections.deque(maxlen=20)          # when the last script errors were reported by browsers (/api/log)
LEAVING = threading.Event()                     # OpenEtude is being stopped: no new tunnel
TUNNEL_LOCK = threading.Lock()                  # so that none is started while the last one is being closed


def _daily():
    """The names of the daily copies, newest first (none if there is no folder for them yet)."""
    try:
        return sorted((f for f in os.listdir(BACKUPS) if re.match(r"^profiles-\d{4}-\d{2}-\d{2}\.json$", f)), reverse=True)
    except FileNotFoundError:
        return []


def _paused():
    """True while a backup is being put back from outside: nothing is read or saved meanwhile, so a change begun on the
    old profiles can't be written over the restored ones. A pause left behind by mistake ends after 15 minutes."""
    try:
        return abs(time.time() - os.stat(PAUSE).st_mtime) < 900
    except FileNotFoundError:
        return False


def _bytes(path):
    with open(path, "rb") as f:
        return f.read()


def _read_store(path):
    text = _bytes(path).decode("utf-8")
    store = json.loads(text)
    if isinstance(store, dict) and CLASSROOM:                 # (nothing is taken for "nobody has any progress" that doesn't say so)
        files = store.pop("files", None)
        if store.get("data") == APART and isinstance(files, list) and isinstance(store.get("users"), dict):
            store["data"] = Progress(store["users"], [u for u in files if isinstance(u, str)], text)
        elif files is not None or not isinstance(store.get("data"), dict):
            raise ValueError("unexpected contents")
    elif isinstance(store, dict) and store.get("data") is None:
        store["data"] = {}
    if not (isinstance(store, dict) and isinstance(store.get("users"), dict) and isinstance(store["data"], (dict, Progress))):
        raise ValueError("unexpected contents")
    return store


def _swap_in(path, pieces, last_check=False):
    """Write to a file beside it, then swap it in, so there is always either the old file or the new one."""
    tmp = path + ".tmp"
    try:
        with open(tmp, "w", encoding="utf-8", errors="replace") as f:      # (half a character, from a text cut short, must not stop a save)
            for text in pieces:
                f.write(text)
            f.flush()
            os.fsync(f.fileno())
        private(tmp)
        if last_check and _paused():          # a slow save must not land on top of a backup that was put back meanwhile
            raise _trouble("a backup is being put back")
        for pause in SWAP_PAUSES + (None,):
            try:
                return os.replace(tmp, path)
            except PermissionError:           # Windows can't replace a file at the moment another request is reading it
                if os.name != "nt" or pause is None:
                    raise
                time.sleep(pause)
    except BaseException:
        try:
            os.remove(tmp)
        except OSError:
            pass
        raise


def _write_store(store, last_check=False):
    if isinstance(store["data"], Progress):
        store["data"].save(last_check)
    else:
        _swap_in(FILE, [json.dumps(store, ensure_ascii=False, indent=1)], last_check)
    STORAGE["seen"] = True


class Progress:
    """The progress of a school's people, by username. Each one's is read from its own file when it is asked for, and only what has
    changed is written. A file holds {"user", "uid", "data": the progress, "about": what the server notes about the saves (see note_save)}."""

    def __init__(self, users, names=(), text=None):
        self.users, self.names, self.text = users, set(names), text      # the accounts; who has a file; profiles.json as it was read
        self.open = {}                                        # username: [their file as it was read, what is in it]
        self.patience = MANY                                  # how many files that can't be read are waited for, and mended

    def record(self, u):
        if u not in self.open:
            try:
                self.open[u] = _read_progress(u, self.users.get(u, {}).get("uid"), self.patience > 0) if u in self.names else ["", {"user": u}]
            except StorageTrouble:
                self.patience -= 1
                raise
        return self.open[u][1]

    def about(self, u):
        return self.record(u).setdefault("about", {})

    def get(self, u, other=None):
        return self.record(u).get("data", other)

    def pop(self, u, other=None):
        return self.record(u).pop("data", other)

    def __contains__(self, u):
        return "data" in self.record(u)

    def __getitem__(self, u):
        return self.record(u)["data"]

    def __setitem__(self, u, blob):
        self.record(u)["data"] = blob

    def save(self, last_check=False):
        """(FILE_LOCK is held.) Progress first, then the accounts if they have changed; what belonged to a deleted account goes last."""
        _folder(self.names)
        gone = self.names - set(self.users)
        for u, r in self.users.items():
            if not r.get("uid"):                              # a new account
                r["uid"] = secrets.token_hex(6)
                if u in self.names:                           # (or one that lost its mark: see _marks)
                    _aside(u)
                    self.names.discard(u)
        self.names -= gone
        for u, was in self.open.items():
            rec = was[1]
            if u in self.users and (u in self.names or "data" in rec or rec.get("about")):
                rec["uid"] = self.users[u]["uid"]
                text = json.dumps(rec, separators=(",", ":"))
                if text != was[0]:
                    os.makedirs(PROGRESS, mode=0o700, exist_ok=True)
                    _swap_in(progress_file(DATA_DIR, u), [text], last_check)
                    was[0] = text
                    self.names.add(u)
        text = '{"users": {%s},\n"data": %s, "files": %s}\n' % (",".join("\n%s: %s" % (json.dumps(u), json.dumps(r, ensure_ascii=False)) for u, r in self.users.items()), json.dumps(APART), json.dumps(sorted(self.names)))
        if text != self.text:
            _swap_in(FILE, [text], last_check)
            self.text = text
        for u in gone:
            _delete(progress_file(DATA_DIR, u))


def _marks(p):
    """If somebody has edited profiles.json and an account has lost its uid, its file still has it."""
    for u in p.names:
        r = p.users.get(u)
        if r is not None and not r.get("uid"):
            try:
                rec = json.loads(_bytes(progress_file(DATA_DIR, u)).decode("utf-8"))
                if rec["user"] == u and isinstance(rec["uid"], str):
                    r["uid"] = rec["uid"]
            except (FileNotFoundError, ValueError, LookupError, TypeError):
                pass


def _aside(u):
    """Keep a file that is damaged, or that somebody else's is about to replace, under another name."""
    path = progress_file(DATA_DIR, u)
    if os.path.exists(path):
        os.replace(path, "%s.damaged-%d" % (path, time.time()))


def _folder(names):
    """If people have files but there is no folder, it wasn't copied along with profiles.json, or its drive isn't there. Nothing may be
    saved then: a new folder with one new file in it would look like the real one."""
    if names and not os.path.isdir(PROGRESS):
        raise _trouble("the folder %s is missing. Put it back beside profiles.json" % PROGRESS)


def _open_progress(u, uid):
    text = _bytes(progress_file(DATA_DIR, u)).decode("utf-8")
    return [text, progress_record(text, u, uid)]


def _read_progress(u, uid, patient=True):
    """Like load, for one student: a file that can't be read is tried again and then refused; one that is damaged or missing is put
    back from the newest daily copy that has it. The others aren't affected. Not patient: this has gone wrong a few times already."""
    for pause in (READ_PAUSES if patient else ()) + (None,):
        try:
            rec = _open_progress(u, uid)
            STORAGE["students"].discard(u)
            return rec
        except (FileNotFoundError, ValueError):
            if patient:
                return _mend(u, uid)
            raise _trouble_with(u, "is missing or damaged")
        except OSError as e:
            err = e
        if pause:
            time.sleep(pause)
    raise _trouble_with(u, "can't be read (%s)" % err)


def _trouble_with(u, what):
    """The same as _trouble, for one student: only their requests are refused."""
    if u not in STORAGE["students"]:
        STORAGE["students"].add(u)
        print("! The progress of %s %s. Nothing of theirs is being changed until this is put right." % (u, what))
    return StorageTrouble()


def _mend(u, uid):
    """Put a student's missing or damaged file back from the newest daily copy that has it, and on the way all others that are missing."""
    path = progress_file(DATA_DIR, u)
    with FILE_LOCK:
        try:
            now = _read_store(FILE)["data"]
            if isinstance(now, Progress):
                _marks(now)
            if not isinstance(now, Progress) or u not in now.names or now.users.get(u, {}).get("uid") != uid:
                return ["", {"user": u}]                      # deleted since this request began
            try:
                return _open_progress(u, uid)                 # another request has just put it back
            except FileNotFoundError:
                why = "missing"
            except ValueError:
                why = "damaged"
            _folder(now.names)
            for name in _daily():
                try:
                    copy = _read_store(os.path.join(BACKUPS, name))
                except ValueError:
                    continue
                if isinstance(copy["data"], Progress):
                    continue
                found = _same(copy, u, now.users[u])
                if found and why == "damaged":
                    _aside(u)
                back = [v for v in now.names if _same(copy, v, now.users.get(v, {})) and not os.path.exists(progress_file(DATA_DIR, v))]
                for v in back:
                    _swap_in(progress_file(DATA_DIR, v), [json.dumps(_from_copy(copy, v, now.users[v]["uid"]), separators=(",", ":"))])
                if back:
                    print("! restored from backup %s: the progress of %s, which was %s" % (name, ", ".join(sorted(back)), why if back == [u] else "missing"))
                if found:
                    return _open_progress(u, uid)
        except (OSError, ValueError) as e:
            raise _trouble_with(u, "can't be read (%s)" % e)
        raise _trouble_with(u, 'is %s, and no daily copy has it. (To let them start from nothing, write {"user": "%s", "uid": "%s"} in the file %s.)' % (why, u, uid, path))


def _same(copy, u, r):
    """Whether a daily copy holds the progress of this very account (r), not of another one with the same username."""
    return u in copy["data"] and _is(copy["users"].get(u), r.get("uid"), r.get("created"))


CARRIED = "old-"                                              # how the uid begins of an account that comes from release 1.3 or earlier


def _is(old, uid, created):
    """Whether an account in a copy is the one with this uid. Copies from release 1.3 or earlier have none: only accounts that were
    carried over can be in them, and the day the account was created has to be the same."""
    if not isinstance(old, dict) or not isinstance(uid, str):
        return False
    return old["uid"] == uid if old.get("uid") else uid.startswith(CARRIED) and old.get("created") == created


def _from_copy(copy, u, uid):
    about = copy["checks"].get(u) if isinstance(copy.get("checks"), dict) else None
    return {"user": u, "uid": uid, "about": about if isinstance(about, dict) else {}, "data": copy["data"][u]}


OWN_FILE = re.compile(r"^(s-.+\.json)(\.tmp|\.damaged-\d+)?$")  # the files made here in progress/


def _in_folder():
    """[(a file in progress/, the student's file it belongs to)]: not what somebody else has put there."""
    return [(f, m.group(1)) for f, m in ((f, OWN_FILE.match(f)) for f in (os.listdir(PROGRESS) if os.path.isdir(PROGRESS) else [])) if m]


def _delete(path):
    """A student's file, and what was kept of it when it was damaged."""
    for f, own in _in_folder():
        if own == os.path.basename(path):
            try:
                os.remove(os.path.join(PROGRESS, f))
            except OSError as e:                              # (_tidy tries again)
                print("! %s could not be deleted (%s)" % (f, e))


def _tidy(names):
    """Files in progress/ that belong to nobody go once they are as old as the oldest daily copy. (There may be some after a copy was
    put back, or if a deleted student's file was in use.)"""
    current = {os.path.basename(progress_file(DATA_DIR, u)) for u in names}
    for f, own in _in_folder():
        path = os.path.join(PROGRESS, f)
        try:
            if (own not in current or f.endswith(".tmp")) and time.time() - os.stat(path).st_mtime > KEEP_BACKUPS * 86400:
                os.remove(path)
        except OSError as e:
            print("! %s could not be deleted (%s)" % (f, e))


def _take_apart(store, keep=False):
    """A school's profiles.json has everything in it (it is from release 1.3 or earlier, or a copy was put back): give each student's
    progress its own file. profiles.json stays as it is until they are all there, so after a power cut this just starts again.
    A file that is there stays as it is if the copy was made without it, or (keep) if only profiles.json was damaged: then the files are
    newer than the copy. But only if it belongs to the same account; another's is kept under another name."""
    users, missing = store["users"], store.get("missing")
    p = Progress(users)
    for u, r in users.items():
        left_out = isinstance(missing, list) and u in missing
        if keep or left_out:
            uid, stays = r.get("uid"), left_out               # left out: it has to be found (see _mend). This is not somebody without progress
            try:
                rec = json.loads(_bytes(progress_file(DATA_DIR, u)).decode("utf-8"))
                if rec["user"] == u and _is(r, rec["uid"], r.get("created")):
                    uid, stays = rec["uid"], True
            except FileNotFoundError:
                pass
            except OSError:                                   # there is one, but it can't be read just now: it must not be replaced
                if not uid:
                    raise
                stays = True
            except (ValueError, LookupError, TypeError):
                pass
            if stays and uid:
                r["uid"] = uid
                p.names.add(u)
                continue
            _aside(u)
        r["uid"] = r.get("uid") or CARRIED + secrets.token_hex(6)
        if u in store["data"]:
            p.open[u] = ["", _from_copy(store, u, r["uid"])]
    if p.names:
        os.makedirs(PROGRESS, mode=0o700, exist_ok=True)
    p.save(last_check=not keep)
    print("Every student's progress now has a file of its own (%d in %s)." % (len(p.names), PROGRESS))
    return {"users": users, "data": p}


def _apart():
    with FILE_LOCK:
        try:
            store = _read_store(FILE)
            if isinstance(store["data"], Progress):
                return store                                  # another request has just done it
            os.makedirs(BACKUPS, exist_ok=True)
            _copy_of_today()
            return _take_apart(store)
        except OSError as e:
            raise _trouble("the profiles can't be saved (%s)" % e)


def _trouble(what):
    """The error for storage that can't be used right now; said once in the server's window, not for every request."""
    if STORAGE["trouble"] != what:
        STORAGE["trouble"] = what
        print("! %s. Nothing is being changed until this is put right." % what)
    return StorageTrouble()


def load():
    """Read the store. What this returns is saved again after a change, so it must never be anything but the real
    thing: a file that can't be read (network storage has its moments) is tried again, and then refused, rather than
    replaced by an older copy or by no profiles at all. Only a file that reads but is damaged is put back from the
    newest good daily copy."""
    for pause in READ_PAUSES + (None,):
        try:
            if _paused():
                raise _trouble("a backup is being put back")
            store = _read_store(FILE)
            if CLASSROOM:
                if isinstance(store["data"], dict):
                    store = _apart()
                _folder(store["data"].names)
                _marks(store["data"])
            STORAGE.update(seen=True, trouble=None)
            return store
        except (OSError, ValueError) as e:
            err = e
        try:
            if isinstance(err, FileNotFoundError) and not STORAGE["seen"] and not _daily() and (STORAGE["new"] or not pause):
                STORAGE["new"] = True                         # still not there after every try: a new installation
                users = {}
                return {"users": users, "data": Progress(users) if CLASSROOM else {}}      # (and save checks once more)
        except OSError as e:
            err = e
        if pause:
            time.sleep(pause)
    if isinstance(err, ValueError):
        return _put_back()
    if isinstance(err, FileNotFoundError):
        raise _trouble("profiles.json is missing, but this is not a new installation. Put it back (there may be daily copies in %s)" % BACKUPS)
    raise _trouble("the profiles can't be read (%s)" % err)


def _put_back():
    """profiles.json is damaged: keep it under another name, and put the newest good daily copy in its place."""
    with FILE_LOCK:
        try:
            damaged = _bytes(FILE)
            return _apart() if CLASSROOM else _read_store(FILE)      # another request has just put it back
        except ValueError as e:
            err = e
        except OSError as e:
            raise _trouble("the profiles can't be read (%s)" % e)
        try:
            for name in _daily():
                try:
                    store = _read_store(os.path.join(BACKUPS, name))
                except ValueError:                            # damaged too: try the one before. (One that can't be read
                    continue                                  # at all stops this: it may be fine in a moment.)
                bad = os.path.join(DATA_DIR, "profiles.damaged-%d.json" % time.time())
                with open(bad, "wb") as f:
                    f.write(damaged)
                if _bytes(FILE) != damaged:                   # not damage, then: it reads differently each time
                    os.remove(bad)
                    raise OSError("its contents are changing")
                if CLASSROOM:
                    store = _take_apart(store, keep=True)
                    STORAGE["seen"] = True
                else:
                    _write_store(store)
                private(FILE, bad)
                print("! profiles.json could not be read (%s); kept a copy as %s" % (err, os.path.basename(bad)))
                print("! restored from backup", name)
                return store
        except OSError as e:
            raise _trouble("profiles.json is damaged and could not be put back from a daily copy (%s)" % e)
        raise _trouble("profiles.json could not be read (%s), and there is no good daily copy to go back to" % err)


def save(store):
    """Write atomically, keeping one dated backup of the previous file per day."""
    with FILE_LOCK:
        try:
            if _paused():
                raise _trouble("a backup is being put back")
            if not STORAGE["seen"] and os.path.lexists(FILE):  # it was not there when this change began: never write over it
                raise OSError("profiles.json has only just appeared")
            os.makedirs(BACKUPS, exist_ok=True)
            _copy_of_today()
            _write_store(store, last_check=True)
        except (OSError, ValueError) as e:
            raise _trouble("the profiles can't be saved (%s)" % e)
        private(FILE)


class _TooMany(Exception):
    """A copy of today would be without too many students."""


def _copy_of_today():
    """The first change of a day keeps a copy of how everything was before it. (FILE_LOCK is held.)"""
    today = os.path.join(BACKUPS, "profiles-%s.json" % time.strftime("%Y-%m-%d"))
    if not os.path.exists(FILE) or os.path.exists(today) or time.time() < STORAGE["copy"]:
        return
    store = _read_store(FILE) if CLASSROOM else None
    if store and isinstance(store["data"], Progress):
        p = store["data"]

        def read(u):
            try:
                return p.record(u)
            except StorageTrouble:                            # the copy says who is missing (see all_in_one)
                if p.patience < 0:
                    raise _TooMany()
            finally:
                p.open.pop(u, None)                           # one at a time: a school's progress may not fit in the memory
        try:
            _swap_in(today, all_in_one(store["users"], p.names, read))
        except _TooMany:                                      # earlier copies are worth more than this one. Saving goes on
            STORAGE["copy"] = time.time() + 600
            print("! There is no copy of today yet: more than %d of the files in %s can't be read. It is tried again in ten minutes." % (MANY, PROGRESS))
            return
        _tidy(p.names)
    else:
        shutil.copy2(FILE, today + ".tmp")                    # whole or not at all, like the file itself
        private(today + ".tmp")
        os.replace(today + ".tmp", today)
    for old in _daily()[KEEP_BACKUPS:]:
        os.remove(os.path.join(BACKUPS, old))


def private(*files):
    """Names and password hashes: readable by this account only (no effect on Windows)."""
    for f in files:
        try:
            if os.path.exists(f):
                os.chmod(f, 0o600)
        except OSError:
            pass


class Server(ThreadingHTTPServer):
    """The app is 25 script files, which a browser asks for all at once. The standard server only lets 5
    connections wait their turn and refuses the rest, which left the app half-loaded now and then."""
    request_queue_size = 128
    daemon_threads = True
    tls = None                                      # an ssl.SSLContext when serving HTTPS (see use_tls)

    def handle_error(self, request, client_address):
        """A browser using http:// on the HTTPS port, or a connection dropped half-way, isn't worth a traceback."""
        err = sys.exc_info()[1]
        if isinstance(err, (ssl.SSLError, ConnectionError, TimeoutError)):
            return
        super().handle_error(request, client_address)

    def get_request(self):
        """With HTTPS, each connection's handshake happens in its own thread (on first read), so one slow or
        silent visitor can't hold up everyone else's connections."""
        conn, addr = super().get_request()
        if self.tls:
            conn = self.tls.wrap_socket(conn, server_side=True, do_handshake_on_connect=False)
        return conn, addr


def _number(text):
    """A number in what a browser sends. Python would take Infinity and NaN (or 1e999) and send them on, but no browser can read them:
    one such number in a student's saved progress would keep their teacher's page from opening."""
    value = float(text)
    if value - value != 0:                          # (true for exactly those)
        raise ValueError("%s is not a number that can be kept." % text[:20])
    return value


def use_tls(httpd, cert, key):
    """Serve HTTPS with the school's own certificate (set in the server control panel, see manager.py)."""
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    ctx.load_cert_chain(cert, key)
    httpd.tls = ctx
    httpd.is_tls = True                             # its cookies are marked Secure (classroom.py)


def page():
    """index.html for this edition. The file itself names the home edition's files, so that it also opens without a
    server; here they become the addresses every edition's own files are served at (see Handler.translate_path)."""
    with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as f:
        return f.read().replace("editions/home/web/", "")


def source(ref):
    """The file behind a script or stylesheet named in the page."""
    return os.path.join(WEB if ref in OWN else ROOT, ref)


def version(ref):
    """What a browser sees as this file's version. An edition's own file says which edition it is from, so that a browser
    that has used both at one address never takes one's for the other's."""
    return "%d%s" % (os.path.getmtime(source(ref)), "-" + EDITION if ref in OWN else "")


class Handler(SimpleHTTPRequestHandler):
    server_version = "MusicTutor/1"
    # File types are spelled out because Windows takes them from its registry, where ".js" is often "text/plain"
    # - and a browser refuses to run a script served as plain text.
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".css": "text/css", ".html": "text/html",
                      ".json": "application/json", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".jpg": "image/jpeg",
                      ".jpeg": "image/jpeg", ".png": "image/png", ".txt": "text/plain", ".md": "text/plain"}

    timeout = 60                                    # drop a connection that sends nothing for a minute

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def list_directory(self, path):
        """No folder listings: an address ending in / that has no index.html is simply not found."""
        self.send_error(404)
        return None

    def translate_path(self, path):
        """This edition's guides, name and settings for the browser come from its own folder (edition.py); the other
        edition's are never served."""
        full = super().translate_path(path)
        rel = os.path.relpath(full, ROOT).replace(os.sep, "/")
        return os.path.join(WEB, *rel.split("/")) if any(rel == x or rel.startswith(x + "/") for x in OWN) else full

    # ---- helpers ----
    def local(self):
        """Only answer requests addressed to this computer (blocks other sites reaching the API by name tricks)."""
        host = (self.headers.get("Host") or "").split(":")[0]
        return host in ("localhost", "127.0.0.1", "[::1]") or host.lower() in LAN_HOSTS

    def reply(self, code, body=None):
        raw = json.dumps(body if body is not None else {"ok": code < 400}).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > MAX_BODY:
            raise ValueError("missing or oversized body")
        value = json.loads(self.rfile.read(n).decode("utf-8"))
        if not isinstance(value, dict):
            raise ValueError("expected a JSON object")
        return value

    def end_headers(self):
        self.send_header("Cache-Control", self.caching())
        self.send_header("X-Content-Type-Options", "nosniff")           # a file is only ever what its type says
        self.send_header("X-Frame-Options", "SAMEORIGIN")               # older browsers' version of frame-ancestors
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("Permissions-Policy", "camera=(), geolocation=(), payment=()")
        if any(b"text/html" in line for line in getattr(self, "_headers_buffer", [])):
            self.send_header("Content-Security-Policy", CSP)
        super().end_headers()

    def caching(self):
        """How long a browser may keep a reply.

        Scripts and styles are requested with ?v=<time last changed> (see index), so a changed file has a new
        address and the old copy can be kept for good. Photos and sounds hardly ever change: kept for a day, then
        checked with the server (which answers "not modified" without sending the file again). Everything else -
        the page itself, the profile store, the service worker - is fetched fresh every time."""
        url = urlsplit(self.path)
        if self.command != "GET":
            return "no-store"
        if re.match(r"^/(js|css)/", url.path) and "v=" in url.query:
            return "public, max-age=31536000, immutable"
        if re.match(r"^/(photos|samples)/", url.path):
            return "public, max-age=86400"
        return "no-store"

    def log_message(self, fmt, *args):
        if self.path.startswith("/api/") and not str(args[1] if len(args) > 1 else "").startswith("2"):
            sys.stderr.write("%s %s\n" % (self.log_date_time_string(), fmt % args))

    # ---- routes ----
    def do_GET(self):
        url = urlsplit(self.path)
        path = url.path
        if ROOM and (path.startswith("/api/") or path.startswith("/auth/")):      # the accounts (classroom.py)
            if not self.local():
                return self.reply(403)
            if ROOM.handle_get(self, path, parse_qs(url.query)):
                return None
        if path.startswith("/api/") or self.private():
            return self.reply(404)
        if path in ("/", "/index.html"):
            return self.index()
        if path == "/js/bundle.js":
            return self.bundle()
        super().do_GET()

    def do_HEAD(self):
        """A question about a file, without its contents: private files and the accounts are not there for it either."""
        if urlsplit(self.path).path.startswith(("/api/", "/auth/")) or self.private():
            return self.send_error(404)
        super().do_HEAD()

    def private(self):
        """True when the request is for something that must never be sent: the data folder (profiles, certificate
        key), the server itself, hidden files, or anything outside the app's folder. Decided from the file the
        address really leads to, so that odd spellings (/DATA/..., /js/../data/..., /%64ata/...) are caught too."""
        real = lambda p: os.path.normcase(os.path.realpath(p))
        plain, full = super().translate_path(self.path), self.translate_path(self.path)
        if full != plain and not real(full).startswith(real(WEB) + os.sep) and real(full) != real(WEB):      # one of this edition's own files
            return True
        target = real(plain)
        root = os.path.normcase(os.path.realpath(ROOT))
        if target != root and not target.startswith(root + os.sep):
            return True
        if target == os.path.normcase(os.path.realpath(DATA_DIR)) or target.startswith(os.path.normcase(os.path.realpath(DATA_DIR)) + os.sep):
            return True
        parts = [x.lower() for x in os.path.relpath(target, root).split(os.sep)]
        if full == plain and parts[0] in ("guides", "manifest.json"):      # left behind by a version from before the editions had their own
            return True
        if parts[0] == "tests" and not self.from_this_computer():       # the tests (and their report) stay on this computer
            return True
        return parts[0] in HIDDEN or any(x.startswith(".") and x != "." for x in parts)

    def from_this_computer(self):
        return (self.headers.get("Host") or "").split(":")[0] in ("localhost", "127.0.0.1", "[::1]") and self.client_address[0] in ("127.0.0.1", "::1")

    def remote(self):
        """True when the page was opened from another device (home network or the internet tunnel), not this computer."""
        return (self.headers.get("Host") or "").split(":")[0].lower() in LAN_HOSTS

    def index(self):
        """Serve index.html with each script and stylesheet stamped with its modification time,
        so a browser can never keep running an out-of-date copy of the app.
        Other devices get all the scripts as one compressed file instead (see bundle): on a phone's mobile
        connection, some of 25 separate downloads through the tunnel can fail, leaving the app half-loaded."""
        html = page()

        def stamp(m):
            ref = m.group(2)
            try:
                return '%s="%s?v=%s"' % (m.group(1), ref, version(ref))
            except OSError:
                return m.group(0)

        if self.remote():
            tags = list(re.finditer(r'<script src="(js/[^"?]+)"></script>\n?', html))
            if tags:
                v = max(os.path.getmtime(source(m.group(1))) for m in tags)
                one = '<script src="js/bundle.js?v=%d-%s"></script>\n' % (v, EDITION)          # a failed download is retried once by js/boot.js
                html = html[:tags[0].start()] + one + html[tags[-1].end():]
        raw = re.sub(r'(src|href)="((?:js|css)/[^"?]+)"', stamp, html).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def bundle(self):
        """Every script index.html loads, in the same order, as one file (gzip-compressed when the browser accepts it)."""
        names = re.findall(r'<script src="(js/[^"?]+)"></script>', page())
        zipped = "gzip" in (self.headers.get("Accept-Encoding") or "")
        key = (zipped, tuple((n, os.path.getmtime(source(n))) for n in names))
        if BUNDLE.get("key") != key:                    # built once, then reused until a script changes
            parts = []
            for name in names:
                with open(source(name), encoding="utf-8") as f:
                    parts.append("// ---- %s ----\n%s\n;\n" % (name, f.read()))
            raw = "".join(parts).encode("utf-8")
            BUNDLE.update(key=key, raw=gzip.compress(raw, 6) if zipped else raw)
        raw = BUNDLE["raw"]
        self.send_response(200)
        self.send_header("Content-Type", "text/javascript; charset=utf-8")
        self.send_header("Vary", "Accept-Encoding")
        if zipped:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def write(self):
        path = urlsplit(self.path).path
        if not self.local() or self.headers.get("X-Music-Tutor") != "1":
            return self.reply(403)
        if (self.headers.get("X-Music-Tutor-Edition") or EDITION) != EDITION:
            # A page of the other edition, open since that one ran at this address: its progress isn't for these profiles.
            return self.reply(403, {"error": "OpenEtude has changed at this address. Reload the page."})
        if path == "/api/log":
            # Script errors reported by a browser (see index.html), so problems on a phone show up in this window.
            try:
                e = self.body()
                if len(REPORTS) == REPORTS.maxlen and time.time() - REPORTS[0] < 60 and not self.from_this_computer():      # a visitor must not push everything else out of the log
                    return self.reply(200)
                REPORTS.append(time.time())
                if str(e.get("msg", "")).startswith("UI-TEST") and self.from_this_computer():      # progress lines from tests/ui.html
                    sys.stderr.write(re.sub(r"[\x00-\x09\x0b-\x1f\x7f]", " ", str(e["msg"]))[:2000] + "\n")
                    return self.reply(200)
                clean = lambda v: re.sub(r"[\x00-\x1f\x7f]", " ", str(v))[:300]       # one report, one line: no forged log lines
                sys.stderr.write("! Browser error: %s  (%s:%s:%s)\n  %s\n" % tuple(clean(e.get(k, "")) for k in ("msg", "src", "line", "col", "ua")))
            except ValueError:
                pass
            return self.reply(200)
        if ROOM:
            try:
                n = int(self.headers.get("Content-Length") or 0)
                body = json.loads(self.rfile.read(n).decode("utf-8"), parse_float=_number, parse_constant=_number) if 0 < n <= MAX_BODY else {}
                if not isinstance(body, dict):
                    raise ValueError("expected a JSON object")
            except (ValueError, RecursionError) as err:
                return self.reply(400, {"error": str(err)})
            code, reply, headers = ROOM.handle_write(self, path, self.command, body)
            return Classroom._send(self, code, reply, headers)
        return self.reply(404)

    do_PUT = do_POST = do_DELETE = write


def lan_setup(port):
    """Serve the app to the home network over HTTPS.

    Browsers only allow the microphone and password hashing on a secure page, so other devices need
    https. A certificate for this computer is made once (data/lan-cert.pem, with the system's openssl if it has one, else by lan_cert.py);
    because it is self-made, each device shows a warning the first time, which has to be accepted once.
    Anyone on the same network can then open the sign-in page. The names are listed on this computer only, and a profile needs its password.
    """
    try:
        probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        probe.connect(("10.255.255.255", 1))            # no data is sent; this only reveals the local address
        ip = probe.getsockname()[0]
        probe.close()
    except OSError:
        ip = None
    if not ip or ip.startswith("127."):
        print("! No home-network address found (is Wi-Fi on?). Running for this computer only.")
        return None
    name = socket.gethostname().lower()
    names = [n for n in {name, name.split(".")[0] + ".local"} if re.match(r"^[a-z0-9.-]+$", n)]
    cert, key, made_for = (os.path.join(DATA_DIR, f) for f in ("lan-cert.pem", "lan-key.pem", "lan-cert.txt"))
    want = ",".join([ip] + sorted(names))
    try:
        with open(made_for, encoding="utf-8") as f:
            current = f.read().strip()
    except OSError:
        current = ""
    if current != want or not (os.path.exists(cert) and os.path.exists(key)):
        san = ",".join(["IP:" + ip] + ["DNS:" + n for n in names])
        conf = os.path.join(DATA_DIR, "lan-openssl.cnf")
        with open(conf, "w", encoding="utf-8") as f:
            f.write("[req]\ndistinguished_name=dn\nx509_extensions=ext\nprompt=no\n[dn]\nCN=OpenEtude\n[ext]\nsubjectAltName=%s\n" % san)
        openssl = shutil.which("openssl") or next((p for p in (r"C:\Program Files\Git\usr\bin\openssl.exe", r"C:\Program Files\OpenSSL-Win64\bin\openssl.exe") if os.path.exists(p)), None)
        try:
            if openssl:
                subprocess.run([openssl, "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "825", "-keyout", key, "-out", cert, "-config", conf],
                               check=True, capture_output=True)
            else:                                       # an ordinary Windows computer has none
                import lan_cert
                for path, text in zip((cert, key), lan_cert.make(ip, names)):
                    with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="ascii") as f:
                        f.write(text)
        except (OSError, ValueError, subprocess.CalledProcessError) as err:
            print("! Could not make a certificate (%s). Running for this computer only." % err)
            return None
        finally:
            os.remove(conf)
        os.chmod(key, 0o600)                            # (has no effect on Windows)
        with open(made_for, "w", encoding="utf-8") as f:
            f.write(want)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(cert, key)
    lan = Server(("0.0.0.0", port), Handler)   # nosec B104 - the home-network mode, which the user starts on purpose
    lan.tls = ctx                                   # each visitor's handshake in its own thread: see Server.get_request
    lan.is_tls = True                               # its cookies are marked Secure (classroom.py)
    LAN_HOSTS.update([ip] + names)
    threading.Thread(target=lan.serve_forever, daemon=True).start()
    print("Other devices on this network: https://%s:%d" % (ip, port))
    print("  The first time, each device warns that the certificate is not trusted; choose to continue.")
    print("  If this computer asks whether Python may accept incoming connections, allow it (on private networks).")
    return lan


def close_tunnel():
    LEAVING.set()
    with TUNNEL_LOCK:
        for t in TUNNEL:
            t.terminate()


def remote_setup(port):
    """Make the app reachable from anywhere (a phone away from home) through a Cloudflare quick tunnel.

    Needs cloudflared (away.py finds or fetches it); no account is used. Cloudflare gives a random https://<words>.trycloudflare.com
    address that changes every time this starts. Anyone who has the address can open the sign-in page while it runs; a profile needs its
    password, and new ones are made at home (see join in classroom.py). If the connection ends for good, it is built again, with a new
    address: Cloudflare forgets one after the computer has slept for long. The computer is kept awake for as long as the server runs
    (closing the lid still sleeps a Mac, unless it is plugged in to power).
    """
    import away
    exe = away.find(DATA_DIR)
    if not exe:
        print("! An address on the internet needs cloudflared, which isn't on this computer. Fetch it with:  %s away.py   Running without it." % ("py" if os.name == "nt" else "python3"))
        return

    def build():
        wait, address, awake = 1, "", False
        while not LEAVING.is_set():
            began, found = time.time(), False
            try:
                with TUNNEL_LOCK:
                    if LEAVING.is_set():
                        return
                    proc = subprocess.Popen([away.find(DATA_DIR) or exe, "tunnel", "--no-autoupdate", "--url", "http://127.0.0.1:%d" % port], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,      # (looked for each time: a newer one may have taken its place)
                                            stderr=subprocess.STDOUT, creationflags=0x08000000 if os.name == "nt" else 0)
                    TUNNEL[:] = [proc]
            except OSError as err:
                wait = min(300, wait * 2)
                print("! cloudflared could not be started (%s). Trying again in %d s." % (err, wait))
                LEAVING.wait(wait)
                continue
            for line in proc.stdout:
                line = line.decode("utf-8", "replace")
                m = re.search(r"https://(?!api\.)([a-z0-9-]+\.trycloudflare\.com)", line)       # (api. is Cloudflare's own, named in its error messages)
                if m and m.group(1) != address:
                    LAN_HOSTS.discard(address)
                    address, found = m.group(1), True
                    LAN_HOSTS.add(address)
                    try:
                        path = os.path.join(DATA_DIR, "remote-address.txt")      # (nobody else may read it, from its first moment on)
                        with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
                            os.chmod(path, 0o600)
                            f.write(m.group(0) + ROOM.private_path() + "\n")      # (one person's private link)
                    except OSError as err:                           # (a full disk: the address works all the same)
                        print("! remote-address.txt could not be written (%s)." % err)
                    print("Open this on your phone (from anywhere):  %s" % m.group(0))
                    print("  The address is a new one each time OpenEtude starts; it is also saved in remote-address.txt, beside the profiles.")
                    print("  Anyone who has it can open the sign-in page while OpenEtude runs. If there are no accounts, a phone needs the private link, in the same file.")
                    if not awake:
                        awake = True
                        keep_awake()
                elif re.search(r"Unauthorized: (Tunnel not found|Failed to get tunnel)", line):     # it would try for ever
                    proc.terminate()
            proc.wait()
            if LEAVING.is_set():
                return
            wait = 2 if found and time.time() - began > 300 else min(300, wait * 2)
            print("! %s Trying again in %d s." % ("The connection to Cloudflare has ended; the next address will be a new one." if found else "No address from Cloudflare yet (no internet?).", wait))
            LEAVING.wait(wait)
    threading.Thread(target=build, daemon=True).start()


def only_one(folder):
    """Two copies at once on the same profiles would overwrite each other's work. Returns the lock (None: another copy has it), which must be
    kept: it goes by itself when this program ends, however it ends."""
    f = open(os.path.join(folder, "running.lock"), "a+b")
    try:
        if os.name == "nt":
            import msvcrt
            f.seek(0)
            msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError as err:
        if err.errno in (errno.EACCES, errno.EAGAIN, errno.EDEADLK):
            f.close()
            return None                             # (any other error: a folder that knows no locks, as on some network drives)
    return f


def keep_awake():
    """Stop the computer going to sleep for as long as the server runs."""
    try:
        if os.name == "nt":
            import ctypes
            ctypes.windll.kernel32.SetThreadExecutionState(0x80000000 | 0x00000001)    # ES_CONTINUOUS | ES_SYSTEM_REQUIRED, until this program ends
        elif sys.platform == "darwin":
            subprocess.Popen(["caffeinate", "-ims", "-w", str(os.getpid())])
        elif shutil.which("systemd-inhibit"):
            subprocess.Popen(["systemd-inhibit", "--what=sleep:idle", "--why=OpenEtude is being used from another device", "tail", "--pid=%d" % os.getpid(), "-f", "/dev/null"])
    except (OSError, AttributeError):
        pass


def main():
    for stream in (sys.stdout, sys.stderr):            # a Windows console may not be able to print every character a browser reports
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    port = int(args[0]) if args else int(os.environ.get("PORT") or SETTINGS.get("port") or 8790)
    global ROOM
    give_up = time.time() + START_WAIT
    while not ROOM:
        try:
            os.makedirs(DATA_DIR, exist_ok=True)
            edition.claim(DATA_DIR, EDITION)
            ROOM = Classroom(DATA_DIR, load, save, LOCK, home=not CLASSROOM)
        except edition.WrongEdition as err:
            sys.exit("OpenEtude has not started: %s" % err)
        except (StorageTrouble, OSError) as err:
            why = STORAGE["trouble"] or str(err)        # the profiles, or the school's settings
            if time.time() > give_up:
                sys.exit("OpenEtude has not started: %s" % why)
            _trouble(why)
            time.sleep(1)
    if "--reset-admin" in sys.argv:                     # a lost admin password: set a new one from this computer's console
        try:
            return ROOM.reset_admin()
        except StorageTrouble as err:
            sys.exit("The password was not changed: %s" % (STORAGE["trouble"] or err))
    if os.environ.get("MUSIC_TUTOR_MANAGER_PID") and os.name != "nt":
        # Run by the server control panel (manager.py): stop if the panel goes, rather than run on unmanaged.
        # (On Windows the panel puts this process in a job object, which does the same.)
        parent = os.getppid()

        def watch_parent():
            while True:
                time.sleep(2)
                if os.getppid() != parent:
                    close_tunnel()
                    os._exit(0)
        threading.Thread(target=watch_parent, daemon=True).start()
    alone, give_up = only_one(DATA_DIR), time.time() + 10       # (one that is being stopped needs a moment)
    while not alone and time.time() < give_up:
        time.sleep(0.25)
        alone = only_one(DATA_DIR)
    if not alone:
        sys.exit("OpenEtude has not started: another copy is running with the profiles in %s. Use that one, or stop it first." % DATA_DIR)
    httpd = Server((LISTEN, port), Handler)
    cert, key = os.environ.get("MUSIC_TUTOR_TLS_CERT"), os.environ.get("MUSIC_TUTOR_TLS_KEY")
    if cert and key:
        try:
            use_tls(httpd, cert, key)
        except (OSError, ssl.SSLError, ValueError) as err:
            print("! The HTTPS certificate could not be used (%s); serving plain HTTP." % err)
    print("OpenEtude %s is running at %s://localhost:%d" % ((("Classroom " if CLASSROOM else "Home ") + edition.release(EDITION)).strip(), "https" if httpd.tls else "http", port))
    if LISTEN != "127.0.0.1":
        print("  Accepting connections on %s:%d%s" % (LISTEN, port, (" for " + ", ".join(HOSTS)) if HOSTS else " (no web address set in settings.json \"hosts\", so only this computer's own name works)"))
    if "--lan" in sys.argv:
        lan_setup(port + LAN_PORT_OFFSET)
    # Stopped by the control panel (SIGTERM) or Ctrl+C: either way, close the tunnel on the way out.
    signal.signal(signal.SIGTERM, lambda *a: (_ for _ in ()).throw(KeyboardInterrupt()))
    try:
        if "--remote" in sys.argv:
            if ROOM:
                ROOM.tunnel = True
            remote_setup(port)
        print("Profiles are saved in %s" % FILE)
        for line in ROOM.banner() if ROOM else []:
            print(line)
        print("Leave this window open while you practise; press Ctrl+C to stop.")
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        close_tunnel()


if __name__ == "__main__":
    main()
