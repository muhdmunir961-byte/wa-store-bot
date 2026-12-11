// quoted-image.js — gambar yang di-reply (quoted) untuk .ai vision
// Masalah (2026-12-09): Munn reply foto orang lain dengan ".ai rate jokes ni"
// — queue ke AI cuma ada teks "rate jokes ni" + konteks chat, foto langsung
// tak ikut. Bot pun rate jokes dari konteks (voice logat Medan + dongeng
// Kancil) dan langsung tak nampak foto tu.
// Fix: kalau mesej .ai tu reply ke gambar, download gambar quoted tu dan
// layan macam caption foto biasa (vision.js — Gemini dulu, Groq fallback).
// Soalan .ai tu sendiri kekal sebagai prompt vision.
// Baileys: mesej reply ada contextInfo.quotedMessage (+ stanzaId = id mesej
// yang di-quote, participant = pengirimnya). downloadMediaMessage perlukan
// objek mesej penuh (key + message), jadi bina mesej palsu — pattern sama
// macam .sticker/.tulis dalam index.js.
const pino = require('pino');

// Unwrap gambar dari quotedMessage — boleh terus imageMessage, atau dalam
// viewOnceMessageV2 / viewOnceMessage / ephemeralMessage.
function unwrapQuotedImage(quotedMessage) {
  if (!quotedMessage || typeof quotedMessage !== 'object') return null;
  return quotedMessage.imageMessage
    || quotedMessage.viewOnceMessageV2?.message?.imageMessage
    || quotedMessage.viewOnceMessage?.message?.imageMessage
    || quotedMessage.ephemeralMessage?.message?.imageMessage
    || quotedMessage.viewOnceMessageV2?.message?.viewOnceMessage?.message?.imageMessage
    || null;
}

// Bina objek mesej palsu untuk downloadMediaMessage.
function buildQuotedMessage(from, ctxInfo, imageMessage) {
  return {
    key: { remoteJid: from, id: ctxInfo?.stanzaId, participant: ctxInfo?.participant },
    message: { imageMessage },
  };
}

function unwrapQuotedSticker(quotedMessage) {
  if (!quotedMessage || typeof quotedMessage !== 'object') return null;
  return quotedMessage.stickerMessage
    || quotedMessage.ephemeralMessage?.message?.stickerMessage
    || null;
}

const WANTS_PHOTO = /foto|gambar|baca ni|baca foto|foto ni|foto tadi|gambar ni/i;

// Tentukan foto mana yang .ai patut baca, ikut prioriti:
//   1. foto dalam mesej yang sama (caption .ai) — macam sebelum ni
//   2. foto yang di-reply (quoted image) — FIX 2026-12-09; soalan tak perlu
//      sebut "foto", sama macam caption foto biasa
//   3. foto tadi (cache 10 minit, cuma kalau soalan sebut foto/gambar)
// Return { buffer, mime, source: 'own'|'quoted'|'cached' } atau null (tiada foto).
// Throw error code QUOTED_EXPIRED kalau quoted ada tapi download gagal
// (mesej terlalu lama / media WhatsApp dah expired) — caller balas jujur,
// jangan jawab dari konteks teks saja (nanti jawapan salah macam bug ni).
async function resolveAiPhoto({ msg, imageMsg, quotedMessage, ctxInfo, from, cached, question, downloadMediaMessage }) {
  const quotedImg = unwrapQuotedImage(quotedMessage);
  const quotedSticker = unwrapQuotedSticker(quotedMessage);
  const wantsPhoto = WANTS_PHOTO.test(question || '');
  const hasCached = !!(cached && wantsPhoto && Date.now() - cached.at < 10 * 60 * 1000);
  if (!imageMsg && !quotedImg && !quotedSticker && !hasCached) return null;
  const logOpt = { logger: pino({ level: 'silent' }) };
  if (imageMsg) {
    const buf = await downloadMediaMessage(msg, 'buffer', {}, logOpt);
    return { buffer: buf, mime: imageMsg.mimetype || 'image/jpeg', source: 'own' };
  }
  if (quotedImg) {
    let buf;
    try {
      buf = await downloadMediaMessage(buildQuotedMessage(from, ctxInfo, quotedImg), 'buffer', {}, logOpt);
    } catch (e) {
      const err = new Error('quoted image tak boleh download: ' + (e?.message || e));
      err.code = 'QUOTED_EXPIRED';
      err.cause = e;
      throw err;
    }
    return { buffer: buf, mime: quotedImg.mimetype || 'image/jpeg', source: 'quoted' };
  }
  if (quotedSticker) {
    let buf;
    try {
      buf = await downloadMediaMessage(
        { key: { remoteJid: from, id: ctxInfo?.stanzaId, participant: ctxInfo?.participant },
          message: { stickerMessage: quotedSticker } },
        'buffer', {}, logOpt);
    } catch (e) {
      const err = new Error('quoted sticker tak boleh download: ' + (e?.message || e));
      err.code = 'QUOTED_EXPIRED';
      err.cause = e;
      throw err;
    }
    return { buffer: buf, mime: quotedSticker.mimetype || 'image/webp', source: 'sticker' };
  }
  return { buffer: cached.buffer, mime: cached.mime || 'image/jpeg', source: 'cached' };
}

module.exports = { unwrapQuotedImage, unwrapQuotedSticker, buildQuotedMessage, resolveAiPhoto };
