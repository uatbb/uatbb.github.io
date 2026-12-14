@echo off
setlocal
cd /d "%~dp0"
title الأرشيف الذكي - Cloudflare Tunnel

echo ============================================
echo   الأرشيف الذكي - جامعة عين تموشنت
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js غير مثبت. ثبته من https://nodejs.org
  pause
  exit /b 1
)

start "" http://localhost:8899/semantic-archive/
node "%~dp0semantic-archive\tunnel.js"

pause
