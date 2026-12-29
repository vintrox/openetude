#!/usr/bin/env python3
"""Make a stand-alone copy of the home edition.

    python3 tools/build_home.py          (on Windows: py tools\\build_home.py)

Writes dist/OpenEtude Home/ and dist/OpenEtude-Home.zip: the app with the home edition's guide only, its
launchers for macOS and Windows, and a README (tools/home/). What is checked before it is packed: see build_edition.py.
"""
import os

import build_edition

NAME = "OpenEtude Home"
DEST = os.path.join(build_edition.OUT, NAME)
KIT = os.path.join(build_edition.ROOT, "tools", "home")


def main():
    launchers = [f for f in build_edition.folder(build_edition.ROOT) if f.endswith((".command", ".bat"))
                 and "classroom" not in f.lower() and "run tests" not in f.lower()]
    build_edition.build("home", NAME, launchers + build_edition.folder(KIT))


if __name__ == "__main__":
    main()
