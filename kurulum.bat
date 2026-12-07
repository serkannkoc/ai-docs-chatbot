@echo off
chcp 65001 >nul
cd /d "%~dp0"
title AI Docs Chatbot - Kurulum

where node >nul 2>nul
if errorlevel 1 (
  echo [HATA] Node.js bulunamadi. https://nodejs.org adresinden LTS surumunu kurup bu dosyayi tekrar calistirin.
  start https://nodejs.org/en/download
  pause
  exit /b 1
)
echo Node.js surumu:
node -v

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo.
  echo .env dosyasi olusturuldu ve Not Defteri'nde aciliyor.
  echo GEMINI_API_KEY= satirinin sonuna API anahtarinizi yapistirin, KAYDEDIN ve Not Defteri'ni kapatin.
  notepad ".env"
)

findstr /r /c:"^GEMINI_API_KEY=..*" ".env" >nul
if errorlevel 1 (
  echo.
  echo [UYARI] .env icinde GEMINI_API_KEY bos gorunuyor. Anahtari ekleyip bu dosyayi tekrar calistirin.
  pause
  exit /b 1
)

echo.
echo Paketler yukleniyor (ilk seferde 1-2 dakika surebilir)...
call npm install --no-audit --no-fund
if errorlevel 1 ( echo [HATA] npm install basarisiz. & pause & exit /b 1 )

echo.
echo Ornek dokumanlar indeksleniyor...
call npm run ingest
if errorlevel 1 ( echo [HATA] Indeksleme basarisiz. Yukaridaki hata mesajini Claude'a gonderin. & pause & exit /b 1 )

echo.
echo Sunucu baslatiliyor: http://localhost:3000
start "" /min cmd /c "timeout /t 4 >nul & start http://localhost:3000"
call npm start
pause
