#!/usr/bin/env python3
"""Build OpenEtude Home for Mac: dist/OpenEtude-Home-Mac.dmg

    python3 tools/build_mac.py

Only on a Mac with Xcode or its command line tools (for swiftc, lipo, codesign and hdiutil). It first builds the home copy
(tools/build_home.py), then makes dist/mac/OpenEtude Home.app:
    MacOS/OpenEtude Home       the window, compiled from tools/home-app/OpenEtudeHome.swift
    Resources/app              the copy, without what only other computers need
    Resources/python           a Python of its own (tools/pythons.py), so nobody has to install one
    Resources/openetude-home.py, icon.icns, licenses
Everything in it runs on Apple silicon and on Intel Macs, from macOS 12 on. The app isn't registered with Apple (it is only
signed "ad hoc"), so a Mac asks before it opens it the first time: "If your Mac won't open it.txt" says what to do.
"""
import os
import plistlib
import shutil
import subprocess
import sys
import tarfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import build_edition                                 # noqa: E402
import build_home                                    # noqa: E402
import pythons                                       # noqa: E402
from build_windows import LEAVE_OUT                  # noqa: E402

KIT = os.path.join(ROOT, "tools", "home-app")
WORK = os.path.join(build_edition.OUT, "mac")
APP = os.path.join(WORK, build_home.NAME + ".app")
MACOS = "12.0"                                       # the oldest macOS it is made for (Info.plist says so too)
KINDS = ("arm64", "x86_64")
# Parts of Python that OpenEtude has no use for: other programs' windows and consoles, databases, installers, tests.
LIB = "lib/python" + pythons.SHORT
NOT_NEEDED = ["include", "share", LIB + "/site-packages", LIB + "/idlelib", LIB + "/tkinter", LIB + "/turtledemo", LIB + "/ensurepip", LIB + "/venv", LIB + "/pydoc_data",
              LIB + "/config-%s-darwin" % pythons.SHORT, LIB + "/test", LIB + "/unittest", LIB + "/curses", LIB + "/dbm", LIB + "/sqlite3", LIB + "/_pyrepl"]
NO_MODULES = ("_tkinter", "_curses", "_curses_panel", "readline", "_dbm", "_gdbm", "_sqlite3", "_xxtestfuzz", "xxsubtype", "_testcapi", "_testinternalcapi", "_ctypes_test",
              "_bz2", "_lzma", "_zstd", "_decimal", "pyexpat", "_elementtree", "_lsprof", "_remote_debugging", "_multibytecodec",
              "_codecs_cn", "_codecs_hk", "_codecs_iso2022", "_codecs_jp", "_codecs_kr", "_codecs_tw", "_interpchannels", "_interpqueues", "_interpreters", "")


def run(*args):
    r = subprocess.run(args, capture_output=True, text=True)
    if r.returncode:
        sys.exit("%s failed:\n%s" % (os.path.basename(args[0]), (r.stdout + r.stderr)[-3000:]))
    return r.stdout


def program(path):
    """Whether a file is a Mac program or library."""
    if os.path.islink(path) or not os.path.isfile(path):
        return False
    with open(path, "rb") as f:
        return f.read(4) in (b"\xcf\xfa\xed\xfe", b"\xca\xfe\xba\xbe")


def python(dest):
    """One Python for both kinds of Mac: the same files, with the programs of both merged."""
    parts = {}
    for kind in KINDS:
        parts[kind] = os.path.join(WORK, "python-" + kind)
        # This is exactly the archive named in pythons.py (package() has just checked its SHA-256), and "data" keeps every file inside the folder.
        # nosemgrep: trailofbits.python.tarfile-extractall-traversal.tarfile-extractall-traversal
        with tarfile.open(pythons.package(kind)) as t:
            t.extractall(parts[kind], filter="data")
    here = {kind: os.path.join(parts[kind], "python") for kind in KINDS}
    shutil.copytree(here[KINDS[0]], dest, symlinks=True)
    for part in NOT_NEEDED:
        shutil.rmtree(os.path.join(dest, part), ignore_errors=True)
    for name in os.listdir(os.path.join(dest, "bin")):
        if name not in ("python3", "python" + pythons.SHORT):
            os.remove(os.path.join(dest, "bin", name))
    for name in os.listdir(os.path.join(dest, "lib")):              # (Tcl/Tk, and a second copy of Python for other programs)
        if name != "python" + pythons.SHORT:
            path = os.path.join(dest, "lib", name)
            shutil.rmtree(path) if os.path.isdir(path) else os.remove(path)
    for name in os.listdir(os.path.join(dest, LIB, "lib-dynload")):
        if name.split(".")[0] in NO_MODULES:
            os.remove(os.path.join(dest, LIB, "lib-dynload", name))
    for base, _, files in os.walk(dest):
        for f in files:
            path = os.path.join(base, f)
            if program(path):
                other = os.path.join(here[KINDS[1]], os.path.relpath(path, dest))
                run("lipo", "-create", path, other, "-output", path + ".both")
                shutil.copymode(path, path + ".both")
                os.replace(path + ".both", path)
    for kind in KINDS:
        shutil.rmtree(parts[kind])
    # Compiled beforehand, because nothing may be written into an app later: without this every start would take longer.
    run(sys.executable if "%d.%d" % sys.version_info[:2] == pythons.SHORT else os.path.join(dest, "bin", "python3"),
        "-m", "compileall", "-q", "--invalidation-mode", "unchecked-hash", os.path.join(dest, LIB))


def main():
    if sys.platform != "darwin":
        sys.exit("The Mac app can only be built on a Mac.")
    build_home.main()                               # dist/OpenEtude Home (and its zip)
    release = build_edition.number("home")
    shutil.rmtree(WORK, ignore_errors=True)
    inside = os.path.join(APP, "Contents", "Resources")
    os.makedirs(os.path.join(APP, "Contents", "MacOS"))
    os.makedirs(os.path.join(inside, "licences"))

    shutil.copytree(build_home.DEST, os.path.join(inside, "app"), ignore=lambda d, names: [n for n in names if n.endswith(LEAVE_OUT) or n in LEAVE_OUT])
    python(os.path.join(inside, "python"))
    for f in ("openetude-home.py", "icon.icns"):
        shutil.copy2(os.path.join(KIT, f), os.path.join(inside, f))
    for f in build_edition.LICENCES:
        shutil.copy2(build_edition.licence(f), os.path.join(inside, "licences", f))
    shutil.copy2(os.path.join(KIT, "python-licences.txt"), os.path.join(inside, "licences", "Python and its parts.txt"))

    with open(os.path.join(KIT, "Info.plist"), "rb") as f:
        info = plistlib.load(f)
    assert info["LSMinimumSystemVersion"] == MACOS and info["CFBundleName"] == build_home.NAME
    info.update(CFBundleShortVersionString=release or "0", CFBundleVersion=release or "0")
    with open(os.path.join(APP, "Contents", "Info.plist"), "wb") as f:
        plistlib.dump(info, f)

    made = []
    for kind in KINDS:
        made.append(os.path.join(WORK, "window-" + kind))
        run("swiftc", "-O", "-gnone", "-swift-version", "5", "-target", "%s-apple-macos%s" % (kind, MACOS), "-o", made[-1], os.path.join(KIT, "OpenEtudeHome.swift"))
    run("lipo", "-create", *made, "-output", os.path.join(APP, "Contents", "MacOS", build_home.NAME))
    run("codesign", "--force", "--sign", "-", APP)
    run("codesign", "--verify", "--strict", APP)

    # the disk image: the app, a way to Applications, and what to do about the first question
    image = os.path.join(WORK, "image")
    os.makedirs(image)
    os.rename(APP, os.path.join(image, build_home.NAME + ".app"))
    os.symlink("/Applications", os.path.join(image, "Applications"))
    shutil.copy2(os.path.join(KIT, "If your Mac won't open it.txt"), image)
    out = os.path.join(build_edition.OUT, build_edition.named(build_home.NAME, "-Mac.dmg"))
    run("hdiutil", "create", "-quiet", "-volname", build_home.NAME, "-srcfolder", image, "-ov", "-format", "ULMO", "-fs", "HFS+", out)
    os.rename(os.path.join(image, build_home.NAME + ".app"), APP)
    for path in made + [image]:
        shutil.rmtree(path) if os.path.isdir(path) else os.remove(path)
    print("Made %s (%.1f MB); the app itself is in %s" % (os.path.basename(out), os.path.getsize(out) / 1e6, APP))


if __name__ == "__main__":
    main()
