#!/usr/bin/env python3
"""OpenEtude Classroom - server control panel.

    python3 manager.py [--lan] [--remote]          (on Windows: py manager.py; the installer runs it for you)
    python3 manager.py --home [--remote] [--lan]   the home copy instead: a smaller panel at http://localhost:8798

Runs OpenEtude (server.py, in classroom mode) as a child process and serves a control panel for the school's IT
admin at http://localhost:8799 - on this computer only, unless remote access is switched on (HTTPS required).
Sign in with the OpenEtude admin account, or with the set-up code before OpenEtude has been set up.

The panel can start, stop and restart OpenEtude (it is restarted automatically if it stops unexpectedly); manage
teacher and student accounts; set the web address, port and HTTPS certificate; download and restore backups and
roll back to one of the daily copies; factory-reset; and show CPU, memory and disk use and the server log.

Settings live in the data folder (server-config.json; the certificate in tls/). Account changes go through Music
Tutor's own admin rules: the panel hands the server a random key at start-up (MUSIC_TUTOR_MANAGER_KEY) and acts as
the admin account with it, from this machine only. Standard library only, like the server.

Home mode (--home) runs the ordinary home copy (profiles in data/) with a smaller panel: start, stop and restart,
the phone (tunnel) and home-network addresses with switches for them, the port, CPU and memory, the log, and
backups. It has no accounts page, certificates or factory reset, and no sign-in: it only ever answers on this
computer (127.0.0.1), like the home copy itself, which keeps no secrets server-side.
"""
import collections
import datetime
import hashlib
import hmac
import io
import json
import os
import re
import secrets
import shutil
import signal
import ssl
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import zipfile
import zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

sys.dont_write_bytecode = True
ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
import sysinfo                                       # noqa: E402
import away                                          # noqa: E402
import edition                                       # noqa: E402
from classroom import all_in_one, hash_password, progress_file, progress_record, pw_tag, APART, EMAIL_RE        # noqa: E402

PANEL_DIR = os.path.join(ROOT, "panel")
PASS_THROUGH = [a for a in sys.argv[1:] if a in ("--lan", "--remote")]
SETTINGS = edition.read_settings()
# A packaged copy is the home or the classroom edition for good (edition.py). In the project's own folder, which holds
# both, this panel is the classroom one unless --home is given.
EDITION, PACKAGED = edition.choose(sys.argv[1:] if "--home" in sys.argv else sys.argv[1:] + ([] if len(edition.present()) == 1 else ["--classroom"]), SETTINGS)
HOME = EDITION == "home"
OWN_FOLDER = PACKAGED or SETTINGS.get("classroom") is True      # its data folder is simply data/, not data/classroom
DATA = os.path.normpath(os.environ.get("MUSIC_TUTOR_DATA")
                        or (os.path.join(ROOT, SETTINGS["data"]) if OWN_FOLDER and isinstance(SETTINGS.get("data"), str) and SETTINGS["data"].strip() else "")
                        or os.path.join(ROOT, "data", "" if HOME or OWN_FOLDER else "classroom"))
CONFIG = os.path.join(DATA, "server-config.json")
TLS_DIR = os.path.join(DATA, "tls")
CERT, KEY = os.path.join(TLS_DIR, "cert.pem"), os.path.join(TLS_DIR, "key.pem")
LOG = os.path.join(DATA, "server.log")
POINTS = os.path.join(DATA, "restore-points")              # a full copy taken before every restore and factory reset
HOST_RE = re.compile(r"^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$")
BACKUP_FILES = re.compile(r"^(profiles\.json|classroom-settings\.json|server-config\.json|school-logo\.(png|jpg|webp)|backups/profiles-\d{4}-\d{2}-\d{2}\.json|tls/(cert|key)\.pem)$")
SESSION_HOURS = 8
MAX_UPLOAD, MAX_FILE = 500 * 1024 * 1024, 1024 * 1024 * 1024      # a backup, and one file in it: everybody's progress in a school of thousands


def read_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            v = json.load(f)
        return v if isinstance(v, type(default)) else default
    except (OSError, ValueError):
        return default


def write_json(path, value, private=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(value, f, ensure_ascii=False, indent=1)
    if private or path == CONFIG:                         # (the settings hold one person's private link)
        try:
            os.chmod(tmp, 0o600)
        except OSError:
            pass
    os.replace(tmp, path)


# ---------- settings ----------
def defaults():
    hosts = os.environ.get("MUSIC_TUTOR_HOSTS")
    return {"port": int(os.environ.get("PORT") or SETTINGS.get("port") or 8790),
            "listen": os.environ.get("MUSIC_TUTOR_LISTEN") or str(SETTINGS.get("listen") or "127.0.0.1"),
            "hosts": [h.strip().lower() for h in (hosts.split(",") if hosts else SETTINGS.get("hosts") or []) if isinstance(h, str) and h.strip()],
            "panel_port": int(os.environ.get("MUSIC_TUTOR_PANEL_PORT") or (8798 if HOME else 8799)), "panel_remote": False, "tls": False,
            "remote": "--remote" in sys.argv, "lan": "--lan" in sys.argv}           # home mode: the tunnel and home network


def load_config():
    """server-config.json, created from the defaults (settings.json or the environment) the first time. The Windows
    installer passes MUSIC_TUTOR_CONFIG_STAMP: when it changes (the installer was run again), its port, address and
    web addresses are taken afresh."""
    kept, given = read_json(CONFIG, {}), {k: v for k, v in defaults().items() if k in ("port", "listen", "hosts")}
    conf = {**defaults(), **kept}
    stamp = os.environ.get("MUSIC_TUTOR_CONFIG_STAMP")
    if stamp and conf.get("stamp") != stamp:
        conf.update({k: v for k, v in defaults().items() if k in ("port", "listen", "hosts")}, stamp=stamp)
    # What settings.json or the environment (docker-compose.yml) says is written down too. If somebody changes it there, that is newer than
    # what the panel has kept.
    before = kept.get("given") if isinstance(kept.get("given"), dict) else given
    conf.update({k: v for k, v in given.items() if before.get(k) != v}, given=given)
    unlinked = HOME and not conf.get("link")                          # one person's private link, for their phone (classroom.py, one_person)
    if unlinked:
        conf["link"] = secrets.token_urlsafe(16)
    if not os.path.exists(CONFIG) or stamp or unlinked or kept.get("given") != given:
        write_json(CONFIG, conf)
    return conf


# ---------- the OpenEtude server, as a child process ----------
class Child:
    def __init__(self):
        self.proc, self.wanted, self.started, self.restarts = None, False, None, 0
        self.lines = collections.deque(maxlen=3000)
        self.key = secrets.token_urlsafe(32)
        self.lock = threading.RLock()
        self.last_exit = None
        self.job = None
        self.remote_url = self.lan_url = None
        self.getting = self.trouble = None           # Cloudflare's program for an address on the internet: how far it has come, [bytes, all of them]; and what is wrong
        threading.Thread(target=self._watch, daemon=True).start()

    def env(self):
        conf = STATE["conf"]
        e = dict(os.environ, MUSIC_TUTOR_DATA=DATA, PORT=str(conf["port"]), MUSIC_TUTOR_LISTEN=conf["listen"],
                 MUSIC_TUTOR_HOSTS=",".join(conf["hosts"]), MUSIC_TUTOR_AWAY_JOIN="1" if conf.get("remote_join") else "", MUSIC_TUTOR_PEOPLE=str(conf.get("people") or ""),
                 MUSIC_TUTOR_LINK=str(conf.get("link") or ""), MUSIC_TUTOR_MANAGER_KEY=self.key, MUSIC_TUTOR_MANAGER_PID=str(os.getpid()),
                 PYTHONUNBUFFERED="1")
        for k in ("MUSIC_TUTOR_TLS_CERT", "MUSIC_TUTOR_TLS_KEY"):
            e.pop(k, None)
        if conf.get("tls") and os.path.exists(CERT) and os.path.exists(KEY):
            e["MUSIC_TUTOR_TLS_CERT"], e["MUSIC_TUTOR_TLS_KEY"] = CERT, KEY
        return e

    def start(self):
        with self.lock:
            self.wanted = True
            if self.running():
                return
            self._end_the_rest()
            conf = STATE["conf"]
            self.trouble = None
            if HOME:
                there = conf.get("remote") and away.find(DATA)
                if conf.get("remote") and there != away.ours(DATA) and (not there or there.startswith(DATA)):       # none yet, or one from an older OpenEtude
                    self.fetch(bool(there))
                flags = (["--remote"] if there else []) + (["--lan"] if conf.get("lan") else [])
            else:
                flags = PASS_THROUGH + ([] if PACKAGED else ["--classroom"])
            args = [sys.executable, "-u", os.path.join(ROOT, "server.py")] + flags
            self.remote_url = self.lan_url = None
            flags = 0x08000000 if os.name == "nt" else 0              # CREATE_NO_WINDOW
            self.proc = subprocess.Popen(args, cwd=ROOT, env=self.env(), stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                         stdin=subprocess.DEVNULL, text=True, encoding="utf-8", errors="replace", bufsize=1, creationflags=flags)
            self._tie_to_us(self.proc)
            self.started = time.time()
            self.note("— OpenEtude started (process %d) —" % self.proc.pid)
            threading.Thread(target=self._read, args=(self.proc,), daemon=True).start()

    def stop(self):
        with self.lock:
            self.wanted = False
            p = self.proc
            if p and p.poll() is None:
                p.terminate()
                try:
                    p.wait(8)
                except subprocess.TimeoutExpired:
                    p.kill()
                    p.wait(5)
                self.note("— OpenEtude stopped —")
            self._end_the_rest()

    def restart(self):
        with self.lock:
            self.stop()
            time.sleep(0.5)
            self.start()
        self.wait_up()

    def wait_up(self, secs=10):
        """Until OpenEtude answers (or gives up after `secs`), so the panel's reply reflects the new state."""
        end = time.time() + secs
        while time.time() < end and self.running():
            if self.answering():
                return True
            time.sleep(0.25)
        return False

    def running(self):
        return bool(self.proc and self.proc.poll() is None)

    def pid(self):
        return self.proc.pid if self.running() else None

    def note(self, text):
        line = "%s  %s" % (time.strftime("%Y-%m-%d %H:%M:%S"), text)
        self.lines.append(line)
        try:
            if os.path.exists(LOG) and os.path.getsize(LOG) > 5 * 1024 * 1024:
                os.replace(LOG, LOG + ".1")
            with open(LOG, "a", encoding="utf-8") as f:
                f.write(line + "\n")
        except OSError:
            pass
        if not getattr(sys.stdout, "closed", True):
            try:
                print(line, flush=True)
            except (OSError, ValueError):
                pass

    def fetch(self, there):
        """Get cloudflared while OpenEtude runs without it (or, `there`, with an older one), then start OpenEtude again with it."""
        if self.getting:
            return
        self.getting = [0, 1]

        def run():
            trouble = None

            def say(done, whole):
                self.getting = [done, whole]
            try:
                self.note("  Fetching cloudflared, for an address on the internet (%d MB) ..." % away.size())
                away.get(DATA, say)
                self.note("  cloudflared is there.")
            except away.Trouble as e:
                trouble = str(e)
                self.note("! " + trouble)
            self.getting = None
            with self.lock:
                if not there and self.wanted and STATE["conf"].get("remote"):
                    if trouble:
                        self.trouble = trouble
                    else:
                        self.restart()
        threading.Thread(target=run, daemon=True).start()

    def _read(self, p):
        for raw in p.stdout:
            line = raw.rstrip("\n")
            # Only whole lines of the server's own, from their beginning: a visitor's browser can write into this log, too (/api/log in server.py).
            m = re.fullmatch(r"Open this on your phone \(from anywhere\):  (https://(?!api\.)[a-z0-9-]+\.trycloudflare\.com)", line)
            if m:
                self.remote_url, self.trouble = m.group(1) + "/", None
            elif line.startswith("! No address from Cloudflare"):
                self.remote_url, self.trouble = None, "Cloudflare hasn't given an address yet. Is this computer connected to the internet? OpenEtude keeps trying."
            elif line.startswith("! The connection to Cloudflare has ended"):
                self.remote_url = None
            elif line.startswith("! cloudflared could not be started"):
                self.remote_url, self.trouble = None, "Cloudflare's program could not be started. OpenEtude keeps trying."
            m = re.fullmatch(r"Other devices on this network: (https://[0-9.]+:[0-9]+)", line)
            if m:
                self.lan_url = m.group(1) + "/"
            self.note(line)

    def _watch(self):
        """Restart OpenEtude if it stops without being asked to (waiting longer each time it keeps failing)."""
        delay = 2
        while True:
            time.sleep(1)
            p = self.proc
            if p and p.poll() is not None and self.wanted:
                self.last_exit = p.returncode
                up = time.time() - (self.started or time.time())
                delay = 2 if up > 60 else min(60, delay * 2)
                self.note("! OpenEtude stopped unexpectedly (exit code %s); starting it again in %d s" % (p.returncode, delay))
                time.sleep(delay)
                with self.lock:
                    if self.wanted and not self.running():
                        self.restarts += 1
                        self.proc = None
                        self.start()

    def _tie_to_us(self, p):
        """On Windows a child outlives its parent unless both are in one job object: put it in one, so stopping the
        panel (or its scheduled task) stops OpenEtude too. (Elsewhere server.py watches for its parent going.)"""
        if os.name != "nt":
            return
        try:
            import ctypes
            k32 = ctypes.windll.kernel32
            if not self.job:
                self.job = k32.CreateJobObjectW(None, None)
                info = (ctypes.c_byte * 144)()                          # JOBOBJECT_EXTENDED_LIMIT_INFORMATION (64-bit)
                ctypes.cast(ctypes.byref(info, 16), ctypes.POINTER(ctypes.c_uint32))[0] = 0x2000   # LimitFlags: KILL_ON_JOB_CLOSE
                k32.SetInformationJobObject(self.job, 9, ctypes.byref(info), ctypes.sizeof(info))
            h = k32.OpenProcess(0x1F0FFF, False, p.pid)
            k32.AssignProcessToJobObject(self.job, h)
            k32.CloseHandle(h)
        except (OSError, AttributeError):
            pass

    def _end_the_rest(self):
        """On Windows, ending server.py leaves what it has started: Cloudflare's program would go on, and with it the address on the internet.
        Closing their job object ends all of them. (Elsewhere server.py ends Cloudflare's program itself.)"""
        job, self.job = self.job, None
        if job:
            import ctypes
            ctypes.windll.kernel32.CloseHandle(job)

    # ---- asking the running server things, as the admin account ----
    def call(self, method, path, body=None, timeout=10):
        conf = STATE["conf"]
        scheme = "https" if conf.get("tls") and os.path.exists(CERT) else "http"
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request("%s://127.0.0.1:%d%s" % (scheme, conf["port"], path), data=data, method=method,
                                     headers={"Host": "localhost:%d" % conf["port"], "X-Music-Tutor": "1", "X-Music-Tutor-Manager": self.key,
                                              "Content-Type": "application/json"})
        ctx = ssl._create_unverified_context() if scheme == "https" else None      # our own server, on this machine  # nosec B323  # nosemgrep
        try:
            direct = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPSHandler(context=ctx))      # (this computer: never through its proxy)
            with direct.open(req, timeout=timeout) as r:   # nosec B310 - always http(s)://localhost  # nosemgrep
                return r.status, json.loads(r.read().decode("utf-8") or "{}")
        except urllib.error.HTTPError as e:
            try:
                return e.code, json.loads(e.read().decode("utf-8") or "{}")
            except ValueError:
                return e.code, {"error": "OpenEtude answered %d." % e.code}
        except (urllib.error.URLError, OSError, ValueError):
            return 0, {"error": "OpenEtude isn't running or isn't answering. Start it on the Overview page."}

    def answering(self):
        return self.running() and self.call("GET", "/api/store", timeout=3)[0] == 200


STATE = {"conf": None}
STOP = threading.Event()                                # set when this panel should end, and OpenEtude with it
CHILD = None
SAMPLER = sysinfo.Sampler()


def sample_forever():
    while True:
        try:
            SAMPLER.sample(CHILD.pid() if CHILD else None)
        except Exception as e:                                         # never let the figures stop the panel
            sys.stderr.write("! sampling failed: %s\n" % e)
        time.sleep(5)


# ---------- facts about the data ----------
def store():
    return read_json(os.path.join(DATA, "profiles.json"), {"users": {}, "data": {}})


def room_conf():
    return read_json(os.path.join(DATA, "classroom-settings.json"), {})


def admin_name():
    return next((u for u, r in store().get("users", {}).items() if r.get("role") == "admin"), None)


def admin_record():
    """The admin's profile; {} if there is no admin account, None if the profiles can't be read just now."""
    try:
        with open(os.path.join(DATA, "profiles.json"), encoding="utf-8") as f:
            users = json.load(f)["users"]
        return next((r for r in users.values() if r.get("role") == "admin"), {})
    except (OSError, ValueError, LookupError, TypeError, AttributeError):
        return None


def admin_tag(r):
    """Which admin password is in use (see pw_tag); "" for a restored backup without an admin."""
    return pw_tag(r) if r else ""


def folder_size(path):
    total = 0
    for base, _, files in os.walk(path):
        for f in files:
            try:
                total += os.path.getsize(os.path.join(base, f))
            except OSError:
                pass
    return total


def cert_info(path=CERT):
    """Who the certificate is for and when it runs out (Python's own certificate reader)."""
    try:
        d = ssl._ssl._test_decode_cert(path)
    except (OSError, ssl.SSLError, ValueError, AttributeError):
        return None
    flat = lambda seq: {k: v for part in seq or () for k, v in part}
    names = [v for k, v in d.get("subjectAltName", ()) if k == "DNS"] or [flat(d.get("subject")).get("commonName", "")]
    expires = datetime.datetime.strptime(d["notAfter"], "%b %d %H:%M:%S %Y %Z") if d.get("notAfter") else None
    return {"names": [n for n in names if n], "issuer": flat(d.get("issuer")).get("organizationName") or flat(d.get("issuer")).get("commonName", ""),
            "expires": expires.strftime("%Y-%m-%d") if expires else "", "days_left": (expires - datetime.datetime.utcnow()).days if expires else None,
            "self_signed": d.get("issuer") == d.get("subject")}


def status():
    conf, rc, st = STATE["conf"], room_conf(), store()
    users = st.get("users", {})
    sessions = read_json(os.path.join(DATA, "sessions.json"), {})
    now = time.time()
    scheme = "https" if conf.get("tls") and os.path.exists(CERT) else "http"
    point = SAMPLER.history[-1] if SAMPLER.history else {}
    try:
        disk = shutil.disk_usage(DATA)
        disk = {"total": disk.total, "free": disk.free}
    except OSError:
        disk = {}
    urls = ["%s://localhost:%d/" % (scheme, conf["port"])] + ["%s://%s/" % (scheme, h) for h in conf["hosts"]]
    if HOME:
        week = {time.strftime("%Y-%m-%d", time.localtime(now - d * 86400)) for d in range(7)}
        one = edition.for_one(users, conf.get("people") or read_json(os.path.join(DATA, "home-accounts.json"), {}).get("people")) is True      # (chosen in the installer, or on the first page)
        return {
            "mode": "home",
            "one": one,                                            # for one person, without accounts: their phone opens the address with this behind it
            "link": "#/link/" + str(conf.get("link")) if one else "",
            "panel_pid": os.getpid(),
            "release": edition.release(EDITION),
            "server": {"state": "running" if CHILD.running() else ("restarting" if CHILD.wanted else "stopped"), "answering": CHILD.answering(),
                       "pid": CHILD.pid(), "since": CHILD.started if CHILD.running() else None, "restarts": CHILD.restarts, "urls": urls},
            "config": {"port": conf["port"], "panel_port": conf["panel_port"], "remote": bool(conf.get("remote")), "remote_join": bool(conf.get("remote_join")), "lan": bool(conf.get("lan"))},
            "access": {"remote": CHILD.remote_url if CHILD.running() else None, "lan": CHILD.lan_url if CHILD.running() else None, "getting": CHILD.getting, "trouble": CHILD.trouble, "size": away.size()},
            "counts": {"profiles": sum(1 for r in users.values() if r.get("role") != "admin"),
                       "active_week": sum(1 for u, d in st.get("data", {}).items() if isinstance(d, dict) and week & set((d.get("log") or {}).keys()))},
            "data": {"folder": DATA, "size": folder_size(DATA), "disk": disk,
                     "daily_backups": len(os.listdir(os.path.join(DATA, "backups"))) if os.path.isdir(os.path.join(DATA, "backups")) else 0},
            "metrics": {"now": point, "history": SAMPLER.history},
            "host": {"os": sysinfo.sys.platform, "python": sys.version.split()[0], "cpus": os.cpu_count()},
        }
    return {
        "mode": "classroom",
        "release": edition.release(EDITION),
        "server": {"state": "running" if CHILD.running() else ("restarting" if CHILD.wanted else "stopped"), "answering": CHILD.answering(),
                   "pid": CHILD.pid(), "since": CHILD.started if CHILD.running() else None, "restarts": CHILD.restarts, "urls": urls},
        "config": {k: conf[k] for k in ("port", "listen", "hosts", "panel_port", "panel_remote", "tls")} | {"base_url": rc.get("base_url", "")},
        "tls": cert_info() if os.path.exists(CERT) else None,
        "setup": {"done": bool(rc.get("setup_done")), "code": None if rc.get("setup_done") else rc.get("setup_code")},
        "school": (rc.get("school") or {}).get("name", ""),
        "counts": {"teachers": sum(1 for r in users.values() if r.get("role") == "teacher"),
                   "students": sum(1 for r in users.values() if not r.get("role")),
                   "classes": sum(len(r.get("classes") or {}) for r in users.values() if r.get("role") == "teacher"),
                   "signed_in": len({v.get("user") for v in sessions.values() if isinstance(v, dict) and v.get("exp", 0) > now})},
        "data": {"folder": DATA, "size": folder_size(DATA), "disk": disk,
                 "daily_backups": len([f for f in os.listdir(os.path.join(DATA, "backups"))]) if os.path.isdir(os.path.join(DATA, "backups")) else 0},
        "metrics": {"now": point, "history": SAMPLER.history},
        "host": {"os": sysinfo.sys.platform, "python": sys.version.split()[0], "cpus": os.cpu_count()},
    }


# ---------- backups ----------
def backup_zip():
    """Everything needed to rebuild this OpenEtude: profiles, settings, logo, the daily copies and the certificate."""
    buf, left_out = io.BytesIO(), []
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for base, _, files in os.walk(DATA):
            for f in sorted(files):
                rel = os.path.relpath(os.path.join(base, f), DATA).replace(os.sep, "/")
                if rel == "profiles.json":
                    with z.open(rel, "w", force_zip64=True) as out:
                        for piece in profiles(left_out):
                            out.write(piece)
                elif rel == "server-config.json" and HOME:       # (without the private link: a backup may be passed on)
                    z.writestr(rel, json.dumps({k: v for k, v in read_json(CONFIG, {}).items() if k != "link"}, indent=1))
                elif BACKUP_FILES.match(rel):
                    z.write(os.path.join(base, f), rel)
        z.writestr("music-tutor-backup.json", json.dumps({"made": time.strftime("%Y-%m-%d %H:%M:%S"), "kind": "music-tutor-" + EDITION, "left_out": left_out}))
    return buf.getvalue()


def profiles(left_out):
    """profiles.json for a backup, piece by piece. A school's holds the accounts only: the students' progress, a file for each, goes back
    in (see classroom.py). The server may be saving meanwhile. A file that can't be read is left out, or no backup could ever be put back
    to mend it. The backup says whose it is, so that they aren't taken for beginners later; they are also added to `left_out`."""
    with open(os.path.join(DATA, "profiles.json"), "rb") as f:
        raw = f.read()
    try:
        st = json.loads(raw.decode("utf-8"))
        apart = st["data"] == APART
    except (ValueError, LookupError, TypeError):
        apart = False
    if not apart:
        yield raw
        return

    def read(u):
        for pause in ((0.05, 0.2, 0.5) if len(left_out) < 3 else ()) + (None,):      # (many: it is the disk, so the rest aren't waited for)
            try:
                with open(progress_file(DATA, u), encoding="utf-8") as f:
                    return progress_record(f.read(), u, st["users"].get(u, {}).get("uid"))
            except (OSError, ValueError) as e:
                if pause is None:
                    sys.stderr.write("! the backup is without the progress of %s (%s)\n" % (u, e))
                    left_out.append(u)
                else:
                    time.sleep(pause)
    for piece in all_in_one(st["users"], st["files"], read):
        yield piece.encode("utf-8", "replace")


def restore_point(why):
    os.makedirs(POINTS, exist_ok=True)
    name = "%s-%s.zip" % (time.strftime("%Y-%m-%d-%H%M%S"), why)
    with open(os.path.join(POINTS, name), "wb") as f:
        f.write(backup_zip())
    for old in sorted(os.listdir(POINTS))[:-10]:                     # keep the last ten
        os.remove(os.path.join(POINTS, old))
    return name


class Files(dict):
    """The files in a backup: {name: its entry in the zip}. They are copied out one at a time: a large school's backup, with a copy of
    everything for each of the last 14 days, may not fit in the memory."""

    def __init__(self, z):
        super().__init__()
        self.zip = z

    def put(self, name, path):
        with self.zip.open(self[name]) as src, open(path, "wb") as f:
            shutil.copyfileobj(src, f, 1 << 20)


def check_backup(raw):
    """The files in an uploaded backup, after checking it really is one, whole, and holds nothing else. Until then nothing is replaced."""
    try:
        z = zipfile.ZipFile(io.BytesIO(raw))
    except zipfile.BadZipFile:
        raise ValueError("That file isn't an OpenEtude backup (it isn't a zip file).")
    files, kind = Files(z), ""
    try:
        kind = json.loads(z.read("music-tutor-backup.json"))["kind"]
    except (KeyError, ValueError, TypeError):
        pass                                                    # (not one the panel made, or an old one)
    for info in z.infolist():
        if info.is_dir() or info.filename == "music-tutor-backup.json":
            continue
        if not BACKUP_FILES.match(info.filename) or info.file_size > MAX_FILE:
            raise ValueError("That backup holds a file OpenEtude doesn't expect (%s), so it wasn't used." % info.filename[:80])
        files[info.filename] = info
    if sum(info.file_size for info in files.values()) > shutil.disk_usage(DATA).free:
        raise ValueError("There isn't enough free space on this computer's disk for that backup. Nothing was changed.")
    try:
        damaged = z.testzip()
    except (zipfile.BadZipFile, zlib.error, EOFError, RuntimeError, NotImplementedError):      # (encrypted, or packed in an unknown way)
        damaged = "a file in it"
    if damaged:
        raise ValueError("That backup is damaged (%s can't be read), so it wasn't used." % damaged[:80])
    try:
        st = json.loads(z.read(files["profiles.json"]).decode("utf-8"))
        assert isinstance(st, dict) and isinstance(st.get("users"), dict) and isinstance(st.get("data") or {}, dict)      # what server.py accepts
    except (KeyError, ValueError, AssertionError, UnicodeDecodeError):
        raise ValueError("That backup has no readable profiles.json, so it wasn't used.")
    # A backup goes back into the edition it came from. (Before 2026-12-23 home backups were marked as classroom ones
    # too, but only a classroom backup holds the school's settings.)
    if HOME and "classroom-settings.json" in files:
        raise ValueError("That backup is from OpenEtude Classroom, so it can't be put into the home edition. Nothing was changed.")
    if not HOME and (kind == "music-tutor-home" or (kind and "classroom-settings.json" not in files)):
        raise ValueError("That backup is from the home edition, so it can't be put into OpenEtude Classroom. Nothing was changed.")
    return files


def replace_data(files):
    """Swap the data folder's contents for a backup's (OpenEtude must be stopped). Ports, and who may reach this computer, stay as they are
    here: the backup may come from another one."""
    # (At home that is everything about addresses. A school takes the web address of the backup along when it moves to another computer.)
    ours = ("remote", "remote_join", "lan", "given", "stamp") + (("listen", "hosts", "panel_remote", "people", "link") if HOME else ())
    here = {k: v for k, v in read_json(CONFIG, {}).items() if k in ("port", "panel_port") + ours}
    for rel in ("profiles.json", "classroom-settings.json", "sessions.json", "server-config.json"):
        if rel in files or rel == "sessions.json":
            try:
                os.remove(os.path.join(DATA, rel))
            except OSError:
                pass
    for ext in ("png", "jpg", "webp"):
        try:
            os.remove(os.path.join(DATA, "school-logo." + ext))
        except OSError:
            pass
    for rel in files:
        path = os.path.join(DATA, *rel.split("/"))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        files.put(rel, path)
        if rel.startswith("tls/") or rel in ("classroom-settings.json", "profiles.json"):
            try:
                os.chmod(path, 0o600)
            except OSError:
                pass
    if "server-config.json" in files and here:
        write_json(CONFIG, {**{k: v for k, v in read_json(CONFIG, {}).items() if k not in ours}, **here})


# ---------- the panel's own web server ----------
SESSIONS, FAILS = {}, {}
SLOCK = threading.Lock()
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; "
       "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")


class Refused(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


class Panel(BaseHTTPRequestHandler):
    server_version = "MusicTutorPanel/1"
    timeout = 60

    def log_message(self, fmt, *args):
        pass

    # ---- plumbing ----
    def send(self, code, body, ctype="application/json; charset=utf-8", headers=()):
        raw = body if isinstance(body, bytes) else json.dumps(body).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", CSP)
        for k, v in headers:
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(raw)

    def host_ok(self):
        if HOME:
            return (self.headers.get("Host") or "").rsplit(":", 1)[0].lower() in ("localhost", "127.0.0.1")
        return self._host_ok()

    def _host_ok(self):
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0].lower() if not (self.headers.get("Host") or "").startswith("[") else (self.headers.get("Host") or "").split("]")[0] + "]"
        conf = STATE["conf"]
        return host in ("localhost", "127.0.0.1", "[::1]") or (conf.get("panel_remote") and host in conf["hosts"])

    def secure(self):
        return bool(getattr(self.server, "tls", None))

    def token(self):
        for part in (self.headers.get("Cookie") or "").split(";"):
            k, _, v = part.strip().partition("=")
            if k == "mt_panel" and v:
                return v
        return None

    def who(self):
        if HOME:                                                    # this computer only, no sign-in (see the top of this file)
            return {"who": "this Mac" if sysinfo.MAC else "this computer", "exp": time.time() + 3600}
        t = self.token()
        with SLOCK:
            s = SESSIONS.get(t) if t else None
            if not s or s["exp"] < time.time():
                return None
        if s["pw"] is not None:                                     # not if the admin password has changed since, anywhere
            r = admin_record()
            if r is not None and s["pw"] == admin_tag(r):
                return s
            if r is not None:                                       # for good, even if a restore brings that password back
                with SLOCK:
                    SESSIONS.pop(t, None)
            return None
        if room_conf().get("setup_done"):     # the set-up code stops working once it's used
            with SLOCK:
                SESSIONS.pop(t, None)
            return None
        return s

    def stay(self, password=None):
        """This panel sign-in goes on after it changed the admin password (to `password`), or restored a backup with
        another one; all others end. Not if somebody else has changed the password again meanwhile. (A sign-in made
        with the set-up code never becomes an admin's.)"""
        for _ in range(10):
            r = admin_record()
            if r is not None:
                break
            time.sleep(0.2)
        ours = r is not None and (password is None or bool(r) and hmac.compare_digest(hash_password(password, r["salt"]), r["hash"]))
        t = self.token()
        with SLOCK:
            for k in [k for k in SESSIONS if k != t]:
                SESSIONS.pop(k)
            s = SESSIONS.get(t)
            if s and s["pw"] is not None and ours:
                s["pw"] = admin_tag(r)

    def body(self, limit=1024 * 1024):
        n = int(self.headers.get("Content-Length") or 0)
        if n < 0 or n > limit:
            raise Refused(413, "That is too big.")
        raw = self.rfile.read(n) if n else b""
        if self.signed and not self.who():                          # signed out while the request was still arriving
            raise Refused(401, "Please sign in again.")
        return raw

    def json_body(self):
        try:
            v = json.loads(self.body().decode("utf-8") or "{}")
        except (ValueError, UnicodeDecodeError):
            raise Refused(400, "Couldn't read that request.")
        if not isinstance(v, dict):
            raise Refused(400, "Couldn't read that request.")
        return v

    def client(self):
        return self.client_address[0]

    def too_many(self):
        now = time.time()
        with SLOCK:
            FAILS[self.client()] = [t for t in FAILS.get(self.client(), []) if now - t < 300]
            return len(FAILS[self.client()]) >= 8

    def failed(self):
        with SLOCK:
            FAILS.setdefault(self.client(), []).append(time.time())

    # ---- routes ----
    def do_GET(self):
        self.route("GET")

    def do_POST(self):
        self.route("POST")

    def do_DELETE(self):
        self.route("DELETE")

    def route(self, method):
        try:
            if not self.host_ok():
                raise Refused(403, "This address isn't allowed for the control panel.")
            self.signed = False
            path = urlsplit(self.path).path
            if method == "GET" and path in ("/", "/index.html", "/panel.js", "/panel.css", "/icon.svg"):
                return self.static(path)
            if not path.startswith("/api/"):
                raise Refused(404, "Not found.")
            if method != "GET" and self.headers.get("X-Music-Tutor") != "1":
                raise Refused(403, "Refused.")                         # other sites can't send this header
            if path == "/api/session":
                s = self.who()
                if HOME:
                    return self.send(200, {"signed_in": True, "who": s["who"], "mode": "home", "setup_done": True, "admin": True, "school": ""})
                return self.send(200, {"signed_in": bool(s), "who": s and s["who"], "mode": "classroom", "setup_done": bool(room_conf().get("setup_done")), "admin": bool(admin_name()),
                                       "school": (room_conf().get("school") or {}).get("name", "")})
            if path == "/api/login" and method == "POST":
                return self.login()
            if path == "/api/logout" and method == "POST":
                with SLOCK:
                    SESSIONS.pop(self.token(), None)
                return self.send(200, {"ok": True}, headers=[("Set-Cookie", "mt_panel=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0")])
            if not self.who():
                raise Refused(401, "Please sign in again.")
            self.signed = True
            return self.api(method, path, parse_qs(urlsplit(self.path).query))
        except Refused as e:
            self.send(e.code, {"error": str(e)})
        except (ValueError, OSError) as e:
            self.send(400, {"error": str(e)})

    def static(self, path):
        name = {"/": "index.html", "/index.html": "index.html"}.get(path, path.lstrip("/"))
        full = os.path.join(ROOT, "icon.svg") if name == "icon.svg" else os.path.join(PANEL_DIR, name)
        with open(full, "rb") as f:
            raw = f.read()
        kind = {"html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8", "svg": "image/svg+xml"}[name.rsplit(".", 1)[1]]
        self.send(200, raw, kind)

    def login(self):
        if self.too_many():
            raise Refused(429, "Too many wrong attempts. Wait five minutes and try again.")
        b = self.json_body()
        users = store().get("users", {})
        admin = admin_name()
        ok, who, tag = False, None, None
        if admin:
            name = str(b.get("username", "")).strip().lower()
            r = users.get(admin)
            if name in (admin, (r.get("email") or "").lower()) and r.get("hash"):
                ok = hmac.compare_digest(hash_password(str(b.get("password", ""))[:1024], r["salt"]), r["hash"])
                who, tag = r.get("first") or admin, pw_tag(r)
            else:
                hash_password("x", "00" * 16)                      # the same work as a real check
        else:                                                      # not set up yet: the set-up code
            code = room_conf().get("setup_code", "")
            ok = bool(code) and hmac.compare_digest(str(b.get("code", "")).strip().upper(), code)
            who = "set-up"
        if not ok:
            self.failed()
            raise Refused(403, "That isn't right." if admin else "That set-up code isn't right. It's shown where OpenEtude was started (and in the server log).")
        t = secrets.token_urlsafe(32)
        with SLOCK:
            now = time.time()
            for k in [k for k, v in SESSIONS.items() if v["exp"] < now]:
                SESSIONS.pop(k)
            SESSIONS[t] = {"who": who, "exp": now + SESSION_HOURS * 3600, "pw": tag}
        cookie = "mt_panel=%s; Path=/; HttpOnly; SameSite=Strict; Max-Age=%d%s" % (t, SESSION_HOURS * 3600, "; Secure" if self.secure() else "")
        self.send(200, {"ok": True}, headers=[("Set-Cookie", cookie)])

    def api(self, method, path, query):
        conf = STATE["conf"]
        if HOME and (path.startswith("/api/accounts") or path in ("/api/tls", "/api/factory-reset")):
            raise Refused(404, "The home copy's panel doesn't do that.")
        if HOME and path == "/api/config" and method == "POST":
            return self.save_home_config(self.json_body())
        if path == "/api/status":
            return self.send(200, status())
        if path == "/api/server" and method == "POST":
            action = self.json_body().get("action")
            if HOME and action == "quit":                               # an installed home copy (tools/home-app): OpenEtude and this panel end
                self.send(200, {"ok": True})
                return STOP.set()
            if action not in ("start", "stop", "restart"):
                raise Refused(400, "Unknown action.")
            getattr(CHILD, action)()
            if action == "start":
                CHILD.wait_up()
            return self.send(200, status())
        if path == "/api/log":
            n = max(10, min(3000, int((query.get("lines") or ["300"])[0])))
            return self.send(200, {"lines": list(CHILD.lines)[-n:]})
        if path == "/api/config" and method == "POST":
            return self.save_config(self.json_body())
        if path == "/api/tls" and method == "POST":
            return self.save_tls(self.json_body())
        if path == "/api/tls" and method == "DELETE":
            for f in (CERT, KEY):
                try:
                    os.remove(f)
                except OSError:
                    pass
            conf["tls"], conf["panel_remote"] = False, False
            write_json(CONFIG, conf)
            CHILD.restart()
            return self.send(200, status())
        if path == "/api/backup":
            raw = backup_zip()
            name = "openetude-backup-%s.zip" % time.strftime("%Y-%m-%d-%H%M")
            return self.send(200, raw, "application/zip", [("Content-Disposition", 'attachment; filename="%s"' % name)])
        if path == "/api/restore" and method == "POST":
            files = check_backup(self.body(MAX_UPLOAD))
            point = restore_point("before-restore")
            CHILD.stop()
            replace_data(files)
            STATE["conf"] = load_config()
            CHILD.start()
            CHILD.wait_up()
            self.stay()
            return self.send(200, {"ok": True, "restore_point": point})
        if path == "/api/backups":
            daily = sorted((f for f in os.listdir(os.path.join(DATA, "backups")) if re.match(r"^profiles-\d{4}-\d{2}-\d{2}\.json$", f)), reverse=True) if os.path.isdir(os.path.join(DATA, "backups")) else []
            points = sorted(os.listdir(POINTS), reverse=True) if os.path.isdir(POINTS) else []
            info = lambda d, f: {"name": f, "size": os.path.getsize(os.path.join(d, f)), "when": time.strftime("%Y-%m-%d %H:%M", time.localtime(os.path.getmtime(os.path.join(d, f))))}
            return self.send(200, {"daily": [info(os.path.join(DATA, "backups"), f) for f in daily], "points": [info(POINTS, f) for f in points]})
        if path == "/api/backups/restore" and method == "POST":
            b = self.json_body()
            name = str(b.get("name", ""))
            if b.get("kind") == "point":
                if not re.match(r"^[\w.-]+\.zip$", name) or not os.path.exists(os.path.join(POINTS, name)):
                    raise Refused(404, "That restore point no longer exists.")
                with open(os.path.join(POINTS, name), "rb") as f:
                    files = check_backup(f.read())
            else:
                if not re.match(r"^profiles-\d{4}-\d{2}-\d{2}\.json$", name) or not os.path.exists(os.path.join(DATA, "backups", name)):
                    raise Refused(404, "That daily copy no longer exists.")
                with open(os.path.join(DATA, "backups", name), "rb") as f:
                    files = check_backup(self.zip_of({"profiles.json": f.read()}))
            point = restore_point("before-rollback")
            CHILD.stop()
            if b.get("kind") == "point":
                replace_data(files)
                STATE["conf"] = load_config()
            else:
                files.put("profiles.json", os.path.join(DATA, "profiles.json"))
                try:                                    # everyone signs in again: sessions belong to the accounts replaced
                    os.remove(os.path.join(DATA, "sessions.json"))
                except OSError:
                    pass
            CHILD.start()
            CHILD.wait_up()
            self.stay()
            return self.send(200, {"ok": True, "restore_point": point})
        if path == "/api/factory-reset" and method == "POST":
            if self.json_body().get("confirm") != "RESET":
                raise Refused(400, "Type RESET to confirm.")
            point = restore_point("before-factory-reset")
            CHILD.stop()
            # The daily copies go first: with those left, OpenEtude would take missing profiles for a fault, and not start.
            try:
                if os.path.isdir(os.path.join(DATA, "backups")):
                    shutil.rmtree(os.path.join(DATA, "backups"))
                if os.path.isdir(os.path.join(DATA, "progress")):
                    shutil.rmtree(os.path.join(DATA, "progress"))
                for rel in ("profiles.json", "classroom-settings.json", "sessions.json", "school-logo.png", "school-logo.jpg", "school-logo.webp"):
                    if os.path.exists(os.path.join(DATA, rel)):
                        os.remove(os.path.join(DATA, rel))
            except OSError as e:
                CHILD.start()
                raise Refused(500, "Not everything could be deleted (%s), so the reset is not finished. Close anything using the data folder and try again. "
                                   "Everything from before is in the restore point %s." % (e.strerror or type(e).__name__, point))
            CHILD.start()
            for _ in range(25):
                if room_conf().get("setup_code"):
                    break
                time.sleep(0.2)
            with SLOCK:
                SESSIONS.clear()                                   # the admin account is gone: sign in with the new set-up code
            return self.send(200, {"ok": True, "restore_point": point}, headers=[("Set-Cookie", "mt_panel=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0")])
        if path == "/api/accounts":
            code, j = CHILD.call("GET", "/api/store")
            if code != 200:
                raise Refused(503, j.get("error") or "OpenEtude isn't answering.")
            if not room_conf().get("setup_done"):
                raise Refused(409, "Finish setting OpenEtude up first (open it and choose Set up).")
            return self.send(200, {"users": j.get("users", {}), "passwords": j.get("session", {}).get("passwords", True),
                                   "sso": bool(j.get("session", {}).get("providers")), "rule": (j.get("session", {}).get("rule") or {}).get("say", "")})
        m = re.match(r"^/api/accounts/(create|update|password|delete|import)$", path)
        if m and method == "POST":
            b = self.json_body()
            own = m.group(1) == "password" and str(b.get("username") or "").lower() == admin_name()
            code, j = CHILD.call("POST", "/api/admin/" + m.group(1), b, timeout=30)
            if code == 200 and own:
                self.stay(str(b.get("password")))
            return self.send(code or 503, j)
        raise Refused(404, "Not found.")

    @staticmethod
    def zip_of(files):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            for k, v in files.items():
                z.writestr(k, v)
        return buf.getvalue()

    def save_config(self, b):
        conf = dict(STATE["conf"])
        try:
            port = int(b.get("port", conf["port"]))
        except (TypeError, ValueError):
            raise Refused(400, "The port must be a number.")
        if not 1 <= port <= 65535 or port == conf["panel_port"]:
            raise Refused(400, "Choose a port from 1 to 65535, other than the control panel's own (%d)." % conf["panel_port"])
        hosts = b.get("hosts", conf["hosts"])
        hosts = [h.strip().lower() for h in (hosts if isinstance(hosts, list) else str(hosts).split(",")) if str(h).strip()]
        for h in hosts:
            if not HOST_RE.match(h) or len(h) > 253:
                raise Refused(400, "%s isn't a web address name. Enter just the name, like music.your-school.org." % h[:80])
        access = b.get("access", "network" if conf["listen"] != "127.0.0.1" else "local")
        if access not in ("local", "network"):
            raise Refused(400, "Unknown access setting.")
        base = str(b.get("base_url", "") or "").strip().rstrip("/")
        if base and not re.match(r"^https?://[^\s/]+(/[^\s]*)?$", base):
            raise Refused(400, "The web address must start with https:// (or http://).")
        remote = bool(b.get("panel_remote", conf["panel_remote"]))
        if remote and not (conf.get("tls") and os.path.exists(CERT)):
            raise Refused(400, "The control panel can only be opened from other computers over HTTPS. Add a certificate first.")
        if remote and not hosts:
            raise Refused(400, "Enter the web address first: the control panel answers only to that name from other computers.")
        conf.update(port=port, hosts=hosts, listen="0.0.0.0" if access == "network" else "127.0.0.1", panel_remote=remote)  # nosec B104 - only when the admin chooses "network"
        changed = any(conf[k] != STATE["conf"][k] for k in ("port", "hosts", "listen"))
        panel_moved = conf["panel_remote"] != STATE["conf"]["panel_remote"]
        STATE["conf"] = conf
        write_json(CONFIG, conf)
        note = []
        if "base_url" in b and room_conf().get("setup_done"):
            code, j = CHILD.call("POST", "/api/admin/settings", {"base_url": base})
            if code != 200:
                raise Refused(code or 503, j.get("error") or "OpenEtude didn't accept the web address.")
        if changed:
            CHILD.restart()
        if panel_moved:
            note.append("Restart the control panel (or the computer) for the change to who may open it to take effect.")
        return self.send(200, {**status(), "notes": note})

    def save_home_config(self, b):
        """Home mode: the port, whether the phone tunnel and the home network are on, and a new private link for one person (new_link), which
        ends the use of every device that has opened the old one."""
        conf = dict(STATE["conf"])
        try:
            port = int(b.get("port", conf["port"]))
        except (TypeError, ValueError):
            raise Refused(400, "The port must be a number.")
        if not 1024 <= port <= 65000 or port in (conf["panel_port"], conf["panel_port"] - 1):
            raise Refused(400, "Choose a port from 1024 to 65000, other than the panel's own (%d)." % conf["panel_port"])
        conf.update(port=port, **{k: bool(b.get(k, conf.get(k))) for k in ("remote", "remote_join", "lan")})
        if b.get("new_link") is True:
            conf["link"] = secrets.token_urlsafe(16)
        changed = any(conf.get(k) != STATE["conf"].get(k) for k in ("port", "remote", "remote_join", "lan", "link")) or (conf["remote"] and CHILD.trouble)      # (saved again: try again)
        STATE["conf"] = conf
        write_json(CONFIG, conf)
        if changed and CHILD.wanted:
            CHILD.restart()
            if conf["remote"]:                                      # the tunnel address takes a few seconds to arrive
                for _ in range(40):
                    if CHILD.remote_url or CHILD.getting or CHILD.trouble:
                        break
                    time.sleep(0.5)
        return self.send(200, status())

    def save_tls(self, b):
        cert, key = str(b.get("cert") or ""), str(b.get("key") or "")
        if "-----BEGIN CERTIFICATE-----" not in cert:
            raise Refused(400, "The certificate must be in PEM form: text starting -----BEGIN CERTIFICATE-----. (Include the intermediate certificates after it.)")
        if "PRIVATE KEY-----" not in key or "ENCRYPTED" in key:
            raise Refused(400, "The private key must be in PEM form and not password-protected: text starting -----BEGIN PRIVATE KEY----- (or RSA/EC PRIVATE KEY).")
        os.makedirs(TLS_DIR, exist_ok=True)
        tc, tk = CERT + ".new", KEY + ".new"
        with open(tc, "w", encoding="utf-8") as f:
            f.write(cert.strip() + "\n")
        with open(tk, "w", encoding="utf-8") as f:
            f.write(key.strip() + "\n")
        try:
            os.chmod(tk, 0o600)
        except OSError:
            pass
        try:
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ctx.load_cert_chain(tc, tk)                             # also checks that the key belongs to the certificate
        except (ssl.SSLError, OSError, ValueError) as e:
            for f in (tc, tk):
                os.remove(f)
            raise Refused(400, "That certificate and key can't be used together (%s). Check the key belongs to this certificate." % (getattr(e, "reason", None) or e))
        info = cert_info(tc)
        if info and info["days_left"] is not None and info["days_left"] < 0:
            for f in (tc, tk):
                os.remove(f)
            raise Refused(400, "That certificate ran out on %s. Please use a current one." % info["expires"])
        os.replace(tc, CERT)
        os.replace(tk, KEY)
        conf = STATE["conf"]
        conf["tls"] = True
        write_json(CONFIG, conf)
        CHILD.restart()
        warn = []
        if info and conf["hosts"] and not any(self.covers(n, h) for h in conf["hosts"] for n in info["names"]):
            warn.append("The certificate is for %s, which doesn't match the web address %s. Browsers will warn." % (", ".join(info["names"]), ", ".join(conf["hosts"])))
        return self.send(200, {**status(), "notes": warn})

    @staticmethod
    def covers(name, host):
        name, host = name.lower(), host.lower()
        return name == host or (name.startswith("*.") and host.count(".") == name.count(".") and host.endswith(name[1:]))


class PanelServer(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 64
    tls = None

    def get_request(self):
        conn, addr = super().get_request()
        if self.tls:
            conn = self.tls.wrap_socket(conn, server_side=True, do_handshake_on_connect=False)
        return conn, addr


def main():
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass
    global CHILD
    os.makedirs(DATA, exist_ok=True)
    try:
        edition.claim(DATA, EDITION)
    except edition.WrongEdition as e:
        sys.exit("OpenEtude has not started: %s" % e)
    STATE["conf"] = load_config()
    conf = STATE["conf"]
    CHILD = Child()
    # In a container the panel must accept the connection Docker forwards (docker-compose maps it to this computer's
    # own 127.0.0.1 only); the Host check below still limits it to "localhost" unless remote access is on.
    listen = "127.0.0.1" if HOME else os.environ.get("MUSIC_TUTOR_PANEL_LISTEN") or ("0.0.0.0" if conf.get("panel_remote") and conf.get("tls") and os.path.exists(CERT) else "127.0.0.1")  # nosec B104 - remote panel only with TLS, when chosen
    try:
        panel = PanelServer((listen, conf["panel_port"]), Panel)
    except OSError as e:
        sys.exit("The control panel couldn't use port %d (%s). Is another copy already running?" % (conf["panel_port"], e))
    if conf.get("tls") and os.path.exists(CERT) and os.path.exists(KEY):
        try:
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ctx.minimum_version = ssl.TLSVersion.TLSv1_2
            ctx.load_cert_chain(CERT, KEY)
            panel.tls = ctx
        except (ssl.SSLError, OSError):
            pass
    CHILD.start()
    threading.Thread(target=sample_forever, daemon=True).start()
    scheme = "https" if panel.tls else "http"
    if HOME:
        CHILD.note("Server control panel: http://localhost:%d/  (this computer only)" % conf["panel_port"])
    else:
        CHILD.note("Server control panel: %s://localhost:%d/  (sign in with the OpenEtude admin account%s)" % (scheme, conf["panel_port"], "" if admin_name() else ", or the set-up code until it is set up"))
    signal.signal(signal.SIGTERM, lambda *a: STOP.set())
    threading.Thread(target=panel.serve_forever, daemon=True).start()
    # The Mac app (tools/home-app) says which program it is, and this ends when that does. Never on Windows: os.kill(…, 0) would end the program there.
    owner = int(os.environ.get("MUSIC_TUTOR_WITH") or 0) if HOME and os.name != "nt" else 0

    def owner_gone():
        try:
            return bool(owner) and os.kill(owner, 0) is not None
        except ProcessLookupError:
            return True
        except OSError:
            return False
    try:
        while not STOP.wait(1) and not owner_gone():
            pass
    except KeyboardInterrupt:
        pass
    finally:
        CHILD.stop()
        CHILD.note("Control panel stopped.")


if __name__ == "__main__":
    main()
