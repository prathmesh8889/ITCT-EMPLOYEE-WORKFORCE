Set-Location $PSScriptRoot
Write-Host "Starting ITCYBER Workforce OS at http://localhost:8000" -ForegroundColor Cyan
python -m http.server 8000
