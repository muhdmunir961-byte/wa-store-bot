// custom-ai.js — Custom OpenAI-compatible AI fallback (Munn auto-approved 2026-12-07).
//   .setai <url> <api-key> (owner only) — fetch model list, store URL+key in .env ONLY
//   .pilihai <nombor|model-id> — pilih model, simpan dalam .env
//   .hapusai (owner only) — padam config dari .env
//   .ai status — tunjuk provider yang ada (NAMA saja, tak pernah tunjuk key/URL)
//
// PERATURAN KERAS:
// - Key/URL TIDAK PERNAH disimpan dalam data/*.json, logs, memory, atau replies
//   yang kekal. Hanya dalam .env (gitignored) + process.env (in-memory).
// - Mesej user yang ada key MESTI dipadam (Baileys delete) secepat mungkin.
// - Reply bot yang tunjuk URL/key MESTI dipadam selepas ditunjuk.
// - Fallback order .ai: Muse bridge (120s) -> custom model -> Gemini -> Groq -> OpenRouter.
const fs = require('fs');
const path = require('path');

const ENV_PATH = path.join(__dirname, '.env');
const KEYS = ['OPENAI_COMPAT_URL', 'OPENAI_COMPAT_KEY', 'OPENAI_COMPAT_MODEL'];

function readEnvFile() {
  const out = {};
  try {
    fs.readFileSync(ENV_PATH, 'utf8').split('\n').forEach((line) => {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    });
  } catch {}
  return out;
}

// Tulis / padam key dalam .env — fail ini gitignored, jangan commit.
function writeEnvFile(patch) {
  let lines = [];
  try { lines = fs.readFileSync(ENV_PATH, 'utf8').split('\n'); } catch {}
  const seen = new Set();
  const next = lines.map((line) => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=/);
    if (m && m[1] in patch) {
      seen.add(m[1]);
      return patch[m[1]] === null ? null : `${m[1]}=${patch[m[1]]}`;
    }
    return line;
  }).filter((l) => l !== null);
  for (const [k, v] of Object.entries(patch)) {
    if (!seen.has(k) && v !== null) next.push(`${k}=${v}`);
  }
  fs.writeFileSync(ENV_PATH, next.join('\n').replace(/\n{3,}/g, '\n\n'));
  // Sync in-memory juga supaya tak perlu restart.
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete process.env[k];
    else process.env[k] = v;
  }
}

function getConfig() {
  const env = readEnvFile();
  return {
    url: (process.env.OPENAI_COMPAT_URL || env.OPENAI_COMPAT_URL || '').replace(/\/$/, ''),
    key: process.env.OPENAI_COMPAT_KEY || env.OPENAI_COMPAT_KEY || '',
    model: process.env.OPENAI_COMPAT_MODEL || env.OPENAI_COMPAT_MODEL || '',
  };
}
function isConfigured() {
  const c = getConfig();
  return !!(c.url && c.key && c.model);
}

// Ambil senarai model dari <url>/models (OpenAI-compatible).
async function fetchModels(url, key) {
  const u = String(url || '').replace(/\/$/, '');
  const res = await fetch(`${u}/models`, {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`fetch model gagal (HTTP ${res.status}) — semak URL / key`);
  const d = await res.json();
  const ids = (d.data || []).map((m) => m.id).filter(Boolean);
  if (!ids.length) throw new Error('tiada model dijumpai di URL tu');
  return ids;
}

// Panggil custom model: POST <url>/chat/completions (OpenAI-compatible).
async function askCustom(question, systemPrompt) {
  const c = getConfig();
  if (!c.url || !c.key || !c.model) throw new Error('custom AI belum setup — owner taip .setai <url> <key>');
  const messages = [];
  if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
  messages.push({ role: 'user', content: question });
  const res = await fetch(`${c.url}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.key}` },
    body: JSON.stringify({ model: c.model, messages, temperature: 0.7 }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`custom AI gagal (HTTP ${res.status})`);
  const d = await res.json();
  const text = d.choices?.[0]?.message?.content || '';
  if (!text) throw new Error('custom AI bagi jawapan kosong');
  return text;
}

module.exports = { readEnvFile, writeEnvFile, getConfig, isConfigured, fetchModels, askCustom, KEYS };
