@echo off
rem OpenEtude Classroom: the Start-menu tools (set-up code, start, stop, status, log, reset the admin password).
rem They need administrator rights, so this asks Windows for them first if it doesn't have them.
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -ArgumentList '%1' -Verb RunAs"
  exit /b
)
title OpenEtude Classroom
"%~dp0python\python.exe" "%~dp0app\openetude-tools.py" %1
echo.
pause
