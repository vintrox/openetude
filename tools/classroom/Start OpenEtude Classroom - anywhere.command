#!/bin/zsh
# Double-click to start OpenEtude Classroom AND make it reachable from anywhere through a free Cloudflare tunnel.
# The https://....trycloudflare.com address is printed here and saved in data/remote-address.txt; it changes every time it starts.
# It needs cloudflared, Cloudflare's free program for this. If it isn't on this Mac, away.py asks whether to fetch it.
# Leave this window open while OpenEtude is in use; close it (or press Ctrl+C) to stop. See README.md.
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v python3 >/dev/null 2>&1; then echo "OpenEtude needs Python 3: install it from https://www.python.org/downloads/ and try again."; read -r; exit 1; fi
PORT=$(python3 -c "import json;print(json.load(open('settings.json')).get('port',8790))" 2>/dev/null || echo 8790)
python3 away.py --ask
(sleep 2; open "http://localhost:8799/") &   # the server control panel (it links to OpenEtude)
exec env PORT=$PORT python3 manager.py --remote
