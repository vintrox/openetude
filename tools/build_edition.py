#!/usr/bin/env python3
"""Make a stand-alone copy of one OpenEtude edition. Used by build_home.py and build_classroom.py.

Writes dist/<name>/ and dist/<name with dashes>.zip: the shared app, that edition's own folder
(editions/<edition>/) and never the other's, and what is written for whoever sets it up (README, launchers). It holds no
profiles and no progress: the data folder, the tests, the roadmap and change log and this computer's own settings are left out, and
the build stops if a known personal detail, or anything of the other edition's, is found in what it copies.

The release number (1.4) comes from MUSIC_TUTOR_RELEASE, which the release workflow takes from the tag, or from this folder's
own release.txt (the published source has one, for the edition it was released for). It goes into the package's release.txt, for the app to
show; without a number the package is made all the same. The downloads' names never change, so the addresses they have on the internet
don't either.
"""
import os
import re
import shutil
import stat
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.dont_write_bytecode = True
import edition                                       # noqa: E402

OUT = os.environ.get("MUSIC_TUTOR_DIST") or os.path.join(ROOT, "dist")      # (the tests build into a folder of their own)
SHARED_FILES = ["index.html", "icon.svg", "icon-180.png", "sw.js", "server.py", "classroom.py", "manager.py", "sysinfo.py", "edition.py", "lan_cert.py", "away.py"]
SHARED_DIRS = ["css", "js", "photos", "samples", "panel"]
LICENCES = ["LICENSE", "LICENSE-CONTENT.txt", "LICENSES.md"]            # whoever gets a copy gets the terms with it
# Details that must never leave this computer in a copy for someone else (checked in every text file copied): home
# folder paths, plus any personal details listed, separated by commas, in the environment variable
# MUSIC_TUTOR_PRIVATE (kept out of this file, which is itself published).
PRIVATE = [r"/Users/", r"\\Users\\"] + [re.escape(x.strip()) for x in os.environ.get("MUSIC_TUTOR_PRIVATE", "").split(",")
                                      if x.strip()]


def number(which):
    """The release number for a package of this edition, or "" if there is none."""
    asked = os.environ.get("MUSIC_TUTOR_RELEASE", "").strip()
    if asked and not edition.NUMBER.fullmatch(asked):
        sys.exit("Stopped: MUSIC_TUTOR_RELEASE should be a release number such as 1.4, not %r." % asked)
    return asked or edition.release(which, ROOT)


def licence(name="LICENSE"):
    """Where a licence file is: at the top of the published source, and with the other public pages in the project itself."""
    for folder_ in (ROOT, os.path.join(os.path.dirname(ROOT), ".github", "openetude")):
        if os.path.isfile(os.path.join(folder_, name)):
            return os.path.join(folder_, name)
    sys.exit("Stopped: %s is missing. No copy goes out without its licence." % name)


def named(name, ending):
    """A download's file name: OpenEtude-Home.zip, OpenEtude-Home-Windows.exe."""
    return name.replace(" ", "-") + ending


def build(which, name, extras, settings=None):
    """Build edition `which` as dist/<name>. extras: files for the top folder, as paths. settings: settings.json's text."""
    release = number(which)                                   # (a mistake in it stops here, before anything is made)
    dest = os.path.join(OUT, name)
    shutil.rmtree(dest, ignore_errors=True)
    os.makedirs(dest)
    for f in SHARED_FILES:
        shutil.copy2(os.path.join(ROOT, f), os.path.join(dest, f))
    for f in LICENCES:
        shutil.copy2(licence(f), os.path.join(dest, f))
    for d in SHARED_DIRS + [os.path.join("editions", which)]:
        shutil.copytree(os.path.join(ROOT, d), os.path.join(dest, d), ignore=shutil.ignore_patterns(".*", "__pycache__"))
    for src in extras:
        target = os.path.join(dest, os.path.basename(src))
        if src.endswith(".bat"):                             # Windows wants CRLF line endings in batch files
            with open(src, encoding="utf-8") as a, open(target, "w", encoding="utf-8", newline="\r\n") as b:
                b.write(a.read())
        else:
            shutil.copy2(src, target)                        # keeps the .command launchers runnable (Git marks them so)
    if settings:
        with open(os.path.join(dest, "settings.json"), "w", encoding="utf-8") as f:
            f.write(settings)
    if release:
        with open(os.path.join(dest, "release.txt"), "w", encoding="utf-8") as f:
            f.write(release + "\n")
    else:
        print("Note: no release number (MUSIC_TUTOR_RELEASE), so the app won't show one.")

    if edition.present(dest) != [which]:
        shutil.rmtree(dest, ignore_errors=True)
        sys.exit("Stopped: the copy doesn't hold the %s edition alone." % which)
    if len(PRIVATE) == 2:
        print("Note: MUSIC_TUTOR_PRIVATE isn't set, so only home-folder paths are checked for personal details.")
    found = []
    for base, _, files in os.walk(dest):
        for f in files:
            if f.lower().endswith((".jpg", ".jpeg", ".png", ".mp3")):
                continue
            path = os.path.join(base, f)
            with open(path, encoding="utf-8", errors="replace") as fh:
                text = fh.read()
            for n, pat in enumerate(PRIVATE, 1):          # reported by number, so the log doesn't show the detail
                if re.search(pat, text, re.I):
                    found.append("%s: rule %d" % (os.path.relpath(path, dest), n))
    if found:
        shutil.rmtree(dest, ignore_errors=True)
        sys.exit("Stopped: personal details found in the copy:\n  " + "\n  ".join(found))
    if os.path.exists(os.path.join(dest, "data")) or os.path.exists(os.path.join(dest, "data-folder.txt")):
        sys.exit("Stopped: a data folder ended up in the copy.")

    # the zip, keeping the launchers runnable on macOS
    zpath = os.path.join(OUT, named(name, ".zip"))
    if os.path.exists(zpath):
        os.remove(zpath)
    count = 0
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for base, _, files in os.walk(dest):
            for f in sorted(files):
                path = os.path.join(base, f)
                info = zipfile.ZipInfo.from_file(path, os.path.join(name, os.path.relpath(path, dest)))
                mode = 0o755 if f.endswith(".command") else 0o644
                info.external_attr = (stat.S_IFREG | mode) << 16
                info.compress_type = zipfile.ZIP_DEFLATED
                with open(path, "rb") as fh:
                    z.writestr(info, fh.read())
                count += 1
    print("Made %s (%d files, %.1f MB)" % (os.path.basename(zpath), count, os.path.getsize(zpath) / 1e6))
    print("The unpacked copy is in %s" % dest)
    return dest


def folder(path):
    """The files directly in a folder, as paths."""
    return [os.path.join(path, f) for f in sorted(os.listdir(path)) if os.path.isfile(os.path.join(path, f)) and f != ".DS_Store"]
