@echo off
rem Double-click to launch OpenEtude in your browser. Profiles are saved in the "data" folder next to this file.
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
start "" "http://localhost:%PORT%"
%PY% server.py %PORT%
pause
