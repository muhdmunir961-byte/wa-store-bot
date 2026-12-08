#!/bin/bash
# Install k6 + load test site sendiri. Guna kat VPS / Coolify terminal (root).
# Cara: curl -sSL https://raw.githubusercontent.com/muhdmunir961-byte/wa-store-bot/main/k6-setup/install-k6.sh | bash -s -- https://kyuurzy.com 100 60s
# Argumen: [url] [vus] [durasi] — contoh: bash install-k6.sh https://kyuurzy.com 100 60s
set -e
TARGET="${1:-https://merlynn.web.id}"
VUS="${2:-50}"
DUR="${3:-60s}"
cd "$(dirname "$0")"
if [ ! -f test-site.js ]; then
  echo "Download test-site.js..."
  curl -sSL -o test-site.js https://raw.githubusercontent.com/muhdmunir961-byte/wa-store-bot/main/k6-setup/test-site.js
fi
if ! command -v k6 >/dev/null 2>&1; then
  echo "Install k6..."
  apt-get update -qq
  apt-get install -y -qq gnupg ca-certificates curl
  curl -s https://dl.k6.io/key.gpg | gpg --dearmor -o /usr/share/keyrings/k6-archive-keyring.gpg
  echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | tee /etc/apt/sources.list.d/k6.list >/dev/null
  apt-get update -qq
  apt-get install -y -qq k6
fi
k6 version
echo "Test: $TARGET | $VUS VUs | $DUR"
k6 run -e TARGET="$TARGET" -e VUS="$VUS" -e DUR="$DUR" test-site.js
