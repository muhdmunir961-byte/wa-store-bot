// muse-bridge.js — Bridge v2: bot WA -> Muse (merlyn) -> bot WA
// 2 mode:
//  A) Local (test kat VM Muse): queue dalam data/muse-queue.json
//  B) Coolify bridge: MUSE_BRIDGE_URL=https://<coolify-app>/  (atau http://localhost:3001)
//     bot POST /queue, Muse poll GET /queue, POST /answer, bot poll GET /answer/:id
// Coolify = bridge saja, tiada AI key kat sana. Muse yang jawab, direct macam chat ni.
// Kalau bridge down / timeout 120s, bot fallback ke runAgent (Gemini/Groq/OpenRouter).
//
// BRIDGE v2 — jawapan bukan text saja. Jawapan ialah objek:
//   { type: 'text',  text: '...' }
//   { type: 'image', url: 'https://...', caption: '...' }            // gambar dari URL
//   { type: 'image', filePath: 'data/out/banner.png', caption: '...' } // gambar dari fail local
//   { type: 'file',  filePath: 'data/out/game.html', filename: 'game.html', caption: '...' }
//   { type: 'link',  url: 'https://youtube.com/watch?v=...', text: 'tajuk / penerangan pendek' }
//   { type: 'video', filePath: 'data/out/preview.mp4', caption: '...' } // video mp4 — MAIN TERUS dalam WA
//   { type: 'audio', filePath: 'data/out/sound.mp3', caption: '...' }  // audio mp3 — MAIN TERUS dalam WA
// String lama masih jalan: 'hello' dianggap { type: 'text', text: 'hello' }.
//
// WATCHER (Muse) — cara jawab:
//   Local: node -e "const b=require('./muse-bridge');
//            b.markAnswered('<qid>', {type:'image', filePath:'data/out/banner.png', caption:'Banner baru Meyrn'});"
//   Coolify: POST /answer  { "id": "<qid>", "answer": { "type": "image", "url": "https://...", "caption": "..." } }
// Fail hantaran letak dalam data/out/ (folder ni wujud, .gitignore kecuali fail test).
// filePath relatif = relatif ke folder bot ni; path mutlak pun boleh.
// Bot takkan hantar fail di luar folder bot, dan takkan hantar fail >20MB.
const fs = require('fs');
const path = require('path');
const DATA = path.join(__dirname, 'data');
const OUT_DIR = path.join(DATA, 'out');
const QUEUE_FILE = path.join(DATA, 'muse-queue.json');
const ANSWERS_FILE = path.join(DATA, 'muse-answers.json');
const URL = (process.env.MUSE_BRIDGE_URL || '').replace(/\/$/, '');
const SECRET = process.env.BRIDGE_SECRET || '';
const headers = { 'Content-Type': 'application/json', ...(SECRET ? { 'x-bridge-secret': SECRET } : {}) };
const ANSWER_TYPES = ['text', 'image', 'file', 'link', 'video', 'audio', 'bundle'];
const MAX_FILE_BYTES = 20 * 1024 * 1024;

function ensure() { try { fs.mkdirSync(DATA, { recursive: true }); fs.mkdirSync(OUT_DIR, { recursive: true }); } catch {} }
function readJson(f, fallback) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; } }
function writeJson(f, obj) { ensure(); fs.writeFileSync(f, JSON.stringify(obj, null, 2)); }

// Normalisasi jawapan: string lama -> objek text; objek v2 -> sahkan type + field.
// Kalau string tu rupa JSON jawapan v2 (contoh: '{"type":"image",...}'), parse
// dulu — kalau tak, bot hantar JSON mentah sebagai teks ke grup (bug 2026-12-08).
function normalizeAnswer(answer) {
  if (typeof answer === 'string') {
    const t = answer.trim();
    if (t.startsWith('{') && t.endsWith('}')) {
      try { const parsed = JSON.parse(t); if (parsed && typeof parsed === 'object') return normalizeAnswer(parsed); } catch {}
    }
    return { type: 'text', text: answer };
  }
  if (!answer || typeof answer !== 'object') return null;
  const type = ANSWER_TYPES.includes(answer.type) ? answer.type : 'text';
  const out = { type };
  if (typeof answer.text === 'string') out.text = answer.text;
  if (typeof answer.caption === 'string') out.caption = answer.caption;
  if (typeof answer.url === 'string') out.url = answer.url;
  if (typeof answer.filePath === 'string') out.filePath = answer.filePath;
  if (typeof answer.filename === 'string') out.filename = answer.filename;
  if (typeof answer.mimetype === 'string') out.mimetype = answer.mimetype;
  // bundle kad: intro/schema/hasil/closing render jadi satu gambar kad
  if (type === 'bundle') {
    for (const f of ['intro', 'hasil', 'closing']) {
      if (typeof answer[f] === 'string') out[f] = answer[f];
    }
    if (answer.schema && typeof answer.schema === 'object') out.schema = answer.schema;
    if (Array.isArray(answer.options)) {
      out.options = answer.options
        .map((o) => typeof o === 'string' ? { title: o } : o)
        .filter((o) => o && o.title)
        .map((o) => ({ title: String(o.title).slice(0, 60), description: String(o.description || '').slice(0, 72) }))
        .slice(0, 10);
    }
    if (Array.isArray(answer.sources)) {
      out.sources = answer.sources
        .filter((s) => s && typeof s.url === 'string')
        .map((s) => ({ title: String(s.title || s.url), url: s.url }))
        .slice(0, 7);
    }
  }
  // bundle: teks + gambar + fail dalam maks 2 bubble (caption gambar bawa teks)
  if (type === 'bundle') {
    for (const k of ['image', 'file', 'audio', 'sticker']) {
      const sub = answer[k];
      if (sub && typeof sub === 'object') {
        out[k] = {};
        for (const f of ['filePath', 'url', 'filename', 'mimetype', 'caption']) {
          if (typeof sub[f] === 'string') out[k][f] = sub[f];
        }
      }
    }
  }
  // text wajib ada isi untuk type text; image/file/link boleh guna caption sebagai fallback
  if (type === 'text' && !out.text) out.text = String(answer.text || answer.caption || '');
  return out;
}

// Selesai fail local untuk image/file: kembalikan path mutlak kalau fail wujud
// dan masih dalam folder bot (elak path traversal). Return null kalau tak sah.
function resolveAnswerFile(answer) {
  if (!answer || !answer.filePath) return null;
  const raw = String(answer.filePath);
  const abs = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(__dirname, raw);
  const root = path.resolve(__dirname);
  if (abs !== root && !abs.startsWith(root + path.sep)) return null;
  try {
    const st = fs.statSync(abs);
    if (!st.isFile() || st.size > MAX_FILE_BYTES) return null;
  } catch { return null; }
  return abs;
}

async function enqueue(question, from, sender) {
  if (URL) {
    const r = await fetch(`${URL}/queue`, { method: 'POST', headers, body: JSON.stringify({ question, from, sender }), signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`bridge ${r.status}`);
    return (await r.json()).id;
  }
  ensure();
  const q = readJson(QUEUE_FILE, []);
  const id = `MQ-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  q.push({ id, question, from, sender, status: 'pending', createdAt: new Date().toISOString() });
  writeJson(QUEUE_FILE, q);
  return id;
}

async function getAnswer(id) {
  if (URL) {
    const r = await fetch(`${URL}/answer/${encodeURIComponent(id)}`, { headers, signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    const body = await r.json();
    return normalizeAnswer(body.answer);
  }
  const a = readJson(ANSWERS_FILE, []);
  const hit = a.find((x) => x.id === id);
  return hit ? normalizeAnswer(hit.answer) : null;
}

async function waitForAnswer(id, timeoutMs = 120000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ans = await getAnswer(id);
    if (ans) return ans;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return null;
}

function markAnswered(id, answer) {
  const norm = normalizeAnswer(answer);
  if (!norm) throw new Error('markAnswered: answer tidak sah');
  const a = readJson(ANSWERS_FILE, []);
  a.push({ id, answer: norm, at: new Date().toISOString() });
  writeJson(ANSWERS_FILE, a);
  const q = readJson(QUEUE_FILE, []);
  const item = q.find((x) => x.id === id);
  if (item) { item.status = 'answered'; writeJson(QUEUE_FILE, q); }
  return norm;
}

module.exports = { enqueue, waitForAnswer, getAnswer, markAnswered, normalizeAnswer, resolveAnswerFile, QUEUE_FILE, ANSWERS_FILE, OUT_DIR };
