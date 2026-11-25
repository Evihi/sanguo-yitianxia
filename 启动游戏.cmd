@echo off
cd /d "%~dp0"
if not exist "node_modules\.bin\vite.CMD" (
  echo Dependencies missing. Run: pnpm install --store-dir .pnpm-store
  pause
  exit /b 1
)
echo Starting Sanguo Yitianxia...
echo The actual local address will appear below after Vite starts.
echo If port 5173 is busy, Vite will choose the next available port.
echo Keep this window open while playing. Run this file again next time.
echo If the browser does not open automatically, copy the Local address printed by Vite.
call "node_modules\.bin\vite.CMD" --host 127.0.0.1 --port 5173 --open
if errorlevel 1 (
  echo Game server failed to start. Check the error above.
  pause
)
