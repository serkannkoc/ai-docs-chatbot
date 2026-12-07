@echo off
chcp 65001 >nul
cd /d "%~dp0"
title AI Docs Chatbot - Sunucu
echo 3000 portundaki eski sunucu kapatiliyor (varsa)...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"
timeout /t 1 >nul
echo Sunucu baslatiliyor: http://localhost:3000
start "" /min cmd /c "timeout /t 4 >nul & start http://localhost:3000"
call npm start
pause
