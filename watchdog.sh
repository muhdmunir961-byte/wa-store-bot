#!/bin/bash
# Meyrn bot auto-reconnect watchdog — dipanggil cron setiap 10 minit.
# 1) Kalau Free API (port 3002) jawab di session ni -> bot hidup, keluar senyap.
# 2) Kalau tak jawab, semak data/heartbeat.json (dikongsi semua instance):
#    heartbeat segar (<3 minit) = bot hidup di instance lain -> JANGAN restart.
# 3) Heartbeat lapuk + port mati = bot betul-betul mati -> restart.
#    Guard marker elak dua instance restart serentak (<10 minit).
# JANGAN start api-server.js / bot.js berasingan — index.js start 3002+3003 sendiri.
set -u
cd /home/hatch/workspace/wa-scraper-bot || exit 1

if curl -s -m 3 http://localhost:3002/health >/dev/null 2>&1; then
  echo "healthy: port 3002 ok"
  exit 0
fi

# port 3002 mati di session ni — semak heartbeat kongsi (mtime, bukan isi JSON)
NOW=$(date +%s)
HB_FILE="data/heartbeat.json"
if [ -f "$HB_FILE" ]; then
  HB_MTIME=$(stat -c %Y "$HB_FILE" 2>/dev/null || echo 0)
  AGE=$((NOW - HB_MTIME))
  if [ "$AGE" -lt 180 ]; then
    echo "bot hidup di instance lain (heartbeat ${AGE}s lalu), skip restart"
    exit 0
  fi
  echo "heartbeat lapuk (${AGE}s), bot dianggap mati"
else
  echo "tiada heartbeat, bot dianggap mati"
fi

# guard: jangan restart kalau instance lain baru restart <10 minit lalu
MARKER="/home/hatch/workspace/meyrn-watchdog-marker.txt"
if [ -f "$MARKER" ]; then
  LAST=$(cat "$MARKER" 2>/dev/null || echo 0)
  AGE=$((NOW - LAST))
  if [ "$AGE" -lt 600 ]; then
    echo "restarted ${AGE}s ago by another instance, skipping"
    exit 0
  fi
fi
date +%s > "$MARKER"

# kill exact PID sahaja (bracket trick: grep tak match shell sendiri)
for pid in $(ps aux | grep "[n]ode index.js" | awk '{print $2}'); do kill "$pid" 2>/dev/null; done
for pid in $(ps aux | grep "[n]ode bridge-server.js" | awk '{print $2}'); do kill "$pid" 2>/dev/null; done
sleep 3
nohup node index.js > /tmp/bot-watchdog.log 2>&1 &
sleep 3
nohup node bridge-server.js >> /tmp/bot-watchdog.log 2>&1 &
sleep 25
echo "--- selepas restart:"
for p in 3001 3002 3003; do echo -n "port $p: "; curl -s -m 3 http://localhost:$p/health || echo REFUSED; echo; done
echo "RESTARTED"
