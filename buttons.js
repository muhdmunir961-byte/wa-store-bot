// buttons.js — butang quick-reply bawah mesej (gaya "Start chatting" dalam
// screenshot Munn 2026-12-11). Guna interactiveMessage nativeFlow — cara
// moden Baileys; templateButtons lama dah banyak tak render di WA baru.
// Kalau hantar gagal, caller fallback teks biasa (menu tetap sampai).
const { generateWAMessageFromContent, prepareWAMessageMedia, proto } = require('@whiskeysockets/baileys');

async function sendQuickReply(sock, jid, { text, footer, buttons }, quoted) {
  const content = {
    viewOnceMessage: {
      message: {
        interactiveMessage: proto.Message.InteractiveMessage.create({
          body: proto.Message.InteractiveMessage.Body.create({ text }),
          footer: proto.Message.InteractiveMessage.Footer.create({ text: footer || 'Merlyn • toko meyrn' }),
          header: proto.Message.InteractiveMessage.Header.create({ hasMediaAttachment: false }),
          nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
            buttons: (buttons || []).slice(0, 3).map((b) => ({
              name: 'quick_reply',
              buttonParamsJson: JSON.stringify({ display_text: b.displayText, id: b.id }),
            })),
          }),
        }),
      },
    },
  };
  const msg = generateWAMessageFromContent(jid, content, quoted ? { quoted } : {});
  await sock.relayMessage(jid, msg.message, {
    messageId: msg.key.id,
    additionalNodes: [
      {
        tag: 'biz',
        attrs: {},
        content: [
          {
            tag: 'interactive',
            attrs: { type: 'native_flow', v: '1' },
            content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
          },
        ],
      },
    ],
  });
  return msg;
}

// Gambar (header) + body ringkas + butang quick-reply — menu bewarna.
async function sendImageButtons(sock, jid, { imageBuffer, text, footer, buttons }, quoted) {
  const media = await prepareWAMessageMedia(
    { image: imageBuffer },
    { upload: sock.waUploadToServer }
  );
  const content = {
    viewOnceMessage: {
      message: {
        interactiveMessage: proto.Message.InteractiveMessage.create({
          body: proto.Message.InteractiveMessage.Body.create({ text: text || '' }),
          footer: proto.Message.InteractiveMessage.Footer.create({ text: footer || 'Merlyn • toko meyrn' }),
          header: proto.Message.InteractiveMessage.Header.create({
            hasMediaAttachment: true,
            imageMessage: media.imageMessage,
          }),
          nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
            buttons: (buttons || []).slice(0, 3).map((b) => ({
              name: 'quick_reply',
              buttonParamsJson: JSON.stringify({ display_text: b.displayText, id: b.id }),
            })),
          }),
        }),
      },
    },
  };
  const msg = generateWAMessageFromContent(jid, content, quoted ? { quoted } : {});
  await sock.relayMessage(jid, msg.message, {
    messageId: msg.key.id,
    additionalNodes: [
      {
        tag: 'biz',
        attrs: {},
        content: [
          {
            tag: 'interactive',
            attrs: { type: 'native_flow', v: '1' },
            content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
          },
        ],
      },
    ],
  });
  return msg;
}

// ID butang yang user tap — sokong 3 bentuk response WA.
function buttonResponseId(inner) {
  if (!inner) return null;
  const nf = inner.interactiveResponseMessage?.nativeFlowResponseMessage;
  if (nf?.paramsJson) {
    try {
      const p = JSON.parse(nf.paramsJson);
      if (p && p.id) return String(p.id);
    } catch {}
  }
  if (inner.templateButtonReplyMessage?.selectedId) return String(inner.templateButtonReplyMessage.selectedId);
  if (inner.buttonsResponseMessage?.selectedButtonId) return String(inner.buttonsResponseMessage.selectedButtonId);
  return null;
}

// Butang standard bawah menu katalog.
const MENU_BUTTONS = [
  { id: 'start-chat', displayText: '🤖 Start chatting' },
  { id: 'fitur-semua', displayText: '📋 Semua Fitur' },
  { id: 'play-lagu', displayText: '🎵 Play Lagu' },
];

module.exports = { sendQuickReply, sendImageButtons, buttonResponseId, MENU_BUTTONS };
