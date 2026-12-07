@echo off
title Hikvision Attendance Watcher
cd /d "%~dp0"

:loop
echo [%date% %time%] Starting Hikvision watcher (npm run hikvision:watch)...
call npm run hikvision:watch
echo [%date% %time%] Watcher exited with code %errorlevel%. Restarting in 5 seconds...
timeout /t 5 /nobreak >nul
goto loop
