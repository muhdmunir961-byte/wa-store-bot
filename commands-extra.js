// commands-extra.js — handlers for batches 1-8 + 300-feature registry.
// All free/no-key sources only. Plain BM/Indonesian replies.
// handleExtra(sock, from, msg, cmd, args, ctx) -> true if handled.
// ctx: { reply, sender, senderName, isOwner, imageBuffer, imageMime, groupName }
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const X1 = require('./extras');
const X2 = require('./extras2');
const REG = require('./extra-features');
const L = require('./lists');
const customAi = require('./custom-ai');
const museBridge = require('./muse-bridge');
const playMod = require('./play');

const DATA = path.join(__dirname, 'data');
function readJson(f, fb) { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch { return fb; } }
function writeJson(f, o) { try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(path.join(DATA, f), JSON.stringify(o, null, 2)); } catch {} }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- stats ----------
function bumpStats(cmd) {
  const s = readJson('stats.json', { total: 0, byCmd: {}, startedAt: new Date().toISOString() });
  s.total += 1; s.byCmd[cmd] = (s.byCmd[cmd] || 0) + 1;
  writeJson('stats.json', s);
  return s;
}

// ---------- reminders ----------
const reminderTimers = new Map();
function scheduleReminder(sock, r) {
  const delay = new Date(r.dueAt).getTime() - Date.now();
  if (delay <= 0) { X1.removeReminder ? null : null; return; }
  const t = setTimeout(async () => {
    try { await sock.sendMessage(r.jid, { text: `⏰ Reminder: ${r.text}\n(dari ${r.by || 'seseorang'})` }); } catch {}
    const list = readJson('reminders.json', []).filter((x) => x.id !== r.id);
    writeJson('reminders.json', list);
    reminderTimers.delete(r.id);
  }, delay);
  if (t.unref) t.unref();
  reminderTimers.set(r.id, t);
}
function scheduleAllReminders(sock) {
  for (const r of readJson('reminders.json', [])) {
    if (new Date(r.dueAt).getTime() > Date.now()) scheduleReminder(sock, r);
  }
}

// ---------- AFK ----------
function getAfk() { return readJson('afk.json', {}); }
function setAfk(jid, key, reason) { const a = getAfk(); a[key] = { reason, at: new Date().toISOString(), jid }; writeJson('afk.json', a); }
function clearAfk(key) { const a = getAfk(); if (a[key]) { delete a[key]; writeJson('afk.json', a); return true; } return false; }

// ---------- quiz / tebak state (per group) ----------
function getQuiz() { return readJson('quiz.json', {}); }
function setQuiz(jid, state) { const q = getQuiz(); q[jid] = state; writeJson('quiz.json', q); }
function clearQuiz(jid) { const q = getQuiz(); delete q[jid]; writeJson('quiz.json', q); }

// ---------- zikir ----------
function getZikir() { return readJson('zikir.json', {}); }

// ---------- per-user memory / notes / timetable / assignments / products / meetings ----------
function userKey(from, sender) { return `${from}::${sender}`; }
function getUserMemory() { return readJson('user-memory.json', {}); }
function saveUserMemory(m) { writeJson('user-memory.json', m); }

// ---------- .fitur pagination ----------
const ALL_CATS = ['Lagu', 'Panel', 'Game', 'Games', 'Tools', 'Info', 'Fun', 'Student', 'Bisnes', 'Indo', 'Group'];
function fiturPage(page) {
  const per = 30;
  const all = REG.REGISTRY.map((e) => ({ name: e.name, cat: e.cat, desc: e.desc || '' }));
  const total = Math.ceil(all.length / per);
  const p = Math.max(1, Math.min(total, page || 1));
  const slice = all.slice((p - 1) * per, p * per);
  const lines = slice.map((e) => `.${e.name} [${e.cat}]`);
  return `📋 Fitur (${all.length} command registry)\nHalaman ${p}/${total}\n\n${lines.join('\n')}\n\nTaip .fitur ${p + 1} untuk halaman seterusnya. .help untuk command utama.`;
}

// ---------- catalog button ----------
async function sendCatalog(sock, from, msg) {
  const cats = [
    { title: '🎵 Lagu', rowId: 'cat:lagu', description: 'play, lirik, top, karaoke' },
    { title: '🎮 Game', rowId: 'cat:game', description: 'teka nombor, math, tebak, truth/dare' },
    { title: '🛠️ Tools', rowId: 'cat:tools', description: 'kira, qr, short, translate, cuaca' },
    { title: '🎓 Student', rowId: 'cat:student', description: 'humanize, tulis, ringkas, tugasan' },
    { title: '💼 Bisnes', rowId: 'cat:bisnes', description: 'bisnes, produk, invoice, meet' },
    { title: '🇮🇩 Indo', rowId: 'cat:indo', description: 'lagu indo, nama indo, tebak, fakta' },
  ];
  try {
    await sock.sendMessage(from, {
      text: '📖 Katalog Merlyn — pilih kategori:',
      footer: 'Merlyn • toko meyrn',
      title: 'Katalog',
      buttonText: 'Pilih Kategori',
      sections: [{ title: 'Kategori', rows: cats }],
    }, { quoted: msg });
    return true;
  } catch {
    return false;
  }
}
function catalogText(cat) {
  const map = {
    lagu: '.play <lagu> | .yt <lagu> | .lirik <lagu> | .top | .top indo | .karaoke <lagu> | .tebak lagu',
    game: '.game teka nombor | .teka <nombor> | .math | .jawab <jawapan> | .tebak <kategori> | .truth | .dare | .flip | .dadu',
    tools: '.kira <kiraan> | .qr <teks> | .short <link> | .translate <teks> | .cuaca <bandar> | .kurs <matawang> | .crypto <coin> | .tts <teks>',
    student: '.humanize <teks> | .tulis <teks> | .ringkas <teks> | .tugasan <apa> <tarikh> | .tugasan saya | .jadual saya | .nota saya | .ejaan <teks>',
    bisnes: '.bisnes <produk> <harga> | .produk saya | .invoice <nama> <item> <harga> | .meet <tajuk> <tarikh> <masa>',
    indo: '.lagu indo | .top indo | .nama indo | .tebak buah | .cuaca indo <kota> | .jadwal sholat <kota> | .fakta | .resep <makanan>',
  };
  return map[cat] || Object.values(map).join('\n\n');
}

// ---------- helpers ----------
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function todayStr() { return new Date().toISOString().slice(0, 10); }
function zodiacFor(month, day) {
  const z = [[1, 20, 'Capricorn'], [2, 19, 'Aquarius'], [3, 20, 'Pisces'], [4, 20, 'Aries'], [5, 21, 'Taurus'], [6, 21, 'Gemini'], [7, 23, 'Cancer'], [8, 23, 'Leo'], [9, 23, 'Virgo'], [10, 23, 'Libra'], [11, 22, 'Scorpio'], [12, 22, 'Sagittarius'], [12, 32, 'Capricorn']];
  for (const [m, d, name] of z) { if (month === m && day < d) return name; if (month === m - 1 || (month === 12 && m === 12)) continue; }
  return 'Capricorn';
}
const ZODIAC_TRAIT = { Aries: 'Berani, bersemangat, suka cabaran.', Taurus: 'Setia, sabar, suka keselesaan.', Gemini: 'Ceria, pandai bergaul, cepat belajar.', Cancer: 'Penyayang, sensitif, setia pada keluarga.', Leo: 'Yakin, pemimpin semula jadi, suka perhatian.', Virgo: 'Teliti, rajin, suka susunan.', Libra: 'Adil, diplomatik, suka keharmonian.', Scorpio: 'Berani, setia, penuh misteri.', Sagittarius: 'Bebas, optimis, suka pengembaraan.', Capricorn: 'Disiplin, bercita-cita tinggi, sabar.', Aquarius: 'Kreatif, bebas, berfikiran jauh.', Pisces: 'Imaginatif, penyayang, intuitif.' };
const SHIO = ['Monyet', 'Ayam', 'Anjing', 'Babi', 'Tikus', 'Lembu', 'Harimau', 'Arnab', 'Naga', 'Ular', 'Kuda', 'Kambing'];
const SHIO_START = 2026; // 2026 = Kuda (ikut kiraan: 2024 Naga, 2025 Ular, 2026 Kuda)
function shioFor(year) {
  // 2024 = Naga (index 8). Kira offset dari 2024.
  const animals = ['Naga', 'Ular', 'Kuda', 'Kambing', 'Monyet', 'Ayam', 'Anjing', 'Babi', 'Tikus', 'Lembu', 'Harimau', 'Arnab'];
  const idx = ((year - 2024) % 12 + 12) % 12;
  return animals[idx];
}

module.exports = { bumpStats, scheduleReminder, scheduleAllReminders, getAfk, setAfk, clearAfk, getQuiz, setQuiz, clearQuiz, fiturPage, sendCatalog, catalogText, hashStr, todayStr, zodiacFor, ZODIAC_TRAIT, shioFor };

// ---------- queue processor (dipanggil lepas .play selesai) ----------
async function processQueue(sock, from, msg, doPlay) {
  const next = X1.shiftQueue();
  if (!next) return false;
  try { await doPlay(sock, from, msg, next.query, next.by); } catch {}
  return true;
}

// ---------- main dispatcher ----------
async function handleExtra(sock, from, msg, cmd, args, ctx) {
  const { reply, sender, isOwner } = ctx;
  const rest = args.join(' ').trim();
  const restRaw = args.join(' ');

  // ===== BATCH 1 =====
  if (cmd === 'lirik') {
    if (!rest) { await reply('Guna: .lirik <tajuk lagu> [ - artis]\nContoh: .lirik drivers license - Olivia Rodrigo'); return true; }
    try {
      const l = await X1.getLyrics(rest);
      await reply(`🎵 ${l.title} - ${l.artist}\n\n${l.lyrics.slice(0, 3500)}`);
    } catch (e) { await reply(e.message || 'lirik tak jumpa'); }
    return true;
  }
  if (cmd === 'queue') {
    const q = X1.getQueue();
    if (!q.length) { await reply('Queue kosong. Taip .play <lagu> untuk tambah lagu.'); return true; }
    await reply(`🎵 Queue (${q.length}):\n${q.map((x, i) => `${i + 1}. ${x.query}`).join('\n')}`);
    return true;
  }
  if (cmd === 'top') {
    try {
      const songs = await X1.getTopSongs();
      await reply(`🎵 Top 10 lagu minggu ni (iTunes US):\n${songs.map((s) => `${s.rank}. ${s.title} - ${s.artist}`).join('\n')}`);
    } catch (e) { await reply(e.message || 'carta tak dapat, cuba lagi'); }
    return true;
  }
  if (cmd === 'game') {
    const sub = (args[0] || '').toLowerCase();
    if (sub === 'teka' || sub === 'tekanombor' || sub === 'nombor') {
      X1.startGame(from);
      await reply('🎮 Game Teka Nombor!\nAku dah pilih nombor 1-100.\nTaip .teka <nombor> untuk teka.');
      return true;
    }
    if (sub === 'snake') {
      await reply('🐍 Game Snake + 176 game canvas lain:\nhttps://muhdmunir961-byte.github.io/merlyn-playground/\nTap link tu, main terus dalam browser.');
      return true;
    }
    await reply('Guna: .game teka nombor | .game snake');
    return true;
  }
  if (cmd === 'teka') {
    const n = parseInt(args[0], 10);
    if (isNaN(n)) { await reply('Guna: .teka <nombor 1-100>\nMula dulu dengan .game teka nombor'); return true; }
    const r = X1.guessGame(from, n);
    if (!r) { await reply('Belum ada game. Taip .game teka nombor dulu.'); return true; }
    if (r.result === 'betul') await reply(`🎉 BETUL! Nombor dia ${n}. Kau teka ${r.tries} kali. Nak main lagi? Taip .game teka nombor`);
    else await reply(r.result === 'tinggi' ? `Nombor aku lebih TINGGI dari ${n}. Cuba lagi! (tekaan ke-${r.tries})` : `Nombor aku lebih RENDAH dari ${n}. Cuba lagi! (tekaan ke-${r.tries})`);
    return true;
  }
  if (cmd === 'sound') {
    const name = (args[0] || '').toLowerCase();
    const list = X1.listSounds();
    if (!name) {
      await reply(`🔊 Sound yang ada:\n${list.map((s) => `- .sound ${s} (${X1.SOUND_DESC[s] || ''})`).join('\n')}`);
      return true;
    }
    const p = X1.soundPath(name);
    if (!p) { await reply(`Sound "${name}" tak ada. Taip .sound untuk senarai.`); return true; }
    try {
      await sock.sendMessage(from, { audio: fs.readFileSync(p), mimetype: 'audio/wav', ptt: false }, { quoted: msg });
    } catch (e) { await reply('sound gagal dihantar, cuba lagi'); }
    return true;
  }
  if (cmd === 'sticker') {
    const buf = ctx.imageBuffer;
    if (!buf) { await reply('Guna: hantar gambar dengan caption .sticker, atau reply gambar dengan .sticker'); return true; }
    try {
      const sharp = require('sharp');
      const webp = await sharp(buf).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp().toBuffer();
      await sock.sendMessage(from, { sticker: webp }, { quoted: msg });
    } catch (e) { await reply(`sticker gagal: ${e.message}`); }
    return true;
  }
  if (cmd === 'translate') {
    let fromLang = null, text = rest;
    const first = (args[0] || '').toLowerCase();
    if (['en', 'ms', 'id'].includes(first) && args.length > 1) { fromLang = first; text = args.slice(1).join(' '); }
    if (!text) { await reply('Guna: .translate <teks>\nAtau: .translate en <teks> | .translate ms <teks> | .translate id <teks>'); return true; }
    const src = fromLang || X1.detectLang(text);
    const dst = src === 'en' ? 'ms' : src === 'id' ? 'en' : 'en';
    try {
      const out = await X1.translateText(text, src, dst);
      await reply(`${out}\n(${src} → ${dst})`);
    } catch (e) {
      if (e.quota) await reply('Had harian translate percuma dah habis — cuba esok.');
      else await reply(e.message || 'translate gagal, cuba lagi');
    }
    return true;
  }
  if (cmd === 'reminder') {
    const dur = X1.parseDuration(args[0] || '');
    const text = args.slice(1).join(' ').trim();
    if (!dur || !text) { await reply('Guna: .reminder <masa> <apa>\nContoh: .reminder 10m main game | .reminder 1h makan'); return true; }
    const r = { id: `RM-${Date.now().toString(36)}`, jid: from, text, by: ctx.senderName || sender, dueAt: new Date(Date.now() + dur).toISOString() };
    X1.addReminder(r);
    scheduleReminder(sock, r);
    const mins = Math.round(dur / 60000);
    await reply(`⏰ Ok, aku ingatkan kau dalam ${mins >= 60 ? `${(mins / 60).toFixed(1)} jam` : `${mins} minit`}: ${text}`);
    return true;
  }
  if (cmd === 'poll') {
    const parts = rest.split('|').map((s) => s.trim()).filter(Boolean);
    const q = parts[0] || '';
    const opts = parts.slice(1);
    if (!q) { await reply('Guna: .poll <soalan> | <pilihan1> | <pilihan2>\nContoh: .poll Nak makan apa? | Nasi lemak | Mee goreng'); return true; }
    const values = opts.length >= 2 ? opts.slice(0, 12) : ['Ya', 'Tidak'];
    try {
      await sock.sendMessage(from, { poll: { name: q, values, selectableCount: 1 } });
    } catch (e) { await reply(`poll gagal: ${e.message}`); }
    return true;
  }

  // ===== BATCH 2 =====
  if (cmd === 'movie') {
    if (!rest) { await reply('Guna: .movie <tajuk filem>\nContoh: .movie Josee the Tiger and the Fish'); return true; }
    try {
      const m = await X2.getMovie(rest);
      await reply(`🎬 ${m.title}${m.desc ? ` (${m.desc})` : ''}\n\n${m.extract}${m.url ? `\n\n${m.url}` : ''}`);
    } catch (e) { await reply(e.message || 'filem tak jumpa'); }
    return true;
  }
  // .anime — Wikipedia EN + ID (AniList blocked, Jikan unreachable dari VM ini)
  if (cmd === 'anime') {
    if (!rest) { await reply('Guna: .anime <tajuk anime>\nContoh: .anime Naruto'); return true; }
    try {
      const a = await X2.getAnime(rest);
      await reply(`🎌 ${a.title}${a.desc ? ` (${a.desc})` : ''}\n\n${a.extract}${a.url ? `\n\n${a.url}` : ''}`);
    } catch (e) { await reply(e.message || 'anime tak jumpa'); }
    return true;
  }
  if (cmd === 'meme') {
    try {
      const m = await X2.getMeme();
      if (/\.(jpg|jpeg|png)$/i.test(m.url)) {
        await sock.sendMessage(from, { image: { url: m.url }, caption: m.title }, { quoted: msg });
      } else {
        await reply(`${m.title}\n${m.url}`);
      }
    } catch (e) { await reply(e.message || 'meme tak dapat, cuba lagi'); }
    return true;
  }
  if (cmd === 'wallpaper') {
    try {
      const w = await X2.getWallpaper();
      await sock.sendMessage(from, { image: { url: w.url }, caption: 'Wallpaper rawak (Picsum — gambar percuma, no key)' }, { quoted: msg });
    } catch (e) { await reply(e.message || 'wallpaper gagal, cuba lagi'); }
    return true;
  }
  if (cmd === 'cuaca') {
    // .cuaca indo <kota> — BMKG (free, no key)
    if ((args[0] || '').toLowerCase() === 'indo') {
      const city = args.slice(1).join(' ') || 'Jakarta';
      try {
        const w = await X2.getWeatherBmkg(city);
        await reply(`🌤️ Cuaca ${w.name}${w.kecamatan ? ` (${w.kecamatan})` : ''}, ${w.provinsi} [BMKG]:\n${w.desc}, ${w.temp}°C\nLembap: ${w.humidity}% • Angin: ${w.wind} m/s${w.localTime ? `\nWaktu: ${w.localTime} WIB` : ''}`);
      } catch (e) { await reply(e.message || 'cuaca tak dapat, cuba lagi'); }
      return true;
    }
    const city = rest || 'Kuala Lumpur';
    try {
      const w = await X2.getWeather(city);
      await reply(`🌤️ Cuaca ${w.name}, ${w.country}:\n${w.desc}, ${w.temp}°C\nLembap: ${w.humidity}% • Angin: ${w.wind} km/j`);
    } catch (e) { await reply(e.message || 'cuaca tak dapat, cuba lagi'); }
    return true;
  }
  if (cmd === 'qr') {
    if (!rest) { await reply('Guna: .qr <teks / link>\nContoh: .qr https://example.com'); return true; }
    try {
      await sock.sendMessage(from, { image: { url: X2.qrUrl(rest) }, caption: `QR untuk:\n${rest}` }, { quoted: msg });
    } catch (e) { await reply(e.message || 'QR gagal, cuba lagi'); }
    return true;
  }
  if (cmd === 'kira') {
    if (!rest) { await reply('Guna: .kira <kiraan>\nContoh: .kira 12*8+5 | .kira (100-25)/3'); return true; }
    try {
      const r = X2.calc(rest);
      await reply(`${rest} = ${r}`);
    } catch (e) { await reply(e.message || 'kiraan tak sah'); }
    return true;
  }
  if (cmd === 'tts') {
    const text = rest.slice(0, 200);
    if (!text) { await reply('Guna: .tts <teks> (max 200 aksara)\nContoh: .tts selamat pagi semua'); return true; }
    try {
      const buf = await X2.getTts(text, 'ms');
      await sock.sendMessage(from, { audio: buf, mimetype: 'audio/mpeg', ptt: false }, { quoted: msg });
    } catch (e) { await reply(e.message || 'TTS gagal, cuba lagi'); }
    return true;
  }

  // ===== BATCH 3 =====
  if (cmd === 'jadual' && (args[0] || '').toLowerCase() === 'saya') {
    const mem = getUserMemory();
    const mine = (mem[userKey(from, sender)] || {}).timetable || [];
    if (!mine.length) { await reply('Jadual kau kosong. Tambah: .jadual saya <teks>\nContoh: .jadual saya Isnin 9am Math'); return true; }
    await reply(`📅 Jadual kau:\n${mine.map((t, i) => `${i + 1}. ${t}`).join('\n')}`);
    return true;
  }
  if (cmd === 'jadual') {
    const city = rest || 'Kuala Lumpur';
    try {
      const p = await X2.getPrayerTimes(city, 'Malaysia');
      await reply(`🕌 Waktu solat ${city} — ${p.date} (${p.hijri}):\nSubuh: ${p.timings.Subuh}\nSyuruk: ${p.timings.Syuruk}\nZohor: ${p.timings.Zohor}\nAsar: ${p.timings.Asar}\nMaghrib: ${p.timings.Maghrib}\nIsyak: ${p.timings.Isyak}`);
    } catch (e) { await reply(e.message || 'jadual solat tak dapat, cuba lagi'); }
    return true;
  }
  if (cmd === 'jadwal') {
    // .jadwal sholat <kota> — Indonesia
    const city = rest.replace(/^sholat\s+/i, '').trim() || 'Jakarta';
    try {
      const p = await X2.getPrayerTimes(city, 'Indonesia');
      await reply(`🕌 Jadwal sholat ${city} — ${p.date} (${p.hijri}):\nSubuh: ${p.timings.Subuh}\nSyuruk: ${p.timings.Syuruk}\nZuhur: ${p.timings.Zohor}\nAshar: ${p.timings.Asar}\nMaghrib: ${p.timings.Maghrib}\nIsya: ${p.timings.Isyak}`);
    } catch (e) { await reply(e.message || 'jadwal sholat tak dapat, cuba lagi'); }
    return true;
  }
  if (cmd === 'horoskop') {
    if (!rest) { await reply(`Guna: .horoskop <zodiak>\nPilih: ${X2.SIGNS.join(', ')}`); return true; }
    try {
      const h = await X2.getHoroscope(rest.split(/\s+/)[0]);
      await reply(`🔮 ${h.sign} — ${h.date}:\n${h.text}`);
    } catch (e) { await reply(e.message || 'horoskop tak dapat, cuba lagi'); }
    return true;
  }
  if (cmd === 'short') {
    if (!rest) { await reply('Guna: .short <link>\nContoh: .short https://example.com/panjang'); return true; }
    try {
      const s = await X2.shorten(args[0]);
      await reply(`Link pendek: ${s}`);
    } catch (e) { await reply(e.message || 'pendekkan link gagal'); }
    return true;
  }
  if (cmd === 'joke') {
    try {
      const j = await X2.getJoke();
      await reply(`😂 ${j}`);
    } catch (e) { await reply(e.message || 'jenaka tak dapat, cuba lagi'); }
    return true;
  }
  if (cmd === 'quote') {
    try {
      const q = await X2.getQuote();
      await reply(`"${q.text}"\n— ${q.author}`);
    } catch (e) { await reply(e.message || 'quote tak dapat, cuba lagi'); }
    return true;
  }
  if (cmd === 'afk') {
    setAfk(from, sender, rest || 'AFK');
    await reply(`Ok, kau AFK: ${rest || 'AFK'}. Taip .back bila dah balik.`);
    return true;
  }
  if (cmd === 'back') {
    if (clearAfk(sender)) await reply('Welcome back! Kau dah tak AFK.');
    else await reply('Kau memang tak AFK pun.');
    return true;
  }
  if (cmd === 'tagall') {
    if (!isOwner) { await reply('Owner saja boleh .tagall'); return true; }
    try {
      const meta = await sock.groupMetadata(from);
      const parts = meta.participants || [];
      const jids = parts.map((p) => p.id).filter(Boolean);
      const text = rest ? `${rest}\n\n${jids.map((j) => '@' + j.split('@')[0]).join(' ')}` : jids.map((j) => '@' + j.split('@')[0]).join(' ');
      await sock.sendMessage(from, { text, mentions: jids });
    } catch (e) { await reply(`tagall gagal: ${e.message}`); }
    return true;
  }
  if (cmd === 'hidetag') {
    if (!isOwner) { await reply('Owner saja boleh .hidetag'); return true; }
    if (!rest) { await reply('Guna: .hidetag <mesej>'); return true; }
    try {
      const meta = await sock.groupMetadata(from);
      const jids = (meta.participants || []).map((p) => p.id).filter(Boolean);
      await sock.sendMessage(from, { text: rest, mentions: jids });
    } catch (e) { await reply(`hidetag gagal: ${e.message}`); }
    return true;
  }

  // ===== BATCH 4 =====
  if (cmd === 'crypto') {
    const sym = (args[0] || 'btc').toLowerCase();
    try {
      const c = await X2.getCrypto(sym);
      await reply(`🪙 ${sym.toUpperCase()} (${c.id}):\nUSD $${c.usd?.toLocaleString('en-US')} • RM${c.myr?.toLocaleString('en-US')}\n24j: ${c.change24h?.toFixed(2)}%`);
    } catch (e) { await reply(e.message || 'harga crypto tak dapat, cuba lagi'); }
    return true;
  }
  // .emas / .gold — XAUS spot (free, no key), fallback Standard Bullion
  if (cmd === 'emas' || cmd === 'gold') {
    try {
      const g = await X2.getGoldPrice();
      const perKg = g.perGramMyr * 1000;
      const perOz = g.perGramMyr * 31.1035;
      await reply(`🥇 Harga Emas (spot, ${g.source}):\n1 gram: RM${g.perGramMyr.toFixed(2)}\n1 kg: RM${perKg.toLocaleString('en-US', { maximumFractionDigits: 2 })}\n1 oz: RM${perOz.toFixed(2)}\nSpot: USD ${g.spotUsdOz?.toFixed(2)}/oz`);
    } catch (e) { await reply(e.message || 'harga emas tak dapat, cuba lagi'); }
    return true;
  }
  if (cmd === 'kurs') {
    const base = (args[0] || 'USD').toUpperCase();
    try {
      const r = await X2.getRate(base);
      await reply(`💱 1 ${r.base} = RM${r.myr?.toFixed(4)}\n1 ${r.base} = USD ${r.usd?.toFixed(4)} • SGD ${r.sgd?.toFixed(4)} • IDR ${r.idr?.toFixed(0)}`);
    } catch (e) { await reply(e.message || 'kadar tak dapat, cuba lagi'); }
    return true;
  }
  if (cmd === 'math') {
    const a = Math.floor(Math.random() * 20) + 2, b = Math.floor(Math.random() * 20) + 2;
    const ops = ['+', '-', 'x'];
    const op = L.pick(ops);
    const ans = op === '+' ? a + b : op === '-' ? a - b : a * b;
    setQuiz(from, { type: 'math', q: `${a} ${op} ${b}`, answer: String(ans), score: (getQuiz()[from]?.score || 0) });
    await reply(`🧮 Math Quiz!\nBerapa ${a} ${op} ${b}?\nJawab dengan .jawab <nombor>`);
    return true;
  }
  if (cmd === 'jawab') {
    const q = getQuiz()[from];
    const ans = restRaw.trim().toLowerCase();
    if (!q) { await reply('Tak ada soalan aktif. Taip .math, .tebak <kategori>, atau .tebak lagu dulu.'); return true; }
    if (q.type === 'math') {
      if (ans === q.answer) {
        const score = (q.score || 0) + 1;
        clearQuiz(from);
        await reply(`🎉 Betul! ${q.q} = ${q.answer}\nSkor kau: ${score}`);
      } else {
        await reply(`Salah, cuba lagi! ${q.q} = ?`);
      }
      return true;
    }
    if (q.type === 'tebak' || q.type === 'tebaklagu') {
      const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
      const correct = norm(q.answer);
      if (norm(ans) === correct || norm(ans).includes(correct) || correct.includes(norm(ans)) && norm(ans).length > 3) {
        clearQuiz(from);
        await reply(`🎉 Betul! Jawapannya: ${q.answer}`);
      } else {
        await reply(`Salah, cuba lagi!\nClue: ${q.clue || q.q}`);
      }
      return true;
    }
    return true;
  }
  if (cmd === 'truth') {
    await reply(`🤔 Truth:\n${L.pickTag(L.TRUTH, args[0]?.toLowerCase()).t}`);
    return true;
  }
  if (cmd === 'dare') {
    await reply(`😈 Dare:\n${L.pickTag(L.DARE, args[0]?.toLowerCase()).t}`);
    return true;
  }
  if (cmd === 'siapa' || cmd === 'rate') {
    const name = rest || 'kamu';
    const h = hashStr(name.toLowerCase() + todayStr());
    const pct = 50 + (h % 50);
    const label = cmd === 'rate' ? 'menarik' : 'hebat';
    await reply(`${name} ${pct}% ${label} hari ni 😎`);
    return true;
  }
  if (cmd === 'salam' || cmd === 'pagi') {
    const n = REG.mytNow();
    const t = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
    const greet = n.getHours() < 12 ? 'Selamat pagi' : n.getHours() < 19 ? 'Selamat petang' : 'Selamat malam';
    await reply(`${greet}! Sekarang ${t} (MYT), ${REG.DAYS_MY[n.getDay()]}. Semoga hari kau baik-baik saja.`);
    return true;
  }
  if (cmd === 'stats') {
    const s = readJson('stats.json', { total: 0, byCmd: {}, startedAt: new Date().toISOString() });
    const up = Math.floor((Date.now() - new Date(s.startedAt).getTime()) / 3600000);
    const top = Object.entries(s.byCmd).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `.${k}: ${v}`).join('\n');
    await reply(`📊 Stats bot:\nGrup: ${ctx.groupName || from}\nUptime: ~${up} jam\nTotal command: ${s.total}\nTop:\n${top || '(belum ada)'}`);
    return true;
  }

  // ===== BATCH 5 =====
  if (cmd === 'waktu') {
    const n = REG.mytNow();
    await reply(`🕐 Sekarang (MYT): ${REG.DAYS_MY[n.getDay()]}, ${n.getDate()} ${REG.MONTHS_MY[n.getMonth()]} ${n.getFullYear()}\nJam: ${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}:${String(n.getSeconds()).padStart(2, '0')}`);
    return true;
  }
  if (cmd === 'random') {
    const m = rest.match(/^(-?\d+)\s*-\s*(-?\d+)$/);
    if (!m) { await reply('Guna: .random <min>-<max>\nContoh: .random 1-100'); return true; }
    const a = parseInt(m[1], 10), b = parseInt(m[2], 10);
    if (b <= a) { await reply('Max kena lebih besar dari min.'); return true; }
    await reply(`🎲 Nombor rawak ${a}-${b}: ${a + Math.floor(Math.random() * (b - a + 1))}`);
    return true;
  }
  if (cmd === 'pilih') {
    const opts = rest.split('|').map((s) => s.trim()).filter(Boolean);
    if (opts.length < 2) { await reply('Guna: .pilih <a> | <b> | <c>\nContoh: .pilih makan | tidur | main'); return true; }
    await reply(`Aku pilih: ${L.pick(opts)}`);
    return true;
  }
  if (cmd === 'flip') {
    await reply(`🪙 ${Math.random() < 0.5 ? 'Kepala' : 'Ekor'}!`);
    return true;
  }
  if (cmd === 'dadu') {
    const faces = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
    const n = Math.floor(Math.random() * 6) + 1;
    await reply(`🎲 ${faces[n - 1]} — kau dapat ${n}!`);
    return true;
  }
  if (cmd === 'nama') {
    const adj = ['Si', 'Sang', 'Maha', 'Sri'];
    const noun = ['Kencana', 'Wira', 'Putra', 'Dewi', 'Sari', 'Jaya', 'Nusa', 'Langit'];
    await reply(`Nama rawak kau: ${L.pick(adj)} ${L.pick(noun)} ${L.pick(L.NAMA_INDO_LAST)}`);
    return true;
  }
  if (cmd === 'pantun') {
    await reply(L.pickTag(L.PANTUN, args[0]?.toLowerCase()).t);
    return true;
  }
  if (cmd === 'doa') {
    await reply(L.pickTag(L.DOA, args[0]?.toLowerCase()).t);
    return true;
  }
  if (cmd === 'tahlil' || cmd === 'zikir') {
    if (cmd === 'zikir' && (args[0] || '').toLowerCase() === 'reset') {
      const z = getZikir(); delete z[from]; writeJson('zikir.json', z);
      await reply('Zikir reset — kiraan 0 balik.');
      return true;
    }
    const z = getZikir();
    z[from] = (z[from] || 0) + 1;
    writeJson('zikir.json', z);
    await reply(`🤲 SubhanAllah, Alhamdulillah, Allahu Akbar.\nKiraan zikir grup ni: ${z[from]}`);
    return true;
  }
  if (cmd === 'simpan') {
    if (!rest) { await reply('Guna: .simpan <teks>\nNota disimpan untuk grup ni. Taip .ingat untuk tengok.'); return true; }
    const mem = getUserMemory();
    const key = userKey(from, sender);
    mem[key] = mem[key] || {};
    mem[key].notes = mem[key].notes || [];
    mem[key].notes.push({ text: rest, at: new Date().toISOString() });
    saveUserMemory(mem);
    await reply(`✅ Nota disimpan (nota kau ke-${mem[key].notes.length}). Taip .nota saya untuk tengok.`);
    return true;
  }
  if (cmd === 'ingat') {
    if ((args[0] || '').toLowerCase() === 'saya') {
      const mem = getUserMemory();
      const mine = ((mem[userKey(from, sender)] || {}).notes || []);
      if (!mine.length) { await reply('Kau belum ada nota. Taip .simpan <teks> untuk simpan.'); return true; }
      await reply(`📝 Nota kau:\n${mine.map((n, i) => `${i + 1}. ${n.text}`).join('\n')}`);
      return true;
    }
    const mem = getUserMemory();
    const all = [];
    for (const [k, v] of Object.entries(mem)) {
      if (k.startsWith(from + '::')) (v.notes || []).forEach((n) => all.push(n.text));
    }
    if (!all.length) { await reply('Belum ada nota dalam grup ni. Taip .simpan <teks> untuk simpan.'); return true; }
    await reply(`📝 Nota grup (${all.length}):\n${all.map((t, i) => `${i + 1}. ${t}`).join('\n')}`);
    return true;
  }
  if (cmd === 'lupa') {
    const idx = parseInt(args[0], 10);
    const mine = (args[1] || '').toLowerCase() === 'saya';
    if (isNaN(idx)) { await reply('Guna: .lupa <nombor> [saya]\nContoh: .lupa 1 saya'); return true; }
    const mem = getUserMemory();
    const key = mine ? userKey(from, sender) : null;
    if (mine) {
      const notes = ((mem[key] || {}).notes || []);
      if (!notes[idx - 1]) { await reply('Nombor nota tak wujud.'); return true; }
      notes.splice(idx - 1, 1);
      saveUserMemory(mem);
      await reply(`Nota ${idx} dah dipadam.`);
      return true;
    }
    await reply('Guna: .lupa <nombor> saya — padam nota kau sendiri saja.');
    return true;
  }

  // ===== BATCH 6 (Indo) =====
  if (cmd === 'laguindo' || cmd === 'topindo') {
    try {
      const res = await fetch('https://itunes.apple.com/id/rss/topsongs/limit=10/json', { signal: AbortSignal.timeout(15000) });
      const d = await res.json();
      await reply(`🎵 Top 10 lagu Indonesia (iTunes):\n${(d.feed.entry || []).map((e, i) => `${i + 1}. ${e['im:name'].label} - ${e['im:artist'].label}`).join('\n')}`);
    } catch (e) { await reply('carta Indonesia tak dapat, cuba lagi'); }
    return true;
  }
  if (cmd === 'cuacaindo') {
    const city = rest || 'Jakarta';
    try {
      const w = await X2.getWeatherBmkg(city);
      await reply(`🌤️ Cuaca ${w.name}${w.kecamatan ? ` (${w.kecamatan})` : ''}, ${w.provinsi} [BMKG]:\n${w.desc}, ${w.temp}°C\nLembap: ${w.humidity}% • Angin: ${w.wind} m/s${w.localTime ? `\nWaktu: ${w.localTime} WIB` : ''}`);
    } catch (e) { await reply(e.message || 'cuaca tak dapat, cuba lagi'); }
    return true;
  }
  if (cmd === 'namaindo') {
    const male = Math.random() < 0.5;
    const first = L.pick(male ? L.NAMA_INDO_L : L.NAMA_INDO_P);
    await reply(`Nama Indonesia rawak: ${first} ${L.pick(L.NAMA_INDO_LAST)}`);
    return true;
  }
  if (cmd === 'tebak') {
    const cat = (args[0] || '').toLowerCase();
    const items = L.TEBAK[cat];
    if (!items) { await reply('Guna: .tebak <kategori>\nKategori: buah, haiwan, negara, warna, makanan'); return true; }
    const item = L.pick(items);
    setQuiz(from, { type: 'tebak', q: item.clue, clue: item.clue, answer: item.answer });
    await reply(`🤔 Tebak ${cat}!\nClue: ${item.clue}\nJawab dengan .jawab <jawapan>`);
    return true;
  }
  if (cmd === 'fakta') {
    await reply(`💡 ${L.pickTag(L.FAKTA, args[0]?.toLowerCase()).t}`);
    return true;
  }

  // ===== BATCH 7 =====
  if (cmd === 'resep') {
    if (!rest) { await reply('Guna: .resep <makanan>\nContoh: .resep chicken (nama makanan English lebih tepat)'); return true; }
    try {
      const r = await X2.getRecipe(rest);
      await reply(`🍲 ${r.name}${r.area ? ` (${r.area})` : ''}\nBahan:\n${r.ingredients.map((x) => `- ${x}`).join('\n')}\n\nCara ringkas:\n${r.instructions.slice(0, 500)}`);
    } catch (e) { await reply(e.message || 'resep tak jumpa'); }
    return true;
  }
  if (cmd === 'bmi') {
    const w = parseFloat(args[0]), h = parseFloat(args[1]);
    if (!w || !h) { await reply('Guna: .bmi <berat kg> <tinggi cm>\nContoh: .bmi 65 170'); return true; }
    const bmi = w / ((h / 100) ** 2);
    const cat = bmi < 18.5 ? 'Kurus' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Berat badan lebih' : 'Obes';
    await reply(`BMI kau: ${bmi.toFixed(1)} (${cat})\nBerat: ${w}kg, Tinggi: ${h}cm`);
    return true;
  }
  if (cmd === 'umur') {
    const m = (args[0] || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) { await reply('Guna: .umur <tarikh lahir>\nContoh: .umur 2000-01-15'); return true; }
    const birth = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00+08:00`);
    const now = new Date();
    if (isNaN(birth) || birth > now) { await reply('Tarikh lahir tak sah.'); return true; }
    let years = now.getFullYear() - birth.getFullYear();
    let months = now.getMonth() - birth.getMonth();
    let days = now.getDate() - birth.getDate();
    if (days < 0) { months -= 1; days += 30; }
    if (months < 0) { years -= 1; months += 12; }
    await reply(`Umur kau: ${years} tahun, ${months} bulan, ${days} hari.`);
    return true;
  }
  if (cmd === 'zodiak') {
    const m = (args[0] || '').match(/^(\d{1,2})[/-](\d{1,2})/);
    if (!m) { await reply('Guna: .zodiak <tarikh>\nContoh: .zodiak 15-01 (15 Januari)'); return true; }
    const day = parseInt(m[1], 10), month = parseInt(m[2], 10);
    if (month < 1 || month > 12 || day < 1 || day > 31) { await reply('Tarikh tak sah.'); return true; }
    const sign = zodiacFor(month, day);
    await reply(`Zodiak kau: ${sign}\n${ZODIAC_TRAIT[sign] || ''}`);
    return true;
  }
  if (cmd === 'shio') {
    const year = parseInt(args[0], 10);
    if (!year || year < 1900 || year > 2100) { await reply('Guna: .shio <tahun lahir>\nContoh: .shio 2000'); return true; }
    await reply(`Shio kau (${year}): ${shioFor(year)}`);
    return true;
  }
  if (cmd === 'primbon') {
    const name = rest || 'kamu';
    const h = hashStr(name.toLowerCase() + todayStr());
    const angka = 1 + (h % 9);
    const warna = ['Merah', 'Biru', 'Hijau', 'Kuning', 'Putih', 'Hitam', 'Ungu'][h % 7];
    const hari = ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu', 'Ahad'][h % 7];
    await reply(`🔮 Primbon ${name} (hiburan saja, bukan ramalan betul):\nNombor bertuah: ${angka}\nWarna bertuah: ${warna}\nHari bertuah: ${hari}`);
    return true;
  }
  if (cmd === 'tebaklagu') {
    try {
      const song = L.pick(L.SONG_POOL);
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(song)}&media=music&entity=song&limit=1`;
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      const d = await res.json();
      const t = (d.results || [])[0];
      if (!t?.previewUrl) throw new Error('lagu tak jumpa');
      setQuiz(from, { type: 'tebaklagu', q: 'tebak lagu ni', clue: 'Dengar preview 30 saat, teka tajuknya!', answer: t.trackName });
      await sock.sendMessage(from, { audio: { url: t.previewUrl }, mimetype: 'audio/mp4', ptt: false }, { quoted: msg });
      await reply('🎵 Tebak lagu! Dengar preview kat atas, jawab dengan .jawab <tajuk lagu>');
    } catch (e) { await reply(e.message || 'tebak lagu gagal, cuba lagi'); }
    return true;
  }
  if (cmd === 'karaoke') {
    if (!rest) { await reply('Guna: .karaoke <lagu>\nContoh: .karaoke drivers license'); return true; }
    try {
      const l = await X1.getLyrics(rest);
      await reply(`🎤 Karaoke: ${l.title} - ${l.artist}\n\n${l.lyrics.slice(0, 2000)}`);
    } catch (e) {
      await reply(`Lirik tak jumpa (${e.message}). Cuba .play ${rest} untuk dengar lagu.`);
    }
    try {
      const { previewSong } = require('./play');
      const pv = await previewSong(rest);
      await sock.sendMessage(from, { audio: { url: pv.previewUrl }, mimetype: 'audio/mp4', ptt: false }, { quoted: msg });
    } catch {}
    return true;
  }

  // ===== BATCH 8 (Student / Lecturer / Business) =====
  if (cmd === 'humanize' || cmd === 'ringkas') {
    const text = restRaw;
    if (!text) { await reply(`Guna: .${cmd} <teks>\nPaste teks kau, bot tulis semula dengan gaya manusia natural.`); return true; }
    if (text.length > 2000) { await reply('Teks terlalu panjang (max 2000 aksara). Pendekkan sikit.'); return true; }
    try {
      await reply('tulis semula, sekejap...');
      const prompt = cmd === 'humanize'
        ? `Tulis semula teks ini dengan gaya penulisan manusia yang natural (ayat panjang-pendek bercampur, bahasa santai, elak bunyi robot/AI). Jangan tambah fakta baru, jangan ubah maksud. Teks:\n\n${text}`
        : `Ringkaskan teks ini kepada 3-5 bullet point yang penting saja, bahasa mudah. Teks:\n\n${text}`;
      const qid = await museBridge.enqueue(prompt, from, sender);
      const ans = await museBridge.waitForAnswer(qid, 120000);
      if (ans) {
        const t = ans.text || ans.caption || '';
        await reply(t || 'tak dapat jawapan, cuba lagi');
      } else {
        await reply('merlyn lambat sikit — cuba lagi sebentar lagi.');
      }
    } catch (e) { await reply(`gagal: ${e.message}`); }
    return true;
  }
  if (cmd === 'tulis') {
    const text = restRaw;
    if (!text && !ctx.imageBuffer) { await reply('Guna: .tulis <teks>\nAtau: hantar gambar dengan caption .tulis <teks>'); return true; }
    try {
      const txtPath = path.join(DATA, 'tulis.txt');
      const outPath = path.join(DATA, 'out', 'tulis.png');
      fs.mkdirSync(path.join(DATA, 'out'), { recursive: true });
      fs.writeFileSync(txtPath, text || ' ');
      let bgPath = null;
      if (ctx.imageBuffer) { bgPath = path.join(DATA, 'tulis-bg.jpg'); fs.writeFileSync(bgPath, ctx.imageBuffer); }
      await new Promise((resolve, reject) => {
        execFile('python3', [path.join(__dirname, 'handwrite.py'), txtPath, outPath, ...(bgPath ? [bgPath] : [])], { timeout: 30000 }, (err, stdout) => err ? reject(err) : resolve(stdout));
      });
      await sock.sendMessage(from, { image: fs.readFileSync(outPath), caption: 'Nota tulisan tangan kau — siap!' }, { quoted: msg });
      try { fs.unlinkSync(outPath); } catch {}
    } catch (e) { await reply(`tulis gagal: ${e.message}`); }
    return true;
  }
  if (cmd === 'nota') {
    const sub = (args[0] || '').toLowerCase();
    if (sub === 'saya') {
      const mem = getUserMemory();
      const mine = ((mem[userKey(from, sender)] || {}).notes || []);
      if (!mine.length) { await reply('Kau belum ada nota. Taip .simpan <teks> untuk simpan.'); return true; }
      await reply(`📝 Nota kau:\n${mine.map((n, i) => `${i + 1}. ${n.text}`).join('\n')}`);
      return true;
    }
    if (sub === 'list') {
      const mem = getUserMemory();
      const all = [];
      for (const [k, v] of Object.entries(mem)) if (k.startsWith(from + '::')) (v.notes || []).forEach((n) => all.push(n.text));
      if (!all.length) { await reply('Belum ada nota dalam grup ni.'); return true; }
      await reply(`📝 Nota grup (${all.length}):\n${all.map((t, i) => `${i + 1}. ${t}`).join('\n')}`);
      return true;
    }
    await reply('Guna: .nota saya | .nota list');
    return true;
  }
  if (cmd === 'jadualsaya') {
    await reply('Guna: .jadual saya <teks> untuk simpan, .jadual saya untuk tengok.');
    return true;
  }
  if (cmd === 'tugasan') {
    const sub = (args[0] || '').toLowerCase();
    const mem = getUserMemory();
    const key = userKey(from, sender);
    mem[key] = mem[key] || {};
    if (sub === 'saya') {
      const list = (mem[key].assignments || []).filter((a) => !a.done);
      if (!list.length) { await reply('Tiada tugasan. Tambah: .tugasan <apa> <tarikh YYYY-MM-DD>'); return true; }
      const now = new Date();
      await reply(`📚 Tugasan kau:\n${list.map((a, i) => { const days = Math.ceil((new Date(a.due) - now) / 86400000); return `${i + 1}. ${a.what} — ${a.due} (${days < 0 ? 'LEWAT ' + (-days) + ' hari' : days + ' hari lagi'})`; }).join('\n')}`);
      return true;
    }
    if (sub === 'siap') {
      const idx = parseInt(args[1], 10);
      const list = mem[key].assignments || [];
      const open = list.filter((a) => !a.done);
      if (!open[idx - 1]) { await reply('Nombor tugasan tak wujud. Taip .tugasan saya dulu.'); return true; }
      open[idx - 1].done = true;
      saveUserMemory(mem);
      await reply(`✅ Tugasan "${open[idx - 1].what}" dah siap!`);
      return true;
    }
    const m = restRaw.match(/^(.*?)\s+(\d{4}-\d{2}-\d{2})$/);
    if (!m) { await reply('Guna: .tugasan <apa> <tarikh>\nContoh: .tugasan Math esei 2026-12-15'); return true; }
    mem[key].assignments = mem[key].assignments || [];
    mem[key].assignments.push({ what: m[1].trim(), due: m[2], done: false, at: new Date().toISOString() });
    saveUserMemory(mem);
    await reply(`✅ Tugasan disimpan: ${m[1].trim()} — due ${m[2]}. Taip .tugasan saya untuk tengok.`);
    return true;
  }
  if (cmd === 'bisnes') {
    const price = args[args.length - 1];
    const product = args.slice(0, -1).join(' ').trim();
    if (!product || !price) { await reply('Guna: .bisnes <produk> <harga>\nContoh: .bisnes Baju Meyrn RM25'); return true; }
    const mem = getUserMemory();
    const key = userKey(from, sender);
    mem[key] = mem[key] || {};
    mem[key].products = mem[key].products || [];
    mem[key].products.push({ product, price, at: new Date().toISOString() });
    saveUserMemory(mem);
    await reply(`🛍️ Kad Produk:\n\n${product}\nHarga: ${price}\nPenjual: ${ctx.senderName || 'Meyrn'}\n\nBerminat? DM owner untuk order.`);
    return true;
  }
  if (cmd === 'produk') {
    const mem = getUserMemory();
    const list = ((mem[userKey(from, sender)] || {}).products || []);
    if (!list.length) { await reply('Kau belum ada produk. Tambah: .bisnes <produk> <harga>'); return true; }
    await reply(`🛍️ Produk kau:\n${list.map((p, i) => `${i + 1}. ${p.product} — ${p.price}`).join('\n')}`);
    return true;
  }
  if (cmd === 'invoice') {
    const parts = restRaw.split(/\s+/);
    if (parts.length < 3) { await reply('Guna: .invoice <nama> <item> <harga>\nContoh: .invoice Ali Baju 25'); return true; }
    const [nama, ...restP] = parts;
    const harga = restP[restP.length - 1];
    const item = restP.slice(0, -1).join(' ');
    const date = new Date().toISOString().slice(0, 10);
    await reply(`🧾 INVOIS — Meyrn\nTarikh: ${date}\nKepada: ${nama}\n\nItem: ${item}\nHarga: RM${harga}\nJumlah: RM${harga}\n\nTerima kasih! Bayar melalui DuitNow.`);
    return true;
  }
  if (cmd === 'meet') {
    const sub = (args[0] || '').toLowerCase();
    const mem = getUserMemory();
    const key = userKey(from, sender);
    mem[key] = mem[key] || {};
    if (sub === 'saya') {
      const list = (mem[key].meetings || []);
      if (!list.length) { await reply('Tiada meeting. Tambah: .meet <tajuk> <tarikh> <masa>\nContoh: .meet Bincang projek 2026-12-10 10:00'); return true; }
      await reply(`📅 Meeting kau:\n${list.map((m, i) => `${i + 1}. ${m.title} — ${m.date} ${m.time}`).join('\n')}`);
      return true;
    }
    const m = restRaw.match(/^(.*?)\s+(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2})$/);
    if (!m) { await reply('Guna: .meet <tajuk> <tarikh> <masa>\nContoh: .meet Bincang projek 2026-12-10 10:00'); return true; }
    mem[key].meetings = mem[key].meetings || [];
    mem[key].meetings.push({ title: m[1].trim(), date: m[2], time: m[3] });
    saveUserMemory(mem);
    const due = new Date(`${m[2]}T${m[3]}:00+08:00`).getTime() - Date.now();
    if (due > 0 && due < 30 * 86400000) {
      const r = { id: `MT-${Date.now().toString(36)}`, jid: from, text: `Meeting: ${m[1].trim()} (${m[2]} ${m[3]})`, by: ctx.senderName || sender, dueAt: new Date(`${m[2]}T${m[3]}:00+08:00`).toISOString() };
      X1.addReminder(r);
      scheduleReminder(sock, r);
    }
    await reply(`✅ Meeting disimpan: ${m[1].trim()} — ${m[2]} ${m[3]}. Aku ingatkan kau masa tu.`);
    return true;
  }
  if (cmd === 'ejaan') {
    if (!rest) { await reply('Guna: .ejaan <teks English>\nContoh: .ejaan I goed to school'); return true; }
    try {
      const params = new URLSearchParams({ text: rest, language: 'en-US' });
      const res = await fetch('https://api.languagetool.org/v2/check', { method: 'POST', body: params, signal: AbortSignal.timeout(20000) });
      const d = await res.json();
      const matches = (d.matches || []).slice(0, 5);
      if (!matches.length) { await reply('Ejaan kau ok, tiada kesalahan dikesan.'); return true; }
      await reply(`Ejaan (English):\n${matches.map((mt) => `- "${rest.slice(mt.offset, mt.offset + mt.length)}" → ${mt.replacements?.[0]?.value || '(tiada cadangan)'} (${mt.message})`).join('\n')}\n\nNota: ejaan BM/Indonesia tak disokong oleh LanguageTool, cuba teks English.`);
    } catch (e) { await reply('ejaan gagal, cuba lagi'); }
    return true;
  }

  // ===== BATCH 9 (Custom AI) =====
  if (cmd === 'setai') {
    if (!isOwner) { await reply('Owner saja boleh .setai'); return true; }
    const url = args[0], key = args[1];
    if (!url || !key) { await reply('Guna: .setai <url> <api-key>\nContoh: .setai https://api.example.com/v1 sk-xxx\nMesej kau akan dipadam lepas ni.'); return true; }
    // (a) padam mesej user yang ada key
    try { await sock.sendMessage(from, { delete: msg.key }); } catch {}
    try {
      const models = await customAi.fetchModels(url, key);
      customAi.writeEnvFile({ OPENAI_COMPAT_URL: url.replace(/\/$/, ''), OPENAI_COMPAT_KEY: key, OPENAI_COMPAT_MODEL: models[0] });
      const listMsg = await reply(`Custom AI disambung (model auto: ${models[0]}).\n\nPilih model dengan .pilihai <nombor>:\n${models.slice(0, 20).map((m, i) => `${i + 1}. ${m}`).join('\n')}\n\n(Mesej ni akan dipadam dalam 60 saat — key tak disimpan di mana-mana kecuali .env)`);
      setTimeout(async () => { try { await sock.sendMessage(from, { delete: listMsg.key }); } catch {} }, 60000);
    } catch (e) {
      await reply(`Set AI gagal: ${e.message}\nKey tak disimpan. Cuba lagi dengan URL/key yang betul.`);
    }
    return true;
  }
  if (cmd === 'pilihai') {
    if (!isOwner) { await reply('Owner saja boleh .pilihai'); return true; }
    const arg = rest.trim();
    if (!arg) { await reply('Guna: .pilihai <nombor> atau .pilihai <model-id>'); return true; }
    const cfg = customAi.getConfig();
    if (!cfg.url || !cfg.key) { await reply('Custom AI belum setup. Taip .setai <url> <key> dulu.'); return true; }
    try {
      const models = await customAi.fetchModels(cfg.url, cfg.key);
      let model = arg;
      const n = parseInt(arg, 10);
      if (!isNaN(n) && models[n - 1]) model = models[n - 1];
      if (!models.includes(model)) { await reply(`Model "${arg}" tak ada. Taip .setai semula untuk tengok senarai.`); return true; }
      customAi.writeEnvFile({ OPENAI_COMPAT_MODEL: model });
      await reply(`✅ Custom AI model: ${model}`);
    } catch (e) { await reply(`Pilih model gagal: ${e.message}`); }
    return true;
  }
  if (cmd === 'hapusai') {
    if (!isOwner) { await reply('Owner saja boleh .hapusai'); return true; }
    try { await sock.sendMessage(from, { delete: msg.key }); } catch {}
    customAi.writeEnvFile({ OPENAI_COMPAT_URL: null, OPENAI_COMPAT_KEY: null, OPENAI_COMPAT_MODEL: null });
    await reply('✅ Custom AI dah dipadam dari .env. Fallback balik ke Muse bridge → Gemini → Groq → OpenRouter.');
    return true;
  }
  if (cmd === 'autoupdate') {
    if (!isOwner) { await reply('Owner saja boleh .autoupdate'); return true; }
    const s = readJson('settings.json', { autoupdate: false });
    const arg = (args[0] || '').toLowerCase();
    if (arg === 'on') s.autoupdate = true;
    else if (arg === 'off') s.autoupdate = false;
    else s.autoupdate = !s.autoupdate;
    writeJson('settings.json', s);
    await reply(`Auto-update: ${s.autoupdate ? 'ON ✅' : 'OFF'}\n${s.autoupdate ? 'Bot akan check GitHub setiap 30 minit, pull + restart bila ada commit baru. Download yang sedang jalan akan terganggu masa restart.' : 'Bot takkan update sendiri.'}`);
    return true;
  }

  // ===== .bahasa — bahasa default grup untuk .ai (ms / id / en) =====
  // Mana-mana member boleh set (per-grup, simpan data/settings.json groupLang).
  // .ai auto-detect bahasa soalan dulu; kalau tak dapat bezakan, guna default ni.
  if (cmd === 'bahasa') {
    const LM = require('./lang-memory');
    const arg = (args[0] || '').toLowerCase();
    if (!arg) {
      const cur = LM.getGroupLang(from);
      await reply(`Bahasa grup sekarang: ${cur} (${LM.LANG_NAME[cur]})\n\nTukar: .bahasa ms | .bahasa id | .bahasa en\n.ai jawab ikut bahasa soalan kau dulu — default ni guna bila tak dapat bezakan (BM vs Indonesia banyak perkataan sama).`);
      return true;
    }
    if (!['ms', 'id', 'en'].includes(arg)) {
      await reply('Bahasa tak sah. Guna: .bahasa ms | .bahasa id | .bahasa en');
      return true;
    }
    LM.setGroupLang(from, arg);
    await reply(`Bahasa grup ditukar ke ${arg} (${LM.LANG_NAME[arg]}).\n.ai akan jawab dalam bahasa ni bila soalan tak jelas bahasanya.`);
    return true;
  }

  // ===== .fitur (300-command registry) =====
  if (cmd === 'fitur' || cmd === 'features') {
    const page = parseInt(args[0], 10) || 1;
    await reply(fiturPage(page));
    return true;
  }

  // ===== Registry (200 commands) =====
  const reg = REG.findRegistry(cmd);
  if (reg) {
    try {
      const out = await REG.runRegistry(reg, args, { from, sender });
      if (out && typeof out === 'object' && out.tebak) {
        setQuiz(from, { type: 'tebak', q: out.clue, clue: out.clue, answer: out.answer });
        await reply(`🤔 Tebak ${out.category}!\nClue: ${out.clue}\nJawab dengan .jawab <jawapan>`);
        return true;
      }
      if (out) await reply(String(out));
      else await reply('tak dapat, cuba lagi');
    } catch (e) { await reply(e.message || 'gagal, cuba lagi'); }
    return true;
  }

  return false;
}

module.exports = { handleExtra, processQueue, bumpStats, scheduleReminder, scheduleAllReminders, getAfk, setAfk, clearAfk, getQuiz, setQuiz, clearQuiz, fiturPage, sendCatalog, catalogText };


module.exports = { handleExtra, processQueue, bumpStats, scheduleReminder, scheduleAllReminders, getAfk, setAfk, clearAfk, getQuiz, setQuiz, clearQuiz, fiturPage, sendCatalog, catalogText };
