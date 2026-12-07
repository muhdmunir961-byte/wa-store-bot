// free-api-config.js — konfigurasi Free API + webhook (versi free kita,
// gaya Fonnte tapi tanpa provider berbayar). SEMUA dari env saja — jangan
// letak nilai sebenar di sini.
//
// PENTING: fail ni adalah "config.js" dalam pattern forward (Fonnte-style).
// Root config.js SUDAH WUJUD sebagai config utama bot (botName, prefix,
// ownerNumber...) — jangan overwrite dia. Pattern config tinggal di sini.
// .env:
//   FREE_API_KEY=...        (wajib — tanpa ni semua POST ditolak 401)
//   FREE_API_PORT=3002      (default 3002; bridge guna 3001, jangan clash)
//   FREE_API_URL=http://localhost:3002 (URL Free API, untuk bot.js kirimViaApi)
//   WEBHOOK_PORT=3003       (default 3003; bot.js webhook)
//   OPENAI_COMPAT_URL=...   (URL model AI custom, dari .setai)
//   OPENAI_COMPAT_KEY=...   (key model AI custom — jangan paste dalam chat)
//   OPENAI_COMPAT_MODEL=... (model yang dipilih, dari .pilihai)
//   ADMIN_NO=60123456789    (nombor admin, tanpa +)
//   CHANNEL=https://whatsapp.com/channel/... (link channel, optional)
module.exports = {
  apiKey: process.env.FREE_API_KEY || '',
  port: parseInt(process.env.FREE_API_PORT || '3002', 10),
  apiUrl: (process.env.FREE_API_URL || 'http://localhost:3002').replace(/\/$/, ''),
  webhookPort: parseInt(process.env.WEBHOOK_PORT || '3003', 10),
  adminNo: process.env.ADMIN_NO || '',
  channel: process.env.CHANNEL || '',
  openai: {
    url: (process.env.OPENAI_COMPAT_URL || '').replace(/\/$/, ''),
    key: process.env.OPENAI_COMPAT_KEY || '',
    model: process.env.OPENAI_COMPAT_MODEL || '',
  },
};
