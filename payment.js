// payment.js — sahkan bayaran manual (DuitNow / bank transfer) secara semi-auto
// Bank Malaysia tak ada API public untuk akaun personal, jadi bot TAK BOLEH
// check baki / mutasi bank secara direct. Cara paling realistik:
//   1. User transfer dengan Reference = ref order (cth DG-20261207-AB12)
//      ATAU amount unik (cth RM12.37 — sen unik ikut order)
//   2. User hantar foto resit dengan caption .bayar <ref>
//   3. Bot guna vision (Gemini) baca resit: amount, tarikh, reference
//   4. Kalau amount + tarikh match order, bot auto-trigger Digiflazz.
// Risiko: resit boleh edit / guna semula, termasuk edit pakai AI.
// Vision saja TAK BOLEH sahkan 100% resit tu asli — AI edit pun nampak real.
// Mitigasi berlapis: ref unik sekali guna, amount unik, tarikh hari ni saja,
// order SUKSES tak boleh bayar 2x, DAN auto-topup had RM50 saja (boleh ubah
// PAYMENT_AUTO_LIMIT_RM). Atas had tu owner kena .confirm manual lepas check
// bank sendiri. Cara 100% selamat cuma gateway webhook / check mutasi bank.
const AUTO_LIMIT_RM = parseFloat(process.env.PAYMENT_AUTO_LIMIT_RM || '50');
const { askVision } = require('./vision');

async function readReceipt(imageBuffer, mime) {
  const prompt = `Baca resit bank / DuitNow ni. Balas JSON saja, tiada teks lain:
{"amount": 12.37, "currency": "RM", "date": "2026-12-07", "time": "16:30", "reference": "DG-20261207-AB12 atau teks reference dalam resit", "bank": "Maybank", "sender": "nama pengirim kalau ada", "status": "Successful / Berjaya kalau ada", "suspicious": "ya/tidak + sebab ringkas kalau font amount lain, alignment lari, atau nampak edit"}
Kalau tak nampak amount, letak amount null. Jangan teka. Kalau nampak tanda edit, tulis dalam suspicious.`;
  const v = await askVision(imageBuffer, mime, prompt);
  const start = v.text.indexOf('{');
  const end = v.text.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('Tak dapat baca resit: ' + v.text.slice(0, 120));
  let data;
  try { data = JSON.parse(v.text.slice(start, end + 1)); } catch { throw new Error('Resit tak dapat parse: ' + v.text.slice(0, 120)); }
  return { ...data, raw: v.text };
}

function matchReceipt(order, receipt) {
  const reasons = [];
  // Had auto: order besar kena owner check manual, walaupun resit nampak match
  if (Number(order.price_rm) > AUTO_LIMIT_RM) reasons.push(`harga RM${Number(order.price_rm).toFixed(2)} atas had auto RM${AUTO_LIMIT_RM} — owner kena confirm manual`);
  if (receipt.suspicious && /^ya/i.test(String(receipt.suspicious))) reasons.push(`nampak edit: ${receipt.suspicious}`);
  // Masa resit mesti selepas order dibuat — elak resit lama / edit tarikh
  if (receipt.date && receipt.time && order.createdAt) {
    const rt = new Date(`${receipt.date}T${receipt.time}:00+08:00`).getTime();
    if (!isNaN(rt) && rt < new Date(order.createdAt).getTime() - 60000) reasons.push('masa resit sebelum order dibuat');
  }
  if (receipt.amount == null) reasons.push('amount tak nampak dalam resit');
  else if (Math.abs(Number(receipt.amount) - Number(order.price_rm)) > 0.01) reasons.push(`amount resit RM${receipt.amount} tak match harga order RM${Number(order.price_rm).toFixed(2)}`);
  // Tarikh: mesti hari ni (MYT) — elak resit lama guna semula
  const today = new Date().toISOString().slice(0, 10);
  if (receipt.date && receipt.date !== today) reasons.push(`tarikh resit ${receipt.date} bukan hari ni (${today})`);
  // Reference dalam resit, kalau ada — mesti sama ref order
  if (receipt.reference && /DG-/i.test(String(receipt.reference)) && String(receipt.reference).toUpperCase() !== String(order.ref_id).toUpperCase()) reasons.push(`reference resit ${receipt.reference} tak match ${order.ref_id}`);
  return { ok: reasons.length === 0, reasons };
}

module.exports = { readReceipt, matchReceipt };
