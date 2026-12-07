// groups.js — group-only + .auth authorization
// Bot hanya layan grup yang owner dah authorize dengan .auth dalam grup tu.
// Nama grup auto-detect dari WhatsApp (groupMetadata.subject), tak perlu taip manual.
// Simpan dalam data/groups.json — persistent, kena mount sebagai volume kat hosting.
const fs = require('fs');
const path = require('path');

function file() {
  const dir = path.join(__dirname, 'data');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'groups.json');
}
function load() {
  const f = file();
  if (!fs.existsSync(f)) return [];
  try { const v = JSON.parse(fs.readFileSync(f, 'utf8')); return Array.isArray(v) ? v : []; } catch { return []; }
}
function save(arr) {
  fs.writeFileSync(file(), JSON.stringify(arr, null, 2));
}
function isAuthorized(jid) {
  return load().some((g) => g.jid === jid && g.authorized);
}
function get(jid) {
  return load().find((g) => g.jid === jid);
}
function authorize(jid, name, by) {
  const arr = load();
  const now = new Date().toISOString();
  const i = arr.findIndex((g) => g.jid === jid);
  const row = { jid, name: name || '', authorized: true, authorizedBy: by || '', authorizedAt: now, updatedAt: now };
  if (i >= 0) arr[i] = { ...arr[i], ...row };
  else arr.push(row);
  save(arr);
  return row;
}
function unauthorize(jid) {
  const arr = load();
  const i = arr.findIndex((g) => g.jid === jid);
  if (i < 0) return false;
  arr[i].authorized = false;
  arr[i].updatedAt = new Date().toISOString();
  save(arr);
  return true;
}
function touchName(jid, name) {
  if (!name) return;
  const arr = load();
  const i = arr.findIndex((g) => g.jid === jid);
  if (i < 0) return;
  if (arr[i].name !== name) {
    arr[i].name = name;
    arr[i].updatedAt = new Date().toISOString();
    save(arr);
  }
}
module.exports = { load, isAuthorized, get, authorize, unauthorize, touchName };
