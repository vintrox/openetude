"""OpenEtude Classroom tools for Windows, behind the Start-menu items the installer adds (through
"OpenEtude tools.cmd", which asks for administrator rights first: the data folder is readable by administrators
and the server's own account only).

    code          show the set-up code (until the school has been set up)
    start | stop | restart
    status        whether the background task is running and answering
    log           open the server log in Notepad
    reset-admin   set a new password for the admin account
    open          open OpenEtude in the browser
"""
import configparser
import json
import os
import subprocess
import sys
import time
import urllib.request

APP = os.path.dirname(os.path.abspath(__file__))
INSTALL = os.path.dirname(APP)
DATA = os.path.join(os.environ.get("ProgramData") or r"C:\ProgramData", "OpenEtude Classroom")
TASK = "OpenEtude Classroom"     # the installer's start-up task


def port():
    ini = configparser.ConfigParser()
    ini.read(os.path.join(INSTALL, "settings.ini"), encoding="utf-8")
    try:
        return int(ini["server"].get("port", "8790"))
    except (KeyError, ValueError):
        return 8790


def answering():
    try:
        with urllib.request.urlopen("http://127.0.0.1:%d/api/store" % port(), timeout=3) as r:   # nosec B310 - this computer only  # nosemgrep
            return r.status == 200
    except OSError:
        return False


def schtasks(*args):
    try:
        return subprocess.run(["schtasks", *args], capture_output=True, text=True, encoding="oem" if os.name == "nt" else None, errors="replace")
    except OSError as e:                                 # not on Windows, or schtasks missing
        return subprocess.CompletedProcess(args, 1, "", str(e))


def setup_code():
    try:
        with open(os.path.join(DATA, "classroom-settings.json"), encoding="utf-8") as f:
            conf = json.load(f)
    except (OSError, ValueError):
        return None, "OpenEtude hasn't written its settings yet. Start it (Start menu: Start OpenEtude) and try again."
    if conf.get("setup_done"):
        return None, "OpenEtude is already set up, so there is no set-up code any more. Sign in as the admin."
    return conf.get("setup_code"), None


def main(cmd):
    if cmd == "code":
        code, why = setup_code()
        if "--plain" in sys.argv:                       # for the installer's last page
            print(code or "")
            return
        if code:
            print("Set-up code:  %s\n\nOpen OpenEtude (http://localhost:%d), choose Set up, and enter this code." % (code, port()))
        else:
            print(why)
    elif cmd == "start":
        print(schtasks("/run", "/tn", TASK).stdout.strip() or "Starting…")
        for _ in range(20):
            if answering():
                print("OpenEtude is running at http://localhost:%d" % port())
                return
            time.sleep(0.5)
        print("It hasn't answered yet. If this persists, choose 'OpenEtude server log' in the Start menu.")
    elif cmd == "stop":
        print(schtasks("/end", "/tn", TASK).stdout.strip() or "Stopped.")
    elif cmd == "restart":
        main("stop")
        time.sleep(2)
        main("start")
    elif cmd == "status":
        q = schtasks("/query", "/tn", TASK, "/fo", "LIST")
        state = "not installed" if q.returncode else next((line.split(":", 1)[1].strip() for line in q.stdout.splitlines() if line.lower().startswith("status")), "installed")      # (Windows says the rest in its own language)
        print("Background task: %s" % state)
        print("Answering at http://localhost:%d: %s" % (port(), "yes" if answering() else "no"))
        print("Data folder: %s" % DATA)
    elif cmd == "log":
        subprocess.Popen(["notepad.exe", os.path.join(DATA, "server.log")])
    elif cmd == "reset-admin":
        env = dict(os.environ, MUSIC_TUTOR_DATA=DATA)
        subprocess.run([sys.executable, os.path.join(APP, "server.py"), "--reset-admin"], env=env)
        main("restart")                                  # so the running server drops the old sessions too
    elif cmd == "open":
        os.startfile("http://localhost:%d/" % port())
    else:
        print(__doc__)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "")
