#!/bin/zsh
# Double-click to launch OpenEtude AND make it reachable from anywhere, e.g. your phone away from home.
# A https://….trycloudflare.com address for the phone is printed in this window (and saved in data/remote-address.txt);
# it changes every time. Anyone with the address can open the app while this window is open, so close it when you're done.
# The Mac stays awake while it runs; leave it plugged in, as closing the lid on battery still puts it to sleep.
# It needs cloudflared, Cloudflare's free program for this. If it isn't on this Mac, away.py asks whether to fetch it.
cd "$(dirname "$0")"
# Profiles live in data/ here, unless data-folder.txt (one line, kept out of Git) names another folder, such as
# one that is backed up.
[ -s data-folder.txt ] && export MUSIC_TUTOR_DATA="$(head -1 data-folder.txt)"
PORT=8790
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
python3 away.py --ask
(sleep 1; open "http://localhost:$PORT") &
exec python3 server.py $PORT --remote
