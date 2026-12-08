@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 20 or newer was not found.
  echo Install Node.js, then run this file again.
  pause
  exit /b 1
)
where npm >nul 2>&1
if errorlevel 1 (
  echo npm was not found. Reinstall Node.js with npm included.
  pause
  exit /b 1
)
if not exist "node_modules\busboy\package.json" (
  echo Installing required packages. Please wait...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo Package installation failed. Check your internet connection.
    pause
    exit /b 1
  )
)
if not exist ".env" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-local.ps1"
  if errorlevel 1 (
    echo Could not create the local admin password.
    pause
    exit /b 1
  )
)
set BYTEX_OPEN_BROWSER=1
set HOST=127.0.0.1
call npm start
if errorlevel 1 echo Server stopped with an error. Read the message above.
pause
