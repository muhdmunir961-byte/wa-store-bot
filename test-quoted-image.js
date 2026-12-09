// test-quoted-image.js — mock test fix reply-to-photo vision (.ai reply ke gambar)
// Guna: node test-quoted-image.js   (tanpa QR, tanpa WhatsApp, tanpa key)
// Uji resolveAiPhoto() dalam quoted-image.js + simulasi blok vision index.js
// (resolve -> askVision mock). index.js sendiri tak boleh di-require dalam
// test — dia start bot masa load — jadi flow disimulasi dengan kod sebenar
// resolveAiPhoto; plumbing reply dalam index.js disahkan via node --check +
// semakan diff, dan E2E sebenar perlukan restart + test live dalam grup.
const { resolveAiPhoto, unwrapQuotedImage } = require('./quoted-image');

const GROUP = '120363429604436653@g.us';
const STANZA = 'MSG-QUOTED-1';
const PARTICIPANT = '999@s.whatsapp.net';

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}${extra ? ' — ' + extra : ''}`); }
}
function eq(a, b) { return Buffer.isBuffer(a) && Buffer.isBuffer(b) ? a.equals(b) : a === b; }

// --- Mock downloadMediaMessage (Baileys): pulangkan buffer dari imageMessage,
// atau throw kalau media quoted dah expired (simulasi mesej lama). ---
function mockDownload(failQuoted = false) {
  const calls = [];
  async function download(msgObj) {
    calls.push(msgObj);
    const img = msgObj?.message?.imageMessage;
    if (!img) throw new Error('downloadMediaMessage: no media in message');
    if (failQuoted && img.__tag === 'quoted') throw new Error('404 media not found');
    return img.__buf || Buffer.from('x');
  }
  download.calls = calls;
  return download;
}

// --- Mock askVision: rakam apa yang dia terima, jangan call API sebenar. ---
function mockVision() {
  const calls = [];
  async function askVision(buf, mime, q) {
    calls.push({ buf, mime, q });
    return { text: `[vision mock] foto ${buf.length} bait (${mime}) — soalan: ${q}`, provider: 'mock', model: 'mock' };
  }
  askVision.calls = calls;
  return askVision;
}

// --- Simulasi blok vision dalam handler .ai (index.js): resolve -> vision. ---
async function simulateAiVisionFlow({ msg, imageMsg, quotedMessage, ctxInfo, from, cached, question, download, askVision }) {
  let photo = null;
  try {
    photo = await resolveAiPhoto({ msg, imageMsg, quotedMessage, ctxInfo, from, cached, question, downloadMediaMessage: download });
  } catch (e) {
    if (e && e.code === 'QUOTED_EXPIRED') return { outcome: 'quoted_expired', code: e.code };
    return { outcome: 'vision_failed', error: e.message };
  }
  if (photo) {
    if (!photo.buffer || photo.buffer.length > 5 * 1024 * 1024) return { outcome: 'too_big' };
    const v = await askVision(photo.buffer, photo.mime, question);
    return { outcome: 'vision', text: v.text, source: photo.source };
  }
  return { outcome: 'no_photo' };
}

const quotedBuf = Buffer.from('QUOTED-PHOTO-BYTES');
const ownBuf = Buffer.from('OWN-PHOTO-BYTES');
const cachedBuf = Buffer.from('CACHED-PHOTO-BYTES');
const quotedImg = { mimetype: 'image/jpeg', __tag: 'quoted', __buf: quotedBuf };
const ownImg = { mimetype: 'image/png', __tag: 'own', __buf: ownBuf };
const ctxInfo = { stanzaId: STANZA, participant: PARTICIPANT, quotedMessage: { imageMessage: quotedImg } };
const incomingTextMsg = { key: { remoteJid: GROUP, id: 'MSG-NEW-1', participant: '111@s.whatsapp.net' }, message: { extendedTextMessage: { text: '.ai rate jokes ni', contextInfo: ctxInfo } } };

async function main() {
  console.log('1) BUG ASAL: .ai "rate jokes ni" reply ke foto orang lain');
  {
    const dl = mockDownload(); const vision = mockVision();
    const r = await simulateAiVisionFlow({ msg: incomingTextMsg, imageMsg: undefined, quotedMessage: ctxInfo.quotedMessage, ctxInfo, from: GROUP, cached: null, question: 'rate jokes ni', download: dl, askVision: vision });
    ok('vision jalan (bukan bridge teks)', r.outcome === 'vision', JSON.stringify(r));
    ok('source = quoted', r.source === 'quoted');
    ok('vision terima buffer foto quoted', vision.calls.length === 1 && eq(vision.calls[0].buf, quotedBuf));
    ok('vision terima soalan asal', vision.calls[0]?.q === 'rate jokes ni');
    ok('vision terima mime quoted', vision.calls[0]?.mime === 'image/jpeg');
    const sent = dl.calls[0];
    ok('download guna key mesej quoted (stanzaId)', sent?.key?.id === STANZA);
    ok('download guna participant pengirim foto', sent?.key?.participant === PARTICIPANT);
    ok('download guna remoteJid grup', sent?.key?.remoteJid === GROUP);
  }

  console.log('2) .ai reply ke mesej TEKS (bukan gambar) — kelakuan lama, tiada vision');
  {
    const dl = mockDownload(); const vision = mockVision();
    const r = await simulateAiVisionFlow({ msg: incomingTextMsg, imageMsg: undefined, quotedMessage: { conversation: 'hello' }, ctxInfo: { stanzaId: STANZA, participant: PARTICIPANT, quotedMessage: { conversation: 'hello' } }, from: GROUP, cached: null, question: 'apa maksud ni', download: dl, askVision: vision });
    ok('tiada vision, pergi bridge macam biasa', r.outcome === 'no_photo', JSON.stringify(r));
    ok('download langsung tak dipanggil', dl.calls.length === 0);
    ok('vision tak dipanggil', vision.calls.length === 0);
  }

  console.log('3) Foto dengan caption .ai (mesej sendiri ada gambar) — masih jalan, own diutamakan');
  {
    const dl = mockDownload(); const vision = mockVision();
    const ownMsg = { key: { remoteJid: GROUP, id: 'MSG-NEW-2' }, message: { imageMessage: ownImg } };
    const r = await simulateAiVisionFlow({ msg: ownMsg, imageMsg: ownImg, quotedMessage: ctxInfo.quotedMessage, ctxInfo, from: GROUP, cached: null, question: 'baca foto ni', download: dl, askVision: vision });
    ok('vision jalan', r.outcome === 'vision', JSON.stringify(r));
    ok('source = own (bukan quoted)', r.source === 'own');
    ok('vision terima buffer foto sendiri', vision.calls.length === 1 && eq(vision.calls[0].buf, ownBuf));
  }

  console.log('4) Foto quoted dah expired / tak boleh download — balas jujur, jangan jawab dari konteks');
  {
    const dl = mockDownload(true); const vision = mockVision();
    const r = await simulateAiVisionFlow({ msg: incomingTextMsg, imageMsg: undefined, quotedMessage: ctxInfo.quotedMessage, ctxInfo, from: GROUP, cached: null, question: 'rate jokes ni', download: dl, askVision: vision });
    ok('outcome = quoted_expired', r.outcome === 'quoted_expired' && r.code === 'QUOTED_EXPIRED', JSON.stringify(r));
    ok('vision tak dipanggil', vision.calls.length === 0);
    let errCode = null;
    try { await resolveAiPhoto({ msg: incomingTextMsg, imageMsg: undefined, quotedMessage: ctxInfo.quotedMessage, ctxInfo, from: GROUP, cached: null, question: 'rate jokes ni', downloadMediaMessage: dl }); } catch (e) { errCode = e.code; }
    ok('resolveAiPhoto throw code QUOTED_EXPIRED', errCode === 'QUOTED_EXPIRED');
  }

  console.log('5) Quoted view-once image — unwrap betul');
  {
    const dl = mockDownload(); const vision = mockVision();
    const voQuoted = { viewOnceMessageV2: { message: { imageMessage: quotedImg } } };
    const r = await simulateAiVisionFlow({ msg: incomingTextMsg, imageMsg: undefined, quotedMessage: voQuoted, ctxInfo: { stanzaId: STANZA, participant: PARTICIPANT, quotedMessage: voQuoted }, from: GROUP, cached: null, question: 'apa ni', download: dl, askVision: vision });
    ok('vision jalan dari view-once quoted', r.outcome === 'vision' && r.source === 'quoted', JSON.stringify(r));
    ok('unwrapQuotedImage(viewOnce) jumpa gambar', !!unwrapQuotedImage(voQuoted));
    const ephQuoted = { ephemeralMessage: { message: { imageMessage: quotedImg } } };
    ok('unwrapQuotedImage(ephemeral) jumpa gambar', !!unwrapQuotedImage(ephQuoted));
    ok('unwrapQuotedImage(null) = null', unwrapQuotedImage(null) === null);
    ok('unwrapQuotedImage(teks) = null', unwrapQuotedImage({ conversation: 'x' }) === null);
  }

  console.log('6) .ai teks biasa, tiada gambar langsung — tiada vision');
  {
    const dl = mockDownload(); const vision = mockVision();
    const r = await simulateAiVisionFlow({ msg: incomingTextMsg, imageMsg: undefined, quotedMessage: undefined, ctxInfo: {}, from: GROUP, cached: null, question: 'apa itu scraping', download: dl, askVision: vision });
    ok('no_photo', r.outcome === 'no_photo', JSON.stringify(r));
    ok('download tak dipanggil', dl.calls.length === 0);
  }

  console.log('7) .ai baca foto tadi + cache segar — masih jalan (flow lama)');
  {
    const dl = mockDownload(); const vision = mockVision();
    const cached = { buffer: cachedBuf, mime: 'image/jpeg', at: Date.now() };
    const r = await simulateAiVisionFlow({ msg: incomingTextMsg, imageMsg: undefined, quotedMessage: undefined, ctxInfo: {}, from: GROUP, cached, question: 'baca foto tadi', download: dl, askVision: vision });
    ok('vision jalan dari cache', r.outcome === 'vision' && r.source === 'cached', JSON.stringify(r));
    ok('vision terima buffer cache', vision.calls.length === 1 && eq(vision.calls[0].buf, cachedBuf));
  }

  console.log('8) .ai baca foto tadi + cache basi (>10 min) — tiada vision');
  {
    const dl = mockDownload(); const vision = mockVision();
    const cached = { buffer: cachedBuf, mime: 'image/jpeg', at: Date.now() - 11 * 60 * 1000 };
    const r = await simulateAiVisionFlow({ msg: incomingTextMsg, imageMsg: undefined, quotedMessage: undefined, ctxInfo: {}, from: GROUP, cached, question: 'baca foto tadi', download: dl, askVision: vision });
    ok('no_photo (cache expired)', r.outcome === 'no_photo', JSON.stringify(r));
  }

  console.log('9) Cache segar tapi soalan tak sebut foto — cache tak trigger (kelakuan lama kekal)');
  {
    const dl = mockDownload(); const vision = mockVision();
    const cached = { buffer: cachedBuf, mime: 'image/jpeg', at: Date.now() };
    const r = await simulateAiVisionFlow({ msg: incomingTextMsg, imageMsg: undefined, quotedMessage: undefined, ctxInfo: {}, from: GROUP, cached, question: 'rate jokes ni', download: dl, askVision: vision });
    ok('no_photo (wantsPhoto false)', r.outcome === 'no_photo', JSON.stringify(r));
  }

  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exitCode = fail ? 1 : 0;
}

main().catch((e) => { console.error('test crash:', e); process.exitCode = 1; });
