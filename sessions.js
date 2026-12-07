// sessions.js — sesi per person + sesi grup (boleh join).
// Sesi = beasiswa browse, loker search, tebak/quiz grup.
// - Default PER PERSON: sesi dibuat untuk user yang request.
// - Orang lain BOLEH JOIN: setiap sesi ada kod pendek (4 aksara) —
//   taip .join <kod> untuk masuk sesi tu (contoh: tebak lagu ramai-ramai,
//   atau kongsi hasil carian loker).
// - Dalam sesi grup, jawapan / reply dari mana-mana peserta dikira.
// - Sesi luput automatik selepas 2 jam (prune masa baca).
// Simpan: data/sessions.json — { CODE: { code, kind, group, owner, members[], data, createdAt } }
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, 'data');
const FILE = path.join(DATA, 'sessions.json');
const TTL_MS = 2 * 60 * 60 * 1000; // 2 jam
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // tanpa I, O, 0, 1 (elak keliru)

function readJson(fb) { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return fb; } }
function writeJson(o) { try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(o, null, 2)); } catch {} }

function prune(all) {
  const now = Date.now();
  let changed = false;
  for (const [k, s] of Object.entries(all)) {
    if (now - new Date(s.createdAt).getTime() > TTL_MS) { delete all[k]; changed = true; }
  }
  if (changed) writeJson(all);
  return all;
}

function genCode(all) {
  let code;
  do {
    code = '';
    for (let i = 0; i < 4; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  } while (all[code]);
  return code;
}

function createSession(group, owner, kind, data) {
  const all = prune(readJson({}));
  const code = genCode(all);
  all[code] = { code, kind, group, owner, members: [owner], data: data || {}, createdAt: new Date().toISOString() };
  writeJson(all);
  return all[code];
}

function getSession(code) {
  const all = prune(readJson({}));
  return all[String(code || '').toUpperCase().trim()] || null;
}

function joinSession(code, user) {
  const all = prune(readJson({}));
  const s = all[String(code || '').toUpperCase().trim()];
  if (!s) return null;
  if (!s.members.includes(user)) s.members.push(user);
  writeJson(all);
  return s;
}

function leaveSession(code, user) {
  const all = prune(readJson({}));
  const s = all[String(code || '').toUpperCase().trim()];
  if (!s) return false;
  s.members = s.members.filter((m) => m !== user);
  if (!s.members.length) delete all[code];
  else if (s.owner === user) s.owner = s.members[0];
  writeJson(all);
  return true;
}

function updateSession(code, patch) {
  const all = prune(readJson({}));
  const s = all[String(code || '').toUpperCase().trim()];
  if (!s) return null;
  Object.assign(s.data, patch || {});
  writeJson(all);
  return s;
}

function userSessions(group, user) {
  const all = prune(readJson({}));
  return Object.values(all).filter((s) => s.group === group && s.members.includes(user));
}

function isMember(session, user) {
  return !!session && (session.members || []).includes(user);
}

const KIND_NAME = { beasiswa: 'Beasiswa', loker: 'Loker', tebak: 'Tebak / Quiz', game: 'Game', docx: 'Docx' };

module.exports = { createSession, getSession, joinSession, leaveSession, updateSession, userSessions, isMember, KIND_NAME };
