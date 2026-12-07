# Host bot ni (Coolify)

Muse VM tak boleh host 24/7 — VM ni temporary. Host kat Coolify / VPS kau.

## 1. Push code
Repo: buat repo private baru (contoh `wa-store-bot`), push folder ni.
JANGAN push `.env`, `auth/`, `data/` — dah dalam .gitignore / .dockerignore.

## 2. Coolify — New Service > Dockerfile
- Build Pack: Dockerfile
- Port: tak perlu expose (bot ni tak serve HTTP)
- Volumes (PENTING, kalau tak sesi + authorized grup hilang tiap redeploy):
  - `/app/auth`
  - `/app/data`
- Restart: Always / Unless stopped

## 3. Env vars (Coolify > Environment Variables, runtime-only)
```
OWNER_NUMBER=60123456789@s.whatsapp.net
STORE_NAME=Meyrn
DIGIFLAZZ_USERNAME=
DIGIFLAZZ_API_KEY=
DIGIFLAZZ_TESTING=false
DIGIFLAZZ_IDR_TO_RM=0.00028
DIGIFLAZZ_MARKUP_PCT=10
DIGIFLAZZ_DUITNOW=0123456789 Maybank - Nama Store
```
Optional, kalau QR dalam log susah scan:
```
WA_PAIRING_CODE_PHONE=60123456789
```
(nombor bot, tanpa + — bot print 8-digit code dalam log)

## 4. Link WhatsApp
Deploy > tengok Logs:
- Cara QR: scan QR dalam log dengan WhatsApp nombor store > Linked Devices
- Cara pairing code: WhatsApp > Linked Devices > Link with phone number > masuk 8-digit code dari log
Sesi simpan dalam volume `/app/auth` — lepas ni tak payah scan lagi selagi volume tak delete.

## 5. Authorize grup pertama
- Invite nombor bot masuk grup pertama kau
- Dalam grup tu, kau (owner) taip: `.auth`
- Bot auto-detect nama grup, reply "grup authorized"
- Baru test: `.ping`, `.menu`, `.games`

## 6. Grup lain
Ulang step 5 kat grup lain — owner `.auth` dalam grup tu.

Command owner:
- `.groups` — senarai grup authorized
- `.unauth` — buang authorization grup tu
- `.saldo` — baki Digiflazz

Nota:
- No DM: bot ignore semua DM senyap. Hanya grup authorized saja dilayan.
- Kalau bot kena logout / QR expire, delete volume `/app/auth` saja, deploy semula, scan balik.
- Jangan share folder `auth/` — tu sama macam bagi akses WA bot.
