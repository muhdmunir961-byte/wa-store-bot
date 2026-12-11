// command-catalog.js — katalog SEMUA command bot (real + registry 190).
// Setiap command WAJIB ada: name, cat (kategori), usage, example, desc.
// Dipakai .panduan <command>, .fitur, .help, dan .ai cara guna <command>.
// Kategori: AI, Lagu, Musik, Games, Tools, Info, Fun, Student, Bisnes, Kerjaya,
// Indo, Group, Umum (sistem), Store (track Digiflazz berasingan).
const REG = require('./extra-features');

// [name, cat, usage, example, desc]
const REAL = [
  // ---- AI ----
  ['ai', 'AI', '.ai <soalan>', '.ai buatkan pantun tentang kopi', 'Tanya AI apa saja (Muse bridge -> custom -> Gemini -> Groq). Reply jawapan AI untuk follow-up.'],
  ['setai', 'AI', '.setai <url> <api-key>', '.setai https://api.contoh.com/v1 sk-xxx', 'Owner: sambung custom AI OpenAI-compatible. Mesej key auto-padam.'],
  ['pilihai', 'AI', '.pilihai <nombor|model-id>', '.pilihai 1', 'Owner: pilih model custom AI.'],
  ['hapusai', 'AI', '.hapusai', '.hapusai', 'Owner: padam custom AI dari .env.'],
  ['autoupdate', 'AI', '.autoupdate [on|off]', '.autoupdate on', 'Owner: auto-update bot dari GitHub setiap 30 minit.'],
  ['bahasa', 'AI', '.bahasa [ms|id|en]', '.bahasa id', 'Tengok / tukar bahasa default grup untuk .ai.'],
  ['humanize', 'AI', '.humanize <teks>', '.humanize Teks ini ditulis oleh AI.', 'Tulis semula teks gaya manusia natural (AI). Max 2000 aksara.'],
  ['ringkas', 'AI', '.ringkas <teks>', '.ringkas <teks panjang>', 'Ringkas teks jadi 3-5 bullet penting (AI). Max 2000 aksara.'],
  ['panduan', 'AI', '.panduan <command>', '.panduan play', 'Panduan cara guna mana-mana command (cara guna + contoh + kategori).'],
  // ---- Lagu ----
  ['dl', 'Tools', '.dl <url>', '.dl https://vt.tiktok.com/xxx', 'Download video/audio dari ribuan site (yt-dlp): TikTok, IG, X, FB, YouTube, Reddit. Maks 50MB.'],
  ['stalk', 'Games', '.stalk <game> <id> [zone]', '.stalk mlbb 1114917746 13486', 'Cek nickname dari ID game: MLBB, MCGG, PUBG, FF, CODM, Valorant, Genshin, HSR, dll.'],
  ['sherlock', 'Tools', '.sherlock <username>', '.sherlock torvalds', 'Semak username wujud di 30 platform sosial (profil public saja).'],
  ['play', 'Lagu', '.play <lagu>', '.play oliviarodrigo the cure', 'Main lagu penuh (audio MP3 + video MP4) terus dalam WA. Max 10 minit / 50MB.'],
  ['yt', 'Lagu', '.yt <lagu>', '.yt fire bts', 'Sama macam .play.'],
  ['lirik', 'Lagu', '.lirik <tajuk> [- artis]', '.lirik lover girl laufey', 'Lirik lagu dalam chat (LRCLIB, free).'],
  ['top', 'Lagu', '.top', '.top', 'Top 10 lagu minggu ni (iTunes US).'],
  ['karaoke', 'Lagu', '.karaoke <lagu>', '.karaoke drivers license', 'Lirik + preview audio 30 saat.'],
  ['queue', 'Lagu', '.queue', '.queue', 'Tengok lagu dalam queue (bila bot tengah download lagu lain).'],
  ['sound', 'Lagu', '.sound [nama]', '.sound coin', 'Main sound effect (coin, success, jump, ding, airhorn).'],
  ['tebaklagu', 'Games', '.tebaklagu', '.tebaklagu', 'Teka lagu dari preview 30 saat. Jawab .jawab <tajuk>.'],
  // ---- Musik (gitar) ----
  ['gitar', 'Musik', '.gitar <lagu> | .gitar chord <nama> | .gitar scale <nama> [root]', '.gitar wonderwall', 'Chord + lirik lagu (Ultimate Guitar). Reply untuk transpose. .gitar chord C = diagram chord, .gitar scale pentatonic minor A = skala.'],
  ['chord', 'Musik', '.chord <lagu>', '.chord wonderwall', 'Alias .gitar — chord lagu.'],
  ['tab', 'Musik', '.tab <lagu>', '.tab wonderwall', 'Tab gitar lagu (Ultimate Guitar).'],
  ['tuning', 'Musik', '.tuning', '.tuning', 'Standard tuning + cara tune gitar (kaedah fret 5).'],
  ['capo', 'Musik', '.capo [fret]', '.capo 2', 'Panduan capo + jadual transpose ikut fret.'],
  // ---- Games ----
  ['game', 'Games', '.game teka nombor | .game snake', '.game teka nombor', 'Mula game: teka nombor 1-100, atau Snake (link canvas).'],
  ['teka', 'Games', '.teka <nombor>', '.teka 50', 'Teka nombor dalam game teka nombor.'],
  ['math', 'Games', '.math', '.math', 'Soalan math rawak. Jawab .jawab <nombor>.'],
  ['jawab', 'Games', '.jawab <jawapan>', '.jawab 42', 'Jawab soalan quiz / tebak / math yang aktif.'],
  ['tebak', 'Games', '.tebak <kategori>', '.tebak buah', 'Teka ikut clue. Kategori: buah, haiwan, negara, warna, makanan.'],
  ['truth', 'Games', '.truth', '.truth', 'Soalan truth rawak.'],
  ['dare', 'Games', '.dare', '.dare', 'Cabaran dare rawak.'],
  ['flip', 'Games', '.flip', '.flip', 'Lambung syiling: Kepala / Ekor.'],
  // ---- Tools ----
  ['scarp', 'Tools', '.scarp <url> [target] [dynamic]', '.scarp https://example.com harga', 'Scrape data awam dari URL: tajuk, harga, deskripsi, stok, gambar, atau CSS selector.'],
  ['scrape', 'Tools', '.scrape <url> [target]', '.scrape https://example.com', 'Alias .scarp.'],
  ['cari', 'Tools', '.cari <soalan>', '.cari harga emas hari ni', 'Carian Google (SerpApi, kalau ada key; kalau tak, DuckDuckGo free).'],
  ['berita', 'Tools', '.berita [topik]', '.berita FOMC', 'Berita terkini ikut topik (SerpApi / RSS free).'],
  ['qr', 'Tools', '.qr <teks/link>', '.qr https://example.com', 'Buat kod QR dari teks/link.'],
  ['short', 'Tools', '.short <link>', '.short https://example.com/panjang', 'Pendekkan link (is.gd, free).'],
  ['translate', 'Tools', '.translate [en|ms|id] <teks>', '.translate en selamat pagi', 'Translate teks (MyMemory free, had harian). Auto-detect bahasa.'],
  ['cuaca', 'Tools', '.cuaca [bandar]', '.cuaca Kuala Lumpur', 'Cuaca bandar (Open-Meteo free). .cuaca indo <kota> guna BMKG.'],
  ['cuacaindo', 'Indo', '.cuacaindo <kota>', '.cuacaindo Bandung', 'Cuaca kota Indonesia (BMKG, free). 20 kota disokong.'],
  ['kurs', 'Tools', '.kurs [matawang]', '.kurs USD', 'Kadar tukaran ke RM/USD/SGD/IDR (free API).'],
  ['emas', 'Tools', '.emas', '.emas', 'Harga emas spot RM/gram (XAUS free).'],
  ['gold', 'Tools', '.gold', '.gold', 'Alias .emas.'],
  ['tts', 'Tools', '.tts <teks>', '.tts selamat pagi semua', 'Tukar teks jadi suara (Google TTS free, max 200 aksara).'],
  ['docx', 'Student', '.docx <tajuk> | <isi>', '.docx Surat | # Tajuk\nIsi surat', 'Generate fail .docx sebenar (Word). .docx surat / resume / tugasan untuk template siap — reply template dengan maklumat kau.'],
  ['template', 'Student', '.template [nama]', '.template aduan-ojk', 'Template teks siap copy-paste (aduan-ojk, aduan, surat-rasmi, email-rasmi, cuti, berhenti-kerja, permohonan-kerja, tuntutan, jemputan). Reply template dengan maklumat kau — bot isi placeholder siap.'],
  ['sites', 'Tools', '.sites', '.sites', 'Senarai website yang dikonfigurasi dalam config.'],
  // ---- Info ----
  ['movie', 'Info', '.movie <tajuk filem>', '.movie Josee the Tiger and the Fish', 'Info filem dari Wikipedia.'],
  ['anime', 'Info', '.anime <tajuk>', '.anime Naruto', 'Info anime dari Wikipedia (EN + ID).'],
  ['wallpaper', 'Info', '.wallpaper', '.wallpaper', 'Wallpaper rawak (Picsum, gambar percuma).'],
  ['jadual', 'Info', '.jadual [bandar]', '.jadual Kuala Lumpur', 'Waktu solat bandar Malaysia (Aladhan free).'],
  ['jadwal', 'Indo', '.jadwal sholat <kota>', '.jadwal sholat Jakarta', 'Jadwal sholat kota Indonesia (Aladhan free).'],
  ['horoskop', 'Info', '.horoskop <zodiak>', '.horoskop leo', 'Horoskop harian (free API).'],
  ['joke', 'Fun', '.joke', '.joke', 'Jenaka rawak (JokeAPI free).'],
  ['quote', 'Fun', '.quote', '.quote', 'Quote motivasi rawak.'],
  ['stats', 'Info', '.stats', '.stats', 'Statistik bot: total command, top command, uptime.'],
  ['fakta', 'Fun', '.fakta [tema]', '.fakta sains', 'Fakta rawak ikut tema (sains, haiwan, sejarah...).'],
  ['resep', 'Indo', '.resep <makanan>', '.resep chicken', 'Resep masakan (TheMealDB free). Nama makanan English lebih tepat.'],
  ['bmi', 'Info', '.bmi <berat kg> <tinggi cm>', '.bmi 65 170', 'Kira BMI kau.'],
  ['umur', 'Info', '.umur <YYYY-MM-DD>', '.umur 2000-01-15', 'Kira umur dari tarikh lahir.'],
  ['zodiak', 'Info', '.zodiak <DD-MM>', '.zodiak 15-01', 'Zodiak dari tarikh lahir.'],
  ['shio', 'Info', '.shio <tahun>', '.shio 2000', 'Shio dari tahun lahir.'],
  ['primbon', 'Fun', '.primbon [nama]', '.primbon Ali', 'Primbon hiburan: nombor/warna/hari bertuah (bukan ramalan betul).'],
  // ---- Fun ----
  ['pantun', 'Fun', '.pantun [tema]', '.pantun cinta', 'Pantun rawak ikut tema.'],
  ['doa', 'Fun', '.doa [tema]', '.doa pagi', 'Doa harian ikut tema.'],
  ['tahlil', 'Fun', '.tahlil', '.tahlil', 'Zikir tahlil + kiraan grup.'],
  ['zikir', 'Fun', '.zikir [reset]', '.zikir', 'Zikir + kiraan grup. .zikir reset untuk reset.'],
  ['nama', 'Fun', '.nama', '.nama', 'Nama rawak.'],
  ['siapa', 'Fun', '.siapa <nama>', '.siapa Ali', 'Rate "hebat" rawak (hiburan).'],
  ['rate', 'Fun', '.rate <nama>', '.rate Ali', 'Rate "menarik" rawak (hiburan).'],
  ['salam', 'Fun', '.salam', '.salam', 'Ucapan ikut masa (pagi/petang/malam) + jam MYT.'],
  ['pagi', 'Fun', '.pagi', '.pagi', 'Alias .salam.'],
  ['random', 'Fun', '.random <min>-<max>', '.random 1-100', 'Nombor rawak dalam range.'],
  ['pilih', 'Fun', '.pilih <a> | <b> | <c>', '.pilih makan | tidur | main', 'Bot pilihkan satu dari pilihan kau.'],
  ['sticker', 'Fun', '.sticker', '.sticker', 'Hantar gambar dengan caption .sticker (atau reply gambar) — jadi sticker WA.'],
  ['hd', 'Tools', '.hd [2|3|4]', '.hd', 'Besarkan gambar jadi HD (2x/3x/4x upscale + sharpen) — hantar gambar dengan caption .hd atau reply gambar.'],
  ['unsend', 'Tools', '.unsend', '.unsend', 'Owner: padam mesej bot (delete for everyone) — reply mesej bot + .unsend, atau .unsend saja untuk mesej terakhir bot.'],
  ['loadtest', 'Tools', '.loadtest <url> [jumlah] [serentak]', '.loadtest https://example.com 50 5', 'Load test website (max 100 req, 10 serentak) — req/s, latency, success rate. Test site sendiri saja. Alias: .stresstest'],
  ['cekweb', 'Tools', '.cekweb <url>', '.cekweb https://kyuurzy.com', 'Cek site hidup ke tak, masa respon, server + SSL expiry.'],
  ['ss', 'Tools', '.ss <url>', '.ss https://kyuurzy.com', 'Screenshot website — gambar terus masuk grup (thum.io, free).'],
  ['crypto', 'Info', '.crypto <coin> [coin...]', '.crypto btc eth sol', 'Harga crypto live USD + RM + 24j % (CoinGecko, free).'],
  ['monitor', 'Tools', '.monitor <url> | .monitor list | .monitor stop <url>', '.monitor https://kyuurzy.com', 'Monitor site tiap 30 minit — alert grup kalau down / hidup balik. Max 5 site.'],
  ['meme', 'Fun', '.meme <template> | <atas> | <bawah>', '.meme drake | aku | kawan aku', 'Buat meme dari template + teks (memegen.link, free).'],
  ['dns', 'Tools', '.dns <domain> [jenis]', '.dns kyuurzy.com MX', 'Tengok DNS record domain (A, AAAA, MX, TXT, NS, CNAME) — dns.google.'],
  ['whois', 'Tools', '.whois <domain>', '.whois github.com', 'Info domain: registrar, tarikh daftar + tamat (RDAP, free).'],
  ['base64', 'Tools', '.base64 <teks> | .base64 decode <base64>', '.base64 hello', 'Encode / decode base64.'],
  ['str', 'Tools', '.str <aksi> <teks>', '.str md5 hello', 'String tools: upper, lower, reverse, len, md5, sha256, urlenc, urldec.'],
  ['repo', 'Tools', '.repo <owner/repo>', '.repo grafana/k6', 'Info repo GitHub: stars, forks, bahasa, lesen, update terakhir.'],
  ['repomix', 'Tools', '.repomix <owner/repo>', '.repomix grafana/k6', 'Pack repo GitHub jadi satu fail teks untuk bagi kat AI (max 100 fail / 200KB).'],
  ['filter', 'Tools', '.filter <nama>', '.filter gray', 'Filter gambar: gray, blur, negate, flip, flop, rotate, sharpen — hantar gambar dengan caption.'],
  ['ip', 'Tools', '.ip <domain|IP>', '.ip kyuurzy.com', 'Info IP/domain: negara, bandar, ISP, syarikat.'],
  ['konvert', 'Tools', '.konvert <nilai> <dari> <ke>', '.konvert 100 USD MYR', 'Tukar mata wang live (USD, MYR, IDR, SGD, EUR...).'],
  ['waktu', 'Tools', '.waktu <bandar>', '.waktu tokyo', 'Jam semasa di bandar — KL, Jakarta, Tokyo, London, New York...'],
  ['kira', 'Tools', '.kira <kiraan>', '.kira 100*1.5+20', 'Kalkulator: + - * / ( ) ^ %.'],
  ['wiki', 'Info', '.wiki <tajuk>', '.wiki Kuala Lumpur', 'Ringkasan Wikipedia apa-apa topik (EN, fallback ID).'],
  ['saham', 'Info', '.saham <simbol>', '.saham AAPL', 'Harga saham US live (Yahoo Finance) + % perubahan.'],
  ['sentimen', 'Info', '.sentimen', '.sentimen', 'Crypto Fear & Greed Index hari ni + semalam.'],
  ['json', 'Tools', '.json <json>', '.json {"a":1}', 'Cantikkan + sahkan JSON.'],
  ['uuid', 'Tools', '.uuid [jumlah]', '.uuid', 'Generate UUID rawak (max 10 sekali).'],
  ['dadu', 'Fun', '.dadu [jumlah]', '.dadu', 'Baling dadu (max 5 sekali).'],
  ['coin', 'Fun', '.coin', '.coin', 'Lambung duit syiling: Kepala / Ekor.'],
  ['nasa', 'Info', '.nasa [YYYY-MM-DD]', '.nasa 2024-12-08', 'NASA Astronomy Picture of the Day — gambar angkasa + penerangan, boleh pilih tarikh (1995-06-16 sampai hari ni).'],
  ['peta', 'Tools', '.peta <lokasi> [zoom]', '.peta KLCC', 'Peta satelit god view mana-mana lokasi (Esri + OpenStreetMap, free).'],
  ['cctv', 'Info', '.cctv <lebuhraya> [nombor]', '.cctv NKVE 1', 'CCTV live lebuhraya Malaysia (LLM) — gambar trafik terkini.'],
  ['langit', 'Info', '.langit <lokasi> [foto]', '.langit KLCC foto', 'Kapal terbang live atas sesuatu lokasi (adsb.lol, free) + gambar kapal bulk.'],
  ['tempmail', 'Tools', '.tempmail [nama|baru|drop|tm|domain]', '.tempmail drop', 'Buat email sementara — Guerrilla 1 jam, Maildrop 24 jam, mail.tm akaun kekal. .tempmail domain = senarai domain.'],
  ['inbox', 'Tools', '.inbox [nombor]', '.inbox', 'Cek inbox email sementara kau — senarai + baca, auto-cari kod verifikasi.'],
  // ---- Student ----
  ['humanize', 'AI', '.humanize <teks>', '.humanize <teks>', 'Tulis semula teks gaya manusia natural (AI).'],
  ['ringkas', 'AI', '.ringkas <teks>', '.ringkas <teks>', 'Ringkas teks jadi bullet penting (AI).'],
  ['tulis', 'Student', '.tulis <teks>', '.tulis Selamat belajar!', 'Tukar teks jadi gambar tulisan tangan (Kalam font).'],
  ['tugasan', 'Student', '.tugasan <apa> <YYYY-MM-DD> | .tugasan saya | .tugasan siap <nombor>', '.tugasan Math esei 2026-12-15', 'Simpan + jejak tugasan kau (per person).'],
  ['jadualsaya', 'Student', '.jadual saya [teks]', '.jadual saya Isnin 9am Math', 'Simpan / tengok jadual kau (per person).'],
  ['nota', 'Student', '.nota saya | .nota list', '.nota saya', 'Tengok nota kau / nota grup.'],
  ['ejaan', 'Student', '.ejaan <teks English>', '.ejaan I goed to school', 'Semak ejaan English (LanguageTool free). BM/ID tak disokong.'],
  ['beasiswa', 'Student', '.beasiswa [nama|cari <keyword>]', '.beasiswa lpdp', 'Senarai beasiswa terkini Malaysia + Indonesia (link rasmi, deadline jujur). Reply nombor/nama untuk detail.'],
  // ---- Bisnes ----
  ['bisnes', 'Bisnes', '.bisnes <produk> <harga>', '.bisnes Baju Meyrn RM25', 'Buat kad produk + simpan dalam produk kau.'],
  ['produk', 'Bisnes', '.produk saya', '.produk saya', 'Tengok produk kau.'],
  ['invoice', 'Bisnes', '.invoice <nama> <item> <harga>', '.invoice Ali Baju 25', 'Buat invois ringkas (RM).'],
  ['meet', 'Bisnes', '.meet <tajuk> <tarikh> <masa> | .meet saya', '.meet Bincang projek 2026-12-10 10:00', 'Simpan meeting + bot ingatkan (per person).'],
  // ---- Kerjaya ----
  ['loker', 'Kerjaya', '.loker [keyword] [kota]', '.loker admin Jakarta', 'Cari lowongan kerja terkini Malaysia + Indonesia (sumber sebenar, link apply). Reply nombor untuk detail.'],
  // ---- Indo ----
  ['laguindo', 'Indo', '.lagu indo', '.lagu indo', 'Top 10 lagu Indonesia (iTunes ID).'],
  ['topindo', 'Indo', '.top indo', '.top indo', 'Alias .lagu indo.'],
  ['namaindo', 'Indo', '.nama indo', '.nama indo', 'Nama Indonesia rawak.'],
  // ---- Group ----
  ['simpan', 'Group', '.simpan <teks>', '.simpan Link penting: https://...', 'Simpan nota untuk grup (per person).'],
  ['ingat', 'Group', '.ingat [saya]', '.ingat saya', 'Tengok nota grup / nota kau.'],
  ['lupa', 'Group', '.lupa <nombor> saya', '.lupa 1 saya', 'Padam nota kau sendiri.'],
  ['reminder', 'Group', '.reminder <masa> <apa>', '.reminder 10m main game', 'Bot ingatkan kau (10m, 1h, 30s...).'],
  ['poll', 'Group', '.poll <soalan> | <pilihan1> | <pilihan2>', '.poll Nak makan apa? | Nasi lemak | Mee goreng', 'Buat poll dalam grup (WA native poll).'],
  ['afk', 'Group', '.afk [sebab]', '.afk makan dulu', 'Set AFK — orang tag kau akan diberitahu.'],
  ['back', 'Group', '.back', '.back', 'Balik dari AFK.'],
  ['tagall', 'Group', '.tagall [mesej]', '.tagall meeting 10 minit lagi', 'Owner: tag semua ahli grup.'],
  ['hidetag', 'Group', '.hidetag <mesej>', '.hidetag Selamat pagi semua', 'Owner: hantar mesej + tag semua secara senyap.'],
  ['sesi', 'Group', '.sesi [keluar [kod]]', '.sesi', 'Tengok sesi aktif kau (beasiswa/loker/game). .sesi keluar untuk keluar.'],
  ['join', 'Group', '.join <kod>', '.join AB12', 'Join sesi orang lain (game/loker/beasiswa) dengan kod sesi.'],
  // ---- Umum (sistem) ----
  ['help', 'Umum', '.help', '.help', 'Menu penuh semua command ikut kategori.'],
  ['ping', 'Umum', '.ping', '.ping', 'Test bot hidup ke tak.'],
  ['menu', 'Umum', '.menu', '.menu', 'Menu grup AI (nombor 1-4).'],
  ['katalog', 'Umum', '.katalog', '.katalog', 'Katalog fitur ikut kategori (teks).'],
  ['catalog', 'Umum', '.catalog', '.catalog', 'Katalog butang ikut kategori.'],
  ['panel', 'Umum', '.panel', '.panel', 'Panel Merlyn Playground (canvas games + soundboard).'],
  ['main', 'Umum', '.main', '.main', 'Alias .panel.'],
  ['fitur', 'Umum', '.fitur [n]', '.fitur 2', 'Senarai 190 command registry ikut kategori, 30 sehalaman.'],
  ['features', 'Umum', '.features [n]', '.features', 'Alias .fitur.'],
  ['auth', 'Umum', '.auth', '.auth', 'Owner: authorize grup ni (dalam grup).'],
  ['unauth', 'Umum', '.unauth', '.unauth', 'Owner: buang authorization grup ni.'],
  ['groups', 'Umum', '.groups', '.groups', 'Owner: senarai grup authorized.'],
  ['id', 'Umum', '.id', '.id', 'Tunjuk ID kau / grup / bot (untuk sync owner).'],
  // ---- Store (track Digiflazz berasingan — BUKAN dalam grup AI, tapi kod masih wujud) ----
  ['games', 'Store', '.games', '.games', 'Store track: senarai game topup Digiflazz.'],
  ['harga', 'Store', '.harga <game> [pack]', '.harga ml 86', 'Store track: harga pack game.'],
  ['topup', 'Store', '.topup <game> <pack> <id> [zone]', '.topup ml 86 12345678 1234', 'Store track: buat order topup (semi-auto, bayar DuitNow).'],
  ['bayar', 'Store', '.bayar <ref>', '.bayar DG-20261207-AB12', 'Store track: hantar resit bayaran (foto) untuk order.'],
  ['confirm', 'Store', '.confirm <ref>', '.confirm DG-20261207-AB12', 'Store track (owner): confirm order + topup.'],
  ['status', 'Store', '.status <ref>', '.status DG-20261207-AB12', 'Store track: check status order.'],
  ['saldo', 'Store', '.saldo', '.saldo', 'Store track (owner): baki Digiflazz.'],
  ['order', 'Umum', '.order', '.order', 'Grup ni AI saja — command ni redirect ke menu AI (takde jualan kat sini).'],
  ['promo', 'Umum', '.promo', '.promo', 'Grup ni AI saja — command ni redirect ke menu AI.'],
  ['admin', 'Umum', '.admin', '.admin', 'Grup ni AI saja — command ni redirect ke menu AI.'],
];

function realCommands() {
  return REAL.map(([name, cat, usage, example, desc]) => ({ name, cat, usage, example, desc, real: true }));
}

// Registry -> entri katalog (usage auto ikut kind)
function registryCommands() {
  return REG.REGISTRY.map((e) => {
    let usage = `.${e.name}`;
    let example = `.${e.name}`;
    let desc = '';
    if (e.kind === 'tebak') { usage = `.${e.name}`; desc = `Teka ${e.pool} ikut clue. Jawab .jawab <jawapan>.`; }
    else if (e.kind === 'pick') desc = e.tag ? `Rawak ${e.pool} tema ${e.tag}.` : `Rawak ${e.pool}.`;
    else if (e.kind === 'text') desc = e.extra || '';
    else if (e.kind === 'api') desc = `Data live free API (${e.pool}${e.extra ? ': ' + e.extra : ''}).`;
    else if (e.kind === 'rand') desc = 'Rawak.';
    else if (e.kind === 'time') desc = 'Tarikh/jam MYT.';
    return { name: e.name, cat: e.cat, usage, example, desc, real: false };
  });
}

function allCommands() {
  const seen = new Map();
  for (const c of realCommands()) seen.set(c.name, c);
  for (const c of registryCommands()) if (!seen.has(c.name)) seen.set(c.name, c);
  return [...seen.values()];
}

function findCommand(name) {
  const n = String(name || '').toLowerCase().replace(/^\./, '').trim();
  if (!n) return null;
  return allCommands().find((c) => c.name === n) || null;
}

function categories() {
  const map = {};
  for (const c of allCommands()) map[c.cat] = (map[c.cat] || 0) + 1;
  return Object.entries(map).sort((a, b) => b[1] - a[1]).map(([cat, count]) => ({ cat, count }));
}

function commandsByCat(cat) {
  return allCommands().filter((c) => c.cat === cat).sort((a, b) => a.name.localeCompare(b.name));
}

module.exports = { REAL, realCommands, registryCommands, allCommands, findCommand, categories, commandsByCat };
