@echo off
title Hikvision RFID -> AJS Portal Bridge
cd /d "%~dp0"

echo Starting Chrome (with remote debugging on port 9333) for AJS Portal...
set "CHROME_EXE="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "CHROME_EXE=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined CHROME_EXE if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "CHROME_EXE=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined CHROME_EXE if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "CHROME_EXE=%LocalAppData%\Google\Chrome\Application\chrome.exe"

if defined CHROME_EXE (
  start "" "%CHROME_EXE%" --remote-debugging-port=9333 --user-data-dir="%~dp0.chrome-ajs-profile" "https://ajsapplications.jameasaifiyah.org/OneLogin/login?a=imt"
) else (
  echo [WARN] Chrome not found in standard paths. Please launch Chrome manually with:
  echo        chrome.exe --remote-debugging-port=9333 --user-data-dir="%~dp0.chrome-ajs-profile"
)

echo.
echo Log into AJS in the Chrome window and open the Student Attendance Sticker page.
echo Watching Hikvision for RFID card scans...
echo.

:loop
call npm run hikvision:ajs
echo [%date% %time%] Bridge exited with code %errorlevel%. Restarting in 5 seconds...
timeout /t 5 /nobreak >nul
goto loop
