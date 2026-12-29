@echo off
rem Double-click to run every OpenEtude test and save a report (tests\report.txt), which then opens by itself.
rem Takes about 10 minutes. Needs Node.js (https://nodejs.org), Python 3, and Chrome or Edge for the click-through part.
cd /d "%~dp0"
where node >nul 2>nul || (
  echo The tests need Node.js. Install it from https://nodejs.org, then try again.
  pause
  exit /b 1
)
node tests\all.js %*
start "" notepad tests\report.txt
