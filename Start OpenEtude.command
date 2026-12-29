#!/bin/zsh
# Double-click to launch OpenEtude in your browser.
# This starts the OpenEtude server, which serves the app and saves profiles in the "data" folder next to this file.
cd "$(dirname "$0")"
# Profiles live in data/ here, unless data-folder.txt (one line, kept out of Git) names another folder, such as
# one that is backed up.
[ -s data-folder.txt ] && export MUSIC_TUTOR_DATA="$(head -1 data-folder.txt)"
PORT=8790
(sleep 1; open "http://localhost:$PORT") &
exec python3 server.py $PORT
