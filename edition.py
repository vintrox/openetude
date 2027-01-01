"""Which OpenEtude this is: the home edition or the classroom edition.

They are two apps built from the same lessons and code. What belongs to only one of them is in its own folder:
    editions/home/web/         its guides, its name and its settings for the browser (js/edition.js)
    editions/classroom/web/    the same for schools
A packaged copy (tools/build_home.py, tools/build_classroom.py) holds only one of those folders, and that is what makes
it a home or a classroom copy: no setting, flag or damaged file can turn one into the other. The project's own folder
holds both; there "--classroom" (or {"classroom": true} in settings.json) chooses, and home is the default.

A data folder belongs to one edition too (see claim). Standard library only.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
NAMES = ("home", "classroom")
MARK = "edition.txt"                                  # in the data folder: which edition's profiles these are
NUMBER = re.compile(r"\d{1,3}(\.\d{1,3}){1,2}")         # what a release number looks like: 1.4 or 1.4.1


class WrongEdition(Exception):
    """The data folder belongs to the other edition."""


def read_settings(root=ROOT):
    """settings.json, or {} if there isn't one. One that can't be read stops OpenEtude: guessing could open a school's
    copy with the wrong web address, port or data folder."""
    path = os.path.join(root, "settings.json")
    try:
        with open(path, encoding="utf-8-sig") as f:      # (Windows Notepad may add an invisible mark at the start)
            value = json.load(f)
        if not isinstance(value, dict):
            raise ValueError("it should start with { and end with }")
        return value
    except FileNotFoundError:
        return {}
    except (ValueError, OSError) as err:
        sys.exit("OpenEtude has not started: settings.json could not be read (%s).\nCorrect it, then start OpenEtude again. Nothing was changed." % err)


def web(name, root=ROOT):
    return os.path.join(root, "editions", name, "web")


def present(root=ROOT):
    """The editions this copy holds: one in a packaged copy, both in the project's own folder."""
    return [n for n in NAMES if os.path.isfile(os.path.join(web(n, root), "js", "edition.js"))]


def release(which, root=ROOT):
    """Which release this copy of an edition is, from its release.txt: "1.5". The two editions are separate apps, each with releases and
    numbers of its own; no number is for both. A package holds one edition, and just its number (tools/build_edition.py). The published
    source holds both, and names the one it was released for: "home 1.5"; the other has no number there. The home site gets every change as
    soon as it is made, each with a number of its own: "1.5.1", "1.5.2". "" in the project's own folder, in a package made by hand without
    a number, and for anything that isn't such a number."""
    try:
        with open(os.path.join(root, "release.txt"), encoding="utf-8") as f:
            text = f.read(80).strip()
    except (OSError, UnicodeDecodeError):
        return ""
    name, _, number = text.rpartition(" ")
    if name != which and (name or len(present(root)) > 1):
        return ""
    return number if NUMBER.fullmatch(number) else ""


def choose(args, settings, root=ROOT):
    """(edition, packaged): which edition to run, and whether this copy holds only that one."""
    here = present(root)
    if not here:
        sys.exit("OpenEtude has not started: its editions folder is missing. Copy the whole OpenEtude folder again (keep your data folder).")
    asked = [n for n in NAMES if "--" + n in args] + (["classroom"] if settings.get("classroom") is True else [])
    if len(here) == 1:
        wrong = [n for n in asked if n != here[0]]
        if wrong:
            sys.exit("OpenEtude has not started: this is the %s edition, but it was asked to run as the %s edition.\nThey are separate apps: use the %s edition's own copy for that." % (here[0], wrong[0], wrong[0]))
        return here[0], True
    return asked[0] if asked else "home", False


def owner(data):
    """Which edition's profiles a data folder holds; None for a new folder. One from before 2026-12-23 has no mark: it is
    the classroom edition's if a school was set up in it, and the home edition's if it holds profiles without that."""
    try:
        with open(os.path.join(data, MARK), encoding="utf-8") as f:
            name = f.read().strip()
        if name in NAMES:
            return name
    except (FileNotFoundError, UnicodeDecodeError):
        pass
    has = lambda f: os.path.exists(os.path.join(data, f))
    if has("classroom-settings.json"):
        try:
            with open(os.path.join(data, "classroom-settings.json"), encoding="utf-8") as f:
                done = json.load(f).get("setup_done") is True
        except (ValueError, AttributeError):
            done = True                                  # damaged: still a school's (classroom.py says so, and stops)
        # Not set up: a new school's folder, or a home folder that a classroom copy was once started on by mistake.
        return "classroom" if done or not (has("profiles.json") or has("home-accounts.json")) else "home"
    return "home" if has("profiles.json") or has("home-accounts.json") else None


def claim(data, name):
    """Stop if the folder holds the other edition's profiles; otherwise note that it is this edition's."""
    theirs = owner(data)
    if theirs and theirs != name:
        raise WrongEdition("the data folder %s belongs to the %s edition, and this is the %s edition. Each needs a data folder of its own. "
                           "Nothing was changed. (If you are sure it is the %s edition's, put the word %s in a file called %s in that folder.)" % (data, theirs, name, name, name, MARK))
    path = os.path.join(data, MARK)
    if not theirs or not os.path.exists(path):
        with open(path, "w", encoding="utf-8") as f:
            f.write(name + "\n")


def for_one(users, people):
    """Is this home copy for one person, without any accounts (True), or does everybody sign in (False)? `people` is what was chosen while
    installing: "one", "several", or nothing if nobody has been asked. None: it still has to be asked, because there is nobody here yet, or
    only what somebody practised without an account (put back from a backup). As soon as two people are here, everybody signs in, whatever
    was chosen."""
    mine = [r for r in users.values() if r.get("role") != "admin"]
    if len(mine) > 1 or people == "several":
        return False
    if people == "one":
        return True
    return None if all(r.get("open") for r in users.values()) else False
