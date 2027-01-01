@echo off
rem Double-click to launch OpenEtude AND make it reachable from anywhere, e.g. your phone away from home.
rem The https://....trycloudflare.com address is printed in this window and saved in data\remote-address.txt; it changes every time.
rem Anyone with the address can open the app while this window is open. It needs cloudflared, Cloudflare's free program for this.
rem If it isn't on this computer, away.py asks whether to fetch it.
cd /d "%~dp0"
set PORT=8790
set PY=
where py >nul 2>nul && set PY=py -3
if not defined PY where python >nul 2>nul && set PY=python
if not defined PY (
  echo OpenEtude needs Python 3. Install it from https://www.python.org/downloads/ ^(check "Add python.exe to PATH"^), then try again.
  pause
  exit /b 1
)
%PY% away.py --ask
start "" "http://localhost:%PORT%"
%PY% server.py %PORT% --remote
pause
