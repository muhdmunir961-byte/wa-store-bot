// bridge-server.js — Coolify as bridge ONLY, Muse as brain
// Bot WA jalan kat Coolify. Bila user chat .ai / tag @bot, bot POST soalan
// ke server ni (sama mesin Coolify). Muse poll GET /queue, jawab via
// POST /answer, bot poll GET /answer/:id dan hantar balik ke grup.
// Server ni simpan queue saja — tiada AI key, tiada AI engine kat sini.
// Run: node bridge-server.js  (port BRIDGE_PORT, default 3001)
// Env: BRIDGE_SECRET (optional, header x-bridge-secret)
const http = require('http');
const fs = require('fs');
const path = require('path');
// Bridge v2: jawapan boleh objek {type:'text'|'image'|'file'|'link', ...} —
// normalize ikut muse-bridge.js (string lama -> {type:'text'}).
const { normalizeAnswer } = require('./muse-bridge');
const DATA = path.join(__dirname, 'data');
const QUEUE_FILE = path.join(DATA, 'muse-queue.json');
const ANSWERS_FILE = path.join(DATA, 'muse-answers.json');
const PORT = parseInt(process.env.BRIDGE_PORT || '3001', 10);
const SECRET = process.env.BRIDGE_SECRET || '';

function read(f, fb) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fb; } }
function write(f, o) { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 2)); }
function body(req) { return new Promise((res) => { let d = ''; req.on('data', (c) => d += c); req.on('end', () => { try { res(JSON.parse(d || '{}')); } catch { res({}); } }); }); }
function send(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); }

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (SECRET && req.headers['x-bridge-secret'] !== SECRET) { send(res, 401, { error: 'bad_bridge_secret' }); return; }
  if (req.method === 'GET' && (url.pathname === '/health' || url.pathname === '/')) return send(res, 200, { ok: true, pending: read(QUEUE_FILE, []).filter((x) => x.status === 'pending').length });
  if (req.method === 'POST' && url.pathname === '/queue') {
    const b = await body(req);
    if (!b.question) return send(res, 400, { error: 'question required' });
    const q = read(QUEUE_FILE, []);
    const id = `MQ-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    q.push({ id, question: b.question, from: b.from || '', sender: b.sender || '', status: 'pending', createdAt: new Date().toISOString() });
    write(QUEUE_FILE, q);
    return send(res, 200, { id });
  }
  if (req.method === 'GET' && url.pathname === '/queue') {
    const q = read(QUEUE_FILE, []);
    return send(res, 200, { queue: q.filter((x) => x.status === 'pending') });
  }
  if (req.method === 'POST' && url.pathname === '/answer') {
    const b = await body(req);
    if (!b.id || !b.answer) return send(res, 400, { error: 'id + answer required' });
    const norm = normalizeAnswer(b.answer);
    if (!norm) return send(res, 400, { error: 'answer tidak sah' });
    const a = read(ANSWERS_FILE, []);
    a.push({ id: b.id, answer: norm, at: new Date().toISOString() });
    write(ANSWERS_FILE, a);
    const q = read(QUEUE_FILE, []);
    const it = q.find((x) => x.id === b.id);
    if (it) { it.status = 'answered'; write(QUEUE_FILE, q); }
    return send(res, 200, { ok: true });
  }
  if (req.method === 'GET' && url.pathname.startsWith('/answer/')) {
    const id = decodeURIComponent(url.pathname.slice(8));
    const a = read(ANSWERS_FILE, []).find((x) => x.id === id);
    if (!a) return send(res, 404, { error: 'not_ready' });
    return send(res, 200, { id, answer: a.answer });
  }
  send(res, 404, { error: 'not_found' });
});
server.listen(PORT, () => console.log(`bridge-server jalan kat port ${PORT} — Coolify bridge saja, Muse yang jawab`));
