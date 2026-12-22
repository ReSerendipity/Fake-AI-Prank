# Nova launcher - start the fake-AI prank server.
#
# Usage:
#   ./start.ps1                          # default port 3000
#   ./start.ps1 -Port 8080               # custom port
#   ./start.ps1 -Password 'my-secret'    # override admin password
#   ./start.ps1 -Install                 # force npm install before start
#
# Stop the server with Ctrl+C.

param(
    [int]$Port = 0,
    [string]$Password = '',
    [switch]$Install
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host 'Error: Node.js was not found. Please install Node.js 18 or newer.' -ForegroundColor Red
    exit 1
}

$nodeVersion = (node --version)
Write-Host "Node.js version: $nodeVersion" -ForegroundColor DarkGray

if ($Install -or -not (Test-Path -LiteralPath './node_modules')) {
    Write-Host 'Installing dependencies (npm install)...' -ForegroundColor Yellow
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host 'Error: npm install failed.' -ForegroundColor Red
        exit 1
    }
}

if ($Port -gt 0) { $env:PORT = [string]$Port }
if ($Password -ne '') { $env:ADMIN_PASSWORD = $Password }

Write-Host 'Starting Nova server...' -ForegroundColor Green
npm start
