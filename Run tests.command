#!/bin/zsh
# Double-click to run every OpenEtude test and save a report. Takes about 10 minutes; nothing needs to be running
# first, and your profiles are not touched. When it finishes, the report (tests/report.txt) opens by itself.
#
# Faster versions, from a terminal in this folder:
#   node tests/all.js --quick     about 8 minutes (clicks through every tenth lesson)
#   node tests/all.js --no-ui     about 4 minutes (no click-through tests)
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node tests/all.js "$@"
open -e tests/report.txt
