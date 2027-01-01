"""Starts, opens and stops OpenEtude Home where it was installed (the Windows installer's Start-menu items and the Mac
app both run this).

    open       start OpenEtude if it isn't running, then show it in the web browser
    panel      the same for its control panel: phones and tablets, backups, the log
    start      only start it, and print its addresses
    stop       stop it, and wait until it has ended (the installer does this before it replaces any files)
    status     print whether it is running, its addresses, and whether it was never started here ("new")
    away       give it an address on the internet too, through Cloudflare: fetch Cloudflare's program unless it is there, start
               OpenEtude, and wait for the address (the Windows installer and the Mac app do this for whoever wants it; see away.py)
    only-here  no address on the internet any more
    reset-admin    ask for a new password for the admin account (in a window for typing)
    remove     stop it, delete Cloudflare's program, and ask everything again when it is installed the next time; what has been practised
               stays (the Mac app does this before it goes to the Trash; Windows has an uninstaller)
    remove-all the same, and delete every profile and all progress
    (--one or --several: who it is for, when it is installed. One person has no account and needs no login, see classroom.py. If nobody
    has said, the first page asks.)
    (--with=<process number>: OpenEtude also ends when that program does, such as the Mac app when it is forced to quit)

OpenEtude runs in the background, without a window, until it is stopped or the person signs out of the computer. Its
control panel (manager.py --home) runs the server and starts it again if it ever fails. Profiles are kept apart from the
program, so a new version never touches them:
    Windows    %LOCALAPPDATA%\\OpenEtude Home
    Mac        ~/Library/Application Support/OpenEtude Home
(MUSIC_TUTOR_DATA names another folder.) If another program uses OpenEtude's port, it moves to a free one and stays
there. The answers are one line of JSON. Standard library only.
"""
import contextlib
import json
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request

sys.dont_write_bytecode = True
WINDOWS, MAC = os.name == "nt", sys.platform == "darwin"
HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, "app")
NAME = "OpenEtude Home"
PORT, PANEL_PORT = 8790, 8798                         # the usual ones; port + 1 is for phones and tablets at home
WAIT = int(os.environ.get("OPENETUDE_WAIT") or 60)     # seconds for a start: a virus scanner may read every file the first time (the tests wait less)


def data_folder():
    if os.environ.get("MUSIC_TUTOR_DATA"):
        return os.path.abspath(os.environ["MUSIC_TUTOR_DATA"])
    if WINDOWS:
        return os.path.join(os.environ.get("LOCALAPPDATA") or os.path.expanduser(r"~\AppData\Local"), NAME)
    if MAC:
        return os.path.expanduser("~/Library/Application Support/" + NAME)
    return os.path.join(os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share"), "openetude-home")


DATA = data_folder()
CONFIG = os.path.join(DATA, "server-config.json")     # the control panel's own settings (manager.py)
START_LOG = os.path.join(DATA, "start.log")           # what was said while starting, before the server log takes over


class Trouble(Exception):
    """Something to tell the person, in words that help."""


def config():
    try:
        with open(CONFIG, encoding="utf-8") as f:
            value = json.load(f)
        return value if isinstance(value, dict) else {}
    except (OSError, ValueError):
        return {}


def ports():
    conf = config()
    number = lambda key, usual: conf[key] if isinstance(conf.get(key), int) and 1024 <= conf[key] <= 65000 else usual
    return number("port", PORT), number("panel_port", PANEL_PORT)


def remember(**choices):
    """Write something down in the control panel's settings."""
    conf = config()
    conf.update(choices)
    os.makedirs(DATA, exist_ok=True)
    with open(CONFIG + ".tmp", "w", encoding="utf-8") as f:
        json.dump(conf, f, ensure_ascii=False, indent=1)
    with contextlib.suppress(OSError):
        os.chmod(CONFIG + ".tmp", 0o600)              # (one person's private link is in it)
    os.replace(CONFIG + ".tmp", CONFIG)


def ask(port, path, body=None, timeout=4, slow=None):
    """What the control panel or the app on this computer answers; None if nothing sensible does. `slow` is what to return if whoever is
    there takes too long: that is no answer yet."""
    req = urllib.request.Request("http://127.0.0.1:%d%s" % (port, path), data=None if body is None else json.dumps(body).encode(),
                                 headers={"Host": "localhost:%d" % port, "X-Music-Tutor": "1", "Content-Type": "application/json"})
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req, timeout=timeout) as r:   # nosec B310 - this computer only  # nosemgrep
            value = json.loads(r.read().decode("utf-8"))
        return value if isinstance(value, dict) else None
    except (OSError, ValueError) as e:
        return slow if isinstance(e, TimeoutError) or isinstance(getattr(e, "reason", None), TimeoutError) else None


def same_folder(a, b):
    key = lambda p: os.path.normcase(os.path.realpath(p))
    return key(a) == key(b)


def running():
    """The control panel's status if it is ours (another copy of OpenEtude keeps its profiles elsewhere), else None."""
    panel, end = ports()[1], time.time() + 30
    said = ask(panel, "/api/status", slow="slow") if taken(panel) else None
    while said == "slow" and time.time() < end:       # an old computer that has just woken up: it may well be ours
        said = ask(panel, "/api/status", slow="slow")
    if said == "slow":
        said = None
    try:
        return said if said and said["mode"] == "home" and same_folder(said["data"]["folder"], DATA) else None
    except (KeyError, TypeError):
        return None


def taken(*some):
    """Whether any program on this computer answers at one of these ports, at either address that "localhost" can mean. (Trying to
    use a port would not tell on Windows, where two programs may share one. Asked all at once, because Windows takes its
    time to say that nobody is there.)"""
    answers = []

    def knock(family, host, port):
        with contextlib.suppress(OSError), socket.socket(family, socket.SOCK_STREAM) as s:      # (no IPv6: nobody is there)
            s.settimeout(0.5)
            if s.connect_ex((host, port)) == 0:
                answers.append(port)
    doors = [threading.Thread(target=knock, args=(family, host, port)) for port in some for family, host in ((socket.AF_INET, "127.0.0.1"), (socket.AF_INET6, "::1"))]
    for t in doors:
        t.start()
    for t in doors:
        t.join()
    return bool(answers)


def usable(*some):
    """Whether a program may use these ports at all: Windows keeps whole blocks of them for itself, without anybody answering there."""
    for port in some:
        with socket.socket() as s:
            if not WINDOWS:                           # (elsewhere a port that was in use a moment ago would count as taken)
                s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind(("127.0.0.1", port))
            except OSError:
                return False
    return True


def free_ports():
    """The ports to use: the ones from last time, or the next free ones. A change is written down for the control panel."""
    port, panel = ports()
    for base in [port] + [PORT - 20 * k for k in range(1, 40)]:
        want = (base, panel) if base == port else (base, base + PANEL_PORT - PORT)
        if not taken(want[0], want[0] + 1, want[1]) and usable(want[0], want[0] + 1, want[1]):
            if want != (port, panel):
                remember(port=want[0], panel_port=want[1])
            return want
    raise Trouble("Other programs on this computer use every address OpenEtude could run at. Restart the computer and try again.")


@contextlib.contextmanager
def one_at_a_time():
    """Two quick double-clicks must not start two copies on the same profiles: the second waits for the first."""
    os.makedirs(DATA, exist_ok=True)
    f = open(os.path.join(DATA, "starting.lock"), "a+b")
    end = time.time() + WAIT + 10
    try:
        while True:
            try:
                if WINDOWS:
                    import msvcrt
                    f.seek(0)
                    msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
                else:
                    import fcntl
                    fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except OSError:
                if time.time() > end:
                    raise Trouble("OpenEtude is still being started or stopped. Wait a minute and try again.")
                time.sleep(0.2)
        yield
    finally:
        f.close()                                     # (this gives the lock back)


def last_words():
    """The end of what OpenEtude wrote before it gave up."""
    for path in (START_LOG, os.path.join(DATA, "server.log")):
        try:
            with open(path, encoding="utf-8", errors="replace") as f:
                lines = [line.strip() for line in f if line.strip()]
            if lines:
                return "\n".join(lines[-4:])
        except OSError:
            pass
    return ""


def start():
    """Start OpenEtude unless it runs already. Returns its address and the control panel's."""
    with one_at_a_time():
        now, p = running(), None
        if now and not now["server"]["answering"]:    # the panel is there, but OpenEtude was stopped in it
            ask(ports()[1], "/api/server", {"action": "start"}, timeout=20)
        if not now:
            port, panel = free_ports()
            env = {k: v for k, v in os.environ.items() if not k.startswith("MUSIC_TUTOR_") and k != "PORT"}
            env.update(MUSIC_TUTOR_DATA=DATA, PYTHONDONTWRITEBYTECODE="1", PYTHONNOUSERSITE="1", PYTHONUTF8="1")
            owner = next((a[7:] for a in sys.argv[1:] if a.startswith("--with=")), "")
            if owner.isdigit() and not WINDOWS:
                env["MUSIC_TUTOR_WITH"] = owner
            python = sys.executable
            if WINDOWS:                               # pythonw.exe runs this; the server wants python.exe, without its window
                python = os.path.join(os.path.dirname(python), "python.exe")
            with open(START_LOG, "w", encoding="utf-8") as log:
                p = subprocess.Popen([python, "-u", os.path.join(APP, "manager.py"), "--home"], cwd=APP, env=env, stdin=subprocess.DEVNULL,
                                     stdout=log, stderr=subprocess.STDOUT, close_fds=True,
                                     **({"creationflags": 0x08000000 | 0x00000200} if WINDOWS else {"start_new_session": True}))      # no window, on its own
        port, end = ports()[0], time.time() + WAIT
        while not (taken(port) and ask(port, "/api/store")):
            if (p and p.poll() is not None) or time.time() > end:
                if p and p.poll() is None:            # a start that came to nothing leaves nothing running
                    p.terminate()
                    try:
                        p.wait(10)
                    except subprocess.TimeoutExpired:
                        p.kill()
                raise Trouble("OpenEtude could not start.\n\n%s" % last_words())
            time.sleep(0.15)
        return addresses()


def addresses():
    port, panel = ports()
    return {"running": True, "url": "http://localhost:%d/" % port, "panel": "http://localhost:%d/" % panel, "remote": bool(config().get("remote"))}


def away_from_home(on):
    """An address on the internet, or none any more. Whatever goes wrong with it, OpenEtude runs on this computer, and tries again each
    time it starts. What is being done is said on the way (to stderr: the answer is one line of JSON)."""
    now = running()
    if now:                                           # the control panel does it all
        if bool(now["config"]["remote"]) != on:
            if ask(ports()[1], "/api/config", {"remote": on}, timeout=60) is None:
                raise Trouble("OpenEtude did not answer, so nothing has changed. Try again, or choose it under “Phones, backups and settings”.")
    else:
        remember(remote=on)
    if not on:
        return addresses() if now else {"running": False}
    if not now:
        sys.path.insert(0, APP)
        import away
        if not away.find(DATA):
            print("Getting cloudflared, Cloudflare's free program for this (%d MB)..." % away.size(), file=sys.stderr, flush=True)
            told = [0]

            def say(done, whole):
                if done * 5 // whole > told[0]:
                    told[0] = done * 5 // whole
                    print("   %d%%" % (told[0] * 20), file=sys.stderr, flush=True)
            with contextlib.suppress(away.Trouble):   # (the control panel tries once more, and then says what is wrong)
                away.get(DATA, say)
    said, end = start(), time.time() + 60
    print("Building the connection to Cloudflare...", file=sys.stderr, flush=True)
    while time.time() < end:
        now = running() or {}
        a = now.get("access") or {}
        if a.get("remote") or a.get("trouble"):
            link = now.get("link") or ""              # (one person: the private link for their phone)
            return dict(said, away=a["remote"] + link if a.get("remote") else None, trouble=None if a.get("remote") else a["trouble"], private=bool(link))
        if a.get("getting"):
            end = time.time() + 60
        time.sleep(0.5)
    return dict(said, away=None, trouble="Cloudflare hasn't given an address yet.")


def ended(pid, secs):
    """Wait until a process has ended (its files can be replaced then); after `secs`, end it. Only one of ours: a number can
    belong to another program by now."""
    if WINDOWS:
        import ctypes
        k32 = ctypes.WinDLL("kernel32", use_last_error=True)
        k32.OpenProcess.restype = ctypes.c_void_p
        k32.WaitForSingleObject.argtypes = k32.TerminateProcess.argtypes = (ctypes.c_void_p, ctypes.c_uint32)
        k32.CloseHandle.argtypes = (ctypes.c_void_p,)
        k32.QueryFullProcessImageNameW.argtypes = (ctypes.c_void_p, ctypes.c_uint32, ctypes.c_wchar_p, ctypes.c_void_p)
        h = k32.OpenProcess(0x00101001, False, pid)   # to see its program, to wait for it, and to end it
        if h:
            name, size = ctypes.create_unicode_buffer(1024), ctypes.c_uint32(1024)
            k32.QueryFullProcessImageNameW(h, 0, name, ctypes.byref(size))
            ours = os.path.normcase(name.value).startswith(os.path.normcase(os.path.dirname(sys.executable)))
            if ours and k32.WaitForSingleObject(h, int(secs * 1000)):
                k32.TerminateProcess(h, 1)
                k32.WaitForSingleObject(h, 5000)
            k32.CloseHandle(h)
        return
    import signal
    if APP not in subprocess.run(["/bin/ps", "-ww", "-o", "command=", "-p", str(pid)], capture_output=True, text=True, check=False).stdout:
        return
    for how, wait in ((None, secs), (signal.SIGKILL, 5)):
        with contextlib.suppress(OSError):
            if how:
                os.kill(pid, how)
            end = time.time() + wait
            while time.time() < end:
                os.kill(pid, 0)                       # (an error: it is gone)
                time.sleep(0.1)
            continue
        return


def stop():
    if not os.path.isdir(DATA):
        return {"running": False}
    with one_at_a_time():
        now = running()
        if now:
            pids = [now.get("panel_pid"), now["server"].get("pid")]      # (the panel first: it would start the server again)
            ask(ports()[1], "/api/server", {"action": "quit"}, timeout=15)
            for pid in pids:
                if isinstance(pid, int) and pid > 1:
                    ended(pid, 12)
    return {"running": False}


def remove(everything):
    """Installed again, OpenEtude asks once more who will use it. Until then everything that has been practised stays, or nothing does."""
    stop()
    ours = any(os.path.exists(os.path.join(DATA, f)) for f in ("server-config.json", "profiles.json"))      # (or somebody has named a folder of something else)
    if ours and everything:
        shutil.rmtree(DATA)
        return {"running": False}
    if ours:
        remember(remote=False)
        shutil.rmtree(os.path.join(DATA, "cloudflared"), ignore_errors=True)
    for f in ("starting.lock",) + (("remote-address.txt",) if ours else ()):
        with contextlib.suppress(OSError):
            os.remove(os.path.join(DATA, f))
    return {"running": False}


def accounts():
    """Was it for several people until now? Then the box in the question is checked already."""
    sys.path.insert(0, APP)
    import edition
    try:
        with open(os.path.join(DATA, "profiles.json"), encoding="utf-8") as f:
            users = json.load(f)["users"]
        return bool(users) and edition.for_one(users, config().get("people")) is False
    except (OSError, ValueError, KeyError, AttributeError):
        return False


def reset_admin():
    """A lost admin password: the server asks for a new one in this window. OpenEtude is stopped meanwhile, so nobody stays signed in."""
    was = running() is not None
    stop()
    code = subprocess.run([sys.executable, "-B", os.path.join(APP, "server.py"), "--reset-admin"], cwd=APP, check=False,
                          env=dict(os.environ, MUSIC_TUTOR_DATA=DATA)).returncode
    if was:
        start()
    if WINDOWS:
        input("\nPress Enter to close this window.")
    return code


def show(url):
    if os.environ.get("OPENETUDE_NO_BROWSER"):        # (for the tests)
        return
    if WINDOWS:
        os.startfile(url)                             # nosec B606 - our own address  # nosemgrep
    elif MAC:
        subprocess.run(["/usr/bin/open", url], check=False)
    else:
        import webbrowser
        webbrowser.open(url)


def tell(message, wrong=True):
    if wrong and sys.stderr:
        print(message, file=sys.stderr)
    if WINDOWS and "--quiet" not in sys.argv and not sys.stdout:                   # (started from the Start menu, with no window to print to)
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, message, NAME, (0x10 if wrong else 0x40) | 0x10000)      # in front of other windows


def main():
    do = next((a for a in sys.argv[1:] if not a.startswith("-")), "")
    if do not in ("open", "panel", "start", "stop", "status", "away", "only-here", "reset-admin", "remove", "remove-all"):
        sys.exit(__doc__)
    try:
        if do == "reset-admin":
            sys.exit(reset_admin())
        if "--one" in sys.argv or "--several" in sys.argv:
            remember(people="several" if "--several" in sys.argv else "one")
        if do in ("away", "only-here"):
            said = away_from_home(do == "away")
        elif do.startswith("remove"):
            said = remove(do == "remove-all")
        elif do == "status":
            said = addresses() if running() else {"running": False, "new": not os.path.exists(os.path.join(DATA, "starting.lock")), "several": accounts()}
        else:
            said = stop() if do == "stop" else start()
        if do in ("open", "panel"):
            show(said["panel"] + "#access" if do == "panel" else said["url"])       # (the page that most people come for)
        if do == "stop":
            tell("OpenEtude Home isn't running any more. To practise, open it again from the Start menu.", wrong=False)
        if sys.stdout:                                # (pythonw.exe has none)
            print(json.dumps(said))
    except Trouble as e:
        tell(str(e))
        sys.exit(1)
    except OSError as e:
        tell("OpenEtude could not %s: %s" % ("stop" if do == "stop" else "start", e))
        sys.exit(1)


if __name__ == "__main__":
    main()
