"""Server-side accounts for the classroom copy of OpenEtude (server.py --classroom, or "classroom": true in settings.json).

In the ordinary copy the browser keeps the rules and the server is a plain store. Here the server decides:
  * who is signed in       a session cookie, set after a password the server checks, or after single sign-on (SSO)
                           with Google, Microsoft or any OpenID Connect provider
  * what each one may see  /api/store returns a student's own records only; a teacher's own and their students';
                           the admin every account's name and role but nobody's progress. Password hashes never leave.
  * what each one may do   saving progress (your own only), a teacher's course choices, password resets and
                           deletions (their own students only), and account management (the admin only).
People are added from a roster (CSV) during set-up or later, by the admin, or - if the school allows it - by joining
with a teacher's invite link. A school account not on the roster is turned away.

Standard library only. Single sign-on uses the OpenID Connect authorization-code flow with PKCE. The ID token's
signature is checked against the provider's published keys (its jwks_uri, cached for an hour and re-read when a new
key appears), using RS256/384/512 or ES256/384; unsigned and shared-secret tokens are refused. Its issuer, audience,
expiry and nonce are checked too.
"""
import base64
import csv
import email.message
import email.utils
import hashlib
import hmac
import io
import ipaddress
import json
import os
import re
import secrets
import smtplib
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

import edition

ITERATIONS = 150000          # PBKDF2-SHA256, the same as js/auth.js, so profiles moved between copies keep their passwords
LINK_DAYS = 400                                 # one person opens the private link once on each device (400 days is the most a browser keeps)
SESSION_DAYS = 14
COOKIE = "mt_session"
SSO_COOKIE = "mt_sso"        # ties a single sign-on reply to the browser that started it
MAX_DATA = 1024 * 1024       # one person's saved progress (a busy year is well under 100 KB)
GUESSES_PER_ADDRESS = 8      # wrong passwords or set-up codes allowed from one address in five minutes, unless the admin sets another number
GUESSES_PER_ACCOUNT = 10     # wrong passwords allowed for one account in five minutes, from anywhere
CODE_DIGITS = 9              # the emailed codes (home copy): 9 digits, one use, for CODE_MINUTES, CODE_TRIES wrong tries
CODE_MINUTES = 15
RESET_HOURS = 24             # the code in an email that the admin has sent to somebody, who may not read it at once
CODE_TRIES = 5
SENDS_PER_TARGET = 3         # code emails for one profile or address in 15 minutes
SENDS_PER_ADDRESS = 10       # code emails asked for from one visitor address in 15 minutes
SENDS_PER_HOUR = 60          # all account emails together, so nobody can use the mailbox to send a flood
SUBJECT_TAG = "[OpenEtude account]"     # on every account email; request triage ignores mail with it
JOINS_PER_ADDRESS = 5         # new profiles from one address in five minutes (home sign-up, or joining with an invite), unless the admin sets another number
PASSWORD_NUMBERS = {"guesses": (GUESSES_PER_ADDRESS, 3, 500), "joins": (JOINS_PER_ADDRESS, 1, 500), "length": (6, 6, 64)}      # what the admin may set: the usual number, the lowest, the highest
PASSWORD_NEEDS = {                                           # and what else a new password needs, if the admin asks for it (usually nothing)
    "cases": ("uppercase and lowercase letters", lambda p: any(c.isupper() for c in p) and any(c.islower() for c in p)),
    "number": ("a number", lambda p: any(c.isdecimal() for c in p)),
    "symbol": ("a symbol like # or +", lambda p: any(not c.isalnum() and not c.isspace() for c in p)),
}
USER_RE = re.compile(r"^[a-z0-9_.-]{3,20}$")
COURSE_RE = re.compile(r"^[a-z]{2,20}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
MAIL_RE = re.compile(r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$")   # one plain address: codes are emailed to it
PUBLIC = ("first", "role", "teacher", "cls", "allowed", "picks", "created")
LESSON_RE = re.compile(r"^[a-z0-9-]{1,40}$")
# Music a teacher shares with a class: the same plain notation the app uses ("E4 D4 C4/h | r/q ..."), checked here as well as in the browser.
NOTE_RE = re.compile(r"^(?:\||(?:[A-G](?:##|bb|#|b)?-?[0-9]|r)(?:/[whqesz]\.{0,2})?)$")
MUSIC_TIMES = ("2/4", "3/4", "4/4", "5/4", "6/8", "9/8", "12/8")
MAX_MUSIC = 20              # shared pieces per class
ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"


def all_invites(users):
    return {c.get("invite") for r in users.values() for c in (r.get("classes") or {}).values()}


def invite_code(users):
    taken = all_invites(users)
    while True:
        code = "".join(secrets.choice(ALPHABET) for _ in range(8))
        if code not in taken:
            return code


# ---------- does a student's save add up? ----------
# Lessons are graded in the browser, so somebody who changes what it sends can claim any grade and any amount of practice. The
# server can't tell whether an answer was right, but it has its own clock, and it knows how the app saves: every 15 seconds of
# practice, and after every test, which is kept with its questions. So each save is compared with the one before, and whatever doesn't
# fit is noted for the teacher. Nothing is refused or changed, because an honest save can look odd too: practice done without a
# connection arrives all at once.
AHEAD = 300                     # seconds of practice that may run ahead of the clock before it is noted
TEST_TIME, RUSH = 20, 60        # seconds: nobody gets through a lesson's test faster than the first; so far passed tests may run ahead
AT_ONCE = (1800, 3)             # this much practice (seconds), or this many newly passed lessons, in a single save is noted
SAME_NOTE = 600                 # seconds: the same thing again within this time is added to the last note
KEEP_NOTES = 10
STEP = 60                       # seconds: practice that arrives in steps no longer than this is going on right now
KEEP_PAPERS, KEEP_HISTORY = 30, 600      # how many tests with their questions, and how many results, the app keeps (js/papers.js, js/app.js)


def _dict(x):
    return x if isinstance(x, dict) else {}


def _list(x):
    return x if isinstance(x, list) else []


def _number(x, most):
    """A number from a save, which may hold anything. Whatever is there but isn't a number counts as the most it could be taken for:
    a browser reads "100" or [100] as 100, and the app never writes such things."""
    if x is None:
        return 0
    if type(x) in (int, float):
        return min(x, most) if x > 0 else 0
    return most


def _results(lines):
    """(lesson, percent) for every line of a history, or every kept test, that has both."""
    return {(x["id"], x["pct"]) for x in lines if isinstance(x, dict) and isinstance(x.get("id"), str) and type(x.get("pct")) in (int, float)}


def _adds_up(p):
    """Whether a kept test has questions whose scores can give its grade. Some questions count up to four times, and which ones isn't
    kept, so this asks for the lowest and the highest grade that is possible."""
    qs = p.get("q")
    if not isinstance(qs, list) or not qs or not all(isinstance(q, dict) and isinstance(q.get("q"), str) and type(q.get("s")) in (int, float) and 0 <= q["s"] <= 1 for q in qs):
        return False
    s, n = sorted(q["s"] for q in qs), len(qs)
    total, worst, best = sum(s), 0, 0
    low = high = total / n
    for k in range(1, n + 1):                                 # the k worst, or the k best, count four times
        worst, best = worst + s[k - 1], best + s[n - k]
        low, high = min(low, (total + 3 * worst) / (n + 3 * k)), max(high, (total + 3 * best) / (n + 3 * k))
    return low * 100 - 1.5 <= p["pct"] <= high * 100 + 1.5       # (the scores are rounded)


def added_results(before, after, tests):
    """The lines a history has gained, or None if earlier ones are gone. It only grows, by one line for each test, and at 600 its
    oldest lines drop off. How many must have dropped off follows from the number of tests; it is not searched for, because a save
    made for the purpose could keep the server searching for minutes."""
    if after[:len(before)] == before:
        return after[len(before):]
    if len(after) >= KEEP_HISTORY:
        off = min(len(before), len(before) + tests - len(after))
        if off > 0 and before[off:] == after[:len(before) - off]:
            return after[len(before) - off:]
    return None


def compare_saves(old, new, joined=False):
    """What a saved progress adds to the one before it, by its own account."""
    old, new = _dict(old), _dict(new)
    then, now = [{k: (_number(_dict(p).get("best"), 100), _number(_dict(p).get("attempts"), 10 ** 6)) for k, p in _dict(s.get("progress")).items()} for s in (old, new)]
    was, log = [{d: _number(v, 86400) for d, v in _dict(s.get("log")).items()} for s in (old, new)]
    better = [k for k, (best, _) in now.items() if best > then.get(k, (0, 0))[0]]
    history, tests = _list(new.get("history")), int(sum(max(0, n - then.get(k, (0, 0))[1]) for k, (_, n) in now.items()))
    lines = added_results(_list(old.get("history")), history, tests)
    gone, lines = lines is None, history if lines is None else lines
    # A grade goes up through a test: that leaves a line in the history, and the last 30 tests are kept with their questions.
    results, recent = _results(lines), _results(lines[-KEEP_PAPERS:])
    kept = {r for p in _list(new.get("papers")) for r in _results([p]) if _adds_up(p)}
    full = tests > KEEP_HISTORY <= len(history)               # so many tests at once that even some of their results have dropped off
    shown = lambda r: (r in results or full) and (r in kept or r not in recent)
    bare = [k for k in better if not shown((k, now[k][0]))]
    extra = 0 if joined or gone else len(lines) - tests       # results in the history for which no test was counted
    return {"more": sum(max(0, v - was.get(d, 0)) for d, v in log.items()),      # day by day: minutes moved to another day are new there
            "passed": [k for k in better if now[k][0] >= 70 > then.get(k, (0, 0))[0]],
            "bare": bare, "changed": max(len(bare), extra), "gone": gone}


def note_save(r, old, new, now, joined=False):
    """Compare a student's save with the one before, and keep a note in `r` (see Progress.about) if it doesn't add up. Only their teacher
    sees it. Returns how many seconds of practice the save adds.
    why: fast = more than the clock allows; edit = grades without a test, or results that are gone; late = a lot at once.
    joined: the browser says that it has just combined this with a newer save from another device, so the work may be older than the last
    save. It could say so untruthfully; that changes the tone of the note, not whether there is one."""
    last, r["saved"] = r.get("saved"), int(now)
    gap = now - last if type(last) is int and now >= last else None
    d, why = compare_saves(old, new, joined), []
    # How far practice and passed tests are ahead of the clock: carried over, so that many small steps count as well.
    owed = [_number(x, 10 ** 7) for x in (_list(r.get("owed")) + [0, 0])[:2]]
    if gap is not None:
        owed = [max(0, int(o + claimed - gap)) for o, claimed in zip(owed, (d["more"], len(d["passed"]) * TEST_TIME))]
        if owed[0] > AHEAD or owed[1] > RUSH:
            why, owed = ["late" if joined else "fast"], [0, 0]
    if (d["changed"] or d["gone"]) and last is not None:         # (the first save is where the comparing starts: older progress has no kept tests)
        why = [w for w in why if w != "late"] + ["edit"]
    if not why and (d["more"] >= AT_ONCE[0] or len(d["passed"]) >= AT_ONCE[1]):
        why = ["late"]
    if any(owed):
        r["owed"] = owed
    else:
        r.pop("owed", None)
    if not why:
        return d["more"]
    n = {"at": int(now), "why": why, "min": round(d["more"] / 60), "passed": len(d["passed"]), "changed": d["changed"], "gap": int(gap or 0),
         "lessons": [k for k in d["bare"] if LESSON_RE.match(k)][:5], "gone": d["gone"]}
    notes = _list(r.get("notes"))
    if notes and notes[-1].get("why") == why and now - notes[-1]["at"] < SAME_NOTE:
        was = notes.pop()
        for k in ("min", "passed", "changed", "gap"):
            n[k] += was[k]
        n["lessons"], n["gone"] = list(dict.fromkeys(was["lessons"] + n["lessons"]))[:5], n["gone"] or was["gone"]
    r["notes"] = (notes + [n])[-KEEP_NOTES:]
    return d["more"]


# ---------- a school's progress: a file for each student ----------
# In a school, profiles.json holds the accounts and progress/ a file for each student, so that saving one student's work takes no longer
# with 2,000 students than with 20. A daily copy, or a backup from the control panel, is one file with everything in it, as the home
# edition keeps it: {"users", "data": {username: progress}, "checks", "missing": [whoever's file couldn't be read]}. When such a file takes
# the place of profiles.json, the server takes it apart again (server.py); that is also how a school's data from releases up to 1.3 is
# carried over. A username can be used again by somebody else after an account was deleted. So every account has a `uid`, which their file
# has too: one person's progress is never taken for another's.
APART = "progress/"             # what "data" says in a profiles.json that holds the accounts only


def progress_file(folder, u):
    """Where a student's progress is kept. (Not simply under their username: Windows can't have a file called con.json.)"""
    return os.path.join(folder, "progress", "s-%s.json" % (u if USER_RE.fullmatch(u) else hashlib.sha256(u.encode("utf-8")).hexdigest()))


def progress_record(text, u, uid):
    """What is in a student's file. ValueError if that is damaged, or is somebody else's."""
    rec = json.loads(text)
    if not (isinstance(rec, dict) and rec.get("user") == u and rec.get("uid") == uid and isinstance(rec.get("about", {}), dict)):
        raise ValueError("unexpected contents")
    return rec


def all_in_one(users, names, read):
    """A daily copy or a backup, piece by piece. `read` gives what is in a student's file, or None if that can't be read."""
    line = lambda x: json.dumps(x, separators=(",", ":"))
    yield '{"users": %s,\n"data": {' % json.dumps(users, ensure_ascii=False)
    checks, missing, sep = {}, [], ""
    for u in sorted(names):
        rec = read(u)
        if rec is None:
            missing.append(u)
            continue
        if "data" in rec:
            yield "%s\n%s: %s" % (sep, line(u), line(rec["data"]))
            sep = ","
        if rec.get("about"):
            checks[u] = rec["about"]
    yield '},\n"checks": %s, "missing": %s}\n' % (line(checks), line(missing))


def for_teacher(progress):
    """A student's progress as their teacher gets it: without the colours and accessibility settings they chose (js/look.js), which are their
    own business, and without lists longer than the app ever keeps (600 results; 30 days for a lesson). A save that somebody edited must not
    keep their teacher's page busy."""
    if not isinstance(progress, dict):
        return progress
    last = lambda v, n: v[-n:] if isinstance(v, list) and len(v) > n else v
    out = {k: last(v, 600) for k, v in progress.items() if k != "look"}
    if isinstance(out.get("progress"), dict):
        out["progress"] = {i: {k: last(v, 60) for k, v in p.items()} if isinstance(p, dict) else p for i, p in out["progress"].items()}
    return out


def school_grade(g):
    """The school grade a class is in: 0 for kindergarten, up to 12, or None if the teacher hasn't said."""
    if g is None or (type(g) is int and 0 <= g <= 12):
        return g
    raise Refused(400, "The grade level is kindergarten or a grade from 1 to 12.")


def new_class(users, teacher, name):
    """Add a named class to a teacher; returns its id. Each class has its own invite link, goal and lessons."""
    name = (name or "").strip()[:60]
    if not name:
        raise Refused(400, "Give the class a name, such as Grade 5 Violin.")
    classes = users[teacher].setdefault("classes", {})
    if any(c.get("name", "").lower() == name.lower() for c in classes.values()):
        raise Refused(409, "You already have a class called %s." % name)
    cid = "c" + secrets.token_hex(3)
    while cid in classes:
        cid = "c" + secrets.token_hex(3)
    classes[cid] = {"name": name, "invite": invite_code(users)}
    return cid


# The home edition has no teachers and no classes (up to release 1.4 it had). Whoever was a teacher or in a class there is a learner like
# everybody else, with every course. What their profile said about it is kept under "was": it isn't used, and nobody is sent it.
ABOUT_CLASSES = ("role", "classes", "teacher", "cls", "allowed", "picks")


def without_classes(store):
    for r in store["users"].values():
        if r.get("role") != "admin":
            was = {k: r.pop(k) for k in ABOUT_CLASSES if k in r}
            if was:
                r["was"] = was
    return store


def migrate(store):
    """Earlier versions gave each teacher one class, kept on the teacher's own record (invite, classDefault,
    classGoal). Now a teacher has named classes and each student belongs to one. Returns True if anything changed."""
    users, changed = store["users"], False
    for r in users.values():
        if r.get("role") == "teacher" and "classes" not in r:
            c = {"name": "My class"}
            for k in ("invite", "classDefault", "classGoal"):
                if k in r:
                    c[k] = r.pop(k)
            r["classes"] = {"main": c}
            changed = True
    for r in users.values():
        if r.get("role") == "teacher":
            for c in r["classes"].values():
                if not c.get("invite"):
                    c["invite"] = invite_code(users)
                    changed = True
    for r in users.values():
        t = users.get(r.get("teacher") or "")
        if not r.get("role") and r.get("teacher") and (not t or t.get("role") != "teacher"):
            r.pop("teacher", None); r.pop("cls", None); r.pop("allowed", None); r.pop("picks", None)
            changed = True
        elif not r.get("role") and t and r.get("cls") not in t.get("classes", {}):
            r["cls"] = next(iter(t["classes"]), None)
            if r["cls"] is None:
                r.pop("cls")
            changed = True
    for r in users.values():                  # recovery codes were replaced by emailed codes (home copy)
        for k in ("rhash", "rsalt", "rack"):
            if k in r:
                r.pop(k)
                changed = True
    return changed


def mail_settings():
    """Where account emails come from (home copy), from the environment; None if they are not set up.
    MUSIC_TUTOR_MAIL_FROM and MUSIC_TUTOR_MAIL_PASSWORD (an app password of that mailbox) are needed. Optional:
    MUSIC_TUTOR_MAIL_HOST and MUSIC_TUTOR_MAIL_PORT (smtp.gmail.com, 465). MUSIC_TUTOR_MAIL_OUTBOX, for the tests only,
    writes each email to a file in that folder instead of sending it."""
    env = os.environ
    outbox = env.get("MUSIC_TUTOR_MAIL_OUTBOX", "").strip()
    sender = env.get("MUSIC_TUTOR_MAIL_FROM", "").strip()
    if outbox:
        return {"outbox": outbox, "from": sender or "openetude@example.test"}
    password = env.get("MUSIC_TUTOR_MAIL_PASSWORD", "")
    if not (sender and password and EMAIL_RE.match(sender)):
        return None
    try:
        port = int(env.get("MUSIC_TUTOR_MAIL_PORT") or 465)
    except ValueError:
        port = 465
    return {"from": sender, "password": password, "host": env.get("MUSIC_TUTOR_MAIL_HOST", "").strip() or "smtp.gmail.com", "port": port}
KINDS = {"google": "Google", "microsoft": "Microsoft", "oidc": "OpenID Connect"}


# ---------- a teacher's own choice of lesson video ----------
VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
OEMBED = os.environ.get("MUSIC_TUTOR_OEMBED") or "https://www.youtube.com/oembed"     # the tests use a stand-in


def video_id(text):
    """The 11-character id from anything a teacher might paste: a youtube.com/watch, youtu.be, /embed/, /shorts/
    or /live/ address (www., m. or music. youtube.com, or youtube-nocookie.com), or the bare id. None if it isn't one."""
    text = str(text or "").strip()
    if VIDEO_ID_RE.match(text):
        return text
    try:
        u = urllib.parse.urlsplit(text if "://" in text else "https://" + text)
    except ValueError:
        return None
    host = (u.hostname or "").lower()
    if host.startswith("www.") or host.startswith("m.") or host.startswith("music."):
        host = host.split(".", 1)[1]
    if host == "youtu.be":
        cand = u.path.strip("/").split("/")[0]
    elif host in ("youtube.com", "youtube-nocookie.com"):
        parts = [x for x in u.path.split("/") if x]
        if parts[:1] == ["watch"]:
            cand = (urllib.parse.parse_qs(u.query).get("v") or [""])[0]
        elif len(parts) >= 2 and parts[0] in ("embed", "shorts", "live", "v"):
            cand = parts[1]
        else:
            return None
    else:
        return None
    return cand if VIDEO_ID_RE.match(cand) else None


def web_url_ok(url):
    """Outside lookups may only use https (plain http only to this computer, for the tests' stand-in services)."""
    u = urllib.parse.urlsplit(url)
    return u.scheme == "https" or (u.scheme == "http" and u.hostname in ("127.0.0.1", "localhost", "::1"))


def video_info(vid):
    """Ask YouTube's public oEmbed service about a video: whether it exists and may be played inside other sites
    (the lesson page), and its title and channel. Only the video's id is sent. Raises Refused for a video that
    can't be used; if YouTube can't be reached, the video is accepted without a title."""
    url = OEMBED + "?format=json&url=" + urllib.parse.quote("https://www.youtube.com/watch?v=" + vid, safe="")
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "MusicTutor/1"})
    try:
        if not web_url_ok(url):
            raise ValueError("not an https address")  # handled below like YouTube being unreachable
        # web_url_ok has checked the scheme (https only).
        # nosemgrep: python.lang.security.audit.dynamic-urllib-use-detected.dynamic-urllib-use-detected
        with urllib.request.urlopen(req, timeout=10, context=ssl.create_default_context()) as r:  # nosec B310
            j = json.loads(r.read().decode("utf-8"))
        return {"id": vid, "title": str(j.get("title") or "")[:200], "channel": str(j.get("author_name") or "")[:100]}
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            raise Refused(400, "That video's owner doesn't allow it to be played inside other sites, so it can't be shown in the lesson. Please choose another.")
        if e.code in (400, 404):
            raise Refused(400, "YouTube says that video doesn't exist (or is private). Check the address.")
        return {"id": vid, "title": "", "channel": ""}
    except (urllib.error.URLError, OSError, ValueError):
        return {"id": vid, "title": "", "channel": ""}



class Refused(Exception):
    """A request the rules do not allow; becomes an HTTP error with a plain message."""
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


class _After(threading.local):
    """What one request still has to do once its change is saved, or undo if it can't be (see Classroom.save)."""
    def __init__(self):
        self.clear()

    def clear(self):
        self.signed_out, self.used_codes = [], {}


def pw_tag(r):
    """Which password a sign-in was made with. Kept with the sign-in, so a new password ends the older ones for good,
    even if the list of sign-ins could not be written at that moment. (It is a hash of the salted hash.)"""
    return hashlib.sha256(("%s:%s" % (r.get("salt", ""), r.get("hash", ""))).encode("utf-8")).hexdigest()[:24]


def data_rev(blob):
    """Which version of someone's progress this is; "0" for none."""
    return "0" if blob is None else hashlib.sha256(json.dumps(blob).encode("utf-8")).hexdigest()[:24]


KEEP_SAVES = 50            # how many of someone's last saves are remembered, so a browser can tell which of its own arrived


class Outdated(Refused):
    """Progress sent from a browser that had not seen the newest: the reply carries it, and the browser combines them."""
    def __init__(self, blob, saves):
        super().__init__(409, "This progress was changed on another device.")
        self.blob, self.saves = blob, list(saves or [])


class StorageTrouble(Refused):
    """The profiles can't be read or saved right now, so the request is refused and nothing is changed. The browser
    keeps progress it could not send and tries again."""
    def __init__(self, message="OpenEtude can't open or save profiles right now, so nothing was changed. Please try again in a minute."):
        super().__init__(503, message)


def hash_password(password, salt_hex):
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), ITERATIONS).hex()


DUMMY_SALT = secrets.token_hex(16)          # checked against for unknown usernames, so they take as long as real ones
DUMMY_HASH = hash_password(secrets.token_hex(8), DUMMY_SALT)


def b64url(raw):
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


# ---------- ID token signatures (JWS), standard library only ----------
def b64url_decode(text):
    text = str(text)
    if not re.fullmatch(r"[A-Za-z0-9_-]*", text):
        raise ValueError("not base64url")
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def b64url_int(text):
    return int.from_bytes(b64url_decode(text), "big")


HASHES = {"256": hashlib.sha256, "384": hashlib.sha384, "512": hashlib.sha512}
# DER prefix of the DigestInfo that RSASSA-PKCS1-v1_5 wraps around each hash (RFC 8017, section 9.2)
DIGEST_INFO = {"256": bytes.fromhex("3031300d060960864801650304020105000420"),
               "384": bytes.fromhex("3041300d060960864801650304020205000430"),
               "512": bytes.fromhex("3051300d060960864801650304020305000440")}
# NIST curves for ES256 / ES384: field prime, a, b, base point, order (FIPS 186-4, appendix D.1.2)
CURVES = {
    "P-256": (0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff, -3,
              0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b,
              (0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296,
               0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5),
              0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551, "256"),
    "P-384": (0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffeffffffff0000000000000000ffffffff, -3,
              0xb3312fa7e23ee7e4988e056be3f82d19181d9c6efe8141120314088f5013875ac656398d8a2ed19d2a85c8edd3ec2aef,
              (0xaa87ca22be8b05378eb1c71ef320ad746e1d3b628ba79b9859f741e082542a385502f25dbf55296c3a545e3872760ab7,
               0x3617de4a96262c6f5d9e98bf9292dc29f8f41dbd289a147ce9da3113b5f0b8c00a60b1ce1d7e819d7a431d7c90ea0e5f),
              0xffffffffffffffffffffffffffffffffffffffffffffffffc7634d81f4372ddf581a0db248b0a77aecec196accc52973, "384"),
}


def _ec_add(P, Q, p, a):
    if P is None:
        return Q
    if Q is None:
        return P
    if P[0] == Q[0] and (P[1] + Q[1]) % p == 0:
        return None
    if P == Q:
        m = (3 * P[0] * P[0] + a) * pow(2 * P[1], -1, p) % p
    else:
        m = (Q[1] - P[1]) * pow(Q[0] - P[0], -1, p) % p
    x = (m * m - P[0] - Q[0]) % p
    return x, (m * (P[0] - x) - P[1]) % p


def _ec_mul(k, P, p, a):
    R = None
    while k:
        if k & 1:
            R = _ec_add(R, P, p, a)
        P = _ec_add(P, P, p, a)
        k >>= 1
    return R


def _rsa_ok(key, bits, signed, sig):
    n, e = b64url_int(key["n"]), b64url_int(key["e"])
    size = (n.bit_length() + 7) // 8
    if n.bit_length() < 2048 or len(sig) != size:
        return False
    s = int.from_bytes(sig, "big")
    if s >= n:
        return False
    em = pow(s, e, n).to_bytes(size, "big")
    t = DIGEST_INFO[bits] + HASHES[bits](signed).digest()
    expected = b"\x00\x01" + b"\xff" * (size - len(t) - 3) + b"\x00" + t
    return size - len(t) - 3 >= 8 and hmac.compare_digest(em, expected)


def _ec_ok(key, bits, signed, sig):
    curve = CURVES.get(key.get("crv"))
    if not curve or curve[5] != bits:
        return False
    p, a, b, G, n, _ = curve
    size = (n.bit_length() + 7) // 8
    if len(sig) != 2 * size:
        return False
    Q = (b64url_int(key["x"]), b64url_int(key["y"]))
    if not (0 <= Q[0] < p and 0 <= Q[1] < p) or (Q[1] * Q[1] - Q[0] ** 3 - a * Q[0] - b) % p:
        return False                            # the key isn't a point on the curve
    r, s = int.from_bytes(sig[:size], "big"), int.from_bytes(sig[size:], "big")
    if not (0 < r < n and 0 < s < n):
        return False
    z = int.from_bytes(HASHES[bits](signed).digest(), "big")
    w = pow(s, -1, n)
    X = _ec_add(_ec_mul(z * w % n, G, p, a), _ec_mul(r * w % n, Q, p, a), p, a)
    return X is not None and X[0] % n == r


def jws_verify(token, keys):
    """The claims of a signed ID token if one of `keys` (a JWKS "keys" list) verifies its signature, else None.
    Raises Refused only for a token that can't be read at all."""
    try:
        head64, body64, sig64 = token.split(".")
        head, claims, sig = json.loads(b64url_decode(head64)), json.loads(b64url_decode(body64)), b64url_decode(sig64)
    except (ValueError, TypeError):
        raise Refused(400, "The sign-in service sent an unreadable token.")
    if not isinstance(head, dict) or not isinstance(claims, dict):
        raise Refused(400, "The sign-in service sent an unreadable token.")
    alg, kid = str(head.get("alg", "")), head.get("kid")
    family, bits = alg[:2], alg[2:]
    if family not in ("RS", "ES") or bits not in HASHES or (family == "ES" and bits == "512"):
        return None                             # "none", HS256 (a shared secret) and anything unknown are refused
    signed = (head64 + "." + body64).encode("ascii")
    for k in keys:
        if not isinstance(k, dict) or (kid is not None and k.get("kid") != kid) or k.get("use", "sig") != "sig":
            continue
        if k.get("alg") and k["alg"] != alg:
            continue
        try:
            if family == "RS" and k.get("kty") == "RSA" and _rsa_ok(k, bits, signed, sig):
                return claims
            if family == "ES" and k.get("kty") == "EC" and _ec_ok(k, bits, signed, sig):
                return claims
        except (KeyError, ValueError, TypeError):
            continue
    return None


class Classroom:
    def __init__(self, data_dir, load, save, lock, home=False):
        # home=True: the ordinary (home) copy. Same server-checked accounts, so nobody is sent anyone else's password
        # hash or progress, but with the home rules: no set-up or school settings, no teachers or classes, anyone may
        # create their own profile, and the list of names on the sign-in screen is shown only on the computer running
        # OpenEtude itself. See HOME below.
        self.dir, self._save, self.lock, self.home = data_dir, save, lock, home
        self.load = (lambda: without_classes(load())) if home else load
        self.release = edition.release("home" if home else "classroom")      # which release this is, or ""
        self.after = _After()
        self.saves = {}                        # user -> their last saves of progress, oldest first: (version, the save's own id)
        self.started = int(time.time())
        self.arrived = {}                      # in a school: {student: [when their last save came, when they last practised while connected]} (see live)
        self.conf_path = os.path.join(data_dir, "home-accounts.json" if home else "classroom-settings.json")
        self.sess_path = os.path.join(data_dir, "sessions.json")
        self.conf = self._read(self.conf_path, {}, needed=not home)
        self.sessions = self._read(self.sess_path, {})
        self.pending = {}                      # sign-in in progress: state -> provider, nonce, verifier, invite
        self.failures = {}                     # address -> times of recent wrong passwords
        self.discovery = {}                    # issuer -> (time fetched, OpenID configuration)
        self.jwks = {}                         # jwks_uri -> (time fetched, signing keys)
        self.unknown_kids = {}                 # key id -> when a token named it and the keys were re-read
        self.codes = {}                        # emailed codes waiting to be typed in (home copy): purpose:who -> details
        self.sends = {}                        # recent account emails, for the sending limits
        self.code_key = secrets.token_bytes(32)    # codes are kept only as an HMAC under this key, for this run
        self.mail = mail_settings() if home else None
        self.join_from_away = os.environ.get("MUSIC_TUTOR_AWAY_JOIN") == "1"      # (the control panel's choice, see may_join)
        people = os.environ.get("MUSIC_TUTOR_PEOPLE")
        self.people = people if home and people in ("one", "several") else ""     # the installer's question (see one_person)
        self.link = (os.environ.get("MUSIC_TUTOR_LINK") or secrets.token_urlsafe(16)) if home else ""      # one person's private link (from the control panel, which shows it)
        self.tunnel = False                           # server.py says so when it opens Cloudflare's tunnel itself (--remote)
        self.slock = threading.Lock()
        self.sess_retry = None                 # a timer, while the list of sign-ins still has to be written
        store = self.load()
        if migrate(store):
            save(store)
        for s in self.sessions.values():       # sign-ins from before they carried a tag
            if isinstance(s, dict) and "pw" not in s and s.get("user") in store["users"]:
                s["pw"] = pw_tag(store["users"][s["user"]])
        self._write_sessions()
        if home:
            people = self.conf.get("people")                  # nothing to set up, and nothing else changes (see _choose)
            own = self.conf.get("password_settings")
            self.conf = {"setup_done": True, "passwords": True, "invites": False, **({"people": people} if people in ("one", "several") else {}), **({"password_settings": own} if isinstance(own, dict) else {})}
        elif not self.conf.get("setup_done") and not self.conf.get("setup_code"):
            self.conf["setup_code"] = "%s-%s" % (secrets.token_hex(2).upper(), secrets.token_hex(2).upper())
            self._write(self.conf_path, self.conf)

    # ---------- files ----------
    def save(self, store):
        """Save a change (self.lock is held). Only once it is saved are people signed out because of it; if it can't
        be, the emailed codes it used can be used again. So a refused change really changes nothing."""
        after = self.after
        try:
            self._save(store)
        except StorageTrouble:
            with self.slock:
                for k, c in after.used_codes.items():
                    self.codes.setdefault(k, c)
            after.clear()
            raise
        gone = list(after.signed_out)
        after.clear()
        for u in gone:
            self._end_sessions_of(u)
            self._drop_codes(u)

    def _write_sessions(self):
        """Write the list of sign-ins; if that fails, try again shortly (what is in memory counts until then)."""
        try:
            self._write(self.sess_path, self.sessions)
        except OSError as e:
            sys.stderr.write("! The list of sign-ins could not be saved (%s); trying again.\n" % type(e).__name__)
            if not self.sess_retry:
                self.sess_retry = threading.Timer(15, self._retry_sessions)
                self.sess_retry.daemon = True
                self.sess_retry.start()

    def _retry_sessions(self):
        with self.slock:
            self.sess_retry = None
            self._write_sessions()

    @staticmethod
    def _read(path, default, needed=False):
        """The file's contents, or `default` if there is none. If `needed`, a file that is there but can't be used
        stops the start-up: the school's settings must not be replaced by a new set-up because of it."""
        try:
            with open(path, encoding="utf-8") as f:
                value = json.load(f)
            if isinstance(value, type(default)):
                return value
            err = "unexpected contents"
        except FileNotFoundError:
            return default
        except (OSError, ValueError) as e:
            err = e
        if needed:
            raise StorageTrouble("%s can't be read (%s)" % (os.path.basename(path), err))
        return default

    @staticmethod
    def _write(path, value):
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(value, f, ensure_ascii=False, indent=1)
        os.replace(tmp, path)
        try:
            os.chmod(path, 0o600)              # holds secrets (no effect on Windows)
        except OSError:
            pass

    def reset_admin(self):
        """python3 server.py [--classroom] --reset-admin (or with "classroom": true in settings.json): set a new admin
        password at the console of the computer that runs OpenEtude, for when it has been lost."""
        import getpass
        with self.lock:
            store = self.load()
            admin = next((u for u, r in store["users"].items() if r.get("role") == "admin"), None)
            if not admin:
                print("There is no admin account yet: start OpenEtude and open %s." % ("its address with #/admin at the end, on this computer" if self.home else "the set-up page"))
                return
            p1 = getpass.getpass("New password for the admin account (%s): " % admin)
            if getpass.getpass("The same password again: ") != p1:
                print("The two passwords were not the same; nothing was changed.")
                return
            try:
                store["users"][admin]["salt"], store["users"][admin]["hash"] = self._password(p1)
            except Refused as e:
                print(e)
                return
            self.save(store)
        self._end_sessions_of(admin)
        print("Done. Sign in as %s with the new password." % admin)

    def banner(self):
        """Lines for the server window (none at home: its accounts have no sign-in settings to report)."""
        if self.home:
            return []
        if self.conf.get("setup_done"):
            return ["Classroom accounts: %d sign-in method%s; passwords %s." % (len(self.providers()), "" if len(self.providers()) == 1 else "s",
                                                                              "on" if self.conf.get("passwords", True) else "admin only")]
        return ["Not set up yet. Open the app and choose \"Set up\"; you will be asked for this set-up code:",
                "    %s" % self.conf["setup_code"]]

    # ---------- sessions ----------
    def _cookie_token(self, h, name=COOKIE):
        for part in (h.headers.get("Cookie") or "").split(";"):
            k, _, v = part.strip().partition("=")
            if k == name and v:
                return v
        return None

    def me(self, h):
        """The username of whoever sent this request, or None."""
        # The server control panel (manager.py) runs this server and acts as the admin account through it, with a
        # random key it hands over at start-up and sends from this machine only. So account changes made in the
        # panel go through exactly the same rules as the admin page.
        key = "" if self.home else os.environ.get("MUSIC_TUTOR_MANAGER_KEY") or ""     # the home panel manages no accounts
        sent = h.headers.get("X-Music-Tutor-Manager") or ""
        if key and sent and h.client_address[0] in ("127.0.0.1", "::1") and hmac.compare_digest(sent, key):
            return next((u for u, r in self.load()["users"].items() if r.get("role") == "admin"), None)
        t = self._cookie_token(h)
        if not t:
            return None
        with self.slock:
            s = self.sessions.get(t)
            if not s or s["exp"] < time.time():
                return None
            user, tag, way = s["user"], s.get("pw"), "here" if s.get("here") else "link" if s.get("link") else ""
        users = self.load()["users"]
        r, only = users.get(user), self._only(users)
        if way or only:                                       # for one person there are no accounts, and nowhere else does anything open without one
            return user if r and only == user and (self.on_this_computer(h) if way == "here" else way == "link" and self._linked(h)) else None
        return user if r and tag == pw_tag(r) else None      # not if the password has changed since

    def _secure(self, h):
        return (h.headers.get("X-Forwarded-Proto") or "").lower() == "https" or getattr(h.server, "is_tls", False)

    def _start_session(self, h, user, r, way=""):
        """`r` is the profile as it was when the password (or code) was checked. way: there was none to check, because it
        opened on its own computer ("here") or with the private link ("link"); see one_person."""
        token = secrets.token_urlsafe(32)
        now, days = time.time(), LINK_DAYS if way == "link" else SESSION_DAYS
        with self.slock:
            self.sessions = {k: v for k, v in self.sessions.items() if v["exp"] > now}
            self.sessions[token] = {"user": user, "exp": now + days * 86400, "pw": pw_tag(r), **({"here": True} if way == "here" else {"link": self._link_tag()} if way == "link" else {})}
            self._write_sessions()
        return "%s=%s; Path=/; HttpOnly; SameSite=Lax; Max-Age=%d%s" % (COOKIE, token, days * 86400, "; Secure" if self._secure(h) else "")

    def _end_session(self, h):
        t = self._cookie_token(h)
        with self.slock:
            if t and self.sessions.pop(t, None):
                self._write_sessions()
        return "%s=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" % COOKIE

    def _end_sessions_of(self, user):
        with self.slock:
            before = len(self.sessions)
            self.sessions = {k: v for k, v in self.sessions.items() if v["user"] != user}
            if len(self.sessions) != before:
                self._write_sessions()

    def _keep_session(self, user, r, only):
        """After changing your own password: the sign-in `only` goes on with the new one, and your others are signed
        out, in case the old password was known."""
        with self.slock:
            self.sessions = {k: v for k, v in self.sessions.items() if v["user"] != user or k == only}
            for v in self.sessions.values():
                if v["user"] == user:
                    v["pw"] = pw_tag(r)
            self._write_sessions()

    # ---------- replies ----------
    @staticmethod
    def _send(h, code, body, headers=()):
        raw = json.dumps(body).encode("utf-8")
        h.send_response(code)
        h.send_header("Content-Type", "application/json; charset=utf-8")
        h.send_header("Content-Length", str(len(raw)))
        for k, v in headers:
            h.send_header(k, v)
        h.end_headers()
        h.wfile.write(raw)

    @staticmethod
    def _redirect(h, where, headers=()):
        h.send_response(302)
        h.send_header("Location", where)
        h.send_header("Content-Length", "0")
        for k, v in headers:
            h.send_header(k, v)
        h.end_headers()

    # ---------- what a browser may see ----------
    def providers(self):
        return [p for p in self.conf.get("providers", []) if p.get("client_id") and p.get("client_secret")]

    def view(self, me, h=None):
        store = self.load()
        users, data = store["users"], store["data"]
        out_u, out_d = {}, {}

        def pub(u, extra=()):
            r = users[u]
            d = {k: r[k] for k in PUBLIC if k in r}
            for k in extra:
                if k in r:
                    d[k] = r[k]
            d["login"] = "password" if r.get("hash") else "sso"
            return d
        r = users.get(me) if me else None
        if r:
            role = r.get("role", "student")
            rev = data_rev(data.get(me))                       # which version of their own progress this is (see /api/data)
            out_u[me] = pub(me, ("classes", "email"))
            if role != "admin" and me in data:
                out_d[me] = data[me]
            if role == "student" and r.get("teacher") in users:
                t = users[r["teacher"]]
                c = (t.get("classes") or {}).get(r.get("cls")) or {}
                out_u[r["teacher"]] = {"first": t.get("first", ""), "role": "teacher", "classes": {r.get("cls"): {k: c[k] for k in ("name", "classGoal", "videos", "music") if k in c}} if c else {}}
            elif role == "teacher":
                for u, x in users.items():
                    if x.get("teacher") == me and not x.get("role"):
                        out_u[u] = pub(u, ("email",))
                        try:
                            if u in data:
                                out_d[u] = for_teacher(data[u])
                            if not self.home and data.about(u).get("notes"):
                                out_u[u]["notes"] = data.about(u)["notes"]      # see note_save
                        except StorageTrouble:                 # one student's file: the rest of the class can still be seen
                            out_u[u]["trouble"] = True
            elif role == "admin" and self.home:                    # usernames, and whether a password reset can be emailed; no more
                out_u.update({u: {"login": "password", "mailable": self._can_mail(x)} for u, x in users.items() if u != me and not x.get("open")})
            elif role == "admin":
                for u in users:
                    out_u[u] = pub(u, ("email",))
                    if users[u].get("role") == "teacher":          # class names only, for moving students between classes
                        out_u[u]["classes"] = {cid: {"name": c.get("name", "")} for cid, c in (users[u].get("classes") or {}).items()}
        session = {"me": None, "setup": not self.conf.get("setup_done"), "passwords": self.conf.get("passwords", True), "school": self.school(),
                   "invites": self.conf.get("invites", True), "providers": [{"id": p["id"], "name": p.get("name") or KINDS.get(p.get("kind"), "SSO"), "kind": p.get("kind")} for p in self.providers()]}
        if self.password_rule() != "at least 6 characters":   # the pages say so wherever somebody chooses a password, also before signing in
            session["rule"] = {"length": self.password_setting("length"), "say": self.password_rule(), **{k: True for k in PASSWORD_NEEDS if self.password_setting(k)}}
        if r:
            if self.home or r.get("role") in ("teacher", "admin"):      # which release this is: not for students, nor for anyone who hasn't signed in
                session["release"] = self.release
            session["me"] = {"username": me, "first": r.get("first", ""), "role": r.get("role", "student"), "teacher": r.get("teacher"), "cls": r.get("cls"), "allowed": r.get("allowed"), "picks": r.get("picks"),
                             "login": "password" if r.get("hash") else "sso"}
            if self.home:
                session["me"]["email"] = r.get("email") or ""
                session["me"]["verified"] = bool(r.get("email") and r.get("everified"))
        if self.home:
            session["home"] = True
            session["mail"] = bool(self.mail)              # account emails are set up: profiles need a confirmed email
            session["hasAdmin"] = any(x.get("role") == "admin" for x in users.values())
            session["school"] = {}
            session["local"] = bool(h is not None and self.on_this_computer(h))
            session["one"] = self.one_person(h, users)
            session["join"] = bool(h is None or self.may_join(h)) and session["one"] in (None, "ask")
            session["earlier"] = session["local"] and bool(self._earlier(users))
            if r and self._only(users) == me:
                session["me"]["login"] = "open"
            if r and self.home and r.get("formerly"):
                session["me"]["formerly"] = [u for u in r["formerly"] if u not in users]        # (unless somebody else has that name now)
            if session["local"]:                                # the sign-in screen's list of names: never over a network
                session["names"] = sorted(({"username": u, "first": x.get("first", "")} for u, x in users.items() if x.get("role") != "admin" and not x.get("open")), key=lambda p: p["first"].lower())
        return {"users": out_u, "data": out_d, **({"rev": rev, "saves": list(self.saves.get(me) or [])} if r else {}), "mode": "home" if self.home else "classroom", "session": session}

    @staticmethod
    def on_this_computer(h):
        """A request made on the computer running OpenEtude, not one passed on by the internet tunnel, a reverse proxy
        or another device (they add forwarding headers, or come from another address, or name another host).
        So nothing may stand in front of OpenEtude that passes visitors on as "localhost" and doesn't say so."""
        if h.client_address[0] not in ("127.0.0.1", "::1"):
            return False
        host = (h.headers.get("Host") or "").strip().lower()
        host = host[:host.find("]") + 1] if host.startswith("[") else host.split(":")[0]
        if host not in ("localhost", "127.0.0.1", "[::1]"):
            return False
        # A web server that passes visitors on without saying so: many (nginx, as it comes) speak HTTP/1.0 here, which no browser does, and
        # the page's own address (Origin, sent with every change) is not the one that was asked for.
        origin = h.headers.get("Origin") or ""
        if h.request_version == "HTTP/1.0" or ("://" in origin and origin.split("://", 1)[1].lower() != (h.headers.get("Host") or "").strip().lower()):
            return False
        return not any(k in h.headers for k in ("Cf-Connecting-Ip", "Cf-Ray", "X-Forwarded-For", "X-Forwarded-Host", "X-Forwarded-Proto", "Forwarded", "X-Real-Ip", "Via"))

    # ---------- an installation for one person ----------
    # Home can be installed in two ways. For a family everybody has an account. For one person there are no accounts at all: no username, no
    # password, no admin. OpenEtude simply opens on the computer it is installed on, and on a phone or tablet once its owner has opened the
    # private link there that the control panel shows. To change the way, it is installed again (edition.for_one decides).
    ONLY = "me"                                               # the one person's record: too short for a username, so no account can have it

    def _alone(self, users):
        """True: for one person. False: everybody has an account. None: nobody has been asked yet."""
        return edition.for_one(users, self.people or self.conf.get("people")) if self.home else False

    def _only(self, users):
        """The one person's record in a copy without accounts, or None."""
        return next((u for u, r in users.items() if r.get("role") != "admin"), None) if self._alone(users) else None

    def _earlier(self, users):
        """What somebody practised while this copy was for one person, as long as nobody has taken it into an account."""
        return next((u for u, r in users.items() if r.get("open") is True), None) if self.home and not self._alone(users) else None

    def one_person(self, h, users):
        """What a copy for one person does for this visitor: "open" on its own computer and on a device that has opened the private link, "away"
        on any other, "ask" on its own computer while nobody has said for how many people it is. None: there are accounts."""
        if not self.home or h is None:
            return None
        alone, here = self._alone(users), self.on_this_computer(h)
        if alone is None:
            return "ask" if here else None
        return ("open" if here or self._linked(h) else "away") if alone else None

    def _link_tag(self):
        return hashlib.sha256(("link:" + self.link).encode("utf-8")).hexdigest()[:24]

    def _linked(self, h):
        """Has this device opened the private link, the one that is valid now?"""
        t = self._cookie_token(h)
        with self.slock:
            s = self.sessions.get(t) if t else None
        return bool(s and s["exp"] > time.time() and s.get("link") and hmac.compare_digest(s["link"], self._link_tag()))

    def private_path(self):
        """What the private link has after the address, or "" if there are accounts. (After a #, which browsers keep to themselves.)"""
        try:
            return "/#/link/" + self.link if self._alone(self.load()["users"]) else ""
        except StorageTrouble:
            return ""

    def _choose(self, people):
        """The answer on the first page, where no installer has asked. (An installer's answer is newer, so it counts more.)"""
        if self.conf.get("people") != people:
            self.conf["people"] = people
            try:
                self._write(self.conf_path, self.conf)
            except (OSError, StorageTrouble) as e:            # (the change itself is saved)
                print("The choice between one person and several could not be written down: %r" % e, file=sys.stderr)

    def _opened(self, h, user, r):
        return 200, {"ok": True}, [("Set-Cookie", self._start_session(h, user, r, way="here" if self.on_this_computer(h) else "link"))]

    def open_here(self, h, body):
        """Opens the copy of one person: on its own computer, and anywhere else with the private link (body.link). The first time that makes
        the record. body.one is the answer on the first page."""
        here, link = self.on_this_computer(h), str(body.get("link") or "")
        if not here and not (self.link and hmac.compare_digest(link.encode("utf-8", "replace"), self.link.encode("utf-8"))):
            raise Refused(403, "This private link is not valid any more. Open the one that the control panel shows now." if link else "Open the private link that the control panel shows, on the computer OpenEtude is installed on.")
        with self.lock:
            store = self.load()
            users = store["users"]
            alone = self._alone(users)
            if not alone and not (alone is None and here and body.get("one") is True):
                raise Refused(403, "Please sign in.")
            user = next((u for u, r in users.items() if r.get("role") != "admin"), self.ONLY)      # (there is one at most)
            r = users.setdefault(user, {"first": "", "created": time.strftime("%Y-%m-%d")})
            if r.get("open") is not True:                     # new, or an account from before OpenEtude was installed again, for one person
                for k in ("salt", "hash", "email", "everified"):
                    r.pop(k, None)
                r["open"] = True
                self.save(store)
            if alone is None:
                self._choose("one")
            return self._opened(h, user, r)

    def set_name(self, h, body):
        """One person can say what OpenEtude should call them, but needn't."""
        me, first = self._need(h, None), str(body.get("first") or "").strip()
        if len(first) > 40:
            raise Refused(400, "A name can have up to 40 characters.")
        with self.lock:
            store = self.load()
            if self._only(store["users"]) != me:
                raise Refused(403, "Your profile page has a form for that, which asks for your password.")
            store["users"][me]["first"] = first
            self.save(store)
        return 200, {"ok": True}, []

    def may_join(self, h):
        """At home anyone may make a profile, except a visitor who comes over the internet through Cloudflare's tunnel: its address needs
        no password, so whoever has it could fill the computer with profiles. Allowed if the family has chosen so in the control panel, or
        on a server of its own behind Cloudflare, if new profiles confirm an email address. (Cloudflare adds these headers itself: a
        visitor can't leave them out.)"""
        away = h.headers.get("Cf-Ray") or h.headers.get("Cf-Connecting-Ip")
        return bool(self.join_from_away or not away or (self.mail and not self.tunnel))

    def invite_owner(self, code):
        code = (code or "").strip().lower()
        if not code or not self.conf.get("invites", True):
            return None
        for u, r in self.load()["users"].items():
            if r.get("role") == "teacher":
                for cid, c in (r.get("classes") or {}).items():
                    if c.get("invite") == code:
                        return u, r, cid, c
        return None

    # ---------- helpers for changes ----------
    @staticmethod
    def _courses(value):
        if value is None:
            return None
        if not isinstance(value, list) or not all(isinstance(c, str) and COURSE_RE.match(c) for c in value):
            raise Refused(400, "Courses must be a list of course names.")
        return sorted(set(value), key=value.index)

    @staticmethod
    def _picks(value):
        """Lessons a teacher chose within courses: {course: [lesson ids]}. A course listed here shows only those
        lessons, all open at once; other courses follow the usual order (each lesson opens when the one before is passed)."""
        if value is None:
            return None
        if not isinstance(value, dict) or len(value) > 40:
            raise Refused(400, "Chosen lessons must be given per course.")
        out = {}
        for course, ids in value.items():
            if not COURSE_RE.match(str(course)) or not isinstance(ids, list) or not ids or len(ids) > 500 or not all(isinstance(i, str) and LESSON_RE.match(i) for i in ids):
                raise Refused(400, "Choose at least one lesson for each course you limit to chosen lessons.")
            out[course] = list(dict.fromkeys(ids))
        return out or None

    @staticmethod
    def _set_lessons(rec, allowed, picks, a_key="allowed", p_key="picks"):
        for k, v in ((a_key, allowed), (p_key, picks)):
            if v is None:
                rec.pop(k, None)
            else:
                rec[k] = v

    def _password(self, p):
        """A new password, wherever it comes from: checked, and turned into what is stored."""
        if not isinstance(p, str) or len(p) < self.password_setting("length") or not all(has(p) for k, (_, has) in PASSWORD_NEEDS.items() if self.password_setting(k)):
            raise Refused(400, "Please choose a password of %s." % self.password_rule())
        if len(p) > 1024:                                     # sign-in reads only the first 1,024 characters
            raise Refused(400, "That password is too long; please use at most 1,024 characters.")
        salt = secrets.token_hex(16)
        return salt, hash_password(p, salt)

    @staticmethod
    def _username_from(users, email, wanted=None):
        base = re.sub(r"[^a-z0-9_.-]", "", (wanted or email.split("@")[0]).lower())[:16] or "student"
        base = (base + "xxx")[:max(3, len(base))]
        name, n = base, 1
        while name in users:
            n += 1
            name = "%s%d" % (base[:16], n)
        return name

    def _email_taken(self, users, email, but=None):
        e = email.lower()
        return any(u != but and (r.get("email") or "").lower() == e for u, r in users.items())

    def _new_user(self, users, first, username, role="student", email=None, teacher=None, password=None, allowed=None, cls=None):
        first = (first or "").strip()
        if not first or len(first) > 40:
            raise Refused(400, "Please give a first name (up to 40 characters).")
        username = (username or "").strip().lower()
        if not USER_RE.match(username):
            raise Refused(400, "Usernames are 3-20 characters: letters, numbers, dot, dash or underscore.")
        if username in users:
            raise Refused(409, "The username %s is already taken." % username)
        rec = {"first": first, "created": time.strftime("%Y-%m-%d")}
        if email:
            email = email.strip().lower()
            if not EMAIL_RE.match(email):
                raise Refused(400, "%s is not an email address." % email)
            if self._email_taken(users, email):
                raise Refused(409, "Another profile already uses %s." % email)
            rec["email"] = email
        if role == "teacher":
            rec["role"], rec["classes"] = "teacher", {}
        elif role == "admin":
            rec["role"] = "admin"
        elif teacher:
            cls = self._class_of(users, teacher, cls)
            rec["teacher"], rec["cls"] = teacher, cls
            k = users[teacher]["classes"][cls]
            if allowed is not None:
                rec["allowed"] = allowed
            elif isinstance(k.get("classDefault"), list):
                rec["allowed"] = list(k["classDefault"])
            if allowed is None and isinstance(k.get("classPicks"), dict):
                rec["picks"] = json.loads(json.dumps(k["classPicks"]))
        if password:
            rec["salt"], rec["hash"] = self._password(password)
        elif not email:
            raise Refused(400, "A profile needs a password, or an email address to sign in with SSO.")
        users[username] = rec
        return username

    @staticmethod
    def _class_of(users, teacher, cls=None):
        """The class a new or moved student joins: the one named, or the teacher's only/first class."""
        if (users.get(teacher) or {}).get("role") != "teacher":
            raise Refused(400, "%s is not a teacher." % teacher)
        classes = users[teacher].get("classes") or {}
        if cls:
            if cls not in classes:
                raise Refused(400, "That class does not exist.")
            return cls
        if not classes:
            raise Refused(400, "%s has no classes yet." % users[teacher].get("first", teacher))
        return next(iter(classes))

    @staticmethod
    def _release_students(users, teacher):
        for r in users.values():
            if r.get("teacher") == teacher:
                for k in ("teacher", "cls", "allowed", "picks"):
                    r.pop(k, None)

    def _remove(self, store, u):
        users = store["users"]
        if users.get(u, {}).get("role") == "teacher":
            self._release_students(users, u)
        users.pop(u, None)
        if self.home:
            store["data"].pop(u, None)                        # (in a school their file goes with the account, even if it can't be read)
        self.arrived.pop(u, None)
        self.after.signed_out.append(u)

    @staticmethod
    def _client(h):
        """The visitor's address, for slowing down guessing. Behind a reverse proxy or the Cloudflare tunnel the request
        arrives from this machine or a private address, and the proxy adds the visitor's address as the *last* entry
        of X-Forwarded-For. Earlier entries were written by the visitor, so they are ignored (otherwise anyone could
        dodge the limit by making up a new address for every guess)."""
        ip = h.client_address[0]
        fwd = [x.strip() for v in (h.headers.get_all("X-Forwarded-For") or []) for x in v.split(",") if x.strip()]
        try:
            behind_proxy = ipaddress.ip_address(ip).is_private or ipaddress.ip_address(ip).is_loopback
        except ValueError:
            behind_proxy = False
        if not (fwd and behind_proxy):
            return ip
        try:
            return str(ipaddress.ip_address(Classroom._bare(fwd[-1][:64])))
        except ValueError:
            return "unreadable-forwarded-address"        # one shared limit for anything malformed

    @staticmethod
    def _bare(addr):
        """An address without a port. Azure App Service writes "1.2.3.4:56789" (or "[::1]:56789"), and the port changes
        with every connection, so keeping it would give each guess a fresh limit."""
        m = re.match(r"^\[([0-9a-fA-F:.]+)\](?::\d+)?$", addr) or re.match(r"^(\d{1,3}(?:\.\d{1,3}){3}):\d+$", addr)
        return m.group(1) if m else addr

    def _recent(self, key, now):
        recent = [t for t in self.failures.get(key, []) if now - t < 300]
        if recent:
            self.failures[key] = recent
        else:
            self.failures.pop(key, None)
        return len(recent)

    def password_setting(self, what):
        """One of the admin's password settings, or the usual one. Numbers: how many wrong passwords ("guesses") and new profiles ("joins")
        one address may have in five minutes, and the shortest new password ("length"). True or False: what else a new password needs."""
        own = self.conf.get("password_settings")
        own = own.get(what) if isinstance(own, dict) else None
        if what in PASSWORD_NEEDS:
            return own is True
        usual, low, high = PASSWORD_NUMBERS[what]
        return own if isinstance(own, int) and not isinstance(own, bool) and low <= own <= high else usual

    def password_settings(self):
        return {**{k: {"now": self.password_setting(k), "usual": usual, "low": low, "high": high} for k, (usual, low, high) in PASSWORD_NUMBERS.items()},
                **{k: self.password_setting(k) for k in PASSWORD_NEEDS}}

    def password_rule(self):
        """What a new password needs, in words."""
        also = [say for k, (say, _) in PASSWORD_NEEDS.items() if self.password_setting(k)]
        return "at least %d characters" % self.password_setting("length") + (", with " + (", ".join(also[:-1]) + " and " if also[1:] else "") + also[-1] if also else "")

    def set_password_settings(self, body):
        """From the admin page. The numbers against guessing count at once. Length and complexity count for every new password; nobody
        has to change the one they have. For one account, GUESSES_PER_ACCOUNT stays."""
        new = {}
        for what, name in (("guesses", "Wrong passwords"), ("joins", "New accounts"), ("length", "Minimum password length")):
            usual, low, high = PASSWORD_NUMBERS[what]
            n = body.get(what, self.password_setting(what))
            if not isinstance(n, int) or isinstance(n, bool) or not low <= n <= high:
                raise Refused(400, "%s: please give a whole number from %d to %d." % (name, low, high))
            if n != usual:
                new[what] = n
        for what in PASSWORD_NEEDS:
            needed = body.get(what, self.password_setting(what))
            if not isinstance(needed, bool):
                raise Refused(400, "Password complexity: please say yes or no.")
            if needed:
                new[what] = True
        with self.lock:
            conf = {k: v for k, v in self.conf.items() if k != "password_settings"}
            if new:
                conf["password_settings"] = new
            self._write(self.conf_path, conf)
            self.conf = conf
        print("Password settings: for one address %d wrong passwords and %d new accounts in five minutes; a new password needs %s."
              % (self.password_setting("guesses"), self.password_setting("joins"), self.password_rule()), file=sys.stderr)
        return 200, {"ok": True, "settings": self.password_settings()}, []

    def _too_many(self, h, account=None):
        """Too many recent wrong guesses from this address, or (for a password) at this account from anywhere."""
        now = time.time()
        with self.slock:
            if len(self.failures) > 5000:                    # forget old entries now and then
                for k in list(self.failures):
                    self._recent(k, now)
            if self._recent("ip:" + self._client(h), now) >= self.password_setting("guesses"):
                return True
            return bool(account) and self._recent("user:" + account, now) >= GUESSES_PER_ACCOUNT

    def _failed(self, h, account=None):
        now = time.time()
        with self.slock:
            self.failures.setdefault("ip:" + self._client(h), []).append(now)
            if account:
                self.failures.setdefault("user:" + account, []).append(now)

    # ---------- the API ----------
    def handle_get(self, h, path, query):
        """GET requests this module answers; returns False for anything else."""
        self.after.clear()
        try:
            if path == "/api/store":
                return self._send(h, 200, self.view(self.me(h), h)) or True
            if path.startswith("/api/invite/") and not self.home:
                hit = self.invite_owner(urllib.parse.unquote(path[len("/api/invite/"):]))
                return self._send(h, 200 if hit else 404, {"first": hit[1].get("first", ""), "className": hit[3].get("name", "")} if hit else {"error": "not found"}) or True
            if path == "/api/school/logo":
                return self.send_logo(h) or True
            if path == "/api/admin/settings":
                self._need(h, "admin")
                return self._send(h, 200, self.public_settings()) or True
            m = re.match(r"^/auth/([a-z0-9_-]+)/(start|callback)$", path)
            if m:
                return self.sso_start(h, m.group(1), query) if m.group(2) == "start" else self.sso_callback(h, m.group(1), query)
        except Refused as e:
            self._send(h, e.code, {"error": str(e)})
            return True
        return False

    @staticmethod
    def _mine(store, me):
        """The signed-in person's record, with self.lock held: a moment ago, in another tab, the profile may have been deleted or renamed."""
        if me not in store["users"]:
            raise Refused(401, "Please sign in again.")
        return store["users"][me]

    def _need(self, h, role):
        me = self.me(h)
        if not me:
            raise Refused(401, "Please sign in again.")
        r = self.load()["users"][me]
        if role and r.get("role", "student") != role:
            raise Refused(403, "Your account cannot do that.")
        return me

    def handle_write(self, h, path, method, body):
        """Every change in the classroom copy comes through here. Returns (status, reply, extra headers)."""
        self.after.clear()
        try:
            return self._write_op(h, path, method, body)
        except Outdated as e:
            return e.code, {"error": str(e), "rev": data_rev(e.blob), "data": e.blob, "saves": e.saves}, []
        except Refused as e:
            return e.code, {"error": str(e)}, []

    def _write_op(self, h, path, method, body):
        if self.home and (path.startswith("/api/setup") or path in ("/api/admin/settings", "/api/admin/import")):
            raise Refused(403, "The home copy has no set-up or school settings.")
        if path == "/api/setup":
            return self.setup(h, body)
        if path == "/api/setup/check":
            return self.check_provider(h, body)
        if self.conf.get("setup_done") is not True:
            raise Refused(409, "OpenEtude has not been set up yet.")
        if self.home and (path in ("/api/login", "/api/join", "/api/recover", "/api/code", "/api/me/password", "/api/me/profile") or path.startswith("/api/admin/")) and self._alone(self.load()["users"]):
            raise Refused(403, "This OpenEtude is set up for one person, so there are no accounts.")
        if path == "/api/login":
            return self.login(h, body)
        if path == "/api/logout":
            return 200, {"ok": True}, [("Set-Cookie", self._end_session(h))]
        if path == "/api/join":
            return self.join(h, body)
        if self.home and path == "/api/recover":
            return self.recover(h, body)
        if self.home and path == "/api/code":
            return self.send_code(h, body)
        if self.home and path == "/api/open":
            return self.open_here(h, body)
        if self.home and path == "/api/me/name":
            return self.set_name(h, body)
        if self.home and path == "/api/me/delete":
            return self.delete_me(h, body)
        if self.home and path == "/api/me/profile":
            return self.update_me(h, body)
        if path.startswith("/api/data/"):
            me = self._need(h, None)
            user = urllib.parse.unquote(path[len("/api/data/"):])
            if user != me:
                raise Refused(403, "You can only save your own progress.")
            if method != "DELETE" and len(json.dumps(body)) > MAX_DATA:
                raise Refused(413, "That is more progress than one profile can save.")
            with self.lock:
                store = self.load()
                self._mine(store, me)
                before = store["data"].get(me)
                if method == "DELETE":
                    store["data"].pop(me, None)
                else:
                    # The browser says which version it started from; if there is a newer one (from another device),
                    # it gets that back to combine, and nothing is replaced. (Pages from before this say nothing.)
                    seen, now = h.headers.get("X-Music-Tutor-Rev"), store["data"].get(me)
                    if seen is not None and seen != data_rev(now):
                        raise Outdated(now, self.saves.get(me))
                    store["data"][me] = body
                student, joined, more = not self.home and not store["users"][me].get("role"), bool(h.headers.get("X-Music-Tutor-Joined")), 0
                if student:
                    try:
                        more = note_save(store["data"].about(me), before, store["data"].get(me), time.time(), joined)
                    except Exception as e:                    # whatever is wrong with the check, nobody may lose their progress by it
                        print("A student's save could not be compared with the one before it: %r" % e, file=sys.stderr)
                self.save(store)
                if student:                                   # practising at this moment: a little more practice, or another answer in a test
                    now, (was, test) = int(time.time()), [_dict(b).get("open") for b in (before, body if method != "DELETE" else None)]
                    self.arrived[me] = [now, now if not joined and more <= STEP and (more > 0 or (test and test != was)) else self.arrived.get(me, [0, 0])[1]]
                rev, save_id = data_rev(store["data"].get(me)), str(h.headers.get("X-Music-Tutor-Save") or "")[:40]
                self.saves[me] = (self.saves.get(me) or [])[-(KEEP_SAVES - 1):] + [(rev, save_id)]
            return 200, {"ok": True, "rev": rev}, []
        if path == "/api/me/password":
            me = self._need(h, None)
            if self._too_many(h, me):
                raise Refused(429, "Too many wrong passwords. Wait five minutes and try again.")
            with self.lock:
                store = self.load()
                r = self._mine(store, me)
                if not r.get("hash"):
                    raise Refused(400, "Choose a password on the computer that runs OpenEtude first." if self.home else "You sign in with your school account; its password is changed there.")
                if not hmac.compare_digest(hash_password(str(body.get("old", ""))[:1024], r["salt"]), r["hash"]):
                    self._failed(h, me)
                    raise Refused(403, "Your current password is not right.")
                salt_hash = self._password(body.get("new"))
                # Home copy with account emails: also the code sent to the profile's confirmed address.
                if self.home and self.mail and r.get("role") != "admin" and r.get("email") and r.get("everified"):
                    if not self._take_code("password:" + me, body.get("code"), email=r["email"]):
                        self._failed(h, me)
                        raise Refused(403, "That code is not right, or it has expired. Ask for a new one.")
                r["salt"], r["hash"] = salt_hash
                self.save(store)
                self._keep_session(me, r, self._cookie_token(h) or "")
                self._drop_codes(me)
            return 200, {"ok": True}, []
        if path.startswith("/api/teacher/"):
            return self.teacher_op(h, path[len("/api/teacher/"):], body)
        if path.startswith("/api/admin/"):
            return self.admin_op(h, path[len("/api/admin/"):], body)
        raise Refused(403, "OpenEtude does not accept that change.")

    # ---------- set-up ----------
    def setup(self, h, body):
        with self.lock:
            if self.conf.get("setup_done"):
                raise Refused(409, "OpenEtude is already set up.")
            if self._too_many(h):
                raise Refused(429, "Too many wrong set-up codes. Wait five minutes and try again.")
            if not hmac.compare_digest(str(body.get("code", "")).strip().upper(), self.conf.get("setup_code", "")):
                self._failed(h)
                raise Refused(403, "That set-up code is not right. It is shown in the window where OpenEtude is running (on Windows: Start menu, Show the set-up code).")
            store = self.load()
            a = body.get("admin") or {}
            admin = self._new_user(store["users"], a.get("first") or "Admin", a.get("username") or "admin", "admin", a.get("email") or None, password=a.get("password"))
            self._apply_settings(body.get("settings") or {})
            roster = None
            if (body.get("roster") or "").strip():
                roster = self._import(store, body["roster"])
            self.save(store)
            self.conf["setup_done"] = True
            self.conf.pop("setup_code", None)
            self._write(self.conf_path, self.conf)
        return 200, {"ok": True, "roster": roster}, [("Set-Cookie", self._start_session(h, admin, store["users"][admin]))]

    def _apply_settings(self, s):
        if "base_url" in s:
            base = str(s.get("base_url") or "").strip().rstrip("/")
            if base and not re.match(r"^https?://[^\s/]+(/[^\s]*)?$", base):
                raise Refused(400, "The web address must start with https:// (or http:// for this computer).")
            self.conf["base_url"] = base
        for k in ("passwords", "invites"):
            if k in s:
                self.conf[k] = bool(s[k])
        if "domains" in s:
            self.conf["domains"] = [d.strip().lower().lstrip("@") for d in (s["domains"] if isinstance(s["domains"], list) else str(s["domains"]).split(",")) if d.strip()]
        if "providers" in s:
            old = {p["id"]: p for p in self.conf.get("providers", [])}
            new = []
            for p in s["providers"] or []:
                kind = p.get("kind")
                if kind not in KINDS:
                    raise Refused(400, "Unknown sign-in kind %r." % kind)
                pid = kind if kind != "oidc" else re.sub(r"[^a-z0-9]", "", (p.get("name") or "sso").lower())[:20] or "sso"
                q = {"id": pid, "kind": kind, "name": (p.get("name") or KINDS[kind]).strip()[:40], "client_id": str(p.get("client_id") or "").strip()}
                secret = str(p.get("client_secret") or "").strip()
                q["client_secret"] = secret or old.get(pid, {}).get("client_secret", "")      # blank: keep the saved one
                if kind == "microsoft":
                    q["tenant"] = re.sub(r"[^A-Za-z0-9.-]", "", str(p.get("tenant") or "organizations")) or "organizations"
                if kind == "oidc":
                    q["issuer"] = str(p.get("issuer") or "").strip().rstrip("/")
                    if not re.match(r"^https://|^http://(127\.0\.0\.1|localhost)(:\d+)?(/|$)", q["issuer"]):
                        raise Refused(400, "The provider address must start with https://.")
                if not q["client_id"] or not q["client_secret"]:
                    raise Refused(400, "%s needs both a client ID and a client secret." % q["name"])
                new.append(q)
            self.conf["providers"] = new
        if "school" in s:
            self._apply_school(s["school"] or {})
        if not self.providers() and self.conf.get("passwords") is False:
            raise Refused(400, "Turn on at least one way to sign in: a single sign-on service, or passwords.")

    # ---------- the school's own name, logo, colour and options ----------
    LOGO_TYPES = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp"}     # no SVG: it can carry script

    def _apply_school(self, sc):
        cur = dict(self.conf.get("school") or {})
        text = lambda k, n: str(sc.get(k) or "").strip()[:n]
        if "name" in sc:
            cur["name"] = text("name", 80)
        if "color" in sc:
            c = text("color", 7)
            if c and not re.match(r"^#[0-9a-fA-F]{6}$", c):
                raise Refused(400, "The colour must look like #2a6f97.")
            cur["color"] = c.lower()
        if "welcome" in sc:
            cur["welcome"] = text("welcome", 300)
        if "support" in sc:                                  # the school's support desk, offered when someone cannot sign in
            e = text("support", 120).lower()
            if e and not EMAIL_RE.match(e):
                raise Refused(400, "The support address must be an email address, like help@your-school.org.")
            cur["support"] = e
        for old in ("contact", "courses", "goal"):           # earlier versions kept these here
            cur.pop(old, None)
        logo = sc.get("logo")
        if logo == "remove":
            self._remove_logo()
            cur.pop("logo", None)
        elif isinstance(logo, str) and logo.startswith("data:"):
            m = re.match(r"^data:(image/[a-z]+);base64,([A-Za-z0-9+/=\s]+)$", logo)
            if not m or m.group(1) not in self.LOGO_TYPES:
                raise Refused(400, "The logo must be a PNG, JPEG or WebP picture.")
            raw = base64.b64decode(m.group(2))
            if len(raw) > 600 * 1024:
                raise Refused(400, "The logo is too big; please use a picture under 600 KB.")
            sig = {".png": raw[:8] == b"\x89PNG\r\n\x1a\n", ".jpg": raw[:3] == b"\xff\xd8\xff", ".webp": raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"}
            ext = self.LOGO_TYPES[m.group(1)]
            if not sig[ext]:
                raise Refused(400, "That file is not the picture it claims to be.")
            self._remove_logo()
            with open(os.path.join(self.dir, "school-logo" + ext), "wb") as f:
                f.write(raw)
            cur["logo"] = "school-logo" + ext
            cur["logo_v"] = int(time.time())
        self.conf["school"] = cur

    def _remove_logo(self):
        for ext in self.LOGO_TYPES.values():
            try:
                os.remove(os.path.join(self.dir, "school-logo" + ext))
            except OSError:
                pass

    def school(self):
        sc = self.conf.get("school") or {}
        out = {k: sc[k] for k in ("name", "color", "welcome", "support") if sc.get(k) not in (None, "")}
        if sc.get("logo") and os.path.exists(os.path.join(self.dir, sc["logo"])):
            out["logo"] = "/api/school/logo?v=%s" % sc.get("logo_v", 0)
        return out

    def send_logo(self, h):
        sc = self.conf.get("school") or {}
        path = os.path.join(self.dir, sc.get("logo") or "none")
        if not sc.get("logo") or not os.path.exists(path):
            return self._send(h, 404, {"error": "no logo"})
        with open(path, "rb") as f:
            raw = f.read()
        kind = {v: k for k, v in self.LOGO_TYPES.items()}[os.path.splitext(path)[1]]
        h.send_response(200)
        h.send_header("Content-Type", kind)
        h.send_header("Content-Length", str(len(raw)))
        h.end_headers()                                 # (adds nosniff, like every reply: see server.py)
        h.wfile.write(raw)

    def check_provider(self, h, body):
        """During set-up: can the server reach this sign-in service? (Uses the set-up code; nothing is saved.)"""
        if self.conf.get("setup_done"):
            self._need(h, "admin")
        elif self._too_many(h):
            raise Refused(429, "Too many wrong set-up codes. Wait five minutes and try again.")
        elif not hmac.compare_digest(str(body.get("code", "")).strip().upper(), self.conf.get("setup_code", "")):
            self._failed(h)
            raise Refused(403, "That set-up code is not right.")
        p = body.get("provider") or {}
        kind = p.get("kind")
        if kind not in KINDS:
            raise Refused(400, "Choose a sign-in service first.")
        q = {"kind": kind, "tenant": re.sub(r"[^A-Za-z0-9.-]", "", str(p.get("tenant") or "organizations")) or "organizations", "issuer": str(p.get("issuer") or "").strip().rstrip("/")}
        if kind == "oidc" and not re.match(r"^https://|^http://(127\.0\.0\.1|localhost)(:\d+)?(/|$)", q["issuer"]):
            raise Refused(400, "The provider address must start with https://.")
        self.discovery.pop(self._issuer(q), None)
        c = self._config(q)
        return 200, {"ok": True, "issuer": c.get("issuer"), "authorization_endpoint": c.get("authorization_endpoint")}, []

    def public_settings(self):
        return {"base_url": self.conf.get("base_url", ""), "passwords": self.conf.get("passwords", True), "invites": self.conf.get("invites", True), "school": self.school(),
                "domains": self.conf.get("domains", []), "password_settings": self.password_settings(),
                "providers": [{k: v for k, v in p.items() if k != "client_secret"} | {"has_secret": bool(p.get("client_secret"))} for p in self.conf.get("providers", [])]}

    # ---------- signing in ----------
    def login(self, h, body):
        name = str(body.get("username", "")).strip().lower()[:120]
        if self._too_many(h, name):
            raise Refused(429, "Too many wrong passwords. Wait five minutes and try again.")
        users = self.load()["users"]
        user = name if name in users else next((u for u, r in users.items() if (r.get("email") or "") == name), None)
        r = users.get(user) if user else None
        real = bool(r and r.get("hash"))
        given = hash_password(str(body.get("password", ""))[:1024], r["salt"] if real else DUMMY_SALT)   # the same work either way
        ok = hmac.compare_digest(given, r["hash"] if real else DUMMY_HASH) and real
        if not ok:
            self._failed(h, name)
            raise Refused(403, "That username and password don't match.")
        if r.get("role") != "admin" and not self.conf.get("passwords", True):
            raise Refused(403, "Sign in with your school account (the buttons above).")
        with self.lock:                                       # not if the password was reset meanwhile (resets end sessions under it)
            if (self.load()["users"].get(user) or {}).get("hash") != r["hash"]:
                raise Refused(403, "That username and password don't match.")
            cookie = self._start_session(h, user, r)
        return 200, {"ok": True}, [("Set-Cookie", cookie)]

    def join(self, h, body):
        """A student creates a password profile with a teacher's invite (schools that allow passwords and invites).
        At home anyone may create a profile, and there are no invites. The one admin account (body.admin) can only be
        created on the computer running OpenEtude, and only if there is none."""
        now = time.time()
        with self.slock:                                      # a few new profiles at a time from one address
            key = "join:" + self._client(h)
            if self._recent(key, now) >= self.password_setting("joins"):
                raise Refused(429, "Too many new profiles from here. Wait five minutes and try again.")
            self.failures.setdefault(key, []).append(now)
        if self.home:
            if body.get("invite"):                            # from a page that was opened before there were no invites any more
                raise Refused(404, "Invite links are not used any more. Reload the page to create your profile.")
            role = "admin" if body.get("admin") else "student"
            if role != "admin" and not self.may_join(h):
                raise Refused(403, "New profiles are made at home, on the computer that runs OpenEtude.")
            with self.lock:
                store = self.load()
                alone = self._alone(store["users"])
                if alone:                                     # (it was opened for one person a moment ago, in another tab)
                    raise Refused(403, "This OpenEtude is set up for one person, so there are no accounts.")
                if role == "admin" and (not self.on_this_computer(h) or any(x.get("role") == "admin" for x in store["users"].values())):
                    raise Refused(403, "The admin account can only be created on the computer running OpenEtude, once.")
                email = str(body.get("email") or "").strip().lower()[:254] if role != "admin" else ""
                if self.mail and role != "admin" and not email:
                    raise Refused(400, "Please give your email address.")
                if self.mail and role != "admin" and self._too_many(h):
                    raise Refused(429, "Too many wrong codes. Wait five minutes and try again.")
                if self.mail and role != "admin" and self._email_taken(store["users"], email):     # no code was sent: same reply
                    self._failed(h)
                    raise Refused(403, "That code is not right, or it has expired. Ask for a new one.")
                # What was practised here while it was for one person goes into the account of whoever says that it is theirs, on this computer.
                old = self._earlier(store["users"]) if body.get("earlier") is True and role != "admin" and self.on_this_computer(h) else None
                if old:
                    store["users"].pop(old)
                user = self._new_user(store["users"], body.get("first"), body.get("username"), role, email=email or None, password=body.get("password"))
                if self.mail and role != "admin":             # the address must be confirmed with the code sent to it
                    if not self._take_code("join:" + email, body.get("code"), email=email):
                        self._failed(h)
                        raise Refused(403, "That code is not right, or it has expired. Ask for a new one.")
                    store["users"][user]["everified"] = True
                if old:                                       # formerly: practice that a browser could not send yet still waits there under the old name (db.js, unCarry)
                    store["users"][user]["formerly"] = [old]
                    if old in store["data"]:
                        store["data"][user] = store["data"].pop(old)
                self.save(store)
                if old:
                    self.saves[user] = self.saves.pop(old, [])
                if alone is None:                             # nobody had been asked: whoever makes an account has chosen several people
                    self._choose("several")
            return 200, {"ok": True}, [("Set-Cookie", self._start_session(h, user, store["users"][user]))]
        if not self.conf.get("passwords", True):
            raise Refused(403, "Join with your school account: use the sign-in button on the invite page.")
        with self.lock:
            hit = self.invite_owner(body.get("invite"))
            if not hit:
                raise Refused(404, "That invite link is not valid any more. Ask your teacher for a new one.")
            store = self.load()
            user = self._new_user(store["users"], body.get("first"), body.get("username"), teacher=hit[0], password=body.get("password"), cls=hit[2])
            self.save(store)
        return 200, {"ok": True}, [("Set-Cookie", self._start_session(h, user, store["users"][user]))]

    # ---------- the home copy: emailed codes ----------
    # When account emails are set up (mail_settings), every home profile but the admin has a confirmed email address,
    # and a 9-digit code sent to it is the proof for: creating the profile (the address is real and theirs), a
    # forgotten password from another device, changing the password, and changing the address (sent to the new one).
    # Codes are kept in memory only, as an HMAC, for 15 minutes and 5 wrong tries, and are used once. One for a new password
    # belongs to the password it replaces: once that has changed, the code is worth nothing. Replies never say
    # whether an address or username has a profile. On the computer running OpenEtude a forgotten password needs no
    # code, as before. Without account emails, profiles work as before without them (no reset from other devices).
    def _mac(self, code):
        return hmac.new(self.code_key, code.encode("ascii"), hashlib.sha256).hexdigest()

    def _new_code(self, key, minutes=CODE_MINUTES, **bound):
        code = "".join(secrets.choice("0123456789") for _ in range(CODE_DIGITS))
        now = time.time()
        with self.slock:
            self.codes = {k: v for k, v in self.codes.items() if v["exp"] > now}
            self.codes[key] = {"mac": self._mac(code), "exp": now + minutes * 60, "tries": 0, "bound": bound}
        return "%s %s %s" % (code[:3], code[3:6], code[6:])

    def _drop_codes(self, user):
        """Forget every code waiting for this profile (its email, password or the profile itself changed)."""
        with self.slock:
            for k in ("recover:", "password:", "email:", "emailold:"):
                self.codes.pop(k + user, None)

    def _take_code(self, key, given, **bound):
        """True (and the code is used up) if `given` is the code waiting under `key`, for the same `bound` details."""
        return self._take_codes((key, given, bound))

    def _take_codes(self, *wanted):
        """True if every (key, given, bound) is right; only then are they all used up. A wrong one counts a try."""
        now, right = time.time(), True
        with self.slock:
            for key, given, bound in wanted:
                given = re.sub(r"[\s-]", "", str(given or ""))[:40]
                c = self.codes.get(key)
                if not c or c["exp"] < now:
                    self.codes.pop(key, None)
                    right = False
                elif not (given.isdigit() and len(given) == CODE_DIGITS and hmac.compare_digest(c["mac"], self._mac(given)) and c["bound"] == bound):
                    right = False
                    c["tries"] += 1
                    if c["tries"] >= CODE_TRIES:
                        self.codes.pop(key, None)
            if right:
                for key, _, _ in wanted:
                    self.after.used_codes[key] = self.codes.pop(key)
        return right

    def _may_send(self, h, *targets, visitor=True):
        """Count an account email for these targets (profiles or addresses), the visitor's address and in all; refuse
        when a limit is reached. Counted whether or not anything is sent, so the limits reveal nothing."""
        now = time.time()
        keys = [("t:" + t, SENDS_PER_TARGET, 900) for t in targets]
        if visitor:
            keys += [("ip:" + self._client(h), SENDS_PER_ADDRESS, 900), ("all", SENDS_PER_HOUR, 3600)]
        with self.slock:
            if len(self.sends) > 5000:
                self.sends = {k: [t for t in v if now - t < 3600] for k, v in self.sends.items()}
                self.sends = {k: v for k, v in self.sends.items() if v}
            if any(len([t for t in self.sends.get(k, []) if now - t < w]) >= n for k, n, w in keys):
                return False
            for k, _, _ in keys:
                self.sends.setdefault(k, []).append(now)
        return True

    def _mail(self, to, subject, text, wait=False):
        """Send an account email in the background (so how long a reply takes says nothing about who has a profile).
        wait: now, and say whether it was sent (for the admin, who may know)."""
        conf = self.mail
        if not MAIL_RE.match(to or ""):                       # never more than one plain address
            return False
        msg = email.message.EmailMessage()
        msg["From"] = "OpenEtude <%s>" % conf["from"]
        msg["To"] = to
        msg["Subject"] = "%s %s" % (SUBJECT_TAG, subject)
        msg["Date"] = email.utils.formatdate()
        msg["Message-ID"] = email.utils.make_msgid(domain=conf["from"].split("@")[-1])
        msg["Auto-Submitted"] = "auto-generated"
        msg.set_content(text + "\n\nThis email was sent by OpenEtude. Replies to it are not read.\n")

        def go():
            try:
                if conf.get("outbox"):
                    os.makedirs(conf["outbox"], exist_ok=True)
                    path = os.path.join(conf["outbox"], "%d-%s.json" % (time.time() * 1000, secrets.token_hex(4)))
                    with open(path + ".tmp", "w", encoding="utf-8") as f:
                        json.dump({"to": to, "subject": msg["Subject"], "text": msg.get_content()}, f)
                    os.replace(path + ".tmp", path)
                elif conf["port"] == 465:
                    with smtplib.SMTP_SSL(conf["host"], conf["port"], context=ssl.create_default_context(), timeout=30) as s:
                        s.login(conf["from"], conf["password"])
                        s.send_message(msg, to_addrs=[to])
                else:
                    with smtplib.SMTP(conf["host"], conf["port"], timeout=30) as s:
                        s.starttls(context=ssl.create_default_context())
                        s.login(conf["from"], conf["password"])
                        s.send_message(msg, to_addrs=[to])
                return True
            except Exception as e:                        # never the address or the message: only what went wrong
                print("An account email could not be sent (%s)." % type(e).__name__, file=sys.stderr, flush=True)
                return False
        if wait:
            return go()
        threading.Thread(target=go, daemon=True).start()
        return True

    def _can_mail(self, r):
        """Whether this home profile can be sent an email: it has an address, confirmed with a code."""
        return bool(self.mail and r.get("role") != "admin" and r.get("hash") and r.get("email") and r.get("everified"))

    def send_reset(self, h, body):
        """The admin asks somebody to choose a new password: they get an email with a code and the way to the page for it. The admin
        never knows the password, and the old one works until there is a new one."""
        me = self._need(h, "admin")
        u = str(body.get("username") or "").strip().lower()[:254]
        r = self.load()["users"].get(u)
        if not r or u == me:
            raise Refused(404, "That profile no longer exists.")
        if not self._can_mail(r):
            raise Refused(409, "@%s has no confirmed email address, so there is nowhere to send it." % u)
        if not self._may_send(h, "recover:" + u):
            raise Refused(429, "Too many emails for this profile or from here. Wait 15 minutes and try again.")
        # The link: this site's own name (server.py has refused any other), and no port but the usual one or this server's own. Otherwise,
        # and on this computer itself, where the name leads nowhere from elsewhere, the email says how to get there.
        host, _, port = (h.headers.get("Host") or "").lower().partition(":")
        far = re.fullmatch(r"[a-z0-9.-]+", host) and host not in ("localhost", "127.0.0.1") and port in ("", str(h.server.server_address[1]))
        there = "%s://%s/#/reset/%s" % ("https" if self._secure(h) else "http", host + (":" + port if port else ""), u) if far else ""
        code = self._new_code("recover:" + u, minutes=RESET_HOURS * 60, email=r["email"], pw=pw_tag(r))
        if not self._mail(r["email"], "Choose a new password", "The person who looks after your OpenEtude asks you to choose a new password for "
                          "your profile @%s.\n\n%s\n\nThe code works once, for %d hours. Your old password works until you have chosen a new one.\n\n"
                          "If you didn't expect this email, ask the person who looks after your OpenEtude before you do anything. Nobody else "
                          "needs this code, so don't give it to anyone." % (u, ("Open this page:\n\n    %s\n\nand enter this code there:\n\n    %s" % (there, code)) if there else
                          ("Open OpenEtude the way you usually do. On the sign-in page choose \"Forgot password?\", then \"I already have a code\", and "
                           "enter your username and this code:\n\n    %s" % code), RESET_HOURS), wait=True):
            with self.slock:                                  # that code, not one they may have asked for themselves meanwhile
                if self.codes.get("recover:" + u, {}).get("mac") == self._mac(code.replace(" ", "")):
                    self.codes.pop("recover:" + u)
            raise Refused(503, "The email could not be sent just now. Try again in a moment.")
        return 200, {"ok": True}, []

    def _who(self, users, who):
        """The home profile (not the admin) named by a username or a confirmed email address, or None."""
        who = str(who or "").strip().lower()[:254]
        u = who if who in users else next((x for x, r in users.items() if who and (r.get("email") or "") == who), None)
        r = users.get(u) if u else None
        return u if r and r.get("hash") and r.get("role") != "admin" else None

    def _check_password(self, h, me, r, given):
        if not r.get("hash") or not hmac.compare_digest(hash_password(str(given or "")[:1024], r["salt"]), r["hash"]):
            self._failed(h, me)
            raise Refused(403, "That password is not right.")

    def send_code(self, h, body):
        """Email a code. purpose: join (to a new profile's address), recover (a forgotten password: username or email),
        password (the signed-in profile's own address) or email (a new address for the signed-in profile)."""
        if not self.mail:
            raise Refused(409, "This copy of OpenEtude has no account emails set up.")
        purpose = body.get("purpose")
        if purpose == "join":
            addr = str(body.get("email") or "").strip().lower()[:254]
            if not MAIL_RE.match(addr):
                raise Refused(400, "%s is not an email address." % addr if addr else "Please give your email address.")
            if not self._may_send(h, "e:" + addr):
                raise Refused(429, "Too many codes asked for. Wait 15 minutes and try again.")
            users = self.load()["users"]
            if self._email_taken(users, addr):
                self._mail(addr, "You already have a profile", "Someone asked to create a new OpenEtude profile with this "
                           "email address, but it already has one. If you've forgotten its password, use \"Forgot password?\" "
                           "on the sign-in page.\n\nIf this wasn't you, you can ignore this email.")
            else:
                self._mail(addr, "Your code to create a profile", "Your code to create your OpenEtude profile:\n\n    %s\n\n"
                           "It works once, for %d minutes. If you didn't ask for it, you can ignore this email." % (self._new_code("join:" + addr, email=addr), CODE_MINUTES))
            return 200, {"ok": True}, []
        if purpose == "recover":
            who = str(body.get("who") or "").strip().lower()[:254]
            if not who:
                raise Refused(400, "Please give your username or email address.")
            if not self._may_send(h, "w:" + who):
                raise Refused(429, "Too many codes asked for. Wait 15 minutes and try again.")
            users = self.load()["users"]
            u = self._who(users, who)
            r = users.get(u) if u else None
            if r and r.get("email") and r.get("everified") and self._may_send(h, "recover:" + u, visitor=False):
                self._mail(r["email"], "Your code to reset your password", "Your code to choose a new password for the "
                           "OpenEtude profile @%s:\n\n    %s\n\nIt works once, for %d minutes. If you didn't ask for it, "
                           "you can ignore this email: your password has not changed." % (u, self._new_code("recover:" + u, email=r["email"], pw=pw_tag(r)), CODE_MINUTES))
            return 200, {"ok": True}, []
        me = self._need(h, None)
        users = self.load()["users"]
        r = users[me]
        if r.get("role") == "admin" or not r.get("hash"):
            raise Refused(403, "Your account cannot do that.")
        if purpose == "password":
            if not (r.get("email") and r.get("everified")):
                raise Refused(409, "Confirm your email address first.")
            if not self._may_send(h, "password:" + me):
                raise Refused(429, "Too many codes asked for. Wait 15 minutes and try again.")
            self._mail(r["email"], "Your code to change your password", "Your code to change the password of your OpenEtude "
                       "profile @%s:\n\n    %s\n\nIt works once, for %d minutes. If you didn't ask for it, someone may "
                       "know your password: change it." % (me, self._new_code("password:" + me, email=r["email"]), CODE_MINUTES))
            return 200, {"ok": True, "to": r["email"]}, []
        if purpose == "email":
            if self._too_many(h, me):
                raise Refused(429, "Too many wrong passwords. Wait five minutes and try again.")
            addr = str(body.get("email") or "").strip().lower()[:254]
            if not MAIL_RE.match(addr):
                raise Refused(400, "%s is not an email address." % addr if addr else "Please give your email address.")
            self._check_password(h, me, r, body.get("password"))
            if addr == r.get("email") and r.get("everified"):
                raise Refused(400, "That is already your email address.")
            if not self._may_send(h, "email:" + me, "e:" + addr):
                raise Refused(429, "Too many codes asked for. Wait 15 minutes and try again.")
            old = r.get("email") if r.get("everified") and r.get("email") != addr else None
            if self._email_taken(users, addr, me):                # no code: the change then fails like a wrong code
                self._mail(addr, "This address already has a profile", "Someone asked to use this email address for "
                           "another OpenEtude profile, but it already has one, so nothing was changed.\n\nIf this wasn't "
                           "you, you can ignore this email.")
                with self.slock:
                    self.codes.pop("email:" + me, None)
            else:
                self._mail(addr, "Your code to confirm your email address", "Your code to use this email address for the "
                           "OpenEtude profile @%s:\n\n    %s\n\nIt works once, for %d minutes. If you didn't ask for it, you "
                           "can ignore this email." % (me, self._new_code("email:" + me, email=addr), CODE_MINUTES))
            if old:                                               # the confirmed address must agree to the change too
                self._mail(old, "Your code to change your email address", "Your code to move the OpenEtude profile @%s "
                           "to a different email address:\n\n    %s\n\nIt works once, for %d minutes. If you didn't ask for "
                           "it, someone may know your password: change it." % (me, self._new_code("emailold:" + me, old=old, new=addr), CODE_MINUTES))
            return 200, {"ok": True, "both": bool(old)}, []
        raise Refused(400, "Unknown kind of code.")

    def recover(self, h, body):
        """Forgotten password: a new one with the code emailed to the profile (no code needed on this computer)."""
        who = str(body.get("who") or body.get("username") or "").strip().lower()[:254]
        if self._too_many(h, who):
            raise Refused(429, "Too many wrong attempts. Wait five minutes and try again.")
        local = self.on_this_computer(h)
        with self.lock:
            store = self.load()
            name = self._who(store["users"], who)
            if local:
                if not name:
                    self._failed(h, who)
                    raise Refused(403, "There is no profile with that username.")
            elif not self.mail:
                raise Refused(403, "A forgotten password can be reset on the computer that runs OpenEtude, or by the admin.")
            else:
                self._password(body.get("password"))                  # a bad new password must not use up the code
                r = store["users"].get(name) if name else None
                if not (r and r.get("everified") and self._take_code("recover:" + name, body.get("code"), email=r.get("email"), pw=pw_tag(r))):
                    self._failed(h, who)
                    raise Refused(403, "That code is not right, or it has expired. Ask for a new one.")
            r = store["users"][name]
            r["salt"], r["hash"] = self._password(body.get("password"))
            self.save(store)
            self._end_sessions_of(name)                       # signed out everywhere, in case someone else knew the old password
            self._drop_codes(name)
            cookie = self._start_session(h, name, r)
        return 200, {"ok": True}, [("Set-Cookie", cookie)]

    # ---------- the home copy: deleting your own profile, joining a class later ----------
    def delete_me(self, h, body):
        """Delete the signed-in profile and all of its progress; the password must be given again."""
        me = self._need(h, None)
        with self.lock:
            store = self.load()
            r = self._mine(store, me)
            if r.get("role") == "admin":
                raise Refused(403, "The admin account can't be deleted here.")
            alone = self._only(store["users"]) == me
            if alone and not self.on_this_computer(h):        # (whoever got hold of the link can't clear everything with two clicks)
                raise Refused(403, "You can start again on the computer OpenEtude is installed on.")
            if not alone:
                if self._too_many(h, me):
                    raise Refused(429, "Too many wrong passwords. Wait five minutes and try again.")
                self._check_password(h, me, r, body.get("password"))
            self._remove(store, me)
            if alone:                                         # one person starts afresh: here at once, on other devices with the private link
                store["users"][self.ONLY] = {"first": "", "created": time.strftime("%Y-%m-%d"), "open": True}
            self.save(store)
            self._end_sessions_of(me)
        if alone:
            return self._opened(h, self.ONLY, store["users"][self.ONLY])
        return 200, {"ok": True}, [("Set-Cookie", "%s=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" % COOKIE)]

    def update_me(self, h, body):
        """Change the signed-in profile's own first name and email address (home copy); the password must be given again,
        because the email is used to sign in. With account emails the address is required, and a new (or not yet
        confirmed) one needs the code sent to it; the old address is told of the change."""
        me = self._need(h, None)
        if self._too_many(h, me):
            raise Refused(429, "Too many wrong passwords. Wait five minutes and try again.")
        first = str(body.get("first", "")).strip()
        email = str(body.get("email") or "").strip().lower()[:254]
        if not first or len(first) > 40:
            raise Refused(400, "Please give a first name (up to 40 characters).")
        if email and not EMAIL_RE.match(email):
            raise Refused(400, "%s is not an email address." % email)
        if self.mail and not email:
            raise Refused(400, "Please give your email address: it is how you reset a forgotten password.")
        with self.lock:
            store = self.load()
            r = self._mine(store, me)
            if r.get("role") == "admin":
                raise Refused(403, "The admin account is changed from the admin page.")
            self._check_password(h, me, r, body.get("password"))
            old = r.get("email") if r.get("everified") else None
            new = self.mail and not (email == r.get("email") and r.get("everified"))
            if email and self._email_taken(store["users"], email, me):
                if new:                                       # as for a wrong code: whose address it is stays private
                    self._failed(h, me)
                    raise Refused(403, "That code is not right, or it has expired. Ask for a new one.")
                raise Refused(409, "Another profile already uses %s." % email)
            both = new and old and old != email               # a confirmed address must agree to its replacement
            if new and not self._take_codes(("email:" + me, body.get("code"), {"email": email}),
                                            *([("emailold:" + me, body.get("oldcode"), {"old": old, "new": email})] if both else [])):
                self._failed(h, me)
                raise Refused(403, "A code is not right, or it has expired. Check both codes, or ask for new ones." if both
                              else "That code is not right, or it has expired. Ask for a new one.")
            r["first"] = first
            if email != r.get("email"):
                r.pop("everified", None)
            if email:
                r["email"] = email
            else:
                r.pop("email", None)
            if new:
                r["everified"] = True
            self.save(store)
            if new:
                self._drop_codes(me)
        if new and old and old != email:
            self._mail(old, "Your email address was changed", "The email address of the OpenEtude profile @%s was just "
                       "changed from this one to another address. Codes to reset its password now go there.\n\nIf you "
                       "didn't do this, tell the person who looks after your OpenEtude site." % me)
        return 200, {"ok": True}, []

    # ---------- a teacher ----------
    def live(self, me, cls, since, lost):
        """What an open class page asks for every few seconds, in a school: how many seconds ago each student who is practising last sent
        something, the progress that has arrived since the time `since` (by this computer's clock; the reply says what it is now), and
        who is in the class. cls None: all of this teacher's classes. Nothing is changed by it, so it waits for nobody's save.
        "again": everything has to be fetched again, because what was saved before this server was started isn't known here.
        lost: students whose progress the page couldn't be given so far."""
        store, now = self.load(), int(time.time())
        reply = {"now": now, "all": [], "ago": {}, "students": {}, "again": type(since) is int and since <= self.started}
        lost = [u for u in lost if isinstance(u, str)][:200] if isinstance(lost, list) else []
        store["data"].patience = 0                            # a file that can't be read just now is asked for again soon
        for u, x in sorted(store["users"].items()):
            if x.get("teacher") != me or x.get("role") or (cls is not None and x.get("cls") != cls):
                continue
            reply["all"].append(u)
            saved, practised = self.arrived.get(u, (0, 0))
            if practised:
                reply["ago"][u] = max(0, now - practised)
            new = type(since) is int and saved >= since
            if new or u in lost:
                try:
                    reply["students"][u] = {"data": for_teacher(store["data"].get(u)), "notes": store["data"].about(u).get("notes") or []}
                except StorageTrouble:
                    if new:
                        reply["now"] = since
        return reply

    def teacher_op(self, h, op, body):
        if self.home:
            raise Refused(404, "Unknown request.")
        me = self._need(h, "teacher")
        if op == "live":
            return 200, self.live(me, body.get("cls"), body.get("since"), body.get("lost")), []
        with self.lock:
            store = self.load()
            users = store["users"]

            classes = users[me].setdefault("classes", {})
            reply = {"ok": True}

            def student(u):
                u = str(u or "").lower()
                if users.get(u, {}).get("teacher") != me or users[u].get("role"):
                    raise Refused(403, "That profile is not one of your students.")
                return u

            def klass():
                cid = str(body.get("cls") or "")
                if cid not in classes:
                    raise Refused(404, "That class no longer exists.")
                return classes[cid]
            if op == "class-create":
                g = school_grade(body.get("grade"))          # checked first, so that a refused request leaves no class behind
                reply["cls"] = new_class(users, me, body.get("name"))
                if g is not None:
                    classes[reply["cls"]]["grade"] = g
            elif op == "class-rename":
                c, name = klass(), str(body.get("name") or "").strip()[:60]
                if not name:
                    raise Refused(400, "Give the class a name.")
                if any(x is not c and x.get("name", "").lower() == name.lower() for x in classes.values()):
                    raise Refused(409, "You already have a class called %s." % name)
                c["name"] = name
            elif op == "class-delete":
                klass()
                if any(r.get("teacher") == me and r.get("cls") == body.get("cls") for r in users.values()):
                    raise Refused(409, "Move or delete this class's students first.")
                classes.pop(body.get("cls"))
            elif op == "move":
                u = student(body.get("student"))
                klass()
                users[u]["cls"] = body.get("cls")
            elif op == "courses":
                u = student(body.get("student"))
                self._set_lessons(users[u], self._courses(body.get("allowed")), self._picks(body.get("picks")))
            elif op == "class-default":
                c = klass()
                self._set_lessons(c, self._courses(body.get("allowed")), self._picks(body.get("picks")), "classDefault", "classPicks")
            elif op == "class-goal":                         # the weekly practice goal every student in the class works to
                c, g = klass(), body.get("goal")
                if g is None:
                    c.pop("classGoal", None)
                else:
                    try:
                        g = {"min": int(g.get("min")), "days": int(g.get("days"))}
                    except (TypeError, ValueError, AttributeError):
                        raise Refused(400, "The weekly goal needs minutes and days as numbers.")
                    if not (10 <= g["min"] <= 2000 and 1 <= g["days"] <= 7):
                        raise Refused(400, "The weekly goal is 10 to 2000 minutes on 1 to 7 days.")
                    c["classGoal"] = g
            elif op == "class-grade":                        # only its teacher sees it: lessons for that grade come first when choosing
                c, g = klass(), school_grade(body.get("grade"))
                if g is None:
                    c.pop("grade", None)
                else:
                    c["grade"] = g
            elif op == "video":                              # this lesson's video for one class, or for all of them
                lesson = str(body.get("lesson") or "")
                if not LESSON_RE.match(lesson):
                    raise Refused(400, "Unknown lesson.")
                targets = list(classes.values()) if body.get("cls") == "all" else [klass()]
                if not targets:
                    raise Refused(400, "Create a class first.")
                if body.get("url") in (None, ""):
                    for c in targets:
                        (c.get("videos") or {}).pop(lesson, None)
                        if c.get("videos") == {}:
                            c.pop("videos")
                else:
                    vid = video_id(body.get("url"))
                    if not vid:
                        raise Refused(400, "That doesn't look like a YouTube video address. Copy it from the video's Share button.")
                    info = video_info(vid)
                    for c in targets:
                        c.setdefault("videos", {})[lesson] = dict(info)
                    reply["video"] = info
            elif op == "music-save":                         # a piece the whole class can read and practise
                c, p = klass(), body.get("piece")
                if not isinstance(p, dict):
                    raise Refused(400, "There is no piece to share.")
                pid, title, notes = str(p.get("id") or ""), str(p.get("title") or "").strip(), str(p.get("notes") or "").strip()
                try:
                    bpm = int(p.get("bpm"))
                except (TypeError, ValueError):
                    bpm = 0
                if not re.match(r"^[a-z0-9]{1,16}$", pid):
                    raise Refused(400, "That piece has no valid id.")
                if not title or len(title) > 80:
                    raise Refused(400, "Give the piece a title of up to 80 letters.")
                if not 30 <= bpm <= 240 or p.get("time") not in MUSIC_TIMES:
                    raise Refused(400, "The tempo is 30 to 240 and the time signature one of the usual ones.")
                words = notes.split()
                if not words or len(notes) > 4000 or not all(NOTE_RE.match(w) for w in words):
                    raise Refused(400, "The notes are not written in the way OpenEtude reads them, such as E4 D4 C4/h | r/q.")
                music = [m for m in c.get("music", []) if m.get("id") != pid]
                if len(music) >= MAX_MUSIC:
                    raise Refused(409, "A class can have %d shared pieces; remove one first." % MAX_MUSIC)
                music.append({"id": pid, "title": title, "bpm": bpm, "time": p["time"], "notes": " ".join(words)})
                c["music"] = music
            elif op == "music-delete":
                c = klass()
                c["music"] = [m for m in c.get("music", []) if m.get("id") != str(body.get("id") or "")]
                if not c["music"]:
                    c.pop("music")
            elif op == "invite":
                klass()["invite"] = invite_code(users)
            elif op == "password":
                u = student(body.get("student"))
                if self.providers():                         # single sign-on replaces every reset but the admin's own
                    raise Refused(403, "Single sign-on is set up, so passwords are managed by your school's sign-in service, not here.")
                if not users[u].get("hash"):
                    raise Refused(400, "This student signs in with their school account.")
                users[u]["salt"], users[u]["hash"] = self._password(body.get("password"))
                self.after.signed_out.append(u)
            elif op == "notes-clear":                        # the teacher has seen what was noted about this student's saves
                store["data"].about(student(body.get("student"))).pop("notes", None)
            elif op == "delete":
                self._remove(store, student(body.get("student")))
            else:
                raise Refused(404, "Unknown request.")
            self.save(store)
        return 200, reply, []

    # ---------- the admin ----------
    def admin_op(self, h, op, body):
        me = self._need(h, "admin")
        if op == "password-settings":
            return self.set_password_settings(body)
        if self.home:                                         # apart from that, the home admin sends password resets and deletes profiles, no more
            if op == "reset":
                return self.send_reset(h, body)
            if op not in ("password", "delete"):
                raise Refused(404, "Unknown request.")
        if op == "settings":
            with self.lock:
                self._apply_settings(body)
                self._write(self.conf_path, self.conf)
            return 200, self.public_settings(), []
        with self.lock:
            store = self.load()
            users = store["users"]
            reply = {"ok": True}

            def other(u):
                u = str(u or "").lower()
                if u not in users:
                    raise Refused(404, "That profile no longer exists.")
                if u == me and op != "password":
                    raise Refused(403, "The admin account cannot change or delete itself here.")
                return u
            if op == "create":
                role = body.get("role") if body.get("role") == "teacher" else "student"
                email = (body.get("email") or "").strip().lower() or None
                uname = body.get("username") or (self._username_from(users, email) if email else "")
                reply["username"] = self._new_user(users, body.get("first"), uname, role, email, body.get("teacher") or None, body.get("password") or None, cls=body.get("cls") or None)
            elif op == "update":
                u = other(body.get("username"))
                r = users[u]
                if "first" in body:
                    first = str(body["first"] or "").strip()
                    if not first or len(first) > 40:
                        raise Refused(400, "Please give a first name (up to 40 characters).")
                    r["first"] = first
                if "email" in body:
                    email = str(body["email"] or "").strip().lower()
                    if email and (not EMAIL_RE.match(email) or self._email_taken(users, email, u)):
                        raise Refused(400, "%s is not an email address, or another profile uses it." % email)
                    if not email and not r.get("hash"):
                        raise Refused(400, "This profile has no password, so it needs its email address to sign in.")
                    if email != r.get("email"):
                        r.pop("everified", None)          # a new address set by the admin is confirmed at its next sign-in
                    if email:
                        r["email"] = email
                    else:
                        r.pop("email", None)
                if "role" in body and r.get("role") != "admin":
                    if body["role"] == "teacher" and r.get("role") != "teacher":
                        r["role"] = "teacher"
                        r.setdefault("classes", {})
                        for k in ("teacher", "cls", "allowed", "picks"):
                            r.pop(k, None)
                    elif body["role"] == "student":
                        if r.get("role") == "teacher":
                            self._release_students(users, u)
                        for k in ("role", "classes"):
                            r.pop(k, None)
                if "teacher" in body and not r.get("role"):
                    t = str(body["teacher"] or "").lower()
                    if t:
                        cls = self._class_of(users, t, body.get("cls") or None)
                        moving = r.get("teacher") != t or r.get("cls") != cls
                        r["teacher"], r["cls"] = t, cls
                        if moving:                               # a new class's lessons
                            k = users[t]["classes"][cls]
                            self._set_lessons(r, list(k["classDefault"]) if isinstance(k.get("classDefault"), list) else None,
                                              json.loads(json.dumps(k["classPicks"])) if isinstance(k.get("classPicks"), dict) else None)
                    else:
                        for k in ("teacher", "cls", "allowed", "picks"):
                            r.pop(k, None)
            elif op == "password":
                u = str(body.get("username") or "").lower()
                if u not in users:
                    raise Refused(404, "That profile no longer exists.")
                # At home people choose their own new password with an emailed code (send_reset). The admin only sets one for somebody
                # who can't be sent an email, and their own.
                if self.home and u != me and self._can_mail(users[u]):
                    raise Refused(403, "@%s can be sent a password reset by email." % u)
                # With single sign-on, teachers' and students' passwords belong to the school's sign-in service, so
                # the admin doesn't set them here (the admin account's own password is the exception).
                if self.providers() and users[u].get("role") != "admin":
                    raise Refused(403, "Single sign-on is set up, so passwords are managed by your school's sign-in service, not here.")
                users[u]["salt"], users[u]["hash"] = self._password(body.get("password"))
                self.after.signed_out.append(u)                   # the admin's own sign-ins too, in case the old one was known
            elif op == "delete":
                self._remove(store, other(body.get("username")))
            elif op == "import":
                reply["result"] = self._import(store, str(body.get("csv") or ""))
            else:
                raise Refused(404, "Unknown request.")
            self.save(store)
            # Only the browser that changed the admin's own password goes on, with a new sign-in (the control panel has none).
            own = op == "password" and u == me and self._cookie_token(h)
            cookies = [("Set-Cookie", self._start_session(h, me, users[me]))] if own else []
        return 200, reply, cookies

    # ---------- roster ----------
    def _import(self, store, text):
        """Add or update people from CSV. Columns (first row, any order, any case): name, email, role (student or
        teacher), teacher (the teacher's email or username), and optionally class (the class's name: created for that
        teacher if new; blank means the teacher's first class, or a new "My class"), username, password and courses
        (course ids separated by ; such as reading;theory). Teachers are added before students."""
        users = store["users"]
        try:
            rows = list(csv.DictReader(io.StringIO(text.lstrip("\ufeff"))))
        except csv.Error as e:
            raise Refused(400, "The roster could not be read as CSV: %s" % e)
        if not rows:
            raise Refused(400, "The roster is empty. Its first row names the columns: name, email, role, teacher.")
        norm = [{(k or "").strip().lower(): (v or "").strip() for k, v in r.items()} for r in rows]
        if not any(k in norm[0] for k in ("name", "first", "first name")):
            raise Refused(400, "The roster needs a column called name.")
        created, updated, errors = [], [], []
        by_email = lambda e: next((u for u, r in users.items() if (r.get("email") or "") == e.lower()), None)
        order = sorted(enumerate(norm, start=2), key=lambda x: 0 if x[1].get("role", "").lower() == "teacher" else 1)
        for line, r in order:
            try:
                first = r.get("name") or r.get("first") or r.get("first name") or ""
                email = r.get("email", "").lower() or None
                role = "teacher" if r.get("role", "").lower() == "teacher" else "student"
                t = r.get("teacher", "").lower()
                teacher = (by_email(t) if "@" in t else t) if t else None
                if t and (not teacher or users.get(teacher, {}).get("role") != "teacher"):
                    raise Refused(400, "teacher %s is not in the roster as a teacher" % t)
                cls = None
                if role == "student" and teacher:                # find or make the class
                    classes = users[teacher].setdefault("classes", {})
                    want = r.get("class", "").strip()
                    cls = next((cid for cid, c in classes.items() if want and c.get("name", "").lower() == want.lower()), None) if want else next(iter(classes), None)
                    if not cls:
                        cls = new_class(users, teacher, want or "My class")
                courses = [c.strip().lower() for c in r.get("courses", "").replace(",", ";").split(";") if c.strip()] or None
                if courses:
                    self._courses(courses)
                existing = by_email(email) if email else (r.get("username", "").lower() if r.get("username", "").lower() in users else None)
                if existing:
                    x = users[existing]
                    if x.get("role") == "admin":
                        raise Refused(400, "%s is the admin account" % existing)
                    if first:
                        x["first"] = first[:40]
                    if role == "teacher" and x.get("role") != "teacher":
                        x["role"] = "teacher"
                        x.setdefault("classes", {})
                        for k in ("teacher", "cls", "allowed", "picks"):
                            x.pop(k, None)
                    if role == "student" and teacher and not x.get("role"):
                        x["teacher"], x["cls"] = teacher, cls
                    if courses and role == "student":
                        x["allowed"] = courses
                    if r.get("password") and self.providers():
                        errors.append("line %d: %s was updated, but not their password (single sign-on is set up)" % (line, existing))
                    elif r.get("password"):
                        x["salt"], x["hash"] = self._password(r["password"])
                    updated.append(existing)
                else:
                    uname = r.get("username") or (self._username_from(users, email) if email else "")
                    created.append(self._new_user(users, first, uname, role, email, teacher if role == "student" else None, r.get("password") or None, courses, cls))
            except Refused as e:
                errors.append("line %d: %s" % (line, e))
        return {"created": created, "updated": updated, "errors": errors}

    # ---------- single sign-on ----------
    def _provider(self, pid):
        p = next((p for p in self.providers() if p["id"] == pid), None)
        if not p:
            raise Refused(404, "That sign-in method is not set up.")
        return p

    @staticmethod
    def _issuer(p):
        if p["kind"] == "google":
            return "https://accounts.google.com"
        if p["kind"] == "microsoft":
            return "https://login.microsoftonline.com/%s/v2.0" % p.get("tenant", "organizations")
        return p["issuer"]

    @staticmethod
    def _fetch(url, data=None):
        if not web_url_ok(url):
            raise Refused(502, "The sign-in service must use an https:// address.")
        req = urllib.request.Request(url, data=urllib.parse.urlencode(data).encode() if data else None,
                                     headers={"Accept": "application/json", "User-Agent": "MusicTutor/1"})
        try:
            # web_url_ok has checked the scheme (https only).
            # nosemgrep: python.lang.security.audit.dynamic-urllib-use-detected.dynamic-urllib-use-detected
            with urllib.request.urlopen(req, timeout=15, context=ssl.create_default_context()) as r:  # nosec B310
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            try:
                detail = json.loads(e.read().decode("utf-8")).get("error_description") or e.reason
            except ValueError:
                detail = e.reason
            raise Refused(502, "The sign-in service refused: %s" % str(detail)[:200])
        except (urllib.error.URLError, OSError, ValueError) as e:
            raise Refused(502, "Could not reach the sign-in service (%s)." % getattr(e, "reason", e))

    def _config(self, p):
        iss = self._issuer(p)
        hit = self.discovery.get(iss)
        if hit and time.time() - hit[0] < 3600:
            return hit[1]
        c = self._fetch(iss + "/.well-known/openid-configuration")
        if not c.get("authorization_endpoint") or not c.get("token_endpoint") or not c.get("jwks_uri"):
            raise Refused(502, "The sign-in service's configuration is incomplete.")
        self.discovery[iss] = (time.time(), c)
        return c

    def _keys(self, c, fresh=False):
        """The provider's signing keys, cached for an hour."""
        uri = c["jwks_uri"]
        hit = self.jwks.get(uri)
        if hit and not fresh and time.time() - hit[0] < 3600:
            return hit[1]
        keys = self._fetch(uri).get("keys")
        if not isinstance(keys, list) or not keys:
            raise Refused(502, "The sign-in service published no signing keys.")
        self.jwks[uri] = (time.time(), keys)
        return keys

    def _signed_claims(self, c, token):
        """The ID token's claims, or None if its signature doesn't check out. A token signed with a key the cache
        hasn't seen (the provider rotated its keys) causes one fresh read, at most once a minute per key id."""
        keys = self._keys(c)
        try:
            kid = json.loads(b64url_decode(token.split(".")[0])).get("kid")
        except (ValueError, AttributeError):
            kid = None
        now = time.time()
        if kid and not any(isinstance(k, dict) and k.get("kid") == kid for k in keys) and now - self.unknown_kids.get(kid, 0) > 60:
            self.unknown_kids = {k: t for k, t in self.unknown_kids.items() if now - t < 60}
            self.unknown_kids[kid] = now
            keys = self._keys(c, fresh=True)
        return jws_verify(token, keys)

    @staticmethod
    def _email_of(p, claims):
        """The email address the provider vouches for.

        Microsoft: the optional "email" claim can be set to any address by the administrators of whichever Microsoft
        tenant the person signs in from - including a tenant someone made themselves, when OpenEtude accepts any
        organisation ("organizations"). So it is used only when Microsoft marks its domain as verified (xms_edov).
        Otherwise the sign-in name (preferred_username) is used: for a work or school account that is its UPN, whose
        domain Microsoft requires the tenant to have proved it owns."""
        if p["kind"] == "microsoft":
            verified = claims.get("xms_edov") in (True, 1, "1", "true", "True")
            email = claims.get("email") if verified and claims.get("email") else claims.get("preferred_username")
        elif p["kind"] == "google":
            email = claims.get("email")
        else:
            email = claims.get("email") or claims.get("preferred_username")
        return str(email or "").strip().lower()

    def _base(self, h):
        if self.conf.get("base_url"):
            return self.conf["base_url"]
        return "%s://%s" % ("https" if self._secure(h) else "http", h.headers.get("Host") or "localhost")

    def sso_start(self, h, pid, query):
        if not self.conf.get("setup_done"):
            raise Refused(409, "OpenEtude has not been set up yet.")
        p, now = self._provider(pid), time.time()
        c = self._config(p)
        state, nonce, verifier = secrets.token_urlsafe(24), secrets.token_urlsafe(24), secrets.token_urlsafe(48)
        invite = (query.get("invite") or [""])[0]
        self.pending = {k: v for k, v in self.pending.items() if v["exp"] > now}
        self.pending[state] = {"pid": pid, "nonce": nonce, "verifier": verifier, "invite": invite, "exp": now + 600}
        params = {"response_type": "code", "client_id": p["client_id"], "redirect_uri": "%s/auth/%s/callback" % (self._base(h), pid),
                  "scope": "openid email profile", "state": state, "nonce": nonce, "prompt": "select_account",
                  "code_challenge": b64url(hashlib.sha256(verifier.encode()).digest()), "code_challenge_method": "S256"}
        sep = "&" if "?" in c["authorization_endpoint"] else "?"
        cookie = "%s=%s; Path=/auth/; HttpOnly; SameSite=Lax; Max-Age=600%s" % (SSO_COOKIE, state, "; Secure" if self._secure(h) else "")
        self._redirect(h, c["authorization_endpoint"] + sep + urllib.parse.urlencode(params), [("Set-Cookie", cookie)])
        return True

    def sso_callback(self, h, pid, query):
        clear = ("Set-Cookie", "%s=; Path=/auth/; HttpOnly; SameSite=Lax; Max-Age=0" % SSO_COOKIE)
        fail = lambda why: self._redirect(h, "/#/signin-error/" + why, [clear]) or True
        state = (query.get("state") or [""])[0]
        # The reply must come back to the browser that started this sign-in. Otherwise someone could sign in with
        # their own account, stop at this step, and send the link to a classmate - who would then be practising in
        # (and saving progress to) the other person's profile without noticing.
        if not state or not hmac.compare_digest(self._cookie_token(h, SSO_COOKIE) or "", state):
            return fail("expired")
        st = self.pending.pop(state, None)
        if (query.get("error") or [""])[0]:
            return fail("cancelled")
        if not st or st["pid"] != pid or st["exp"] < time.time():
            return fail("expired")
        try:
            p = self._provider(pid)
            c = self._config(p)
            tok = self._fetch(c["token_endpoint"], {"grant_type": "authorization_code", "code": (query.get("code") or [""])[0],
                                                     "redirect_uri": "%s/auth/%s/callback" % (self._base(h), pid), "client_id": p["client_id"],
                                                     "client_secret": p["client_secret"], "code_verifier": st["verifier"]})
            claims = self._signed_claims(c, str(tok.get("id_token") or ""))
            if claims is None:
                sys.stderr.write("! Sign-in with %s refused: the ID token's signature did not match the provider's keys\n" % pid)
                return fail("untrusted")
            issuer = c.get("issuer") or self._issuer(p)
            if "{tenantid}" in issuer:
                issuer = issuer.replace("{tenantid}", str(claims.get("tid", "")))
            aud = claims.get("aud")
            if claims.get("iss") != issuer or (p["client_id"] not in aud if isinstance(aud, list) else aud != p["client_id"]):
                return fail("untrusted")
            if float(claims.get("exp", 0)) < time.time() - 60 or claims.get("nonce") != st["nonce"]:
                return fail("expired")
            email = self._email_of(p, claims)
            if not EMAIL_RE.match(email) or claims.get("email_verified") is False or (p["kind"] == "google" and claims.get("email_verified") is not True):
                return fail("no-email")
        except Refused as e:
            sys.stderr.write("! Sign-in with %s failed: %s\n" % (pid, e))
            return fail("failed")
        domains = self.conf.get("domains") or []
        if domains and email.split("@")[1] not in domains:
            return fail("domain")
        with self.lock:
            store = self.load()
            users = store["users"]
            user = next((u for u, r in users.items() if (r.get("email") or "") == email), None)
            if not user and st["invite"]:
                hit = self.invite_owner(st["invite"])
                if hit:
                    first = (claims.get("given_name") or (claims.get("name") or "").split(" ")[0] or email.split("@")[0]).strip()[:40]
                    user = self._new_user(users, first, self._username_from(users, email), "student", email, hit[0], cls=hit[2])
                    self.save(store)
            if not user:
                return fail("not-found")
        self._redirect(h, "/#/", [("Set-Cookie", self._start_session(h, user, users[user])), clear])
        return True
