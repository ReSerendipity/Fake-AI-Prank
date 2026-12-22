@echo off
REM Nova launcher - double-click to start the fake-AI prank server.
REM
REM Usage:
REM   start.bat                        (default port 3000)
REM   start.bat -Port 8080            (custom port)
REM   start.bat -Password "my-secret" (override admin password)
REM
REM Requires: Node.js 18+ and PowerShell (5.1 or 7).

setlocal
title Nova - fake AI prank server
cd /d "%~dp0"

set "SCRIPT=%~dp0start.ps1"

where pwsh >nul 2>nul && (
    pwsh -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT%" %*
    goto :finish
)

where powershell >nul 2>nul && (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT%" %*
    goto :finish
)

echo Error: PowerShell was not found on this machine.
echo Please install PowerShell, or run "npm start" manually in this folder.
pause
exit /b 1

:finish
if errorlevel 1 (
    echo.
    echo Server exited with an error. Press any key to close this window.
    pause >nul
)
exit /b %errorlevel%
