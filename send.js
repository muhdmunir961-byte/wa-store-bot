// send.js — hantar mesej gaya API berbayar (Fonnte-style), tapi FREE:
// guna socket Baileys bot sendiri, tiada provider pihak ketiga, tiada token.
// 1 line: kirim(target, pesan)
// Sock di-pass masa bot connect (initSend), BUKAN require index.js
// (elak circular require). Jangan buka connection Baileys baru di sini.
//
// Pattern forward: kirim() + tanyaAI() + kirimViaApi().
// - kirim() hantar terus guna socket (dalam proses bot).
// - kirimViaApi() hantar melalui Free API kita (POST /send) — bot.js guna ni,
//   jadi bot.js tak perlukan socket Baileys.
// - tanyaAI() tanya AI: custom OpenAI-compatible dulu, lepas tu Muse bridge.
let sock = null;

function initSend(s) {
  if (!s || typeof s.sendMessage !== 'function') throw new Error('initSend perlukan sock Baileys');
  sock = s;
}

function getSock() {
  if (!sock) throw new Error('send belum init — bot belum connect');
  return sock;
}

function checkTarget(target) {
  if (!target || typeof target !== 'string' || !target.includes('@')) {
    throw new Error('target tak sah — guna JID, contoh: 120363429604436653@g.us atau 60123456789@s.whatsapp.net');
  }
  return target;
}

// Hantar teks ke nombor / grup. Return hasil Baileys.
async function kirim(target, pesan) {
  if (!pesan || !String(pesan).trim()) throw new Error('pesan kosong');
  return getSock().sendMessage(checkTarget(target), { text: String(pesan) });
}

// Hantar media ke nombor / grup.
// opts: { url | filePath | buffer, caption, type: 'image'|'audio'|'video'|'file', filename, mimetype }
async function kirimMedia(target, opts = {}) {
  const s = getSock();
  checkTarget(target);
  const type = opts.type || 'image';
  const caption = opts.caption || '';
  let media;
  if (opts.buffer) media = opts.buffer;
  else if (opts.filePath) media = require('fs').readFileSync(opts.filePath);
  else if (opts.url) media = { url: opts.url };
  else throw new Error('kirimMedia perlukan url / filePath / buffer');

  if (type === 'image') return s.sendMessage(target, { image: media, caption });
  if (type === 'audio') return s.sendMessage(target, { audio: media, mimetype: opts.mimetype || 'audio/mpeg', ptt: false });
  if (type === 'video') return s.sendMessage(target, { video: media, caption, mimetype: opts.mimetype || 'video/mp4' });
  if (type === 'file') return s.sendMessage(target, { document: media, fileName: opts.filename || 'fail', mimetype: opts.mimetype || 'application/octet-stream', caption });
  throw new Error(`type tak dikenali: ${type} (image|audio|video|file)`);
}

// Tanya AI (pattern forward: tanyaMuse — tapi tiada api.muse.ai yang wujud,
// jadi guna custom OpenAI-compatible dulu, lepas tu Muse bridge).
// Return teks jawapan, atau throw error yang jujur.
async function tanyaAI(soalan, nama) {
  const q = String(soalan || '').trim();
  if (!q) throw new Error('soalan kosong');
  const system = 'Kamu merlyn, AI grup WhatsApp Meyrn. Jawab santai, Melayu campur Indonesia, pendek. Jawab ikut bahasa soalan (BM / Indonesia / English).';

  // 1) Custom OpenAI-compatible model (owner set via .setai).
  try {
    const customAi = require('./custom-ai');
    if (customAi.isConfigured()) return await customAi.askCustom(q, system);
  } catch (e) {
    if (e.message && e.message.includes('belum setup')) {
      // jatuh ke bridge di bawah
    } else {
      throw new Error(`AI gagal: ${e.message}`);
    }
  }

  // 2) Muse bridge — enqueue, watcher jawab (max 120 saat, sama macam .ai).
  const bridge = require('./muse-bridge');
  const id = await bridge.enqueue(q, 'webhook', nama || 'webhook');
  const ans = await bridge.waitForAnswer(id, 120000);
  if (!ans) throw new Error('Muse tak jawab dalam 120 saat — cuba lagi');
  if (ans.type === 'text' && ans.text) return ans.text;
  if (ans.caption) return ans.caption;
  throw new Error('jawapan AI bukan teks — guna .ai dalam grup untuk media');
}

// Hantar melalui Free API kita (POST /send) — untuk bot.js webhook.
// Guna config FREE_API_URL + FREE_API_KEY. Return JSON dari API.
async function kirimViaApi(target, pesan) {
  if (!pesan || !String(pesan).trim()) throw new Error('pesan kosong');
  const cfg = require('./free-api-config');
  if (!cfg.apiKey) throw new Error('FREE_API_KEY tak set — tak boleh hantar via API');
  const res = await fetch(`${cfg.apiUrl}/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': cfg.apiKey },
    body: JSON.stringify({ target, message: String(pesan) }),
    signal: AbortSignal.timeout(30000),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Free API gagal (HTTP ${res.status}): ${d.error || 'unknown'}`);
  return d;
}

// Hantar teks + butang quick-reply (Start chatting dll) — buttons.js.
// opts.imageBuffer: gambar header bewarna (schema-image) kalau ada.
async function kirimButang(target, text, buttons, footer, opts = {}) {
  const B = require('./buttons');
  const btns = buttons && buttons.length ? buttons : B.MENU_BUTTONS;
  if (opts.imageBuffer) {
    return B.sendImageButtons(getSock(), checkTarget(target), {
      imageBuffer: opts.imageBuffer, text: String(text || ''), footer, buttons: btns,
    });
  }
  if (!text || !String(text).trim()) throw new Error('text kosong');
  return B.sendQuickReply(getSock(), checkTarget(target), {
    text: String(text), footer, buttons: btns,
  });
}

// Edit mesej sendiri (untuk progress %). key dari hasil kirim.
async function editMesej(target, key, pesan) {
  return getSock().sendMessage(checkTarget(target), { text: String(pesan), edit: key });
}

module.exports = { initSend, kirim, kirimMedia, kirimButang, tanyaAI, kirimViaApi, editMesej };
