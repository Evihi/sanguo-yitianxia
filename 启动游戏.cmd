@echo off
cd /d "%~dp0"
if not exist "node_modules\.bin\vite.CMD" (
  echo Dependencies missing. Run: pnpm install --store-dir .pnpm-store
  pause
  exit /b 1
)
echo Starting Sanguo Yitianxia...
echo Local address: http://127.0.0.1:5173/
echo Keep this window open while playing. Run this file again next time.
echo If the browser does not open automatically, copy the address above.
call "node_modules\.bin\vite.CMD" --host 127.0.0.1 --port 5173 --strictPort --open
if errorlevel 1 (
  echo Game server failed to start. Check whether port 5173 is occupied.
  pause
)
