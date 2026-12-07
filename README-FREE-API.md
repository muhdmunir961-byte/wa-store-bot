# Free API — versi free kita (gaya Fonnte, tanpa provider berbayar)

Bot Baileys yang sama, tapi boleh dihantar mesej dari luar (script, cron, website)
macam API berbayar — 1 line saja. Tiada yuran bulanan, tiada token pihak ketiga.

## Jujur dulu

- Ni API **kita sendiri**, jalan atas socket Baileys bot. Kalau bot mati / VM restart,
  API ni pun mati — restart bot, dia hidup balik.
- Masih guna session Baileys (bukan official WhatsApp API), jadi risiko ban sama
  macam bot biasa — cuma tak payah bayar sesiapa.

## Setup

1. Dalam `.env` (bot):
   ```
   FREE_API_KEY=buat-satu-key-rawak-yang-panjang
   FREE_API_PORT=3002
   ```
   Tanpa `FREE_API_KEY`, semua POST ditolak 401.
2. Restart bot. Log akan tunjuk `✅ Free API jalan di port 3002`.
3. Port bridge Muse ialah 3001 — Free API guna 3002, jangan clash.

## Guna

Ganti `KEY` dengan FREE_API_KEY kau, dan `TARGET` dengan JID grup / nombor
(contoh grup toko meyrn: `120363429604436653@g.us`, nombor: `60123456789@s.whatsapp.net`).

```bash
# Health check (public, tak perlu key)
curl http://localhost:3002/health

# Hantar teks — 1 line, macam Fonnte
curl -X POST http://localhost:3002/send \
  -H "x-api-key: KEY" -H "Content-Type: application/json" \
  -d '{"target":"120363429604436653@g.us","message":"hi semua"}'

# Hantar media (gambar/audio/video) dari URL
curl -X POST http://localhost:3002/send-media \
  -H "x-api-key: KEY" -H "Content-Type: application/json" \
  -d '{"target":"120363429604436653@g.us","url":"https://example.com/gambar.jpg","caption":"ni gambar","type":"image"}'

# Senarai template Meyrn
curl http://localhost:3002/templates

# Hantar template grup AI (welcome / menu / katalog / aiHelp / musicHelp / closing)
# Nota: template JUALAN (order, bayar, harga, promo) dah dibuang — grup ni
# AI-auto saja, jualan/topup adalah track berasingan.
curl -X POST http://localhost:3002/template \
  -H "x-api-key: KEY" -H "Content-Type: application/json" \
  -d '{"target":"120363429604436653@g.us","name":"menu"}'
```

## Endpoint

| Method | Path | Auth | Body |
|---|---|---|---|
| GET | /health | tidak | — |
| GET | /templates | tidak | — |
| POST | /send | x-api-key | {target, message} |
| POST | /send-media | x-api-key | {target, url\|filePath, caption, type: image\|audio\|video\|file} |
| POST | /template | x-api-key | {target, name, args} |

Error: `401 bad_api_key` (key salah), `401 free_api_key_not_set` (FREE_API_KEY
tak set dalam .env), `400` (body tak lengkap), `500` (gagal hantar, mesej error
dalam `error`).

## Fail

- `send.js` — `kirim(target, pesan)` + `kirimMedia(...)`, init dengan socket bot
- `api-server.js` — HTTP server (Node http saja, tiada express)
- `free-api-config.js` — baca env (FREE_API_KEY, FREE_API_PORT, ADMIN_NO, CHANNEL)
- `templates.js` — template grup AI Meyrn (bukan jualan)
