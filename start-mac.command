#!/bin/bash
# ===== 設定（不需要的話留空）=====
# ADMIN_PASSWORD：固定密碼（設定後網頁上不能改密碼），一般留空即可
export ADMIN_PASSWORD=""
# 預設密碼：所有新帳號（含第一次自動建立的 admin）都用這組，第一次登入時一定要改成自己的密碼
export DEFAULT_PASSWORD="a12345678"
export ADMIN_IPS=""
export SYNC_FROM=""
export PORT=8080
# HTTPS_PORT：分享電腦螢幕用，0 = 關閉
export HTTPS_PORT=8443
# ================================

cd "$(dirname "$0")"
command -v node >/dev/null || { echo "請先安裝 Node.js：https://nodejs.org"; read; exit 1; }

node server.js &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT
sleep 2

# 鎖定守護：播放視窗被關掉時，只要後台沒有解除鎖定，就自動重新開啟
while true; do
  open -W -na "Google Chrome" --args --kiosk --noerrdialogs --autoplay-policy=no-user-gesture-required \
    --user-data-dir="$PWD/data/chrome-profile" "http://localhost:$PORT/" 2>/dev/null || { open -W "http://localhost:$PORT/"; }
  if curl -s "http://localhost:$PORT/api/lock" | grep -q false; then
    echo "大屏已從後台解除鎖定，播放視窗已關閉。"; break
  fi
  sleep 2
done
