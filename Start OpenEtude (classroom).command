#!/bin/zsh
# Double-click to launch the CLASSROOM copy of OpenEtude: separate profiles (in data/classroom) and stricter rules
# for classes. There is no list of names on the sign-in screen, profiles are created only through a teacher's invite
# link, the admin creates the teacher accounts, and passwords are reset by a student's teacher or the admin.
# It runs on port 8800 and can run at the same time as the ordinary "Start OpenEtude".
# It is also reachable from anywhere, so students can use it at home: the https://….trycloudflare.com address is
# printed in this window (and saved in data/classroom/remote-address.txt). It changes every time, so teachers should
# copy their invite link again after a restart. Needs cloudflared, installed once with:  brew install cloudflared
# First time: open http://localhost:8800/#/admin on this computer to create the admin account.
cd "$(dirname "$0")"
# Profiles live in data/ here, unless data-folder.txt (one line, kept out of Git) names another folder, such as
# one that is backed up.
[ -s data-folder.txt ] && export MUSIC_TUTOR_DATA="$(head -1 data-folder.txt)/classroom"
PORT=8800
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
(sleep 1; open "http://localhost:$PORT") &
exec python3 server.py $PORT --classroom --remote
