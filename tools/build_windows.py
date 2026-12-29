#!/usr/bin/env python3
"""Build a Windows installer: dist/OpenEtude-Home-Windows.exe or dist/OpenEtude-Classroom-Windows.exe

    python3 tools/build_windows.py home
    python3 tools/build_windows.py classroom

Needs NSIS 3 (macOS: brew install makensis; Linux: the package nsis; Windows: https://nsis.sourceforge.io).
It first builds that edition's copy (tools/build_home.py or tools/build_classroom.py), then stages, in dist/windows-<edition>/:
    app\\       the copy, without what only other computers need
    python\\    the official Python for Windows (64-bit), so nobody has to install it (tools/pythons.py)
    icon.ico, the licences, and the edition's own helpers
and runs makensis on the edition's script: tools/home-app/installer.nsi (for one person, no administrator needed) or
tools/windows/installer.nsi (a school's server). The installers are not code-signed.
"""
import os
import re
import shutil
import subprocess
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import build_classroom                               # noqa: E402
import build_edition                                 # noqa: E402
import build_home                                    # noqa: E402
import pythons                                       # noqa: E402

WIN, HOME_APP = os.path.join(ROOT, "tools", "windows"), os.path.join(ROOT, "tools", "home-app")
# Only for other computers; an installed copy has its own way of starting OpenEtude.
LEAVE_OUT = (".command", ".bat", "Dockerfile", "docker-compose.yml", ".dockerignore", "README.md")


def crlf(src, dest, change=lambda text: text):
    """Copy a text file with the line ends that Windows programs expect."""
    with open(src, encoding="utf-8") as a, open(dest, "w", encoding="utf-8", newline="\r\n") as b:
        b.write(change(a.read()))


def plain(text):
    """The licence without the marks that only make sense on a web page."""
    text = re.sub(r"^#+ (.*)$", lambda m: m.group(1).upper(), text, flags=re.M)
    text = re.sub(r"\[([^\]]+)\]\(#[^)]*\)", r"\1", text)
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    return re.sub(r"^<(https?://\S+)>$", r"\1", text, flags=re.M)


def stage(which, made):
    """Lay out what goes into the installer. Returns the folder."""
    here = os.path.join(build_edition.OUT, "windows-" + which)
    shutil.rmtree(here, ignore_errors=True)
    app = os.path.join(here, "app")
    shutil.copytree(made, app, ignore=lambda d, names: [n for n in names if n.endswith(LEAVE_OUT) or n in LEAVE_OUT])

    py = os.path.join(here, "python")
    with zipfile.ZipFile(pythons.package("windows")) as z:
        z.extractall(py)
    pth = os.path.join(py, "python%s._pth" % pythons.SHORT.replace(".", ""))
    with open(pth, encoding="utf-8") as f:
        lines = [line for line in f.read().splitlines() if line.strip()]
    with open(pth, "w", encoding="utf-8", newline="\r\n") as f:   # the app folder on Python's path, so server.py finds classroom.py
        f.write("\n".join(lines + ["..\\app"]) + "\n")

    for f in ("icon.ico", "side.bmp"):               # (side.bmp: the picture beside the first and the last page)
        shutil.copy2(os.path.join(WIN, f), os.path.join(here, f))
    crlf(build_edition.licence(), os.path.join(here, "licence.txt"), plain)
    if which == "home":
        shutil.copy2(os.path.join(HOME_APP, "openetude-home.py"), os.path.join(here, "openetude-home.py"))
    else:
        with open(os.path.join(app, "settings.json"), "w", encoding="utf-8") as f:
            f.write('{"classroom": true}\n')        # port, address and data folder come from the installer (settings.ini)
        for f in ("openetude-service.py", "openetude-tools.py"):
            shutil.copy2(os.path.join(WIN, f), os.path.join(app, f))
        crlf(os.path.join(WIN, "OpenEtude tools.cmd"), os.path.join(here, "OpenEtude tools.cmd"))
    return here


def main(which):
    makensis = shutil.which("makensis") or next((p for p in (r"C:\Program Files (x86)\NSIS\makensis.exe",) if os.path.exists(p)), None)
    if not makensis:
        sys.exit("makensis (NSIS 3) is needed: brew install makensis (macOS), apt install nsis (Linux), or install NSIS on Windows.")
    edition = {"home": build_home, "classroom": build_classroom}[which]
    edition.main()                                  # dist/OpenEtude Home or dist/OpenEtude Classroom (and its zip)
    script = os.path.join(HOME_APP if which == "home" else WIN, "installer.nsi")
    here = stage(which, edition.DEST)

    release = build_edition.number(which)
    version = ".".join((release.split(".") + ["0", "0", "0"])[:3] if release else ["0"] * 3)      # Windows wants three figures: 1.4 is 1.4.0
    out = os.path.join(build_edition.OUT, build_edition.named(edition.NAME, "-Windows.exe"))
    r = subprocess.run([makensis, "-V2", "-DVERSION=" + version, "-DRELEASE=" + (release or "(no release number)"), "-DSTAGE=" + here, "-DOUTFILE=" + out, script],
                       capture_output=True, text=True)
    if r.returncode:
        sys.exit("makensis failed:\n" + r.stdout[-3000:] + r.stderr[-3000:])
    if r.stdout.strip():
        print(r.stdout.strip()[-2000:])
    print("Made %s (%.1f MB)" % (os.path.basename(out), os.path.getsize(out) / 1e6))


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in ("home", "classroom"):
        sys.exit("usage: build_windows.py home|classroom")
    main(sys.argv[1])
