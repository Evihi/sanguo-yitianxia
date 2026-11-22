@echo off
cd /d "%~dp0"
if not exist "node_modules\.bin\vite.CMD" (
  echo Dependencies missing. Run: pnpm install --store-dir .pnpm-store
  pause
  exit /b 1
)
echo Starting Sanguo Yitianxia...
echo Open http://127.0.0.1:5173/ if the browser does not appear.
echo Keep this window open. Press Ctrl+C to stop the server.
start "" /b powershell.exe -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 3; Start-Process 'http://127.0.0.1:5173/'"
call "node_modules\.bin\vite.CMD" --host 127.0.0.1
