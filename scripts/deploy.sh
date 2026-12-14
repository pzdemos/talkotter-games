#!/usr/bin/env bash
# OtterPlay 部署：构建前端 → 同步静态 → 重启服务
set -euo pipefail
cd "$(dirname "$0")/.."

echo "[1/3] build client"
npm --prefix client run build

echo "[2/3] sync dist → /var/www/talkotter-games"
mkdir -p /var/www/talkotter-games
rsync -az --delete client/dist/ /var/www/talkotter-games/
chown -R nginx:nginx /var/www/talkotter-games 2>/dev/null || chown -R www-data:www-data /var/www/talkotter-games

echo "[3/3] restart talkotter-games.service"
systemctl restart talkotter-games
sleep 1
curl -sf http://127.0.0.1:3910/healthz && echo " ← healthz ok"
