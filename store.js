// store.js — sistem simpanan data untuk AI agent
// Default: simpan ke fail JSON dalam folder data/
// Nak tukar ke sistem lain (MySQL / Google Sheet / API), tukar fungsi saveData saja.
// AI tak insert sendiri — AI output JSON, fungsi ni yang insert ke sistem.
const fs = require('fs');
const path = require('path');

function saveData(collection, data) {
  const dir = path.join(__dirname, 'data');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${collection}.json`);
  let arr = [];
  if (fs.existsSync(file)) {
    try { arr = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { arr = []; }
  }
  const row = { id: Date.now(), savedAt: new Date().toISOString(), ...data };
  arr.push(row);
  fs.writeFileSync(file, JSON.stringify(arr, null, 2));
  return { ok: true, collection, id: row.id, total: arr.length, file };
}

module.exports = { saveData };
