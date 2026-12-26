@echo off
setlocal
cd /d "%~dp0"

if not exist node_modules (
  echo Installing dependencies...
  call npm.cmd ci
  if errorlevel 1 (
    echo.
    echo Dependency installation failed. Check the messages above.
    pause
    exit /b 1
  )
)

echo Starting Skill Pool at http://127.0.0.1:5173/ ...
call npm.cmd run dev
if errorlevel 1 (
  echo.
  echo The dev server exited with an error.
  pause
)
