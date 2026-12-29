#!/bin/zsh
# Double-click to start OpenEtude Classroom for this computer AND other devices on the same network (school Wi-Fi).
# Their address is printed in this window (https://<this computer>:<port+1>). Each device warns once about the certificate; continue.
# If macOS asks whether Python may accept incoming connections, allow it.
# Leave this window open while OpenEtude is in use; close it (or press Ctrl+C) to stop. See README.md.
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v python3 >/dev/null 2>&1; then echo "OpenEtude needs Python 3: install it from https://www.python.org/downloads/ and try again."; read -r; exit 1; fi
PORT=$(python3 -c "import json;print(json.load(open('settings.json')).get('port',8790))" 2>/dev/null || echo 8790)
(sleep 2; open "http://localhost:8799/") &   # the server control panel (it links to OpenEtude)
exec env PORT=$PORT python3 manager.py --lan
