#!/usr/bin/env python3
"""Make a stand-alone copy of the classroom edition to give to a school.

    python3 tools/build_classroom.py          (on Windows: py tools\\build_classroom.py)

Writes dist/OpenEtude Classroom/ and dist/OpenEtude-Classroom.zip: the app with the classroom edition's guides
only, launchers for macOS and Windows, a Dockerfile for a school server, and a README for whoever sets it up (all kept in
tools/classroom/). What is checked before it is packed: see build_edition.py.
"""
import json
import os

import build_edition

NAME = "OpenEtude Classroom"
OUT = build_edition.OUT
DEST = os.path.join(OUT, NAME)
KIT = os.path.join(build_edition.ROOT, "tools", "classroom")            # the README, Dockerfile and launchers written for the school


def main():
    settings = {"classroom": True, "port": 8790, "data": "data", "listen": "127.0.0.1", "hosts": []}
    build_edition.build("classroom", NAME, build_edition.folder(KIT), json.dumps(settings, indent=2) + "\n")


if __name__ == "__main__":
    main()
