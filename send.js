// send.js — hantar mesej gaya API berbayar (Fonnte-style), tapi FREE:
// guna socket Baileys bot sendiri, tiada provider pihak ketiga, tiada token.
// 1 line: kirim(target, pesan)
// Sock di-pass masa bot connect (initSend), BUKAN require index.js
// (elak circular require). Jangan buka connection Baileys baru di sini.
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

module.exports = { initSend, kirim, kirimMedia };
