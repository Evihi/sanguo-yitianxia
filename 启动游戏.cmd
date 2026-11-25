@echo off
setlocal
cd /d "%~dp0"
echo Starting Sanguo Yitianxia at http://127.0.0.1:5173/
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-game.ps1"
if errorlevel 1 (
  echo.
  echo Startup failed. Read the message above, then press any key to close.
  pause >nul
  exit /b 1
)
