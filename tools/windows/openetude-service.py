"""Starts OpenEtude Classroom in the background on Windows: the scheduled task the installer creates runs this
when the computer starts, as the low-privilege LOCAL SERVICE account, with no window.

It reads the choices made in the installer (settings.ini, next to the app folder), points the server at the data
folder in ProgramData, and starts the server control panel (manager.py), which runs OpenEtude itself and restarts it if it stops; the
panel writes everything to server.log. Standard library only; it runs on the Python that the installer bundles.
"""
import configparser
import os
import sys

APP = os.path.dirname(os.path.abspath(__file__))
INSTALL = os.path.dirname(APP)
DATA = os.path.join(os.environ.get("ProgramData") or r"C:\ProgramData", "OpenEtude Classroom")


def configure():
    ini = configparser.ConfigParser()
    ini.read(os.path.join(INSTALL, "settings.ini"), encoding="utf-8")
    s = ini["server"] if ini.has_section("server") else {}
    os.environ["MUSIC_TUTOR_DATA"] = DATA
    os.environ["PORT"] = str(int(s.get("port", "8790") or 8790))
    os.environ["MUSIC_TUTOR_LISTEN"] = "0.0.0.0" if s.get("access", "local") == "network" else "127.0.0.1"  # nosec B104 - chosen in the installer
    hosts = ",".join(h.strip().lower() for h in (s.get("hosts", "") or "").replace(";", ",").split(",") if h.strip())
    if hosts:
        os.environ["MUSIC_TUTOR_HOSTS"] = hosts
    # when the installer is run again its choices win over what was last saved in the control panel
    try:
        os.environ["MUSIC_TUTOR_CONFIG_STAMP"] = str(int(os.path.getmtime(os.path.join(INSTALL, "settings.ini"))))
    except OSError:
        pass


def main():
    configure()
    os.makedirs(DATA, exist_ok=True)
    sys.stdout = sys.stderr = open(os.devnull, "w")     # no window to print to; the control panel keeps server.log
    sys.argv = [os.path.join(APP, "manager.py")]
    sys.path.insert(0, APP)
    import manager                                  # noqa: E402  (after the settings above are in place)
    manager.main()


if __name__ == "__main__":
    main()
