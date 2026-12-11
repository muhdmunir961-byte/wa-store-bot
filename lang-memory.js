// lang-memory.js — bahasa + memory untuk .ai (Munn 2026-12-07)
// 1. LANGUAGE: auto-detect ms / id / en setiap soalan .ai, jawab dalam bahasa sama.
//    .bahasa <ms|id|en> set bahasa default grup (data/settings.json groupLang).
// 2. BOTH MEMORY: per-user (6 pertukaran terakhir) + grup (10 terakhir),
//    simpan dalam data/ai-memory.json, prune masa tulis supaya tak membesar.
// 3. REPLY-TO-AI: track mesej jawapan AI (data/ai-replies.json, 50 terakhir)
//    supaya user boleh reply-quote jawapan AI untuk follow-up.
// Plain text, tiada key/API. Tiada dependency baru.
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, 'data');
const SETTINGS_FILE = path.join(DATA, 'settings.json');
const AI_MEMORY_FILE = path.join(DATA, 'ai-memory.json');
const AI_REPLIES_FILE = path.join(DATA, 'ai-replies.json');

function readJson(f, fb) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fb; } }
function writeJson(f, o) { try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 2)); } catch {} }

// ---------- language ----------
const LANGS = ['ms', 'id', 'en'];
const LANG_NAME = { ms: 'Bahasa Melayu (Malaysia)', id: 'Bahasa Indonesia', en: 'English' };
// Kata khas — perkataan yang dikongsi BM/ID (saya, kamu, juga, untuk, dengan,
// yang, berapa, kenapa, sangat, tolong) TIDAK dikira, sebab tak bezakan bahasa.
const ID_MARK = ['sudah', 'tidak', 'bisa', 'banget', 'dong', 'sih', 'aja', 'gue', 'nggak', 'gak', 'bagaimana', 'apakah', 'silakan', 'yuk', 'ayo', 'mengapa', 'dimana', 'kapan', 'karena', 'maupun', 'mau', 'terima kasih', 'tolong dong', 'banget'];
const MS_MARK = ['tak', 'nak', 'kau', 'aku', 'macam', 'cakap', 'tengok', 'benda', 'mesti', 'kena', 'buat', 'bagi', 'dekat', 'sini', 'sana', 'tu', 'ni', 'je', 'lah', 'dah', 'pun', 'pula', 'bila', 'mana', 'siapa', 'khabar', 'esok', 'semalam', 'lusa', 'hantar', 'topup', 'bayar'];
const EN_MARK = ['the', 'is', 'are', 'was', 'were', 'what', 'how', 'why', 'when', 'where', 'which', 'who', 'can', 'could', 'would', 'should', 'please', 'tell', 'me', 'you', 'your', 'yours', 'this', 'that', 'these', 'those', 'with', 'for', 'and', 'but', 'not', 'do', 'does', 'did', 'have', 'has', 'had', 'am', 'it', 'its', 'of', 'to', 'in', 'on', 'an', 'my', 'we', 'they', 'he', 'she', 'hello', 'thanks', 'thank', 'sorry', 'yes'];
const LANG_LINE = {
  ms: 'Jawab dalam Bahasa Melayu (Malaysia), gaya santai, ringkas.',
  id: 'Jawab dalam Bahasa Indonesia, gaya santai, ringkas.',
  en: 'Answer in English, casual tone, concise.',
};

function countMarks(text, marks) {
  const t = ` ${String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ')} `;
  let n = 0;
  for (const m of marks) if (t.includes(` ${m} `)) n++;
  return n;
}

// Detect: en kalau skor Inggeris >= 3 dan lebih besar dari ms+id; id vs ms ikut
// skor kata khas; seri / kosong -> bahasa default grup (atau 'ms').
function detectLang(text, groupDefault) {
  const def = LANGS.includes(groupDefault) ? groupDefault : 'ms';
  const t = String(text || '').toLowerCase();
  const en = countMarks(t, EN_MARK);
  const id = countMarks(t, ID_MARK);
  const ms = countMarks(t, MS_MARK);
  if (en >= 3 && en > id + ms) return 'en';
  if (id > ms) return 'id';
  if (ms > id) return 'ms';
  return def;
}

// ---------- bahasa default grup ----------
function getGroupLang(gid) {
  const s = readJson(SETTINGS_FILE, {});
  const v = s.groupLang && s.groupLang[gid];
  return LANGS.includes(v) ? v : 'ms';
}
function getGroupLangForce(gid) {
  const s = readJson(SETTINGS_FILE, {});
  return !!(s.groupLangForce && s.groupLangForce[gid]);
}
function setGroupLangForce(gid, force) {
  const s = readJson(SETTINGS_FILE, {});
  s.groupLangForce = s.groupLangForce || {};
  s.groupLangForce[gid] = !!force;
  writeJson(SETTINGS_FILE, s);
  return true;
}
function setGroupLang(gid, lang) {
  if (!LANGS.includes(lang)) return false;
  const s = readJson(SETTINGS_FILE, {});
  s.groupLang = s.groupLang || {};
  s.groupLang[gid] = lang;
  writeJson(SETTINGS_FILE, s);
  return true;
}

// ---------- both memory: per-user (6) + grup (10) ----------
function getAiMemory() { return readJson(AI_MEMORY_FILE, { groups: {}, users: {} }); }
function recordAiExchange(gid, uid, q, a) {
  const m = getAiMemory();
  const gq = String(q || '').slice(0, 500);
  const ga = String(a || '').slice(0, 500);
  if (!gq || !ga) return;
  const at = new Date().toISOString();
  m.groups = m.groups || {};
  m.users = m.users || {};
  const g = (m.groups[gid] = m.groups[gid] || []);
  g.push({ q: gq, a: ga, by: String(uid || ''), at });
  m.groups[gid] = g.slice(-10); // grup: 10 terakhir saja
  const uk = `${gid}::${uid}`;
  const u = (m.users[uk] = m.users[uk] || []);
  u.push({ q: gq, a: ga, at });
  m.users[uk] = u.slice(-6); // per-user: 6 terakhir saja
  writeJson(AI_MEMORY_FILE, m);
}
// Konteks ringkas untuk AI: apa grup baru bincang + apa user ni baru tanya.
function getAiContext(gid, uid) {
  const m = getAiMemory();
  const lines = [];
  const g = (m.groups && m.groups[gid]) || [];
  if (g.length) {
    lines.push('Perbualan sebelum ini dalam grup ini:');
    for (const e of g.slice(-4)) lines.push(`- User: ${e.q}\n  AI: ${e.a}`);
  }
  const u = (m.users && m.users[`${gid}::${uid}`]) || [];
  if (u.length) {
    lines.push('Perbualan kau dengan AI sebelum ini:');
    for (const e of u.slice(-3)) lines.push(`- Kau: ${e.q}\n  AI: ${e.a}`);
  }
  return lines.join('\n').slice(0, 1500);
}

// ---------- reply-to-AI tracking (mesej ID jawapan AI, 50 terakhir) ----------
let aiReplies = null; // Map id -> { q, a, at }
function loadAiReplies() {
  if (aiReplies) return aiReplies;
  aiReplies = new Map();
  const arr = readJson(AI_REPLIES_FILE, []);
  for (const e of arr) if (e && e.id) aiReplies.set(e.id, e);
  return aiReplies;
}
function trackAiReply(id, q, a) {
  if (!id) return;
  const map = loadAiReplies();
  map.set(String(id), { id: String(id), q: String(q || '').slice(0, 500), a: String(a || '').slice(0, 500), at: new Date().toISOString() });
  // prune: 50 terakhir saja
  const arr = [...map.values()].slice(-50);
  aiReplies = new Map(arr.map((e) => [e.id, e]));
  writeJson(AI_REPLIES_FILE, arr);
}
function getAiReply(id) {
  if (!id) return null;
  return loadAiReplies().get(String(id)) || null;
}
// Pure helper — boleh unit test: quoted mesej bot + stanzaId pernah jadi jawapan AI?
// ctxInfo dari Baileys extendedTextMessage.contextInfo. botId = sock.user.id ('6285...:7').
function isReplyToAi(ctxInfo, botId) {
  if (!ctxInfo || !ctxInfo.quotedMessage || !ctxInfo.stanzaId) return null;
  const digits = (j) => String(j || '').split(':')[0].replace(/\D/g, '');
  const qParticipant = ctxInfo.participant || '';
  if (digits(qParticipant) !== digits(botId)) return null;
  return getAiReply(ctxInfo.stanzaId);
}

// ---------- reply-to-CONTINUE (feature): reply mesej hasil fitur -> sambung fitur tu ----------
// Bukan AI saja: reply senarai .beasiswa dengan nama -> detail beasiswa;
// reply senarai .loker dengan nombor -> detail loker; reply template .docx
// dengan maklumat -> generate docx; reply soalan quiz -> jawab quiz.
// Track dalam data/feature-replies.json (50 terakhir), sama pattern dengan ai-replies.
const FEATURE_REPLIES_FILE = path.join(DATA, 'feature-replies.json');
let featureReplies = null;
function loadFeatureReplies() {
  if (featureReplies) return featureReplies;
  featureReplies = new Map();
  const arr = readJson(FEATURE_REPLIES_FILE, []);
  for (const e of arr) if (e && e.id) featureReplies.set(e.id, e);
  return featureReplies;
}
function trackFeatureReply(id, kind, data) {
  if (!id || !kind) return;
  const map = loadFeatureReplies();
  map.set(String(id), { id: String(id), kind, data: data || {}, at: new Date().toISOString() });
  const arr = [...map.values()].slice(-50);
  featureReplies = new Map(arr.map((e) => [e.id, e]));
  writeJson(FEATURE_REPLIES_FILE, arr);
}
function getFeatureReply(id) {
  if (!id) return null;
  return loadFeatureReplies().get(String(id)) || null;
}
function isReplyToFeature(ctxInfo, botId) {
  if (!ctxInfo || !ctxInfo.quotedMessage || !ctxInfo.stanzaId) return null;
  const digits = (j) => String(j || '').split(':')[0].replace(/\D/g, '');
  const qParticipant = ctxInfo.participant || '';
  if (digits(qParticipant) !== digits(botId)) return null;
  return getFeatureReply(ctxInfo.stanzaId);
}

module.exports = { detectLang, LANG_NAME, LANG_LINE, getGroupLang, setGroupLang, getGroupLangForce, setGroupLangForce, recordAiExchange, getAiContext, trackAiReply, getAiReply, isReplyToAi, loadAiReplies, trackFeatureReply, getFeatureReply, isReplyToFeature, loadFeatureReplies };
