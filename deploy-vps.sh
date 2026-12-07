#!/bin/bash
# Deploy bot direct kat VPS (bypass Coolify UI) — 1 command saja
# Cara guna kat VPS / Coolify terminal:
#   1. git clone <repo-kau> && cd wa-scraper-bot
#   2. cp .env.example .env && nano .env  (isi OWNER_NUMBER, DIGIFLAZZ_*, dll)
#   3. bash deploy-vps.sh
# Lepas tu tengok log untuk QR / pairing code: docker logs -f wa-store-bot
set -e
docker build -t wa-store-bot .
docker rm -f wa-store-bot 2>/dev/null || true
docker run -d --name wa-store-bot --restart unless-stopped \
  -v wa-store-bot-auth:/app/auth \
  -v wa-store-bot-data:/app/data \
  --env-file .env \
  wa-store-bot
echo "Bot jalan. Tengok QR/code: docker logs -f wa-store-bot"
