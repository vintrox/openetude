@echo off
rem Double-click to start OpenEtude Classroom for this computer AND other devices on the same network (school Wi-Fi).
rem Their address is printed in this window (https://<this computer>:<port+1>). Each device warns once about the certificate; continue.
rem If Windows Firewall asks about Python, allow it.
rem Leave this window open while OpenEtude is in use; close it to stop. See README.md.
cd /d "%~dp0"
set PY=
where py >nul 2>nul && set PY=py -3
if not defined PY where python >nul 2>nul && set PY=python
if not defined PY (
  echo OpenEtude needs Python 3. Install it from https://www.python.org/downloads/ ^(check "Add python.exe to PATH"^), then try again.
  pause
  exit /b 1
)
set PORT=8790
for /f "usebackq delims=" %%p in (`%PY% -c "import json;print(json.load(open('settings.json')).get('port',8790))"`) do set PORT=%%p
rem the server control panel (it links to OpenEtude), once it has had a moment to start
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 3; Start-Process 'http://localhost:8799/'"
%PY% manager.py --lan
pause
