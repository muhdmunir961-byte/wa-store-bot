# REQUIREMENTS — WA Scraper Bot + AI Full Control

## 1. Sistem (minimum)

| Keperluan | Minimum | Disyorkan |
|---|---|---|
| OS | Windows 10 / macOS 12 / Linux (Ubuntu 22.04+) | Linux / VPS |
| Node.js | 20 LTS | 22 LTS |
| npm | 10+ | 10+ |
| RAM | 512 MB | 1 GB+ (Puppeteer perlukan lebih) |
| Disk | 500 MB | 1 GB+ |
| Internet | Ya, stabil | Ya |
| Chrome / Chromium | Auto-download oleh Puppeteer | Sama |

Semak versi:
```bash
node -v   # mesti v20 ke atas
npm -v
```

## 2. Dependencies (package.json)

Pasang semua sekali:
```bash
npm install
```

| Package | Guna untuk |
|---|---|
| `@whiskeysockets/baileys` | Sambung WhatsApp (WebSocket, QR / pairing) |
| `axios` | Scraping statik (HTTP) |
| `cheerio` | Parse HTML, cari selector |
| `puppeteer` | Scraping web JS berat (Chrome headless) |
| `qrcode-terminal` | Papar QR untuk scan |
| `pino` | Logger Baileys (silent) |
| `dotenv` | Baca `.env` |

**AI tak perlukan package baru** — `ai.js` guna `fetch` bawaan Node 18+.

## 3. API Key — isi SATU saja pun cukup

| Key | Daftar di | Free? | Guna untuk |
|---|---|---|---|
| `GROQ_API_KEY` | https://console.groq.com/keys | Ya, tiada kad | **Default utama — paling laju** |
| `GEMINI_API_KEY` | https://aistudio.google.com/apikey | Ya, tiada kad | Backup — paling pandai free |
| `OPENROUTER_API_KEY` | https://openrouter.ai/keys | Ya, tiada kad | Backup ke-2 — banyak model `:free` |

Cara isi:
```bash
cp .env.example .env
# edit .env, isi GROQ_API_KEY=...
```

Jangan commit `.env` atau folder `auth/` ke GitHub. Kedua-dua dah ada dalam `.gitignore`.

## 4. Default AI (config/ai-default.js)

- **Utama:** Groq — `llama-3.1-8b-instant`
- **Backup 1:** Gemini — `gemini-3.5-flash-lite`
- **Backup 2:** OpenRouter — `google/gemma-4-31b-it:free`
- **Full control:** `controlMode: 'owner'` — hanya owner boleh suruh AI guna tool (scrape dll). Tukar ke `'all'` dalam `config/ai-default.js` kalau nak buka ke semua orang, atas risiko sendiri.
- **Auto-reply:** `autoReply: false` — AI hanya jawab bila taip `.ai`. Set `AI_AUTO_REPLY=true` dalam `.env` kalau nak AI jawab semua mesej.

## 5. Cara jalan

```bash
npm install
npm start
# Scan QR dengan WhatsApp > Linked Devices
```

Test dalam WA:
```
.ping
.scarp https://example.com/produk/123 harga
.ai berapa harga produk di https://example.com/produk/123 ?
.ai tolong scrape tajuk dari https://example.com
```

## 6. Had free (Nov 2026, semak semula sebelum guna production)

- **Groq `llama-3.1-8b-instant`:** 30 req/min, 14,400 req/hari, 500K token/hari
- **Groq `gpt-oss-20b/120b`:** 30 req/min, 1,000 req/hari, 200K token/hari
- **Gemini Flash / Flash-Lite:** free, had ikut projek dalam AI Studio
- **OpenRouter `:free`:** 20 req/min, 50 req/hari (1,000/hari lepas top-up $10 sekali)

Had boleh berubah. Kalau dapat error 429, itu maknanya habis limit — bot akan auto fallback ke provider seterusnya.
