@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 and Docker Desktop first, then double-click Start-Harbour.cmd again.
  pause
  exit /b 1
)
node start.mjs
if errorlevel 1 (
  pause
  exit /b 1
)
start "" "http://localhost:3000"
