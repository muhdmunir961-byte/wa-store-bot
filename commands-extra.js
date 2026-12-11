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
const CATALOG = require('./command-catalog');
const SESS = require('./sessions');
const LOKER = require('./loker');
const DOCX = require('./docx');
const TPL = require('./template-lib');
const GITAR = require('./gitar');
const LM = require('./lang-memory');
const tpl = require('./templates');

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

// ---------- .monitor: check site tiap 30 min, alert grup bila status berubah ----------
function getMonitors() { return readJson('monitor.json', []); }
function saveMonitors(m) { writeJson('monitor.json', m); }
async function checkOneMonitor(sock, m) {
  let up = false, info = '';
  try {
    const r = await fetch(m.url, { signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'MerlynBot-monitor/1.0' } });
    up = r.status >= 200 && r.status < 500; info = String(r.status);
  } catch (e) { up = false; info = e.name === 'TimeoutError' ? 'timeout' : 'error'; }
  if (m.lastStatus !== undefined && m.lastStatus !== up) {
    const txt = up ? `✅ ${m.url} dah HIDUP balik (status ${info})` : `⚠️ ${m.url} DOWN (status: ${info}) — semak server kau!`;
    try { await sock.sendMessage(m.group, { text: txt }); } catch {}
  }
  m.lastStatus = up; m.lastCheck = new Date().toISOString();
  return m;
}
let monitorTimer = null;
function scheduleAllMonitors(sock) {
  if (monitorTimer) return;
  monitorTimer = setInterval(async () => {
    const list = getMonitors();
    for (let i = 0; i < list.length; i++) list[i] = await checkOneMonitor(sock, list[i]);
    saveMonitors(list);
  }, 30 * 60 * 1000);
  if (monitorTimer.unref) monitorTimer.unref();
}

// ---------- .tempmail / .inbox: satu alamat sementara per orang per grup ----------
function getTempMail() { return readJson('tempmail.json', {}); }
function saveTempMail(m) { writeJson('tempmail.json', m); }
function randName(n) { const c = 'abcdefghijklmnopqrstuvwxyz'; let s = ''; for (let i = 0; i < n; i++) s += c[Math.floor(Math.random() * c.length)]; return s; }
async function maildropInbox(mailbox) {
  const r = await fetch('https://api.maildrop.cc/graphql', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: `{ inbox(mailbox: "${String(mailbox).replace(/"/g, '')}") { id headerfrom mailfrom subject date data html } }` }), signal: AbortSignal.timeout(12000) });
  const j = await r.json();
  if (j.errors) throw new Error('maildrop gagal');
  return (j.data && j.data.inbox) || [];
}
async function mailtmDomains() {
  const cache = readJson('tempmail-domains.json', {});
  if (cache.domains && cache.domains.length && (Date.now() - (cache.fetchedAt || 0) < 24 * 60 * 60 * 1000)) return cache.domains;
  const r = await fetch('https://api.mail.tm/domains?page=1', { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('mail.tm 403/block');
  const j = await r.json();
  const domains = (j['hydra:member'] || []).filter((d) => d.isActive).map((d) => d.domain);
  writeJson('tempmail-domains.json', { domains, fetchedAt: Date.now() });
  return domains;
}
async function mailtmCreate(email, password) {
  const r = await fetch('https://api.mail.tm/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: email, password }), signal: AbortSignal.timeout(12000) });
  if (r.status !== 201) return null;
  const token = await mailtmToken(email, password);
  return token ? { token } : null;
}
async function mailtmToken(email, password) {
  const r = await fetch('https://api.mail.tm/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: email, password }), signal: AbortSignal.timeout(12000) });
  if (!r.ok) return null;
  const j = await r.json();
  return j.token || null;
}
async function mailtmMessages(token) {
  const r = await fetch('https://api.mail.tm/messages?page=1', { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(12000) });
  if (r.status === 401) return null;
  if (!r.ok) throw new Error('mail.tm gagal');
  const j = await r.json();
  return j['hydra:member'] || [];
}
async function mailtmMessage(token, id) {
  const r = await fetch(`https://api.mail.tm/messages/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) return null;
  return r.json();
}

// ---------- .meme: cache template memegen.link 1 jam ----------
let memeTemplates = null; let memeTemplatesAt = 0;
async function getMemeTemplates() {
  if (memeTemplates && Date.now() - memeTemplatesAt < 3600e3) return memeTemplates;
  const r = await fetch('https://api.memegen.link/templates', { signal: AbortSignal.timeout(10000) });
  const j = await r.json();
  memeTemplates = j.map((t) => ({ id: t.id, name: t.name, lines: t.lines }));
  memeTemplatesAt = Date.now();
  return memeTemplates;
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

// ---------- .fitur pagination (registry — setiap entri ada kolum kategori) ----------
const ALL_CATS = ['Lagu', 'Panel', 'Game', 'Games', 'Tools', 'Info', 'Fun', 'Student', 'Bisnes', 'Indo', 'Group'];
function fiturPage(page) {
  const per = 30;
  const all = REG.REGISTRY.map((e) => ({ name: e.name, cat: e.cat, desc: e.desc || '' }));
  const total = Math.ceil(all.length / per);
  const p = Math.max(1, Math.min(total, page || 1));
  const slice = all.slice((p - 1) * per, p * per);
  const lines = slice.map((e) => `.${e.name} [${e.cat}]`);
  return `📋 Fitur (${all.length} command registry, ${CATALOG.allCommands().length} total termasuk command utama)\nHalaman ${p}/${total} — setiap command ada kategori [..]\n\n${lines.join('\n')}\n\nTaip .fitur ${p + 1} untuk halaman seterusnya. .help untuk command utama ikut kategori, .panduan <command> untuk cara guna.`;
}

// ---------- .beasiswa data (data/beasiswa.json — link rasmi, deadline jujur) ----------
function loadBeasiswa() {
  let d = readJson('beasiswa.json', null);
  if (!d || !Array.isArray(d.items)) {
    // Fallback: seed yang ikut commit (data/ gitignored, tak ikut push)
    try {
      const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'beasiswa-seed.json'), 'utf8'));
      if (seed && Array.isArray(seed.items)) {
        d = seed;
        try { fs.writeFileSync(path.join(DATA, 'beasiswa.json'), JSON.stringify(seed, null, 2)); } catch {}
      }
    } catch {}
  }
  return d && Array.isArray(d.items) ? d : { lastUpdated: null, items: [] };
}
function beasiswaDetail(b) {
  const lines = [`🎓 ${b.name}`, `Negara: ${b.country} • ${b.category || ''}`, `Provider: ${b.provider || '-'}`];
  if (b.deadline) lines.push(`Deadline: ${b.deadline}`);
  if (b.syarat && b.syarat.length) lines.push('', 'Syarat ringkas:', ...b.syarat.map((s) => `- ${s}`));
  if (b.link) lines.push('', `Link rasmi: ${b.link}`);
  lines.push('', 'Reply nama beasiswa lain untuk detail, atau .beasiswa untuk senarai penuh.');
  return lines.join('\n');
}
function findBeasiswa(list, q) {
  const n = String(q || '').toLowerCase().trim();
  if (!n) return null;
  return list.find((b) => b.id === n)
    || list.find((b) => b.name.toLowerCase().includes(n))
    || list.find((b) => (b.alias || []).some((a) => String(a).toLowerCase() === n));
}

// ---------- .loker: pisah keyword + kota ----------
const LOKER_CITIES = ['kuala lumpur', 'kl', 'selangor', 'johor', 'penang', 'pulau pinang', 'melaka', 'perak', 'kedah', 'kelantan', 'terengganu', 'pahang', 'negeri sembilan', 'sabah', 'sarawak', 'jakarta', 'bandung', 'surabaya', 'medan', 'semarang', 'makassar', 'yogyakarta', 'jogja', 'bali', 'denpasar', 'bekasi', 'bogor', 'depok', 'tangerang', 'pekanbaru', 'balikpapan', 'palembang', 'batam', 'malang', 'solo', 'cirebon', 'banten'];
function parseLokerQuery(rest) {
  const t = String(rest || '').trim();
  if (!t) return { keyword: '', kota: '' };
  const low = t.toLowerCase();
  for (const c of LOKER_CITIES) {
    if (low === c) return { keyword: '', kota: t };
    if (low.endsWith(' ' + c)) return { keyword: t.slice(0, t.length - c.length).trim(), kota: t.slice(t.length - c.length).trim() };
  }
  return { keyword: t, kota: '' };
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
  // Data sebenar dari command-catalog, split ikut kategori — bukan dump semua.
  const CM = require('./catalog-menu');
  const resolved = CM.resolveCategory(cat);
  return resolved ? CM.categoryText(resolved, 1) : CM.menuText();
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
    const sharp = require('sharp');
    const toSticker = (buf) => sharp(buf)
      .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp().toBuffer();
    try {
      // .sticker audio <teks> — sticker teks + voice note (WA takde sticker
      // ber-audio native; ni pasangan sticker + voice sekali hantar).
      if ((args[0] || '').toLowerCase() === 'audio') {
        const text = args.slice(1).join(' ').trim().slice(0, 120);
        if (!text && !ctx.imageBuffer) { await reply('Guna: .sticker audio <teks>\nContoh: .sticker audio hai semua'); return true; }
        const label = text || '🔊';
        const esc = label.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        const svg = `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg"><rect width="512" height="512" rx="64" fill="#7c3aed"/><text x="256" y="240" font-size="72" text-anchor="middle">🔊</text><text x="256" y="340" font-family="sans-serif" font-size="44" font-weight="bold" fill="#ffffff" text-anchor="middle">${esc}</text></svg>`;
        const webp = ctx.imageBuffer ? await toSticker(ctx.imageBuffer) : await sharp(Buffer.from(svg)).webp().toBuffer();
        await sock.sendMessage(from, { sticker: webp }, { quoted: msg });
        if (text) {
          const buf = await X2.getTts(text, 'id');
          await sock.sendMessage(from, { audio: buf, mimetype: 'audio/mpeg', ptt: true }, { quoted: msg });
        }
        return true;
      }
      // Video/GIF caption .sticker — sticker animasi (animated webp).
      if (ctx.videoBuffer) {
        const tmpIn = path.join(DATA, `sticker-in-${Date.now()}.mp4`);
        const tmpOut = path.join(DATA, `sticker-out-${Date.now()}.webp`);
        fs.writeFileSync(tmpIn, ctx.videoBuffer);
        require('child_process').execFileSync('ffmpeg',
          ['-y', '-v', 'error', '-t', '6', '-i', tmpIn,
           '-vf', 'fps=12,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000',
           '-c:v', 'libwebp', '-loop', '0', '-q:v', '60', tmpOut],
          { timeout: 60000 });
        const webp = fs.readFileSync(tmpOut);
        fs.unlinkSync(tmpIn); fs.unlinkSync(tmpOut);
        await sock.sendMessage(from, { sticker: webp }, { quoted: msg });
        return true;
      }
      // .sticker <teks> — sticker teks.
      const text = args.join(' ').trim().slice(0, 60);
      if (!ctx.imageBuffer && text) {
        const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        const svg = `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg"><rect width="512" height="512" rx="64" fill="#111827"/><text x="256" y="276" font-family="sans-serif" font-size="52" font-weight="bold" fill="#ffffff" text-anchor="middle">${esc}</text></svg>`;
        const webp = await sharp(Buffer.from(svg)).webp().toBuffer();
        await sock.sendMessage(from, { sticker: webp }, { quoted: msg });
        return true;
      }
      const buf = ctx.imageBuffer;
      if (!buf) { await reply('Guna:\n- gambar caption .sticker\n- reply gambar .sticker\n- .sticker <teks>\n- video/GIF caption .sticker (animasi)\n- .sticker audio <teks> (sticker + voice)'); return true; }
      const webp = await toSticker(buf);
      await sock.sendMessage(from, { sticker: webp }, { quoted: msg });
    } catch (e) { await reply(`sticker gagal: ${e.message}`); }
    return true;
  }
  if (cmd === 'hd') {
    const buf = ctx.imageBuffer;
    if (!buf) { await reply('Guna: hantar gambar dengan caption .hd, atau reply gambar dengan .hd\nContoh: .hd 2 (besarkan 2x) | .hd 4 (besarkan 4x)'); return true; }
    let scale = parseInt(args[0], 10);
    if (![2, 3, 4].includes(scale)) scale = 2;
    try {
      const sharp = require('sharp');
      const meta = await sharp(buf).metadata();
      const w = Math.min((meta.width || 0) * scale, 4096);
      const h = Math.min((meta.height || 0) * scale, 4096);
      const out = await sharp(buf).resize(w, h, { kernel: sharp.kernel.lanczos3 }).sharpen().jpeg({ quality: 92 }).toBuffer();
      await sock.sendMessage(from, { image: out, caption: `HD siap! ${meta.width}x${meta.height} → ${w}x${h} (${scale}x upscale + sharpen)` }, { quoted: msg });
    } catch (e) { await reply(`hd gagal: ${e.message}`); }
    return true;
  }
  if (cmd === 'loadtest' || cmd === 'stresstest') {
    // Load test ringan untuk software engineer — BUKAN DDoS. Cap ketat
    // (max 100 request, 10 serentak, timeout 8s) supaya tak boleh jadi
    // senjata. Test website sendiri / yang kau ada kebenaran saja.
    let url = (args[0] || '').trim();
    if (!url) { await reply('Guna: .loadtest <url> [jumlah] [serentak]\nContoh: .loadtest https://example.com 50 5\nMax: 100 request, 10 serentak. Test website kau sendiri / yang ada kebenaran saja.'); return true; }
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    let total = parseInt(args[1], 10); if (!total || total < 1) total = 50; total = Math.min(total, 100);
    let conc = parseInt(args[2], 10); if (!conc || conc < 1) conc = 5; conc = Math.min(conc, 10);
    await reply(`Load test mula: ${url}\n${total} request, ${conc} serentak...`);
    const t0 = Date.now();
    const lats = []; let ok = 0, fail = 0; const fails = {};
    let idx = 0;
    async function worker() {
      while (idx < total) {
        idx++;
        const s = Date.now();
        try {
          const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'MerlynBot-loadtest/1.0' } });
          lats.push(Date.now() - s);
          if (r.status >= 200 && r.status < 300) ok++;
          else { fail++; fails[r.status] = (fails[r.status] || 0) + 1; }
        } catch (e) { fail++; const k = e.name === 'TimeoutError' ? 'timeout' : 'error'; fails[k] = (fails[k] || 0) + 1; }
      }
    }
    await Promise.all(Array.from({ length: conc }, () => worker()));
    const dt = (Date.now() - t0) / 1000;
    lats.sort((a, b) => a - b);
    const avg = lats.length ? Math.round(lats.reduce((a, b) => a + b, 0) / lats.length) : 0;
    const min = lats[0] || 0, max = lats[lats.length - 1] || 0;
    const p95 = lats.length ? lats[Math.min(lats.length - 1, Math.floor(lats.length * 0.95))] : 0;
    const rps = (total / Math.max(dt, 0.01)).toFixed(1);
    const failStr = Object.entries(fails).map(([k, v]) => `${k} x${v}`).join(', ') || '-';
    const verdict = fail === 0 ? 'Server steady — semua request lepas.' : (fail / total > 0.5 ? 'Lebih separuh gagal — server struggle / block.' : 'Ada yang gagal — semak status kat atas.');
    await reply(`Hasil load test: ${url}\nRequest: ${total} (${ok} OK, ${fail} gagal)\nMasa: ${dt.toFixed(1)}s | ${rps} req/s\nLatency: min ${min}ms, avg ${avg}ms, p95 ${p95}ms, max ${max}ms\nGagal: ${failStr}\n${verdict}`);
    return true;
  }
  // ---------- batch github-plan: cekweb / ss / crypto / monitor / meme / dns / whois / base64 / str / repo / repomix / filter ----------
  // Semua free / no-key. Sumber: CoinGecko, dns.google, Verisign RDAP, GitHub API,
  // memegen.link, sharp, puppeteer. Underrated gems (changedetection.io, Sttr,
  // Cobalt, repomix, SkillSpector) jadi inspirasi; hype overrated (Strata /
  // local-LLM besar, FreeHand) tak dikejar — bridge Muse dah cukup.
  if (cmd === 'cekweb') {
    let url = (args[0] || '').trim();
    if (!url) { await reply('Guna: .cekweb <url>\nContoh: .cekweb https://kyuurzy.com\nCek status, masa respon, server + SSL expiry.'); return true; }
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    let host = '';
    try { host = new URL(url).hostname; } catch { await reply('URL tak sah. Contoh: .cekweb https://example.com'); return true; }
    const t0 = Date.now();
    let status = '', server = '', ctype = '', size = '';
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'MerlynBot-cekweb/1.0' }, redirect: 'manual' });
      status = `${r.status} ${r.statusText || ''}`.trim();
      server = r.headers.get('server') || '-';
      ctype = r.headers.get('content-type') || '-';
      const len = r.headers.get('content-length');
      size = len ? `${(parseInt(len, 10) / 1024).toFixed(1)} KB` : 'tak dinyatakan';
    } catch (e) {
      await reply(`Cek web: ${url}\nStatus: GAGAL — ${e.name === 'TimeoutError' ? 'timeout 10s' : 'tak dapat sambung'}\nSite mungkin down / block bot.`);
      return true;
    }
    const ms = Date.now() - t0;
    let ssl = 'bukan HTTPS';
    if (url.startsWith('https://')) {
      try {
        const tls = require('tls');
        const cert = await new Promise((res, rej) => {
          const s = tls.connect({ host, port: 443, servername: host, timeout: 8000 }, () => { const c = s.getPeerCertificate(); s.end(); res(c); });
          s.on('error', rej); s.on('timeout', () => { s.destroy(); rej(new Error('timeout')); });
        });
        if (cert && cert.valid_to) {
          const exp = new Date(cert.valid_to);
          const days = Math.ceil((exp.getTime() - Date.now()) / 86400000);
          ssl = `tamat ${exp.toISOString().slice(0, 10)} (${days >= 0 ? days + ' hari lagi' : 'DAH TAMAT ' + Math.abs(days) + ' hari'})`;
        } else ssl = 'tak dapat baca cert';
      } catch { ssl = 'tak dapat baca cert'; }
    }
    await reply(`Cek web: ${url}\nStatus: ${status}\nRespon: ${ms}ms\nServer: ${server}\nJenis: ${ctype}\nSaiz: ${size}\nSSL: ${ssl}`);
    return true;
  }
  if (cmd === 'ss') {
    // Screenshot via thum.io (free, no key) — puppeteer tak boleh lalu
    // proxy VM ni (ERR_TUNNEL_CONNECTION_FAILED). thum.io render async:
    // fetch pertama trigger render (balas spinner GIF), fetch kedua
    // (~12s lepas tu) baru dapat screenshot sebenar (PNG).
    let url = (args[0] || '').trim();
    if (!url) { await reply('Guna: .ss <url>\nContoh: .ss https://kyuurzy.com\nScreenshot website, gambar terus masuk grup.'); return true; }
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    await reply(`Screenshot ${url} — tunggu ~15 saat...`);
    try {
      const shotUrl = `https://image.thum.io/get/width/1280/crop/800/${url}`;
      const grab = async () => {
        const r = await fetch(shotUrl, { signal: AbortSignal.timeout(25000), headers: { 'User-Agent': 'MerlynBot-ss/1.0' } });
        if (!r.ok) throw new Error('thum.io ' + r.status);
        return { type: r.headers.get('content-type') || '', buf: Buffer.from(await r.arrayBuffer()) };
      };
      let shot = await grab();
      if (shot.type.includes('gif')) { await sleep(12000); shot = await grab(); }
      if (shot.type.includes('gif')) { await sleep(10000); shot = await grab(); }
      const note = shot.type.includes('gif') ? '\n(Site berat — screenshot mungkin masih loading, cuba .ss lagi.)' : '';
      await sock.sendMessage(from, { image: shot.buf, caption: `Screenshot: ${url}${note}` }, { quoted: msg });
    } catch (e) { await reply(`Screenshot gagal: ${String(e.message || e).slice(0, 120)}`); }
    return true;
  }
  if (cmd === 'crypto') {
    const MAP = { btc: 'bitcoin', eth: 'ethereum', sol: 'solana', doge: 'dogecoin', xrp: 'ripple', ada: 'cardano', usdt: 'tether', bnb: 'binancecoin', ltc: 'litecoin', link: 'chainlink', dot: 'polkadot', avax: 'avalanche-2', trx: 'tron', ton: 'toncoin', shib: 'shiba-inu' };
    const names = (args.length ? args : ['btc']).map((a) => a.toLowerCase());
    const ids = []; const labels = {};
    for (const n of names) { const id = MAP[n] || n; if (!ids.includes(id)) { ids.push(id); labels[id] = n.toUpperCase(); } }
    if (ids.length > 5) ids.length = 5;
    try {
      const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids.join(',')}&vs_currencies=usd,myr&include_24hr_change=true`, { signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error('coingecko ' + r.status);
      const j = await r.json();
      const lines = [];
      for (const id of ids) {
        const d = j[id];
        if (!d) { lines.push(`${labels[id]}: tak jumpa (cuba btc/eth/sol/doge/xrp)`); continue; }
        const ch = d.usd_24h_change;
        const arrow = ch > 0 ? '▲' : ch < 0 ? '▼' : '—';
        const fmt = (n) => n >= 1000 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : n.toFixed(2);
        lines.push(`${labels[id]}: $${fmt(d.usd)} | RM${fmt(d.myr)} ${arrow} ${Math.abs(ch).toFixed(2)}% (24j)`);
      }
      await reply(`Harga crypto (CoinGecko):\n${lines.join('\n')}`);
    } catch (e) { await reply('Crypto gagal — CoinGecko sibuk / had API. Cuba lagi sikit.'); }
    return true;
  }
  if (cmd === 'monitor') {
    const sub = (args[0] || '').toLowerCase();
    const list = getMonitors().filter((m) => m.group === from);
    if (sub === 'list') {
      if (!list.length) { await reply('Tiada site dimonitor. Guna: .monitor <url>'); return true; }
      const lines = list.map((m, i) => `${i + 1}. ${m.url} — ${m.lastStatus === undefined ? 'belum dicek' : m.lastStatus ? 'UP ✅' : 'DOWN ⚠️'} (cek: ${m.lastCheck ? m.lastCheck.slice(0, 16).replace('T', ' ') : '-'})`);
      await reply(`Site dimonitor (cek tiap 30 minit):\n${lines.join('\n')}\nHenti: .monitor stop <url>`);
      return true;
    }
    if (sub === 'stop') {
      const url = (args[1] || '').trim();
      if (!url) { await reply('Guna: .monitor stop <url>'); return true; }
      const all = getMonitors();
      const kept = all.filter((m) => !(m.group === from && m.url.includes(url)));
      if (kept.length === all.length) { await reply('URL tu tak ada dalam senarai monitor.'); return true; }
      saveMonitors(kept);
      await reply(`Monitor dihenti: ${url}`);
      return true;
    }
    let url = (args[0] || '').trim();
    if (!url) { await reply('Guna: .monitor <url> | .monitor list | .monitor stop <url>\nContoh: .monitor https://kyuurzy.com\nBot check tiap 30 minit, alert grup kalau down / hidup balik. Max 5 site per grup.'); return true; }
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    try { new URL(url); } catch { await reply('URL tak sah.'); return true; }
    if (list.length >= 5) { await reply('Max 5 site per grup. Henti satu dulu: .monitor stop <url>'); return true; }
    if (list.some((m) => m.url === url)) { await reply(`${url} dah dimonitor.`); return true; }
    const all = getMonitors();
    const entry = { url, group: from, lastStatus: undefined, lastCheck: null, by: sender };
    all.push(entry);
    saveMonitors(all);
    await checkOneMonitor(sock, entry);
    saveMonitors(all);
    await reply(`Monitor ON: ${url}\nAku check tiap 30 minit, alert sini kalau down / hidup balik.\nStatus sekarang: ${entry.lastStatus ? 'UP ✅' : 'DOWN ⚠️'}`);
    return true;
  }
  if (cmd === 'meme') {
    const parts = rest.split('|').map((s) => s.trim());
    const tplName = (parts[0] || '').toLowerCase();
    if (!tplName) {
      // Bare .meme = meme rawak (kelakuan lama, kekal) + hint buat sendiri.
      try {
        const m = await X2.getMeme();
        const hint = 'Nak buat sendiri: .meme drake | atas | bawah (.meme list = template)';
        if (/\.(jpg|jpeg|png)$/i.test(m.url)) await sock.sendMessage(from, { image: { url: m.url }, caption: `${m.title}\n${hint}` }, { quoted: msg });
        else await reply(`${m.title}\n${m.url}\n${hint}`);
      } catch { await reply('Meme rawak gagal. Cuba: .meme drake | atas | bawah'); }
      return true;
    }
    if (tplName === 'list') {
      try {
        const ts = await getMemeTemplates();
        const pop = ['drake', 'distracted-boyfriend', 'two-buttons', 'bernie-sanders', 'buzz-woody', 'change-my-mind', 'success-kid', 'gru', 'one-does-not-simply', 'disaster-girl'];
        const names = pop.map((id) => { const t = ts.find((x) => x.id === id); return t ? `${t.id} (${t.name})` : id; });
        await reply(`Template popular:\n${names.join('\n')}\nJumlah template: ${ts.length} — taip nama template lain pun boleh.\nGuna: .meme <template> | <atas> | <bawah>`);
      } catch { await reply('Guna: .meme <template> | <atas> | <bawah>\nContoh: .meme drake | aku | kawan aku'); }
      return true;
    }
    const top = parts[1] || '_'; const bottom = parts[2] || '_';
    const slug = (s) => encodeURIComponent(String(s || '_').replace(/_/g, '__').replace(/ /g, '_'));
    try {
      const ts = await getMemeTemplates();
      const t = ts.find((x) => x.id === tplName) || ts.find((x) => x.name.toLowerCase().includes(tplName));
      if (!t) { await reply(`Template "${tplName}" tak jumpa. Taip .meme saja untuk tengok template popular.`); return true; }
      const imgUrl = `https://api.memegen.link/images/${t.id}/${slug(top)}/${slug(bottom)}.jpg`;
      await sock.sendMessage(from, { image: { url: imgUrl }, caption: `Meme: ${t.name}` }, { quoted: msg });
    } catch (e) { await reply('Meme gagal — memegen.link sibuk. Cuba lagi.'); }
    return true;
  }
  if (cmd === 'dns') {
    const domain = (args[0] || '').trim();
    const type = (args[1] || 'A').toUpperCase();
    if (!domain) { await reply('Guna: .dns <domain> [jenis]\nContoh: .dns kyuurzy.com | .dns kyuurzy.com MX\nJenis: A, AAAA, MX, TXT, NS, CNAME'); return true; }
    const okTypes = ['A', 'AAAA', 'MX', 'TXT', 'NS', 'CNAME'];
    const t = okTypes.includes(type) ? type : 'A';
    try {
      const r = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=${t}`, { signal: AbortSignal.timeout(10000) });
      const j = await r.json();
      if (j.Status !== 0 || !j.Answer || !j.Answer.length) { await reply(`DNS ${domain} (${t}): tiada rekod / domain tak wujud.`); return true; }
      const lines = j.Answer.map((a) => `• ${a.data} (TTL ${a.TTL}s)`);
      await reply(`DNS ${domain} (${t}):\n${lines.join('\n')}`);
    } catch { await reply('DNS gagal — dns.google sibuk. Cuba lagi.'); }
    return true;
  }
  if (cmd === 'whois') {
    const domain = (args[0] || '').trim().toLowerCase();
    if (!domain) { await reply('Guna: .whois <domain>\nContoh: .whois github.com'); return true; }
    const tld = domain.split('.').pop();
    const base = (tld === 'com' || tld === 'net') ? `https://rdap.verisign.com/${tld}/v1/domain/${domain}` : `https://rdap.org/domain/${domain}`;
    try {
      const r = await fetch(base, { signal: AbortSignal.timeout(12000), headers: { Accept: 'application/rdap+json' } });
      if (!r.ok) throw new Error('rdap ' + r.status);
      const j = await r.json();
      const ev = {};
      for (const e of (j.events || [])) ev[e.eventAction] = e.eventDate;
      let registrar = '-';
      for (const ent of (j.entities || [])) {
        if ((ent.roles || []).includes('registrar')) {
          const fn = (ent.vcardArray && ent.vcardArray[1] || []).find((x) => x[0] === 'fn');
          registrar = (fn && fn[3]) || '-';
          break;
        }
      }
      const fmtD = (s) => s ? s.slice(0, 10) : '-';
      let expLine = fmtD(ev.expiration);
      if (ev.expiration) {
        const days = Math.ceil((new Date(ev.expiration).getTime() - Date.now()) / 86400000);
        expLine += days >= 0 ? ` (${days} hari lagi)` : ' (DAH TAMAT)';
      }
      const status = (j.status || []).join(', ') || '-';
      await reply(`Whois: ${j.ldhName || domain}\nRegistrar: ${registrar}\nDaftar: ${fmtD(ev.registration)}\nTamat: ${expLine}\nStatus: ${status}`);
    } catch (e) { await reply(`Whois gagal untuk ${domain} — RDAP tak balas / domain tak wujud. Cuba: https://who.is/whois/${domain}`); }
    return true;
  }
  if (cmd === 'base64') {
    const mode = (args[0] || 'encode').toLowerCase();
    let text = '';
    if (mode === 'encode' || mode === 'decode') text = args.slice(1).join(' ');
    else text = args.join(' ');
    if (!text) { await reply('Guna: .base64 <teks> | .base64 decode <base64>\nContoh: .base64 hello | .base64 decode aGVsbG8='); return true; }
    try {
      if (mode === 'decode') await reply(`Base64 decode:\n${Buffer.from(text.replace(/\s/g, ''), 'base64').toString('utf8')}`);
      else await reply(`Base64 encode:\n${Buffer.from(text, 'utf8').toString('base64')}`);
    } catch { await reply('Base64 gagal — teks tak sah.'); }
    return true;
  }
  if (cmd === 'str') {
    const aksi = (args[0] || '').toLowerCase();
    const text = args.slice(1).join(' ');
    if (!aksi || !text) { await reply('Guna: .str <aksi> <teks>\nAksi: upper, lower, reverse, len, md5, sha256, urlenc, urldec\nContoh: .str md5 hello'); return true; }
    if (text.length > 1000) { await reply('Teks max 1000 aksara.'); return true; }
    const crypto = require('crypto');
    let out = '';
    if (aksi === 'upper') out = text.toUpperCase();
    else if (aksi === 'lower') out = text.toLowerCase();
    else if (aksi === 'reverse') out = [...text].reverse().join('');
    else if (aksi === 'len' || aksi === 'length') out = `Panjang: ${text.length} aksara, ${text.split(/\s+/).filter(Boolean).length} perkataan`;
    else if (aksi === 'md5') out = crypto.createHash('md5').update(text).digest('hex');
    else if (aksi === 'sha256') out = crypto.createHash('sha256').update(text).digest('hex');
    else if (aksi === 'urlenc') out = encodeURIComponent(text);
    else if (aksi === 'urldec') { try { out = decodeURIComponent(text); } catch { await reply('URL decode gagal — teks tak sah.'); return true; } }
    else { await reply('Aksi tak kenal. Aksi: upper, lower, reverse, len, md5, sha256, urlenc, urldec'); return true; }
    await reply(out);
    return true;
  }
  if (cmd === 'repo') {
    const full = (args[0] || '').trim().replace(/^https?:\/\/github\.com\//i, '');
    if (!full || !/^[^/\s]+\/[^/\s]+$/.test(full)) { await reply('Guna: .repo <owner/repo>\nContoh: .repo grafana/k6'); return true; }
    try {
      const r = await fetch(`https://api.github.com/repos/${full}`, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'MerlynBot', Accept: 'application/vnd.github+json' } });
      if (r.status === 404) { await reply(`Repo ${full} tak jumpa (private / salah nama?).`); return true; }
      if (!r.ok) throw new Error('github ' + r.status);
      const j = await r.json();
      await reply(`Repo: ${j.full_name}\n${j.description || '—'}\n⭐ ${j.stargazers_count.toLocaleString()} | 🍴 ${j.forks_count.toLocaleString()} | 🐛 ${j.open_issues_count} isu\nBahasa: ${j.language || '-'} | Lesen: ${(j.license && j.license.spdx_id) || '-'}\nUpdate: ${String(j.updated_at || '').slice(0, 10)}\n${j.html_url}`);
    } catch { await reply('Repo gagal — GitHub API sibuk / had request. Cuba lagi.'); }
    return true;
  }
  if (cmd === 'repomix') {
    const full = (args[0] || '').trim().replace(/^https?:\/\/github\.com\//i, '');
    if (!full || !/^[^/\s]+\/[^/\s]+$/.test(full)) { await reply('Guna: .repomix <owner/repo>\nContoh: .repomix grafana/k6\nBot pack repo jadi satu fail teks (untuk bagi kat AI). Max 100 fail / 200KB — fail besar & binary skip.'); return true; }
    await reply(`Pack repo ${full} — tunggu sikit...`);
    try {
      const H = { 'User-Agent': 'MerlynBot', Accept: 'application/vnd.github+json' };
      const info = await (await fetch(`https://api.github.com/repos/${full}`, { signal: AbortSignal.timeout(12000), headers: H })).json();
      if (info.message === 'Not Found') { await reply(`Repo ${full} tak jumpa.`); return true; }
      const branch = info.default_branch || 'main';
      const tree = await (await fetch(`https://api.github.com/repos/${full}/git/trees/${branch}?recursive=1`, { signal: AbortSignal.timeout(15000), headers: H })).json();
      if (!tree.tree) throw new Error('tree gagal');
      const TEXT_EXT = /\.(js|ts|jsx|tsx|py|md|json|txt|html|css|go|rs|java|yml|yaml|toml|sh|vue|rb|php|c|h|cpp|hpp)$/i;
      const TEXT_NAME = /^(README|LICENSE|LICENCE|Makefile|Dockerfile|CHANGELOG|CONTRIBUTING|Gemfile|Rakefile|\.gitignore|\.env\.example)$/i;
      const isText = (p) => TEXT_EXT.test(p) || TEXT_NAME.test(p.split('/').pop());
      const SKIP = /(^|\/)(node_modules|\.git|dist|build|__pycache__|\.next|vendor|target)\//;
      const files = tree.tree.filter((f) => f.type === 'blob' && isText(f.path) && !SKIP.test(f.path) && (f.size || 0) < 100000).slice(0, 100);
      if (!files.length) { await reply(`Repo ${full}: tiada fail teks kecil untuk dipack.`); return true; }
      let out = `# ${full} — dipack oleh Merlyn (repomix-lite)\n# ${files.length} fail, branch ${branch}\n`;
      let got = 0;
      for (const f of files) {
        if (out.length > 200000) break;
        try {
          const r = await fetch(`https://raw.githubusercontent.com/${full}/${branch}/${f.path}`, { signal: AbortSignal.timeout(8000) });
          if (!r.ok) continue;
          out += `\n===== ${f.path} =====\n${await r.text()}\n`;
          got++;
        } catch {}
      }
      if (!got) { await reply(`Repo ${full}: gagal baca fail. Cuba lagi.`); return true; }
      const fp = path.join(DATA, 'out', `repomix-${full.replace('/', '-')}.txt`);
      fs.mkdirSync(path.join(DATA, 'out'), { recursive: true });
      fs.writeFileSync(fp, out);
      await sock.sendMessage(from, { document: fs.readFileSync(fp), fileName: `repomix-${full.replace('/', '-')}.txt`, mimetype: 'text/plain', caption: `Repo ${full} dipack: ${got} fail, ${(out.length / 1024).toFixed(0)} KB — bagi fail ni kat AI.` }, { quoted: msg });
    } catch (e) { await reply(`Repomix gagal: ${String(e.message || e).slice(0, 100)}`); }
    return true;
  }
  if (cmd === 'filter') {
    const name = (args[0] || '').toLowerCase();
    const FILTERS = { gray: 'hitam putih', blur: 'kabur', negate: 'negatif', flip: 'terbalik menegak', flop: 'terbalik melintang', rotate: 'putar 90°', sharpen: 'tajamkan' };
    if (!FILTERS[name]) { await reply(`Guna: hantar gambar dengan caption .filter <nama>, atau reply gambar\nFilter: ${Object.keys(FILTERS).join(', ')}\nContoh: .filter gray`); return true; }
    const buf = ctx.imageBuffer;
    if (!buf) { await reply('Hantar gambar dengan caption .filter <nama>, atau reply gambar dengan .filter <nama>'); return true; }
    try {
      const sharp = require('sharp');
      let s = sharp(buf);
      if (name === 'gray') s = s.grayscale();
      else if (name === 'blur') s = s.blur(8);
      else if (name === 'negate') s = s.negate();
      else if (name === 'flip') s = s.flip();
      else if (name === 'flop') s = s.flop();
      else if (name === 'rotate') s = s.rotate(90);
      else if (name === 'sharpen') s = s.sharpen();
      const out = await s.jpeg({ quality: 90 }).toBuffer();
      await sock.sendMessage(from, { image: out, caption: `Filter ${name} (${FILTERS[name]}) siap!` }, { quoted: msg });
    } catch (e) { await reply(`Filter gagal: ${e.message}`); }
    return true;
  }
  // ---------- .tempmail / .inbox: email sementara, 3 provider (free, no key) ----------
  // Provider yang HIDUP dari server ni (disemak 2026-12-08):
  //  - guerrilla: ajax.php API, domain guerrillamailblock.com, mail tahan 1 jam.
  //  - maildrop: GraphQL api.maildrop.cc, domain maildrop.cc, mail tahan 24 jam (tanpa limit 1 jam).
  //    INBOX MAILDROP NI PUBLIC — sesiapa tau nama mailbox boleh baca. Jangan guna untuk benda sensitif.
  //  - mailtm: REST api.mail.tm (akaun kekal + token, domain ikut senarai live) — TAPI 403 Cloudflare
  //    dari server ni buat masa ni; cuba dulu, gagal -> beritahu + fallback. Mungkin hidup dari VPS.
  // Mati/disekat dari sini: 1secmail (conn block), temp-mail.org API (conn block), tempmail.lol
  // (kena akaun sejak 26 Nov), yopmail/getnada/generator.email/tempail (404/block/key).
  // mail.tm hari ni cuma ada 1 domain aktif (euploading.com, disemak 2026-12-08) — bukan 30.
  if (cmd === 'tempmail') {
    const key = `${from}::${sender}`;
    const all = getTempMail();
    const arg = (args[0] || '').toLowerCase();
    const sub = (args[1] || '').toLowerCase();
    if (arg === 'domain') {
      const tmd = await mailtmDomains().catch(() => []);
      const lines = ['Domain email sementara yang boleh guna sekarang:'];
      lines.push('1. guerrillamailblock.com (Guerrilla, mail tahan 1 jam)');
      lines.push('2. maildrop.cc (Maildrop, mail tahan 24 jam)');
      tmd.forEach((d, i) => lines.push(`${3 + i}. ${d} (mail.tm, akaun kekal)`));
      lines.push('\nBuat: .tempmail | .tempmail drop | .tempmail tm');
      await reply(lines.join('\n'));
      return true;
    }
    if (arg === 'drop') {
      const box = (/^[a-z0-9._-]{3,30}$/.test(sub)) ? sub : randName(10);
      all[key] = { provider: 'maildrop', email: `${box}@maildrop.cc`, mailbox: box, createdAt: Date.now() };
      saveTempMail(all);
      await reply(`Email sementara kau (Maildrop, mail tahan 24 jam):\n${box}@maildrop.cc\n\n⚠️ Inbox ni public — sesiapa tau nama "${box}" boleh baca. Jangan guna untuk benda sensitif.\nCek inbox: .inbox`);
      return true;
    }
    if (arg === 'tm') {
      try {
        const domains = await mailtmDomains();
        if (!domains.length) throw new Error('mail.tm tak dapat capai');
        const local = (/^[a-z0-9._-]{3,30}$/.test(sub)) ? sub : randName(10);
        const email = `${local}@${domains[0]}`;
        const pass = randName(16);
        const created = await mailtmCreate(email, pass);
        if (!created) throw new Error('mail.tm gagal buat akaun');
        all[key] = { provider: 'mailtm', email, password: pass, token: created.token, createdAt: Date.now() };
        saveTempMail(all);
        await reply(`Email sementara kau (mail.tm, akaun kekal):\n${email}\n\nAkaun ni tak tamat 1 jam — boleh cek bila-bila dengan .inbox.\nCek inbox: .inbox`);
      } catch (e) {
        await reply('mail.tm tak dapat dicapai dari server ni buat masa ni (Cloudflare block).\nGuna Guerrilla (.tempmail) atau Maildrop 24 jam (.tempmail drop) dulu.');
      }
      return true;
    }
    // --- Guerrilla (default) ---
    const fresh = all[key] && all[key].provider === 'guerrilla' && (Date.now() - all[key].createdAt < 50 * 60 * 1000);
    const name = (/^[a-z0-9._-]{3,30}$/.test(arg) && arg !== 'baru') ? arg : null;
    if (!arg && all[key] && all[key].provider !== 'guerrilla') {
      await reply(`Email sementara kau (masih aktif):\n${all[key].email}\n\nCek inbox: .inbox\nBuat baru: .tempmail baru | Maildrop 24 jam: .tempmail drop | mail.tm: .tempmail tm`);
      return true;
    }
    if (!arg && fresh) { await reply(`Email sementara kau (masih aktif):\n${all[key].email}\n\nCek inbox: .inbox\nBuat baru: .tempmail baru | Maildrop 24 jam: .tempmail drop | mail.tm: .tempmail tm`); return true; }
    try {
      let sid = fresh ? all[key].sid_token : null;
      let email = fresh ? all[key].email : null;
      if (!sid) {
        const r = await fetch('https://www.guerrillamail.com/ajax.php?f=get_email_address&lang=en', { signal: AbortSignal.timeout(12000) });
        const j = await r.json();
        if (!j.email_addr || !j.sid_token) throw new Error('guerrilla gagal');
        sid = j.sid_token; email = j.email_addr;
      }
      if (name) {
        const r2 = await fetch(`https://www.guerrillamail.com/ajax.php?f=set_email_user&email_user=${encodeURIComponent(name)}&lang=en&sid_token=${sid}`, { signal: AbortSignal.timeout(12000) });
        const j2 = await r2.json();
        if (j2.email_addr) email = j2.email_addr;
        else if (j2.alias_error) { await reply(`Nama "${name}" tak boleh guna (${j2.alias_error || 'dah diambil / tak sah'}). Cuba nama lain.`); return true; }
      }
      all[key] = { provider: 'guerrilla', email, sid_token: sid, createdAt: Date.now() };
      saveTempMail(all);
      await reply(`Email sementara kau:\n${email}\n\nGuna untuk signup / terima kod. Email tahan 1 jam.\nNak tahan 24 jam: .tempmail drop\nCek inbox: .inbox`);
    } catch (e) { await reply('Tempmail gagal — Guerrilla Mail sibuk. Cuba lagi sikit.'); }
    return true;
  }
  if (cmd === 'inbox') {
    const key = `${from}::${sender}`;
    const m = getTempMail()[key];
    if (!m) { await reply('Kau belum ada email sementara. Buat dulu: .tempmail'); return true; }
    const n = parseInt(args[0], 10);
    const codeOf = (body) => (String(body).match(/(?:code|kod|otp|verification)[^\d]{0,20}(\d{4,8})/i) || String(body).match(/\b(\d{6})\b/) || String(body).match(/\b(\d{4,8})\b/) || [])[1] || null;
    const stripHtml = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    try {
      if (m.provider === 'maildrop') {
        if (Date.now() - m.createdAt > 24 * 60 * 60 * 1000) { await reply(`Inbox ${m.email} dah tamat (24 jam). Buat baru: .tempmail drop`); return true; }
        const mails = await maildropInbox(m.mailbox);
        if (n) {
          const mail = mails[n - 1];
          if (!mail) { await reply(`Email nombor ${n} tak ada. Taip .inbox untuk senarai.`); return true; }
          const body = String(mail.data || stripHtml(mail.html) || '').replace(/\r\n/g, '\n').slice(0, 2000);
          const code = codeOf(body);
          await reply(`Dari: ${mail.headerfrom || mail.mailfrom}\nSubjek: ${mail.subject}\n${mail.date}\n\n${body}${code ? `\n\n🔑 Kod: ${code}` : ''}`);
          return true;
        }
        if (!mails.length) { await reply(`Inbox ${m.email} kosong lagi.\nDah guna email ni untuk signup? Tunggu sikit, lepas tu taip .inbox lagi.`); return true; }
        const lines = mails.map((e, i) => `${i + 1}. ● ${e.headerfrom || e.mailfrom} — ${e.subject} (${e.date})`);
        await reply(`Inbox: ${m.email}\n${lines.join('\n')}\n\nBaca: .inbox <nombor>`);
        return true;
      }
      if (m.provider === 'mailtm') {
        let list = await mailtmMessages(m.token).catch(() => null);
        if (list === null) {
          const tok = await mailtmToken(m.email, m.password).catch(() => null);
          if (!tok) { await reply('mail.tm tak dapat dicapai dari server ni buat masa ni. Cuba .tempmail drop.'); return true; }
          const all2 = getTempMail(); all2[key] = { ...m, token: tok }; saveTempMail(all2);
          list = await mailtmMessages(tok).catch(() => []);
        }
        if (n) {
          const item = (list || [])[n - 1];
          if (!item) { await reply(`Email nombor ${n} tak ada. Taip .inbox untuk senarai.`); return true; }
          const det = await mailtmMessage(m.token, item.id).catch(() => null);
          const body = String((det && (det.text || stripHtml(det.html))) || item.intro || '').replace(/\r\n/g, '\n').slice(0, 2000);
          const code = codeOf(body);
          await reply(`Dari: ${item.from && item.from.address}\nSubjek: ${item.subject}\n${item.createdAt || ''}\n\n${body}${code ? `\n\n🔑 Kod: ${code}` : ''}`);
          return true;
        }
        if (!list.length) { await reply(`Inbox ${m.email} kosong lagi.\nDah guna email ni untuk signup? Tunggu sikit, lepas tu taip .inbox lagi.`); return true; }
        const lines = list.map((e, i) => `${i + 1}. ${e.seen ? ' ' : '●'} ${e.from && e.from.address} — ${e.subject}`);
        await reply(`Inbox: ${m.email}\n${lines.join('\n')}\n\nBaca: .inbox <nombor>`);
        return true;
      }
      // guerrilla
      if (Date.now() - m.createdAt > 60 * 60 * 1000) { await reply(`Email ${m.email} dah tamat (1 jam). Buat baru: .tempmail baru`); return true; }
      const r = await fetch(`https://www.guerrillamail.com/ajax.php?f=get_email_list&offset=0&sid_token=${m.sid_token}`, { signal: AbortSignal.timeout(12000) });
      const j = await r.json();
      const mails = (j.list || []).filter((e) => !String(e.mail_subject || '').startsWith('Welcome to Guerrilla Mail'));
      if (n) {
        const mail = mails[n - 1];
        if (!mail) { await reply(`Email nombor ${n} tak ada. Taip .inbox untuk senarai.`); return true; }
        const body = String(mail.mail_body || mail.mail_excerpt || '').replace(/\r\n/g, '\n').slice(0, 2000);
        const code = codeOf(body);
        await reply(`Dari: ${mail.mail_from}\nSubjek: ${mail.mail_subject}\n${mail.mail_date}\n\n${body}${code ? `\n\n🔑 Kod: ${code}` : ''}`);
        return true;
      }
      if (!mails.length) { await reply(`Inbox ${m.email} kosong lagi.\nDah guna email ni untuk signup? Tunggu sikit, lepas tu taip .inbox lagi.`); return true; }
      const lines = mails.map((e, i) => `${i + 1}. ${e.mail_read ? ' ' : '●'} ${e.mail_from} — ${e.mail_subject} (${e.mail_date})`);
      await reply(`Inbox: ${m.email}\n${lines.join('\n')}\n\nBaca: .inbox <nombor>`);
    } catch (e) { await reply('Inbox gagal — provider sibuk. Cuba lagi.'); }
    return true;
  }
  // ---------- .langit: kapal terbang live atas lokasi (adsb.lol) ----------
  // OpenSky BLOCK dari VM ni (000 direct + proxy). Bypass: adsb.lol
  // (free, no key) — /v2/point/{lat}/{lon}/{dist-nm}. airplanes.live
  // 403 kena key, FR24 kena Cloudflare challenge, corsproxy kena key,
  // allorigins rate-limit/522, adsb.fi 404.
  // FOTO: .langit <lokasi> foto — gambar kapal ikut pendaftaran dari
  // Wikimedia Commons (free, no key), hantar BULK serentak (loop tanpa
  // delay, WhatsApp group jadi album) — bukan satu per satu.
  if (cmd === 'langit') {
    let q = args.join(' ').trim();
    if (!q) { await reply('Guna: .langit <lokasi> [foto]\nContoh: .langit KLCC\n.langit KLCC foto (gambar kapal, bulk)\n.langit 3.1593,101.7134'); return true; }
    const fotoMode = /\bfoto\b/i.test(q);
    q = q.replace(/\bfoto\b/ig, '').replace(/\s+/g, ' ').trim();
    if (!q) { await reply('Guna: .langit <lokasi> [foto]\nContoh: .langit KLCC foto'); return true; }
    try {
      let lat, lon, label;
      const cm = q.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
      if (cm) { lat = parseFloat(cm[1]); lon = parseFloat(cm[2]); label = `${lat}, ${lon}`; }
      else {
        const gr = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1`, { headers: { 'User-Agent': 'MerlynBot-langit/1.0' }, signal: AbortSignal.timeout(15000) });
        if (!gr.ok) throw new Error('geocode ' + gr.status);
        const gj = await gr.json();
        if (!gj[0]) { await reply(`Lokasi "${q}" tak jumpa. Cuba nama lain / lebih spesifik.`); return true; }
        lat = parseFloat(gj[0].lat); lon = parseFloat(gj[0].lon); label = gj[0].display_name.split(',').slice(0, 2).join(',');
      }
      const r = await (async () => { // retry sekali (3s) — adsb.lol / proxy VM ni kadang fail sekejap
        let last;
        for (let i = 0; i < 2; i++) {
          try { const rr = await fetch(`https://api.adsb.lol/v2/point/${lat}/${lon}/100`, { headers: { 'User-Agent': 'MerlynBot-langit/1.0' }, signal: AbortSignal.timeout(15000) }); if (rr.ok) return rr; last = new Error('HTTP ' + rr.status); }
          catch (e) { last = e; }
          if (i === 0) await new Promise((res) => setTimeout(res, 3000));
        }
        throw last;
      })();
      const j = await r.json();
      const ac = (j.ac || []).filter((a) => typeof a.lat === 'number' && typeof a.lon === 'number');
      if (!ac.length) { await reply(`Tiada kapal terbang dalam radius 100 batu nautika dari ${label} sekarang.`); return true; }
      const hav = (la1, lo1, la2, lo2) => { const R = 6371, p1 = la1 * Math.PI / 180, p2 = la2 * Math.PI / 180, dp = (la2 - la1) * Math.PI / 180, dl = (lo2 - lo1) * Math.PI / 180; const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)); };
      // Nama pesawat dari kod ICAO + arah kompas Bahasa Melayu (8 mata angin).
      // NOTA: dari-mana-ke-mana (KUL→SIN) TAK ada dalam data free — adsb.lol
      // tak bagi route; OpenSky flights API block (522 via allorigins),
      // FR24 kena Cloudflare, semua route API lain kena key.
      const TYPE_NAMES = { B738: 'Boeing 737-800', B739: 'Boeing 737-900', B737: 'Boeing 737-700', B733: 'Boeing 737-300', B734: 'Boeing 737-400', B735: 'Boeing 737-500', B752: 'Boeing 757-200', B763: 'Boeing 767-300', B772: 'Boeing 777-200', B773: 'Boeing 777-300', B77W: 'Boeing 777-300ER', B77L: 'Boeing 777-200LR', B788: 'Boeing 787-8', B789: 'Boeing 787-9', B78X: 'Boeing 787-10', B38M: 'Boeing 737 MAX 8', B39M: 'Boeing 737 MAX 9', B744: 'Boeing 747-400', B748: 'Boeing 747-8', B712: 'Boeing 717-200', A319: 'Airbus A319', A320: 'Airbus A320', A321: 'Airbus A321', A20N: 'Airbus A320neo', A21N: 'Airbus A321neo', A332: 'Airbus A330-200', A333: 'Airbus A330-300', A339: 'Airbus A330-900neo', A343: 'Airbus A340-300', A359: 'Airbus A350-900', A35K: 'Airbus A350-1000', A388: 'Airbus A380-800', AT72: 'ATR 72', AT76: 'ATR 72-600', DH8D: 'Dash 8 Q400', E190: 'Embraer E190', E195: 'Embraer E195', E170: 'Embraer E170', E75L: 'Embraer E175', CRJ9: 'Bombardier CRJ-900', BCS1: 'Airbus A220-100', BCS3: 'Airbus A220-300', F100: 'Fokker 100', A306: 'Airbus A300-600', MD11: 'MD-11', C172: 'Cessna 172' };
      const compass = (deg) => ['Utara', 'Timur Laut', 'Timur', 'Tenggara', 'Selatan', 'Barat Daya', 'Barat', 'Barat Laut'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
      ac.sort((a, b) => hav(lat, lon, a.lat, a.lon) - hav(lat, lon, b.lat, b.lon));
      const top = ac.slice(0, 8);
      const fmt = (a, i) => {
        const fl = (a.flight || '').trim() || a.hex || '?';
        const reg = a.r || '-';
        const typ = (a.t || '').toUpperCase();
        const name = TYPE_NAMES[typ] || typ || '-';
        const alt = a.alt_baro === 'ground' ? 'di darat' : (typeof a.alt_baro === 'number' ? `${Math.round(a.alt_baro).toLocaleString('en-US')}ft` : '-');
        const spd = typeof a.gs === 'number' ? `${Math.round(a.gs * 1.852)}km/j` : '-';
        const trk = typeof a.track === 'number' ? `arah ${compass(a.track)} (${Math.round(a.track)}°)` : '-';
        const dist = `${Math.round(hav(lat, lon, a.lat, a.lon))}km`;
        return `${i + 1}. ${fl} • ${reg} • ${name} • ${alt} • ${spd} • ${trk} • ${dist}`;
      };
      const listTxt = `✈️ Kapal terbang atas ${label} (radius 100nm, ${ac.length} buah):\n${top.map(fmt).join('\n')}`;
      if (fotoMode) {
        const withReg = top.filter((a) => a.r).slice(0, 4);
        const UA = { 'User-Agent': 'MerlynBot-langit/1.0 (https://merlynn.web.id)' };
        const photos = await Promise.all(withReg.map(async (a) => {
          try {
            const cr = await fetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch=${encodeURIComponent(a.r)}&gsrnamespace=6&gsrlimit=1&prop=imageinfo&iiprop=url&iiurlwidth=800`, { headers: UA, signal: AbortSignal.timeout(12000) });
            if (!cr.ok) return null;
            const cj = await cr.json();
            const pages = Object.values((cj.query || {}).pages || {});
            const info = pages[0] && pages[0].imageinfo && pages[0].imageinfo[0];
            const url = info && (info.thumburl || info.url);
            if (!url) return null;
            const ir = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
            if (!ir.ok || !(ir.headers.get('content-type') || '').startsWith('image/')) return null;
            return { a, buf: Buffer.from(await ir.arrayBuffer()) };
          } catch { return null; }
        }));
        const ok = photos.filter(Boolean);
        // BULK: hantar semua gambar serentak tanpa delay — WhatsApp group jadi album.
        for (let i = 0; i < ok.length; i++) {
          const { a, buf } = ok[i];
          const idx = top.indexOf(a);
          await sock.sendMessage(from, { image: buf, caption: fmt(a, idx) }, { quoted: msg });
        }
        await reply(listTxt + (ok.length ? `\n\n📷 ${ok.length} gambar dihantar bulk di atas.` : '\n\n(Tiada gambar kapal dijumpai di Wikimedia Commons.)'));
      } else {
        await reply(listTxt);
      }
    } catch (e) { await reply(`Langit gagal (${String(e.message || e).slice(0, 80)}) — cuba lagi.`); }
    return true;
  }
  // ---------- .cctv: CCTV live lebuhraya Malaysia (LLM) ----------
  // API LLM: GET index.php/awam/get_data_ajax?highway=<KOD> -> JSON ada BOM
  // (strip \uFEFF sebelum parse). Data: location_name, date_modified,
  // image_url signed (expires) — fetch terus, jangan cache URL.
  if (cmd === 'cctv') {
    const HW = { NKV: 'NKVE', PLS: 'PLUS Utara', SPL: 'PLUS Selatan', LINK2: 'LINK2', ELT: 'ELITE', KSS: 'KESAS', CKH: 'GRANDSAGA', KLK: 'KLK', LPT: 'LPT1', ECE2: 'LPT2', BES: 'BESRAYA', NPE: 'NPE', LDP: 'LDP', AKL: 'AKLEH', KSA: 'LKSA', LLB: 'BUTTERWORTH', SLK: 'SILK', SUKE: 'SUKE', KLP: 'MEX', LKS: 'LEKAS', SDE: 'SDE', SRT: 'SPRINT', LTR: 'LATAR', SKV: 'SKVE', EKVE: 'EKVE', JKSB: 'JSAHMS', NNKSB: 'NNKSB', DASH: 'DASH', WCE: 'WCE', DUKE: 'DUKE', PNB: 'PNB', GCE: 'GCE', SMT: 'SMART', SPE: 'SPE' };
    const ALIAS = { nkve: 'NKV', plus: 'PLS', 'plus utara': 'PLS', 'plus selatan': 'SPL', elite: 'ELT', kesas: 'KSS', grandsaga: 'CKH', klk: 'KLK', lpt1: 'LPT', lpt: 'LPT', lpt2: 'ECE2', besraya: 'BES', bes: 'BES', npe: 'NPE', ldp: 'LDP', akleh: 'AKL', lksa: 'KSA', butterworth: 'LLB', silk: 'SLK', suke: 'SUKE', mex: 'KLP', lekas: 'LKS', sde: 'SDE', sprint: 'SRT', latar: 'LTR', skve: 'SKV', ekve: 'EKVE', jsahms: 'JKSB', nnksb: 'NNKSB', dash: 'DASH', wce: 'WCE', duke: 'DUKE', pnb: 'PNB', gce: 'GCE', smart: 'SMT', spe: 'SPE' };
    const POP = ['NKV', 'PLS', 'SPL', 'ELT', 'KSS', 'CKH', 'KLK', 'LPT', 'ECE2', 'LINK2', 'LDP', 'AKL'];
    const listTxt = (codes) => codes.map((c) => `${c} — ${HW[c]}`).join('\n');
    if (!args.length) {
      await reply(`📹 CCTV Lebuhraya (LLM)\nGuna: .cctv <lebuhraya> [nombor]\nContoh: .cctv NKVE 1\n\nPopular:\n${listTxt(POP)}\n\n.cctv senarai = semua 34 lebuhraya.`);
      return true;
    }
    if (args[0].toLowerCase() === 'senarai') {
      await reply(`📹 Semua lebuhraya (${Object.keys(HW).length}):\n${listTxt(Object.keys(HW))}\n\nGuna: .cctv <kod> [nombor]`);
      return true;
    }
    const key = args.join(' ').toLowerCase().replace(/\s+\d+$/, '');
    const code = ALIAS[key] || (HW[args[0].toUpperCase()] ? args[0].toUpperCase() : null);
    if (!code) { await reply(`Lebuhraya "${args[0]}" tak jumpa.\n\nPopular:\n${listTxt(POP)}\n\n.cctv senarai = semua 34.`); return true; }
    const numArg = args[args.length - 1];
    const pick = /^\d+$/.test(numArg) ? parseInt(numArg, 10) : 0;
    try {
      const r = await fetch(`https://www.llm.gov.my/index.php/awam/get_data_ajax?highway=${code}`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error('LLM ' + r.status);
      const j = JSON.parse((await r.text()).replace(/^\uFEFF/, ''));
      if (j.status !== 'success' || !j.data || !j.data.length) { await reply(`Tiada kamera live untuk ${HW[code]} sekarang.`); return true; }
      const cams = j.data;
      if (!pick) {
        const lines = cams.map((c, i) => `${i + 1}. ${c.location_name}`).join('\n');
        await reply(`📹 ${HW[code]} — ${cams.length} kamera live:\n${lines}\n\nGuna: .cctv ${code} <nombor>`);
        return true;
      }
      const cam = cams[pick - 1];
      if (!cam) { await reply(`Nombor tak valid. ${HW[code]} ada ${cams.length} kamera (1-${cams.length}).`); return true; }
      const imgUrl = cam.image_url || cam.url;
      const ir = await fetch(imgUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
      if (!ir.ok) throw new Error('gambar ' + ir.status);
      const buf = Buffer.from(await ir.arrayBuffer());
      await sock.sendMessage(from, { image: buf, caption: `📹 ${cam.location_name}\n${cam.date_modified || ''} • ${HW[code]}` }, { quoted: msg });
    } catch (e) { await reply('CCTV gagal — cuba lagi.'); }
    return true;
  }
  // ---------- .peta: peta satelit god view (top-down) ----------
  // Geocode Nominatim (free, no key) + tile satelit Esri World Imagery
  // (free, no key), cantum 3x3 tile dengan sharp. 3D condong macam
  // Google Earth TAK boleh dari source free — kena Google/Mapbox API key.
  if (cmd === 'peta') {
    const q = args.join(' ').trim();
    if (!q) { await reply('Guna: .peta <lokasi> [zoom]\nContoh: .peta KLCC\n.peta KLCC 15 (zoom 10-18, default 17)\n.peta 3.1593,101.7134 (koordinat)'); return true; }
    try {
      let zoom = 17;
      let query = q;
      const zm = q.match(/\s+(\d{1,2})$/);
      if (zm) { const z = parseInt(zm[1], 10); if (z >= 10 && z <= 18) { zoom = z; query = q.slice(0, q.length - zm[0].length).trim(); } }
      let lat, lon, label;
      const cm = query.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
      if (cm) { lat = parseFloat(cm[1]); lon = parseFloat(cm[2]); label = `${lat}, ${lon}`; }
      else {
        const gr = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1`, { headers: { 'User-Agent': 'MerlynBot-peta/1.0' }, signal: AbortSignal.timeout(15000) });
        if (!gr.ok) throw new Error('geocode ' + gr.status);
        const gj = await gr.json();
        if (!gj[0]) { await reply(`Lokasi "${query}" tak jumpa. Cuba nama lain / lebih spesifik.`); return true; }
        lat = parseFloat(gj[0].lat); lon = parseFloat(gj[0].lon); label = gj[0].display_name;
      }
      const lon2tile = (lo, z) => Math.floor((lo + 180) / 360 * Math.pow(2, z));
      const lat2tile = (la, z) => { const rad = la * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * Math.pow(2, z)); };
      const cx = lon2tile(lon, zoom), cy = lat2tile(lat, zoom);
      const tiles = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const tr = await fetch(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${cy + dy}/${cx + dx}`, { headers: { 'User-Agent': 'MerlynBot-peta/1.0' }, signal: AbortSignal.timeout(15000) });
        if (!tr.ok) throw new Error('tile ' + tr.status);
        tiles.push({ input: Buffer.from(await tr.arrayBuffer()), left: (dx + 1) * 256, top: (dy + 1) * 256 });
      }
      const sharp = require('sharp');
      const img = await sharp({ create: { width: 768, height: 768, channels: 3, background: { r: 0, g: 0, b: 0 } } }).composite(tiles).jpeg({ quality: 90 }).toBuffer();
      const cap = `🛰️ ${label.slice(0, 200)}\n${lat.toFixed(5)}, ${lon.toFixed(5)} • zoom ${zoom}\nGod view satelit (top-down).`;
      await sock.sendMessage(from, { image: img, caption: cap.slice(0, 1024) }, { quoted: msg });
    } catch (e) { await reply('Peta gagal — cuba lagi.'); }
    return true;
  }
  // ---------- .nasa: NASA Astronomy Picture of the Day via scrape ----------
  // api.nasa.gov BLOCK dari VM ni (upstream connect error, 3x). Website
  // science.nasa.gov/apod/ hidup (200) — parse hero: h2.display-48 (tajuk),
  // .media-detail-hero__description (Explanation), meta table Date, img[src*=cds/apod].
  // FLEXIBLE: .nasa [YYYY-MM-DD] — archive lama via apod.nasa.gov/apod/apYYMMDD.html
  // (redirect ke science.nasa.gov/image-article/apod-YYYY-month-DD-slug/, tajuk dalam <h1>).
  if (cmd === 'nasa') {
    let pageUrl = 'https://science.nasa.gov/apod/';
    const a = (args[0] || '').trim();
    if (a) {
      const m = a.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) { await reply('Guna: .nasa [YYYY-MM-DD]\nContoh: .nasa 2024-12-08\nAPOD mula 1995-06-16.'); return true; }
      const [, y, mo, d] = m;
      const dt = new Date(`${y}-${mo}-${d}T00:00:00Z`);
      if (isNaN(dt.getTime()) || dt < new Date('1995-06-16T00:00:00Z') || dt > new Date()) { await reply('Tarikh tak valid. APOD ada dari 1995-06-16 sampai hari ni.'); return true; }
      pageUrl = `https://apod.nasa.gov/apod/ap${y.slice(2)}${mo}${d}.html`;
    }
    try {
      const r = await fetch(pageUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36' }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error('NASA ' + r.status);
      const html = await r.text();
      const cheerio = require('cheerio');
      const $ = cheerio.load(html);
      const isArchive = pageUrl.includes('apod.nasa.gov');
      const title = isArchive ? $('h1').first().text().trim() : $('h2.display-48').first().text().trim();
      let expl = $('.media-detail-hero__description').first().text().replace(/\s+/g, ' ').trim();
      expl = expl.replace(/^Explanation:\s*/i, '');
      const tomIdx = expl.indexOf('Tomorrow:');
      if (tomIdx > 0) expl = expl.slice(0, tomIdx).trim();
      let date = '';
      $('table.media-detail-hero__meta-table tr').each((_, tr) => {
        if ($(tr).find('th').text().trim() === 'Date') date = $(tr).find('td').text().trim();
      });
      let imgUrl = $('img[src*="cds/apod"]').first().attr('src') || '';
      imgUrl = imgUrl.replace(/&amp;/g, '&');
      if (!title || !imgUrl) throw new Error('parse gagal');
      const ir = await fetch(imgUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
      if (!ir.ok) throw new Error('gambar ' + ir.status);
      const buf = Buffer.from(await ir.arrayBuffer());
      const cap = `🌌 NASA APOD — ${date || 'hari ni'}\n${title}\n\n${expl.slice(0, 700)}${expl.length > 700 ? '...' : ''}`;
      await sock.sendMessage(from, { image: buf, caption: cap.slice(0, 1024) }, { quoted: msg });
    } catch (e) { await reply('NASA APOD gagal — cuba lagi.'); }
    return true;
  }
  // ---------- batch 2: .ip .konvert .waktu .kira .wiki .saham .sentimen .json .uuid .dadu .coin ----------
  // Semua API disemak hidup 2026-12-08: ip-api.com, exchangerate-api.com,
  // Wikipedia REST, Yahoo Finance chart, alternative.me F&G. .waktu guna Intl
  // tempatan (timeapi.io block Node fetch dari VM ni). .kira/.json/.uuid/.dadu/.coin local.
  if (cmd === 'ip') {
    const target = (args[0] || '').trim();
    if (!target) { await reply('Cara guna: .ip <domain atau IP>\nContoh: .ip kyuurzy.com'); return true; }
    try {
      let ip = target;
      if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(target)) {
        const dr = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(target)}&type=A`, { signal: AbortSignal.timeout(10000) });
        const dj = await dr.json();
        const a = (dj.Answer || []).find((x) => x.type === 1);
        if (!a) { await reply(`Domain ${target} tak dapat resolve ke IP.`); return true; }
        ip = a.data;
      }
      const r = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,city,isp,org,as,query`, { signal: AbortSignal.timeout(10000) });
      const j = await r.json();
      if (j.status !== 'success') { await reply(`IP ${ip} tak dapat info.`); return true; }
      await reply(`IP: ${j.query}\nNegara: ${j.country}${j.city ? `, ${j.city}` : ''}\nISP: ${j.isp}\nOrg: ${j.org || '-'}${j.as ? `\n${j.as}` : ''}`);
    } catch (e) { await reply('IP info gagal — cuba lagi.'); }
    return true;
  }
  if (cmd === 'konvert') {
    const amt = parseFloat(args[0]);
    const fromC = (args[1] || 'USD').toUpperCase();
    const toC = (args[2] || 'MYR').toUpperCase();
    if (!amt || !/^[A-Z]{3}$/.test(fromC) || !/^[A-Z]{3}$/.test(toC)) { await reply('Cara guna: .konvert <nilai> <dari> <ke>\nContoh: .konvert 100 USD MYR'); return true; }
    try {
      const r = await fetch(`https://api.exchangerate-api.com/v4/latest/${fromC}`, { signal: AbortSignal.timeout(10000) });
      const j = await r.json();
      const rate = j.rates && j.rates[toC];
      if (!rate) { await reply(`Mata wang ${toC} tak jumpa. Cuba USD, MYR, IDR, SGD, EUR, GBP.`); return true; }
      await reply(`${amt} ${fromC} = ${(amt * rate).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${toC}\nKadar: 1 ${fromC} = ${rate} ${toC}`);
    } catch (e) { await reply('Konvert gagal — cuba lagi.'); }
    return true;
  }
  if (cmd === 'waktu') {
    const TZ_MAP = { kl: 'Asia/Kuala_Lumpur', 'kuala lumpur': 'Asia/Kuala_Lumpur', jakarta: 'Asia/Jakarta', singapura: 'Asia/Singapore', singapore: 'Asia/Singapore', tokyo: 'Asia/Tokyo', london: 'Europe/London', 'new york': 'America/New_York', newyork: 'America/New_York', dubai: 'Asia/Dubai', paris: 'Europe/Paris', berlin: 'Europe/Berlin', 'hong kong': 'Asia/Hong_Kong', hongkong: 'Asia/Hong_Kong', seoul: 'Asia/Seoul', shanghai: 'Asia/Shanghai', mumbai: 'Asia/Kolkata', sydney: 'Australia/Sydney', 'los angeles': 'America/Los_Angeles', chicago: 'America/Chicago', bangkok: 'Asia/Bangkok', manila: 'Asia/Manila', taipei: 'Asia/Taipei' };
    const q = rest.toLowerCase().trim();
    const tz = !q ? 'Asia/Kuala_Lumpur' : (TZ_MAP[q] || (q.includes('/') ? q : null));
    if (!tz) { await reply(`Bandar "${rest}" tak kenal. Cuba: KL, Jakarta, Singapura, Tokyo, London, New York, Dubai, Sydney.`); return true; }
    try {
      const now = new Date();
      const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
      const parts = fmt.formatToParts(now);
      const get = (t) => (parts.find((p) => p.type === t) || {}).value;
      await reply(`🕐 ${tz}\n${get('weekday')}, ${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`);
    } catch (e) { await reply('Bandar/zon tak sah. Cuba: tokyo, london, new york.'); }
    return true;
  }
  if (cmd === 'kira') {
    const expr = rest.trim();
    if (!expr || !/^[0-9+\-*/().^ %]+$/.test(expr) || expr.length > 200) { await reply('Cara guna: .kira <kiraan>\nContoh: .kira 100*1.5+20'); return true; }
    try {
      const e = expr.replace(/%/g, '/100');
      let i = 0; const s = e;
      const skip = () => { while (s[i] === ' ') i++; };
      const num = () => { skip(); const st = i; if (s[i] === '-') i++; while (/[0-9.]/.test(s[i] || '')) i++; const v = parseFloat(s.slice(st, i)); if (Number.isNaN(v)) throw new Error('nombor'); return v; };
      const prim = () => { skip(); if (s[i] === '(') { i++; const v = add(); skip(); if (s[i] !== ')') throw new Error('kurung'); i++; return v; } if (s[i] === '-') { i++; return -prim(); } return num(); };
      const pw = () => { let v = prim(); skip(); while (s[i] === '^') { i++; v = Math.pow(v, prim()); skip(); } return v; };
      const mul = () => { let v = pw(); skip(); while (s[i] === '*' || s[i] === '/') { const op = s[i++]; const r = pw(); v = op === '*' ? v * r : v / r; skip(); } return v; };
      const add = () => { let v = mul(); skip(); while (s[i] === '+' || s[i] === '-') { const op = s[i++]; const r = mul(); v = op === '+' ? v + r : v - r; skip(); } return v; };
      const v = add(); skip(); if (i < s.length) throw new Error('aksara tak sah');
      if (!Number.isFinite(v)) throw new Error('tak terhingga');
      await reply(`${expr} = ${Math.round(v * 10000) / 10000}`);
    } catch (err) { await reply('Kiraan tak sah. Guna nombor dan + - * / ( ) ^ % saja.'); }
    return true;
  }
  if (cmd === 'wiki') {
    const q = rest.trim();
    if (!q) { await reply('Cara guna: .wiki <tajuk>\nContoh: .wiki Kuala Lumpur'); return true; }
    try {
      let j = null;
      for (const lang of ['en', 'id']) {
        const r = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(10000) });
        if (r.ok) { j = await r.json(); break; }
      }
      if (!j || !j.extract) { await reply(`"${q}" tak jumpa di Wikipedia.`); return true; }
      const text = String(j.extract || '').slice(0, 600);
      await reply(`📖 ${j.title}\n\n${text}${j.content_urls && j.content_urls.desktop ? `\n\n${j.content_urls.desktop.page}` : ''}`);
    } catch (e) { await reply('Wiki gagal — cuba lagi.'); }
    return true;
  }
  if (cmd === 'saham') {
    const sym = (args[0] || '').toUpperCase().replace(/[^A-Z0-9.]/g, '');
    if (!sym) { await reply('Cara guna: .saham <simbol>\nContoh: .saham AAPL, .saham TSLA, .saham NVDA'); return true; }
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=1d`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) });
      const j = await r.json();
      const meta = j.chart && j.chart.result && j.chart.result[0] && j.chart.result[0].meta;
      if (!meta || !meta.regularMarketPrice) { await reply(`Simbol ${sym} tak jumpa.`); return true; }
      const price = meta.regularMarketPrice, prev = meta.chartPreviousClose || meta.previousClose;
      const chg = prev ? ((price - prev) / prev * 100) : null;
      await reply(`📈 ${meta.symbol} (${meta.exchangeName || meta.fullExchangeName || ''})\nHarga: ${price} ${meta.currency}${chg !== null ? `\nPerubahan: ${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%` : ''}${prev ? `\nTutup semalam: ${prev}` : ''}`);
    } catch (e) { await reply('Saham gagal — cuba lagi.'); }
    return true;
  }
  if (cmd === 'sentimen') {
    try {
      const r = await fetch('https://api.alternative.me/fng/?limit=2', { signal: AbortSignal.timeout(10000) });
      const j = await r.json();
      const d = (j.data || [])[0], y = (j.data || [])[1];
      if (!d) throw new Error('gagal');
      await reply(`😨 Crypto Fear & Greed: ${d.value} — ${d.value_classification}${y ? `\nSemalam: ${y.value} (${y.value_classification})` : ''}`);
    } catch (e) { await reply('Sentimen gagal — cuba lagi.'); }
    return true;
  }
  if (cmd === 'json') {
    const input = rest.trim();
    if (!input) { await reply('Cara guna: .json <json>\nContoh: .json {"a":1}'); return true; }
    if (input.length > 2000) { await reply('JSON terlalu panjang (max 2000 aksara).'); return true; }
    try {
      const obj = JSON.parse(input);
      await reply('```\n' + JSON.stringify(obj, null, 2).slice(0, 1500) + '\n```');
    } catch (e) { await reply(`JSON tak sah: ${e.message}`); }
    return true;
  }
  if (cmd === 'uuid') {
    const n = Math.min(Math.max(parseInt(args[0], 10) || 1, 1), 10);
    const list = Array.from({ length: n }, () => require('crypto').randomUUID());
    await reply(list.join('\n'));
    return true;
  }
  if (cmd === 'dadu') {
    const n = Math.min(Math.max(parseInt(args[0], 10) || 1, 1), 5);
    const rolls = Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6));
    const total = rolls.reduce((a, b) => a + b, 0);
    await reply(`🎲 ${rolls.join(' + ')}${n > 1 ? ` = ${total}` : ''}`);
    return true;
  }
  if (cmd === 'coin') {
    await reply(Math.random() < 0.5 ? '🪙 Kepala' : '🪙 Ekor');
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
    const sentMath = await reply(`🧮 Math Quiz!\nBerapa ${a} ${op} ${b}?\nJawab dengan .jawab <nombor> atau reply mesej ni dengan jawapan.`);
    try { if (sentMath && sentMath.key && sentMath.key.id) LM.trackFeatureReply(sentMath.key.id, 'quiz', {}); } catch {}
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
    const sentTebak = await reply(`🤔 Tebak ${cat}!\nClue: ${item.clue}\nJawab dengan .jawab <jawapan> atau reply mesej ni dengan jawapan.`);
    try { if (sentTebak && sentTebak.key && sentTebak.key.id) LM.trackFeatureReply(sentTebak.key.id, 'quiz', {}); } catch {}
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
      const sentTl = await reply('🎵 Tebak lagu! Dengar preview kat atas, jawab dengan .jawab <tajuk lagu> atau reply mesej ni dengan tajuk.');
      try { if (sentTl && sentTl.key && sentTl.key.id) LM.trackFeatureReply(sentTl.key.id, 'quiz', {}); } catch {}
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

  // ===== .panduan — AI guide cara guna SEMUA command =====
  if (cmd === 'panduan') {
    const name = (args[0] || '').replace(/^\./, '').toLowerCase();
    if (!name) {
      await reply('Guna: .panduan <command>\nContoh: .panduan play | .panduan beasiswa | .panduan loker | .panduan docx\n\nTaip .fitur untuk senarai semua command, atau .help untuk menu ikut kategori.');
      return true;
    }
    const g = CATALOG.findCommand(name);
    if (!g) { await reply(tpl.panduanNotFound(name)); return true; }
    await reply(tpl.panduan(g));
    return true;
  }

  // ===== .beasiswa — senarai beasiswa sebenar (data/beasiswa.json) =====
  if (cmd === 'beasiswa') {
    const data = loadBeasiswa();
    const list = data.items || [];
    if (!list.length) { await reply('Senarai beasiswa belum dimuat. Cuba lagi sebentar lagi.'); return true; }
    const sub = (args[0] || '').toLowerCase();
    if (sub === 'cari') {
      const kw = args.slice(1).join(' ').toLowerCase().trim();
      if (!kw) { await reply('Guna: .beasiswa cari <keyword>\nContoh: .beasiswa cari lpdp'); return true; }
      const hits = list.filter((b) => `${b.name} ${b.provider || ''} ${b.country} ${b.category || ''}`.toLowerCase().includes(kw));
      if (!hits.length) { await reply(`Beasiswa "${kw}" tak jumpa. Taip .beasiswa untuk senarai penuh.`); return true; }
      const ids = hits.map((b) => b.id);
      const sent = await reply(`🎓 Beasiswa — carian "${kw}" (${hits.length}):\n\n${hits.map((b, i) => `${i + 1}. ${b.name} [${b.country}] — Deadline: ${b.deadline || 'Semak link rasmi'}`).join('\n')}\n\nReply nombor / nama untuk detail.`);
      try { if (sent && sent.key && sent.key.id) LM.trackFeatureReply(sent.key.id, 'beasiswa', { list: ids }); } catch {}
      return true;
    }
    if (rest) {
      const b = findBeasiswa(list, rest);
      if (!b) { await reply(`Beasiswa "${rest}" tak jumpa. Taip .beasiswa untuk senarai penuh, atau .beasiswa cari ${rest}.`); return true; }
      await reply(beasiswaDetail(b));
      return true;
    }
    const byCountry = (c) => list.filter((b) => b.country === c);
    // Nombor BERTERUSAN 1-26 (bukan ulang 1-9 setiap section) — reply nombor
    // map ke list[n-1] penuh, jadi nombor yang user nampak = nombor yang bot faham.
    let num = 0;
    const fmtGroup = (label, arr) => arr.length ? `${label}:\n${arr.map((b) => `${++num}. ${b.name} — Deadline: ${b.deadline || 'Semak link rasmi'}`).join('\n')}` : '';
    const ids = list.map((b) => b.id);
    const sess = SESS.createSession(from, sender, 'beasiswa', { list: ids });
    const text = `🎓 Beasiswa terkini (${list.length})${data.lastUpdated ? ` — dikemaskini ${data.lastUpdated}` : ''}:\n\n${[fmtGroup('🇲🇾 Malaysia', byCountry('MY')), fmtGroup('🇮🇩 Indonesia', byCountry('ID')), fmtGroup('🌍 Luar negara', byCountry('International'))].filter(Boolean).join('\n\n')}\n\nReply nombor 1-${list.length} / nama (contoh: 10 atau lpdp) untuk detail + link rasmi.\nSesi: ${sess.code} (orang lain boleh .join ${sess.code})`;
    const sent = await reply(text);
    try { if (sent && sent.key && sent.key.id) LM.trackFeatureReply(sent.key.id, 'beasiswa', { list: ids, session: sess.code }); } catch {}
    return true;
  }

  // ===== .docx — generate fail .docx sebenar =====
  if (cmd === 'docx') {
    const sub = (args[0] || '').toLowerCase();
    // Template hanya bila tiada '|' (kalau ada '|', tajuk custom — contoh
    // ".docx Surat Permohonan | isi" bukan template surat)
    if (!restRaw.includes('|') && (sub === 'surat' || sub === 'resume' || sub === 'tugasan')) {
      const t = DOCX.TEMPLATES[sub];
      const text = `📄 Template ${t.title} (.docx)\n\n${t.hint}\n\nField (${t.fields.length}):\n${t.fields.map((f, i) => `${i + 1}. ${f}`).join('\n')}\n\nBalas mesej ni dengan maklumat kau (ikut turutan) — bot generate fail .docx dan hantar.`;
      const sent = await reply(text);
      try { if (sent && sent.key && sent.key.id) LM.trackFeatureReply(sent.key.id, 'docx-template', { template: sub }); } catch {}
      return true;
    }
    const bar = restRaw.indexOf('|');
    if (bar === -1) {
      await reply('Guna: .docx <tajuk> | <isi>\nContoh: .docx Surat Permohonan | # Tajuk\nIsi surat di sini.\n\nAtau template siap: .docx surat | .docx resume | .docx tugasan — lepas tu reply template dengan maklumat kau.\n\nFormat isi: "# " = tajuk besar, "## " = tajuk kecil, "- " = bullet.');
      return true;
    }
    const title = restRaw.slice(0, bar).trim() || 'Dokumen';
    const isi = restRaw.slice(bar + 1).trim();
    if (!isi) { await reply('Isi kosong. Guna: .docx <tajuk> | <isi>'); return true; }
    try {
      const buf = DOCX.buildDocx({ title, author: ctx.senderName || 'Merlyn', paras: [{ text: title, style: 'Title' }, { text: '' }, ...DOCX.textToParas(isi)] });
      const outDir = path.join(DATA, 'out');
      fs.mkdirSync(outDir, { recursive: true });
      const file = path.join(outDir, `${DOCX.safeFilename(title)}.docx`);
      fs.writeFileSync(file, buf);
      await sock.sendMessage(from, { document: fs.readFileSync(file), mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', fileName: path.basename(file) }, { quoted: msg });
      try { fs.unlinkSync(file); } catch {}
    } catch (e) { await reply(`docx gagal: ${e.message}`); }
    return true;
  }

  // ===== .template — template teks siap copy-paste (gaya draf aduan) =====
  if (cmd === 'template' || cmd === 'templat') {
    if (!rest) { await reply(TPL.listText()); return true; }
    const t = TPL.getTemplate(rest);
    if (!t) { await reply(`Template "${rest}" tak ada.\n\n${TPL.listText()}`); return true; }
    const sent = await reply(TPL.templateMessage(t));
    try { if (sent && sent.key && sent.key.id) LM.trackFeatureReply(sent.key.id, 'template-fill', { template: t.key }); } catch {}
    return true;
  }

  // ===== .loker — lowongan kerja sebenar (DuckDuckGo Lite, free) =====
  if (cmd === 'loker') {
    if ((args[0] || '').toLowerCase() === 'detail') {
      const n = parseInt(args[1], 10);
      const mine = SESS.userSessions(from, sender).filter((s) => s.kind === 'loker');
      const s = mine[mine.length - 1];
      const r = s && s.data.results && s.data.results[n - 1];
      if (!r) { await reply('Nombor tak wujud. Taip .loker dulu untuk cari, lepas tu .loker detail <nombor>.'); return true; }
      await reply(`💼 ${r.title}\nSumber: ${r.source}\nLink apply / detail:\n${r.url}${r.snippet ? `\n\n${r.snippet}` : ''}`);
      return true;
    }
    const { keyword, kota } = parseLokerQuery(rest);
    const kwLabel = [keyword, kota].filter(Boolean).join(' ');
    await reply(`cari loker${kwLabel ? ` "${kwLabel}"` : ''} dulu, sekejap...`);
    let results = [];
    try { results = await LOKER.searchLoker({ keyword, kota }); } catch {}
    if (!results.length) { await reply(LOKER.fallbackLinks(kwLabel)); return true; }
    const sess = SESS.createSession(from, sender, 'loker', { results, kw: kwLabel });
    const sent = await reply(`${LOKER.formatList(results, kwLabel)}\nSesi loker: ${sess.code} (orang lain boleh .join ${sess.code} untuk tengok sama)`);
    try { if (sent && sent.key && sent.key.id) LM.trackFeatureReply(sent.key.id, 'loker', { code: sess.code }); } catch {}
    return true;
  }

  // ===== .sesi / .join — sesi per person + boleh join =====
  if (cmd === 'sesi') {
    const sub = (args[0] || '').toLowerCase();
    if (sub === 'keluar') {
      const code = (args[1] || '').toUpperCase();
      if (!code) { await reply('Guna: .sesi keluar <kod>\nContoh: .sesi keluar AB12'); return true; }
      if (SESS.leaveSession(code, sender)) await reply(`Kau dah keluar sesi ${code}.`);
      else await reply(`Sesi ${code} tak jumpa / kau memang tak join.`);
      return true;
    }
    const list = SESS.userSessions(from, sender);
    if (!list.length) {
      await reply('Kau tak ada sesi aktif.\n\nSesi dibuat automatik bila kau guna .beasiswa / .loker / game tebak. Orang lain boleh join sesi kau dengan .join <kod>.\n\nContoh: .beasiswa -> sesi BEASISWA (kod dalam mesej) -> kawan taip .join <kod>.');
      return true;
    }
    await reply(`📋 Sesi aktif kau (${list.length}):\n${list.map((s) => `- ${s.code} — ${SESS.KIND_NAME[s.kind] || s.kind} (${s.members.length} orang)${s.owner === sender ? ' (owner)' : ''}`).join('\n')}\n\nJoin sesi orang: .join <kod>\nKeluar: .sesi keluar <kod>\n\nSesi luput automatik selepas 2 jam.`);
    return true;
  }
  if (cmd === 'join') {
    const code = (args[0] || '').toUpperCase();
    if (!code) { await reply('Guna: .join <kod>\nContoh: .join AB12\nKod ada dalam mesej sesi (beasiswa / loker / game).'); return true; }
    const s = SESS.joinSession(code, sender);
    if (!s) { await reply(`Sesi ${code} tak jumpa / dah luput. Minta owner sesi buat baru (.beasiswa / .loker).`); return true; }
    await reply(`✅ Kau dah join sesi ${code} (${SESS.KIND_NAME[s.kind] || s.kind}, ${s.members.length} orang dalam sesi).\nReply mesej hasil sesi tu untuk sambung sama-sama.`);
    return true;
  }

  // ===== .gitar / .chord / .tab / .tuning / .capo — nota gitar =====
  if (cmd === 'gitar' || cmd === 'chord') {
    const sub = (args[0] || '').toLowerCase();
    if (sub === 'chord') {
      const name = args.slice(1).join(' ').trim();
      if (!name) {
        await reply(`Guna: .gitar chord <nama chord>\nContoh: .gitar chord C | .gitar chord F | .gitar chord Bm\n\nChord yang ada: ${Object.keys(GITAR.CHORDS).join(', ')}`);
        return true;
      }
      const d = GITAR.chordDiagram(name);
      if (!d) { await reply(`Chord "${name}" tak ada dalam senarai.\nChord yang ada: ${Object.keys(GITAR.CHORDS).join(', ')}\n\nAtau taip .gitar <lagu> untuk chord lagu.`); return true; }
      await reply(d);
      return true;
    }
    if (sub === 'scale' || sub === 'skala') {
      // Nama skala boleh 2 perkataan ("pentatonic minor") + root di hujung
      const tail = args.slice(1).join(' ').trim();
      let scaleName = tail.toLowerCase();
      let root = 'A';
      const rm = tail.match(/^(.*)\s+([A-G][#b]?)$/i);
      if (rm) { scaleName = rm[1].toLowerCase(); root = rm[2].toUpperCase(); }
      if (!scaleName) {
        await reply('Guna: .gitar scale <nama> [root]\nContoh: .gitar scale pentatonic minor A | .gitar scale major C | .gitar scale blues E\n\nSkala yang ada: major, minor, pentatonic minor, pentatonic major, blues');
        return true;
      }
      const info = GITAR.scaleInfo(scaleName, root);
      if (!info) { await reply(`Skala "${scaleName}" tak ada. Yang ada: major, minor, pentatonic minor, pentatonic major, blues`); return true; }
      await reply(info);
      return true;
    }
    if (!rest) {
      await reply('Guna:\n.gitar <lagu> — chord + lirik lagu (Ultimate Guitar)\n.gitar chord <nama> — diagram chord (contoh: .gitar chord C)\n.gitar scale <nama> [root] — skala (contoh: .gitar scale pentatonic minor A)\n.tab <lagu> — tab gitar\n.tuning — standard tuning + cara tune\n.capo [fret] — panduan capo + jadual transpose');
      return true;
    }
    await reply(`cari chord "${rest}" dulu, sekejap...`);
    try {
      const results = await GITAR.searchUg(rest, 'Chords');
      if (!results.length) { await reply(`Chord "${rest}" tak jumpa di Ultimate Guitar.\n\n${GITAR.ugSearchLinks(rest)}`); return true; }
      const top = results[0];
      const content = await GITAR.fetchUgTab(top.url);
      const text = `🎸 ${top.song} - ${top.artist}\nChord (Ultimate Guitar, rating ${top.rating.toFixed(1)}${top.key ? `, key ${top.key}` : ''}):\n\n${GITAR.renderChords(content).slice(0, 3000)}\n\nSumber: ${top.url}\nReply mesej ni dengan "transpose +2" / "-1" untuk tukar key, atau "chord C" untuk diagram chord.`;
      const sent = await reply(text);
      try { if (sent && sent.key && sent.key.id) LM.trackFeatureReply(sent.key.id, 'gitar', { url: top.url, content, transpose: 0, title: `${top.song} - ${top.artist}` }); } catch {}
    } catch (e) { await reply(`Chord "${rest}" tak dapat (${e.message}).\n\n${GITAR.ugSearchLinks(rest)}`); }
    return true;
  }
  if (cmd === 'tab') {
    if (!rest) { await reply('Guna: .tab <lagu>\nContoh: .tab wonderwall'); return true; }
    await reply(`cari tab "${rest}" dulu, sekejap...`);
    try {
      const results = await GITAR.searchUg(rest, 'Tab');
      if (!results.length) { await reply(`Tab "${rest}" tak jumpa di Ultimate Guitar.\n\n${GITAR.ugSearchLinks(rest)}`); return true; }
      const top = results[0];
      const content = await GITAR.fetchUgTab(top.url);
      const sent = await reply(`🎸 TAB: ${top.song} - ${top.artist}\n(Ultimate Guitar, rating ${top.rating.toFixed(1)})\n\n${GITAR.renderChords(content).slice(0, 3000)}\n\nSumber: ${top.url}\nReply mesej ni dengan "transpose +2" / "-1" untuk tukar key.`);
      try { if (sent && sent.key && sent.key.id) LM.trackFeatureReply(sent.key.id, 'gitar', { url: top.url, content, transpose: 0, title: `TAB: ${top.song} - ${top.artist}` }); } catch {}
    } catch (e) { await reply(`Tab "${rest}" tak dapat (${e.message}).\n\n${GITAR.ugSearchLinks(rest)}`); }
    return true;
  }
  if (cmd === 'tuning') {
    await reply(GITAR.TUNING_TEXT);
    return true;
  }
  if (cmd === 'capo') {
    const n = args[0];
    if (!n) { await reply(GITAR.CAPO_GUIDE); return true; }
    const t = GITAR.capoTable(n);
    if (!t) { await reply('Guna: .capo <fret 1-7>\nContoh: .capo 2'); return true; }
    await reply(t);
    return true;
  }

  // ===== .fitur — katalog SPLIT ikut kategori, JSON schema bewarna (gambar)
  // + butang quick-reply. Fallback: teks schema + butang, lepas tu teks biasa.
  if (cmd === 'fitur' || cmd === 'features') {
    const CM = require('./catalog-menu');
    const B = require('./buttons');
    const fo = CM.fiturObj(args);
    if (fo) {
      CM.setSession(sender, fo.view);
      try {
        const img = await require('./schema-image').renderSchemaImage(fo.obj, fo.key);
        await B.sendImageButtons(sock, from, { imageBuffer: img, text: fo.body, buttons: fo.buttons }, msg);
        return true;
      } catch { /* gambar gagal — fallback bawah */ }
    }
    const text = CM.fiturReply(args);
    try {
      await B.sendQuickReply(sock, from, { text, buttons: fo ? fo.buttons : B.MENU_BUTTONS }, msg);
      return true;
    } catch { /* butang gagal — teks biasa */ }
    await reply(text);
    return true;
  }

  // ===== Registry (200 commands) =====
  const reg = REG.findRegistry(cmd);
  if (reg) {
    try {
      const out = await REG.runRegistry(reg, args, { from, sender });
      if (out && typeof out === 'object' && out.tebak) {
        setQuiz(from, { type: 'tebak', q: out.clue, clue: out.clue, answer: out.answer });
        const sentReg = await reply(`🤔 Tebak ${out.category}!\nClue: ${out.clue}\nJawab dengan .jawab <jawapan> atau reply mesej ni dengan jawapan.`);
        try { if (sentReg && sentReg.key && sentReg.key.id) LM.trackFeatureReply(sentReg.key.id, 'quiz', {}); } catch {}
        return true;
      }
      if (out) await reply(String(out));
      else await reply('tak dapat, cuba lagi');
    } catch (e) { await reply(e.message || 'gagal, cuba lagi'); }
    return true;
  }

  return false;
}

// ---------- reply-to-CONTINUE: sambung fitur dari reply mesej hasil bot ----------
// Dipanggil dari index.js bila user reply-quote mesej fitur yang di-track
// (data/feature-replies.json). Bukan command — teks biasa jadi input lanjutan.
// feat = { kind, data }. Return true kalau berjaya handle.
async function continueFeature(sock, from, msg, feat, text, ctx) {
  const { reply, sender, senderName } = ctx;
  const t = String(text || '').trim();
  if (!t) return false;

  // --- beasiswa: reply nama / nombor -> detail ---
  if (feat.kind === 'beasiswa') {
    const data = loadBeasiswa();
    const list = data.items || [];
    const n = parseInt(t, 10);
    let b = null;
    if (!isNaN(n) && feat.data.list && feat.data.list[n - 1]) b = list.find((x) => x.id === feat.data.list[n - 1]);
    if (!b) b = findBeasiswa(list, t);
    if (!b) { await reply(`Beasiswa "${t}" tak jumpa dalam senarai ni. Taip .beasiswa untuk senarai penuh, atau .beasiswa cari ${t}.`); return true; }
    await reply(beasiswaDetail(b));
    return true;
  }

  // --- loker: reply nombor -> detail; reply keyword baru -> cari lagi (dalam sesi) ---
  if (feat.kind === 'loker') {
    const s = SESS.getSession(feat.data.code);
    if (!s) { await reply('Sesi loker ni dah luput (2 jam). Taip .loker <keyword> untuk cari baru.'); return true; }
    const n = parseInt(t, 10);
    if (!isNaN(n) && s.data.results && s.data.results[n - 1]) {
      const r = s.data.results[n - 1];
      await reply(`💼 ${r.title}\nSumber: ${r.source}\nLink apply / detail:\n${r.url}${r.snippet ? `\n\n${r.snippet}` : ''}`);
      return true;
    }
    if (/^(next|lanjut|lagi|more)$/i.test(t)) {
      await reply('Senarai ni dah habis (8 hasil). Taip .loker <keyword lain> untuk cari baru.');
      return true;
    }
    // Cari baru dalam sesi yang sama
    const { keyword, kota } = parseLokerQuery(t);
    let results = [];
    try { results = await LOKER.searchLoker({ keyword, kota }); } catch {}
    if (!results.length) { await reply(LOKER.fallbackLinks(t)); return true; }
    SESS.updateSession(s.code, { results, kw: t });
    const sent = await reply(`${LOKER.formatList(results, t)}\nSesi loker: ${s.code}`);
    try { if (sent && sent.key && sent.key.id) LM.trackFeatureReply(sent.key.id, 'loker', { code: s.code }); } catch {}
    return true;
  }

  // --- docx-template: reply maklumat (satu baris satu field) -> generate .docx ---
  if (feat.kind === 'docx-template') {
    const tplDef = DOCX.TEMPLATES[feat.data.template];
    if (!tplDef) return false;
    let vals = t.split('\n').map((x) => x.trim());
    if (vals.length === 1 && vals[0].includes('|')) vals = vals[0].split('|').map((x) => x.trim());
    try {
      const buf = DOCX.buildDocx({ title: tplDef.title, author: senderName || 'Merlyn', paras: tplDef.build(vals) });
      const outDir = path.join(DATA, 'out');
      fs.mkdirSync(outDir, { recursive: true });
      const file = path.join(outDir, `${DOCX.safeFilename(tplDef.title)}-${Date.now().toString(36)}.docx`);
      fs.writeFileSync(file, buf);
      await sock.sendMessage(from, { document: fs.readFileSync(file), mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', fileName: `${DOCX.safeFilename(tplDef.title)}.docx` }, { quoted: msg });
      try { fs.unlinkSync(file); } catch {}
      await reply(`Siap! Fail ${tplDef.title} (.docx) kat atas. Nak ubah, reply template asal dengan maklumat baru.`);
    } catch (e) { await reply(`docx gagal: ${e.message}`); }
    return true;
  }

  // --- template-fill: reply maklumat -> bot isi placeholder, hantar versi siap ---
  if (feat.kind === 'template-fill') {
    const tplDef = TPL.getTemplate(feat.data.template);
    if (!tplDef) return false;
    const { text: filled, missing } = TPL.fillTemplate(tplDef, t);
    const note = missing.length
      ? `\n\n—\nBelum isi: ${missing.join(', ')}. Reply mesej template asal dengan maklumat penuh untuk versi lengkap.`
      : `\n\n—\nSiap isi. Copy-paste je. Nak ubah, reply template asal dengan maklumat baru.`;
    const sent = await reply(`📋 ${tplDef.title} — versi siap:\n\n\`\`\`\n${filled}\n\`\`\`${note}`);
    try { if (sent && sent.key && sent.key.id) LM.trackFeatureReply(sent.key.id, 'template-fill', { template: tplDef.key }); } catch {}
    return true;
  }

  // --- gitar: reply "transpose +2" / "-1" / "chord C" ---
  if (feat.kind === 'gitar') {
    const m = t.match(/transpose\s*([+-]?\d+)|^([+-]\d+)$/i);
    if (m) {
      const n = parseInt(m[1] || m[2], 10);
      const newT = (feat.data.transpose || 0) + n;
      const transposed = GITAR.transposeContent(feat.data.content || '', newT);
      const sent = await reply(`🎸 ${feat.data.title || ''} (transpose ${newT > 0 ? '+' : ''}${newT}):\n\n${GITAR.renderChords(transposed).slice(0, 3000)}\n\nSumber: ${feat.data.url || ''}\nReply "transpose +1" / "-1" untuk tukar lagi.`);
      try { if (sent && sent.key && sent.key.id) LM.trackFeatureReply(sent.key.id, 'gitar', { ...feat.data, transpose: newT }); } catch {}
      return true;
    }
    const cm = t.match(/^chord\s+(.+)$/i);
    if (cm) {
      const d = GITAR.chordDiagram(cm[1].trim());
      await reply(d || `Chord "${cm[1].trim()}" tak ada. Chord yang ada: ${Object.keys(GITAR.CHORDS).join(', ')}`);
      return true;
    }
    await reply('Reply mesej ni dengan "transpose +2" / "-1" untuk tukar key, atau "chord C" untuk diagram chord.');
    return true;
  }

  // --- quiz: reply jawapan -> sama macam .jawab ---
  if (feat.kind === 'quiz') {
    const q = getQuiz()[from];
    const ans = t.toLowerCase();
    if (!q) { await reply('Soalan quiz ni dah tamat. Taip .math / .tebak <kategori> / .tebak lagu untuk mula baru.'); return true; }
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
      if (norm(ans) === correct || (norm(ans).includes(correct) && norm(ans).length > 3) || (correct.includes(norm(ans)) && norm(ans).length > 3)) {
        clearQuiz(from);
        await reply(`🎉 Betul! Jawapannya: ${q.answer}`);
      } else {
        await reply(`Salah, cuba lagi!\nClue: ${q.clue || q.q}`);
      }
      return true;
    }
    return true;
  }

  return false;
}

module.exports = { handleExtra, processQueue, bumpStats, scheduleReminder, scheduleAllReminders, scheduleAllMonitors, checkOneMonitor, getAfk, setAfk, clearAfk, getQuiz, setQuiz, clearQuiz, fiturPage, sendCatalog, catalogText, continueFeature, loadBeasiswa, beasiswaDetail, findBeasiswa };
