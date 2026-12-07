// extras.js — fitur tambahan grup (batch 1), semua FREE / no-key / open-source.
//   .lirik  LRCLIB (https://lrclib.net, free, no key)
//   .top    iTunes RSS Top Songs (free, no key)
//   .translate  MyMemory (https://api.mymemory.translated.net, free, no key,
//               had harian anonymous — kalau habis, bot cakap plainly)
//   .queue  data/queue.json (local file, no API)
//   .game   data/games.json (local file, no API) + hub link
//   .sound  data/sounds/*.wav — plinkfx CC0 (coin/success/jump) + ffmpeg
//           generated (ding/airhorn), semua free
//   .reminder  data/reminders.json (local file, in-memory timer)
//   .poll   Baileys native poll message (no API)
//   .sticker  sharp (open source) — handler di index.js (perlu image buffer)
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, 'data');
function readJson(f, fb) { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch { return fb; } }
function writeJson(f, o) { try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(path.join(DATA, f), JSON.stringify(o, null, 2)); } catch {} }

// ---------- .lirik ----------
async function getLyrics(query) {
  // query: "tajuk" atau "tajuk - artis" atau "artis - tajuk"
  let track = query, artist = '';
  const parts = query.split(/\s+-\s+/);
  if (parts.length >= 2) { track = parts[0]; artist = parts[1]; }
  const url = `https://lrclib.net/api/search?track_name=${encodeURIComponent(track)}${artist ? `&artist_name=${encodeURIComponent(artist)}` : ''}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error('carian lirik gagal, cuba lagi');
  let list = await res.json();
  let hit = (list || []).find((x) => x.plainLyrics) || (list || [])[0];
  // Fallback: carian umum ?q= — tangkap "lover girl laufey" (tajuk+artis sebaris, tanpa " - ")
  // sebab track_name="lover girl laufey" tak match tajuk sebenar "Lover Girl".
  if (!hit) {
    const res2 = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`, { signal: AbortSignal.timeout(15000) });
    if (res2.ok) {
      list = await res2.json();
      hit = (list || []).find((x) => x.plainLyrics) || (list || [])[0];
    }
  }
  if (!hit) throw new Error(`lirik "${query}" tak jumpa`);
  const lyrics = hit.plainLyrics || hit.syncedLyrics || '';
  if (!lyrics) throw new Error(`lirik "${query}" tak ada teks`);
  return { title: hit.trackName, artist: hit.artistName, lyrics };
}

// ---------- .top ----------
async function getTopSongs() {
  const res = await fetch('https://itunes.apple.com/us/rss/topsongs/limit=10/json', { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error('carta gagal, cuba lagi');
  const d = await res.json();
  return (d.feed.entry || []).map((e, i) => ({
    rank: i + 1,
    title: e['im:name']?.label || '-',
    artist: e['im:artist']?.label || '-',
  }));
}

// ---------- .translate (MyMemory, free no-key) ----------
const MALAY_WORDS = ['saya', 'aku', 'kau', 'kamu', 'dia', 'yang', 'dan', 'atau', 'selamat', 'apa', 'ini', 'itu', 'dengan', 'untuk', 'tidak', 'tak', 'boleh', 'nak', 'makan', 'minum', 'pergi', 'datang', 'sudah', 'belum', 'sangat', 'bagus', 'terima', 'kasih', 'pagi', 'petang', 'malam', 'hari', 'lagu', 'saya', 'kita', 'mereka', 'semua', 'jangan', 'kenapa', 'bagaimana', 'berapa', 'mana', 'bila', 'siapa', 'kerana', 'sebab', 'tapi', 'jika', 'kalau', 'lagi', 'juga', 'saja', 'dalam', 'luar', 'rumah', 'sekolah', 'kerja'];
async function translateText(text, from, to) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${from}|${to}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error('translate gagal, cuba lagi');
  const d = await res.json();
  const out = d.responseData?.translatedText || '';
  if (!out || /MYMEMORY WARNING/i.test(out)) {
    const e = new Error('quota');
    e.quota = true;
    throw e;
  }
  return out;
}
function detectLang(text) {
  const words = text.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const hits = words.filter((w) => MALAY_WORDS.includes(w)).length;
  return hits >= 1 ? 'ms' : 'en';
}

// ---------- .queue ----------
function getQueue() { return readJson('queue.json', []); }
function addQueue(item) { const q = getQueue(); q.push({ ...item, at: new Date().toISOString() }); writeJson('queue.json', q); return q; }
function shiftQueue() { const q = getQueue(); const first = q.shift(); writeJson('queue.json', q); return first; }
function clearQueue() { writeJson('queue.json', []); }

// ---------- .game teka nombor ----------
function getGames() { return readJson('games.json', {}); }
function startGame(jid) {
  const g = getGames();
  g[jid] = { target: Math.floor(Math.random() * 100) + 1, tries: 0, at: new Date().toISOString() };
  writeJson('games.json', g);
  return g[jid];
}
function guessGame(jid, n) {
  const g = getGames();
  const game = g[jid];
  if (!game) return null;
  game.tries += 1;
  writeJson('games.json', g);
  if (n === game.target) { delete g[jid]; writeJson('games.json', g); return { result: 'betul', tries: game.tries }; }
  return { result: n < game.target ? 'tinggi' : 'rendah', tries: game.tries };
}

// ---------- .sound ----------
const SOUNDS_DIR = path.join(__dirname, 'data', 'sounds');
const SOUND_DESC = {
  coin: 'bunyi coin Mario',
  success: 'bunyi success / level up',
  jump: 'bunyi lompat',
  ding: 'bunyi ding / loceng',
  airhorn: 'bunyi airhorn',
};
function listSounds() {
  try {
    return fs.readdirSync(SOUNDS_DIR).filter((f) => f.endsWith('.wav')).map((f) => f.replace('.wav', '')).sort();
  } catch { return []; }
}
function soundPath(name) {
  const safe = String(name || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const p = path.join(SOUNDS_DIR, safe + '.wav');
  return fs.existsSync(p) ? p : null;
}

// ---------- .reminder ----------
function getReminders() { return readJson('reminders.json', []); }
function addReminder(r) { const list = getReminders(); list.push(r); writeJson('reminders.json', list); return list; }
function removeReminder(id) { writeJson('reminders.json', getReminders().filter((r) => r.id !== id)); }
function parseDuration(s) {
  const m = String(s || '').trim().toLowerCase().match(/^(\d+)\s*(m|min|mnt|h|j|jam|s|d|saat|detik)?$/);
  if (!m) return 0;
  const n = parseInt(m[1], 10);
  const u = m[2] || 'm';
  if (u === 'h' || u === 'j' || u === 'jam') return n * 3600000;
  if (u === 's' || u === 'saat' || u === 'detik') return n * 1000;
  if (u === 'd') return n * 86400000;
  return n * 60000; // default minit
}

module.exports = {
  getLyrics, getTopSongs, translateText, detectLang,
  getQueue, addQueue, shiftQueue, clearQueue,
  startGame, guessGame,
  listSounds, soundPath, SOUND_DESC,
  getReminders, addReminder, removeReminder, parseDuration,
};
