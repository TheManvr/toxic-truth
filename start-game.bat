@echo off
setlocal
cd /d "%~dp0"
set PORT=8080

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo Node.js was not found on PATH. Please install Node.js LTS or run from a terminal with Node.
  pause
  exit /b 1
)

echo Starting Toxic Truth local offline server on http://localhost:%PORT% ...
start "" /b node scripts/serve.mjs
timeout /t 2 /nobreak >nul
start "" "http://localhost:%PORT%"
echo Game opened in your browser. Close this window to stop the local server.
pause >nul
