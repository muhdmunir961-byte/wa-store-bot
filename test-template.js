// test-template.js — mock tests untuk .template (template-lib.js)
const assert = require('assert');
const TPL = require('./template-lib');

let pass = 0;
function ok(name, fn) { fn(); pass++; console.log('ok -', name); }

ok('senarai template ada semua key', () => {
  const t = TPL.listText();
  for (const k of Object.keys(TPL.TEMPLATES)) assert(t.includes(`.template ${k}`), k);
});

ok('getTemplate exact + fuzzy + tak wujud', () => {
  assert.strictEqual(TPL.getTemplate('aduan-ojk').key, 'aduan-ojk');
  assert.strictEqual(TPL.getTemplate('aduan ojk').key, 'aduan-ojk');
  assert.strictEqual(TPL.getTemplate('cuti').key, 'cuti');
  assert.strictEqual(TPL.getTemplate('xyzabc'), null);
  assert.strictEqual(TPL.getTemplate(''), null);
});

ok('semua placeholder dalam body ada dalam fields', () => {
  for (const [key, t] of Object.entries(TPL.TEMPLATES)) {
    const found = [...t.body.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]);
    for (const f of found) assert(t.fields.includes(f), `${key}: [${f}] tiada dalam fields`);
    for (const f of t.fields) assert(found.includes(f), `${key}: field ${f} tiada dalam body`);
  }
});

ok('fill ikut turutan baris', () => {
  const t = TPL.getTemplate('jemputan');
  const { text, missing } = TPL.fillTemplate(t, 'Keluarga Ahmad\nMajlis Akikah\n20 Disember 2026\n12:00 tengah hari\nDewan Seri Melati\n012-3456789');
  assert.strictEqual(missing.length, 0);
  assert(text.includes('Keluarga Ahmad menjemput'));
  assert(text.includes('Tarikh: 20 Disember 2026'));
  assert(!/\[[^\]]+\]/.test(text), 'masih ada placeholder');
});

ok('fill bentuk Field: nilai (tak ikut turutan)', () => {
  const t = TPL.getTemplate('email-rasmi');
  const { text, missing } = TPL.fillTemplate(t, 'No telefon: 013-9998888\nNama penuh: Ali bin Abu\nPerkara: Permohonan Maklumat\nNama penerima: Puan Siti\nIsi email: Saya ingin memohon maklumat lanjut.\nJawatan/organisasi: Pegawai Tadbir');
  assert.strictEqual(missing.length, 0);
  assert(text.includes('Subjek: Permohonan Maklumat'));
  assert(text.includes('sejahtera Puan Siti'));
  assert(text.includes('No. Tel: 013-9998888'));
});

ok('fill separuh — missing dilaporkan, placeholder kekal', () => {
  const t = TPL.getTemplate('cuti');
  const { text, missing } = TPL.fillTemplate(t, 'Ali bin Abu\nKerani');
  assert(missing.includes('Tarikh mula cuti'));
  assert(text.includes('[Tarikh mula cuti]'));
  assert(text.includes('Ali bin Abu'));
});

ok('aduan-ojk generik — tiada data peribadi', () => {
  const t = TPL.getTemplate('aduan-ojk');
  assert(!/Indosaku|Sitti|821-|823-|1\.461/.test(t.body));
  assert(t.body.includes('POJK Nomor 22 Tahun 2023'));
});

ok('templateMessage ada body dalam blok code + senarai field', () => {
  const t = TPL.getTemplate('aduan');
  const m = TPL.templateMessage(t);
  assert(m.includes('```\n' + t.body + '\n```'), 'body mesti dalam blok ```');
  assert(m.includes('1. Nama penuh'));
});

console.log(`\n${pass} tests passed`);
