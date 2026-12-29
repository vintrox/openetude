#!/bin/zsh
# Double-click to start OpenEtude with its server control panel (http://localhost:8798, this Mac only).
# The panel starts, stops and restarts OpenEtude, turns the phone address (Cloudflare tunnel) and home-network
# access on and off, shows CPU, memory and the log, and makes and restores backups. Its choices are remembered.
# The first time, the phone address is switched on. Close this window (or press Ctrl+C) to stop both.
cd "$(dirname "$0")"
# Profiles live in data/ here, unless data-folder.txt (one line, kept out of Git) names another folder, such as
# one that is backed up.
[ -s data-folder.txt ] && export MUSIC_TUTOR_DATA="$(head -1 data-folder.txt)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
(sleep 2; open "http://localhost:8798/") &
exec python3 manager.py --home --remote
