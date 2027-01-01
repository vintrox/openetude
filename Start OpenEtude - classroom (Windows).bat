@echo off
rem Double-click to launch the CLASSROOM copy of OpenEtude: separate profiles (data\classroom) and stricter rules for classes.
rem No names on the sign-in screen, profiles only through a teacher's invite link, teachers created by the admin, passwords reset by the teacher or admin.
rem Runs on port 8800 alongside the ordinary copy, and is reachable from anywhere (the address is printed here; it changes every time).
rem Needs cloudflared:  winget install Cloudflare.cloudflared      First time: open http://localhost:8800/#/admin on this computer to create the admin account.
cd /d "%~dp0"
set PORT=8800
set PY=
where py >nul 2>nul && set PY=py -3
if not defined PY where python >nul 2>nul && set PY=python
if not defined PY (
  echo OpenEtude needs Python 3. Install it from https://www.python.org/downloads/ ^(check "Add python.exe to PATH"^), then try again.
  pause
  exit /b 1
)
start "" "http://localhost:%PORT%"
%PY% server.py %PORT% --classroom --remote
pause
