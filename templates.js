// templates.js — template GRUP AI Meyrn (toko meyrn). BUKAN jualan.
// Grup ni AI-auto saja. Topup / jualan / Digiflazz adalah track BERASINGAN
// (bot store lain) — semua template jualan (katalog game, harga, order,
// bayar, promo jualan, admin jualan) dah DIBUANG dari fail ni.
// Gaya minimal plain text (citarasa Munn): no fancy font, no box drawing.
//
// PATTERN (macam forward Fonnte, tapi FREE versi kita):
//   const T = { welcome, menu, aiPrefix, groupWelcome, error, ... }
//   module.exports = T
// menu() guna style NOMBOR: [1] AI chat, [2] Lagu, [3] Fitur 300, [4] Admin/Help.
const STORE = process.env.STORE_NAME || 'Meyrn';

const T = {

  STORE,

  welcome: () => `Selamat datang ke ${STORE} — grup AI
Aku merlyn, AI grup ni. Tanya apa saja, main lagu, main game, guna tools.

Taip .menu untuk menu
Taip .ai <soalan> untuk tanya AI
Taip .fitur untuk senarai 300 command`,

  menu: () => `${STORE} - menu grup AI

[1] AI chat
- .ai <soalan> - tanya AI apa saja (jawab ikut bahasa soalan: BM / Indonesia / English)
- reply mesej jawapan AI untuk follow-up (tak perlu taip .ai lagi)
- hantar foto dengan caption .ai baca foto ni - AI baca foto tu
- .bahasa [ms|id|en] - bahasa default grup

[2] Lagu
- .play <lagu> - lagu penuh + video penuh, main terus dalam WA
- .yt <lagu> - sama macam .play
- .lirik <lagu> - lirik dalam chat
- .top / .top indo - lagu trending
- .karaoke <lagu> - lirik + preview audio

[3] Fitur 300
- .fitur [n] - senarai semua 300 command
- .catalog - katalog butang ikut kategori
- .help - menu penuh
- .game teka nombor - teka nombor 1-100
- .tebak <kategori> - teka buah / haiwan / negara
- .panel / .main - panel canvas + soundboard

[4] Admin / Help
- .ai status - tengok provider AI mana yang on
- Lain-lain: .scarp <url> | .cari <soalan> | .berita | .cuaca <bandar> | .qr <teks> | .translate <teks> | .tulis <teks> | .humanize <teks>`,

  katalog: () => `${STORE} - katalog fitur (bukan jualan)

Grup ni ada 300 command, ikut kategori:
1. Lagu - .play .lirik .top .karaoke .queue .sound
2. Game - .game teka nombor .tebak .math .truth .dare
3. Tools - .kira .qr .short .translate .cuaca .kurs .crypto .emas .tts
4. Student - .humanize .tulis .ringkas .tugasan .jadual saya .nota saya
5. Bisnes - .bisnes .produk saya .invoice .meet
6. Indo - .lagu indo .nama indo .cuaca indo .jadwal sholat
7. Info - .movie .anime .meme .berita .joke .quote .fakta
8. Grup - .simpan .ingat .reminder .poll .afk .tagall

Taip .fitur untuk senarai penuh, atau .catalog untuk butang kategori.`,

  aiHelp: () => `Cara guna AI grup ni

- .ai <soalan> - tanya apa saja
  contoh: .ai buatkan pantun tentang kopi
- Reply mesej jawapan AI - sambung tanya tanpa taip .ai lagi
- Hantar foto + caption .ai baca foto ni - AI baca isi foto
- AI jawab ikut bahasa soalan: BM, Indonesia, English
- .bahasa id - set bahasa default grup ke Indonesia
- .ai status - tengok provider AI mana yang on

AI ingat perbualan: 6 chat terakhir kau + 10 chat terakhir grup.`,

  musicHelp: () => `Cara main lagu

- .play <nama lagu> - audio penuh + video penuh, main terus dalam WA
  contoh: .play oliviarodrigo the cure
- .yt <nama lagu> - sama macam .play
- .ai nak lagu <nama lagu> - AI cari + hantar audio + video sekali
- .lirik <lagu> - lirik dalam chat
- .karaoke <lagu> - lirik + preview audio
- .queue - tengok lagu dalam queue
- .top - lagu trending minggu ni

Nota: download YouTube boleh langgar ToS YouTube — guna atas risiko sendiri.`,

  closing: () => `Ok, jumpa lagi nanti.
Ada apa-apa, taip .ai <soalan> atau .menu.`,

  // Prefix untuk jawapan AI (gaya forward: aiPrefix).
  // Plain text saja — no fancy font.
  aiPrefix: (jawapan) => `merlyn:\n\n${jawapan}`,

  groupWelcome: (nama) => `Selamat datang ${nama || ''} ke ${STORE} — grup AI
Aku merlyn, AI grup ni. Tanya apa saja, main lagu, main game, guna tools.

Taip .menu untuk menu
Taip .ai <soalan> untuk tanya AI`,

  admin: () => `Admin akan balas sekejap lagi.
Taip .menu untuk menu grup AI.`,

  // String, bukan function — guna terus: T.error
  error: 'Maaf, sistem error jap. Cuba lagi atau taip .menu',

  // Panduan cara guna command — T-object pattern (dipakai .panduan + .ai cara guna).
  // guide: { name, cat, usage, example, desc }
  panduan: (g) => `Panduan: .${g.name} [${g.cat}]

Cara guna:
${g.usage}

Contoh:
${g.example}

${g.desc || ''}

Reply mesej hasil fitur untuk sambung (contoh: reply senarai .beasiswa dengan nama beasiswa).
Taip .panduan <command> untuk panduan command lain, atau .fitur untuk senarai semua.`,

  panduanNotFound: (name) => `Command ".${name}" tak jumpa.

Taip .fitur untuk senarai semua command, atau .panduan <command> untuk command lain.
Contoh: .panduan play | .panduan beasiswa | .panduan loker`,
};

module.exports = T;
