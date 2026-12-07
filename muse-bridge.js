// muse-bridge.js — Bridge: bot WA -> Muse (celyn cinta) -> bot WA
// 2 mode:
//  A) Local (test kat VM Muse): queue dalam data/muse-queue.json
//  B) Coolify bridge: MUSE_BRIDGE_URL=https://<coolify-app>/  (atau http://localhost:3001)
//     bot POST /queue, Muse poll GET /queue, POST /answer, bot poll GET /answer/:id
// Coolify = bridge saja, tiada AI key kat sana. Muse yang jawab, direct macam chat ni.
// Kalau bridge down / timeout 120s, bot fallback ke runAgent (Gemini/Groq/OpenRouter).
const fs = require('fs');
const path = require('path');
const DATA = path.join(__dirname, 'data');
const QUEUE_FILE = path.join(DATA, 'muse-queue.json');
const ANSWERS_FILE = path.join(DATA, 'muse-answers.json');
const URL = (process.env.MUSE_BRIDGE_URL || '').replace(/\/$/, '');
const SECRET = process.env.BRIDGE_SECRET || '';
const headers = { 'Content-Type': 'application/json', ...(SECRET ? { 'x-bridge-secret': SECRET } : {}) };

function ensure() { try { fs.mkdirSync(DATA, { recursive: true }); } catch {} }
function readJson(f, fallback) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; } }
function writeJson(f, obj) { ensure(); fs.writeFileSync(f, JSON.stringify(obj, null, 2)); }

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
    return (await r.json()).answer;
  }
  const a = readJson(ANSWERS_FILE, []);
  const hit = a.find((x) => x.id === id);
  return hit ? hit.answer : null;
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
  const a = readJson(ANSWERS_FILE, []);
  a.push({ id, answer, at: new Date().toISOString() });
  writeJson(ANSWERS_FILE, a);
  const q = readJson(QUEUE_FILE, []);
  const item = q.find((x) => x.id === id);
  if (item) { item.status = 'answered'; writeJson(QUEUE_FILE, q); }
}

module.exports = { enqueue, waitForAnswer, getAnswer, markAnswered, QUEUE_FILE, ANSWERS_FILE };
