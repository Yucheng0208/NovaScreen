@echo off
chcp 65001 >nul
rem ===== 設定（不需要的話留空）=====
rem ADMIN_PASSWORD：固定密碼（設定後網頁上不能改密碼），一般留空即可
set ADMIN_PASSWORD=
rem 預設密碼：所有新帳號（含第一次自動建立的 admin）都用這組，第一次登入時一定要改成自己的密碼
set DEFAULT_PASSWORD=a12345678
set ADMIN_IPS=
set SYNC_FROM=
set PORT=8080
rem HTTPS_PORT：分享電腦螢幕用，0 = 關閉
set HTTPS_PORT=8443
rem ================================

cd /d "%~dp0"
where node >nul 2>nul || (echo 請先安裝 Node.js：https://nodejs.org & pause & exit /b)

start "NovaScreen 星耀視界 伺服器（請勿關閉）" /min cmd /k node server.js
timeout /t 3 /nobreak >nul

set CHROME="%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist %CHROME% set CHROME="%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist %CHROME% set CHROME="%LocalAppData%\Google\Chrome\Application\chrome.exe"

rem 鎖定守護：播放視窗被關掉時，只要後台沒有解除鎖定，就自動重新開啟
:loop
if exist %CHROME% (
  start "" /wait %CHROME% --kiosk --noerrdialogs --disable-infobars --autoplay-policy=no-user-gesture-required --disable-session-crashed-bubble --disable-features=Translate --user-data-dir="%~dp0data\chrome-profile" http://localhost:%PORT%/
) else (
  start "" /wait msedge --autoplay-policy=no-user-gesture-required --kiosk http://localhost:%PORT%/ --edge-kiosk-type=fullscreen --no-first-run --user-data-dir="%~dp0data\edge-profile"
)
curl -s http://localhost:%PORT%/api/lock | find "false" >nul && goto unlocked
timeout /t 2 /nobreak >nul
goto loop

:unlocked
echo 大屏已從後台解除鎖定，播放視窗已關閉。
timeout /t 5
