// buttons.js — butang bawah mesej interactiveMessage nativeFlow.
// Jenis butang (ikut konteks paparan — Munn 2026-12-11: jangan butang sama je):
//   { id, displayText }        -> quick_reply (tap = bot terima id)
//   { copyText, displayText }  -> cta_copy (tap = copy teks ke clipboard)
//   { url, displayText }       -> cta_url (tap = buka link)
//   { sections, displayText }  -> single_select (tap = senarai pilihan)
// Maksimum 3 butang semesej (had render WA).
const { generateWAMessageFromContent, prepareWAMessageMedia, proto } = require('@whiskeysockets/baileys');

function nativeFlowButtons(buttons) {
  return (buttons || []).slice(0, 3).map((b) => {
    if (b.copyText != null) {
      return {
        name: 'cta_copy',
        buttonParamsJson: JSON.stringify({
          display_text: b.displayText || '📋 Copy',
          id: b.id || 'copy',
          copy_code: String(b.copyText).slice(0, 1500),
        }),
      };
    }
    if (b.sections) {
      // single_select: tap buka senarai pilihan (module/command dalam gambar)
      return {
        name: 'single_select',
        buttonParamsJson: JSON.stringify({
          title: b.displayText || 'Pilih',
          sections: b.sections,
        }),
      };
    }
    if (b.url) {
      return {
        name: 'cta_url',
        buttonParamsJson: JSON.stringify({
          display_text: b.displayText,
          url: b.url,
          merchant_url: b.url,
        }),
      };
    }
    return {
      name: 'quick_reply',
      buttonParamsJson: JSON.stringify({ display_text: b.displayText, id: b.id }),
    };
  });
}

async function relayInteractive(sock, jid, content, quoted) {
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

function interactiveContent({ text, footer, buttons, header }) {
  return {
    viewOnceMessage: {
      message: {
        interactiveMessage: proto.Message.InteractiveMessage.create({
          body: proto.Message.InteractiveMessage.Body.create({ text: text || '' }),
          footer: proto.Message.InteractiveMessage.Footer.create({ text: footer || 'Merlyn • toko meyrn' }),
          header: proto.Message.InteractiveMessage.Header.create(
            header || { hasMediaAttachment: false }
          ),
          nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
            buttons: nativeFlowButtons(buttons),
          }),
        }),
      },
    },
  };
}

async function sendQuickReply(sock, jid, { text, footer, buttons }, quoted) {
  return relayInteractive(sock, jid, interactiveContent({ text, footer, buttons }), quoted);
}

// Gambar (header) + body ringkas + butang — menu bewarna.
async function sendImageButtons(sock, jid, { imageBuffer, text, footer, buttons }, quoted) {
  const media = await prepareWAMessageMedia(
    { image: imageBuffer },
    { upload: sock.waUploadToServer }
  );
  return relayInteractive(sock, jid, interactiveContent({
    text,
    footer,
    buttons,
    header: { hasMediaAttachment: true, imageMessage: media.imageMessage },
  }), quoted);
}

// ID butang quick-reply yang user tap — sokong 3 bentuk response WA.
// (cta_copy/cta_url tak hantar response — WA urus sendiri.)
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

// Butang default menu utama (paparan lain guna set konteks sendiri).
const MENU_BUTTONS = [
  { id: 'start-chat', displayText: '🤖 Start chatting' },
  { id: 'fitur-semua', displayText: '📋 Semua Fitur' },
  { id: 'play-lagu', displayText: '🎵 Play Lagu' },
];

module.exports = { sendQuickReply, sendImageButtons, buttonResponseId, nativeFlowButtons, MENU_BUTTONS };
