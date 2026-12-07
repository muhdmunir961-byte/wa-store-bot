// free-api-config.js — konfigurasi Free API (versi free kita, gaya Fonnte tapi
// tanpa provider berbayar). SEMUA dari env saja — jangan letak nilai sebenar di sini.
// (Nota: config.js sedia ada ialah config bot utama — fail ni berasingan supaya
// tak overwrite config bot.)
// .env:
//   FREE_API_KEY=...        (wajib — tanpa ni semua POST ditolak 401)
//   FREE_API_PORT=3002      (default 3002; bridge guna 3001, jangan clash)
//   ADMIN_NO=60123456789    (nombor admin, tanpa +)
//   CHANNEL=https://whatsapp.com/channel/... (link channel, optional)
module.exports = {
  apiKey: process.env.FREE_API_KEY || '',
  port: parseInt(process.env.FREE_API_PORT || '3002', 10),
  adminNo: process.env.ADMIN_NO || '',
  channel: process.env.CHANNEL || '',
};
