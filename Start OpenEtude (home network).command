#!/bin/zsh
# Double-click to launch OpenEtude AND let other devices on your home Wi-Fi use it (a tablet, a second computer).
# The address for the other devices is printed in this window. Anyone on the same network can open the app while
# this is running; use the ordinary "Start OpenEtude" when you only need this computer.
cd "$(dirname "$0")"
# Profiles live in data/ here, unless data-folder.txt (one line, kept out of Git) names another folder, such as
# one that is backed up.
[ -s data-folder.txt ] && export MUSIC_TUTOR_DATA="$(head -1 data-folder.txt)"
PORT=8790
(sleep 1; open "http://localhost:$PORT") &
exec python3 server.py $PORT --lan
