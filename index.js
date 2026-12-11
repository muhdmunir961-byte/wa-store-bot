// index.js — Bot WhatsApp (Baileys) + scraping
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const qrcode = require('qrcode-terminal');
const pino = require('pino');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  downloadMediaMessage,
} = require('@whiskeysockets/baileys');

const config = require('./config');
const { scrapeTarget } = require('./scraper');
const { saveData } = require('./store');
const { runAgent, aiDefaults } = require('./ai');
const { searchGoogle, searchNews, formatResults } = require('./serpapi');
const digiflazz = require('./digiflazz');
const tpl = require('./templates');
const groups = require('./groups');
const { askVision, askVisionMulti } = require('./vision');
const { resolveAiPhoto } = require('./quoted-image'); // reply-to-photo: .ai reply ke gambar quoted
const { resolveAiVideo } = require('./quoted-video'); // baca video: .ai caption/reply video -> 4 frame ke vision
const payment = require('./payment');
const museBridge = require('./muse-bridge');
const playMod = require('./play');
const { playSong, playVideo, previewSong } = playMod;
const X = require('./commands-extra');
const CATALOG = require('./command-catalog');
const X1 = require('./extras');
const X2 = require('./extras2');
const customAi = require('./custom-ai');
const LM = require('./lang-memory'); // bahasa + both memory + reply-to-AI tracking
const SESS = require('./sessions'); // sesi per person — taip nombor/nama saja pun sambung sesi
const MUSE_BRIDGE = process.env.MUSE_BRIDGE !== 'false'; // default ON: .ai dijawab Muse (merlyn) via queue bridge
// Anti-crash: Baileys 6.x lempar unhandledRejection bila server WA balas 500
// masa retry-request (assertSessions) — log saja, jangan bunuh proses.
process.on('unhandledRejection', (err) => {
  console.error('⚠️ unhandledRejection (bot terus jalan):', err && err.message ? err.message : err);
});
// Foto terakhir setiap grup — untuk .ai baca foto tadi (foto dihantar dulu, .ai kemudian)
const lastImage = new Map(); // jid -> { buffer, mime, at }

// Bridge v2 — hantar jawapan merlyn ikut type: text / image / file / link.
// ans datang dari museBridge.waitForAnswer (dah normalize). Return true kalau dah hantar.
// React emoji pada mesej user (Munn 2026-12-11: "bot react juga").
async function reactTo(sock, msg, emoji) {
  try { await sock.sendMessage(msg.key.remoteJid, { react: { text: emoji, key: msg.key } }); } catch {}
}

// Mesej progress yang di-edit ikut peratus (Munn 2026-12-11: "proses pun
// ada, like react 10% dll") — satu mesej saja, edit 10% -> 90% -> siap.
function progressBar(pct) {
  const filled = Math.round(pct / 10);
  return '▓'.repeat(filled) + '░'.repeat(10 - filled);
}
const PROGRESS_TXT = {
  ms: { doing: 'merlyn tengah buat...', done: 'siap', slow: 'merlyn lambat sikit, cuba fallback AI...' },
  id: { doing: 'merlyn lagi proses...', done: 'selesai', slow: 'merlyn agak lambat, coba fallback AI...' },
  en: { doing: 'merlyn is on it...', done: 'done', slow: 'merlyn is slow, trying fallback AI...' },
};
async function startProgress(sock, from, msg, lang = 'ms') {
  const T = PROGRESS_TXT[lang] || PROGRESS_TXT.ms;
  let sent = null;
  try {
    sent = await sock.sendMessage(from, { text: `🔮 ${T.doing}\n${progressBar(10)} 10%` }, { quoted: msg });
  } catch {}
  let pct = 10;
  const timer = setInterval(async () => {
    if (!sent || pct >= 90) return;
    pct = Math.min(90, pct + 20);
    try {
      await sock.sendMessage(from, { text: `🔮 ${T.doing}\n${progressBar(pct)} ${pct}%`, edit: sent.key });
    } catch {}
  }, 8000);
  return {
    async done(ok = true) {
      clearInterval(timer);
      if (!sent) return;
      try {
        await sock.sendMessage(from, {
          text: ok ? `✨ ${T.done}\n${progressBar(100)} 100%` : T.slow,
          edit: sent.key,
        });
      } catch {}
    },
  };
}

async function deliverBridgeAnswer(sock, from, msg, ans) {
  if (!ans) return false;
  const text = ans.text || ans.caption || '';
  const fallback = async () => {
    const parts = [];
    if (text) parts.push(text);
    if (ans.url) parts.push(ans.url);
    if (ans.filePath) parts.push(`fail: ${ans.filePath}`);
    await sock.sendMessage(from, { text: parts.join('\n') || 'merlyn dah jawab, tapi fail tak dapat dihantar.' }, { quoted: msg });
  };
  try {
    if (ans.type === 'bundle') {
      const imgFile = ans.image ? museBridge.resolveAnswerFile(ans.image) : null;
      const docFile = ans.file ? museBridge.resolveAnswerFile(ans.file) : null;
      // Kad reply penuh (intro+schema+hasil+gambar+kad fail+penutup) dalam
      // SATU gambar — gaya bubble Muse yang Munn wajibkan. Fail bubble kedua.
      if (ans.intro || ans.schema || ans.hasil) {
        try {
          const card = await require('./reply-card').renderReplyCard({
            intro: ans.intro,
            schema: ans.schema,
            hasil: ans.hasil,
            closing: ans.closing,
            imagePath: imgFile,
            fileName: ans.file ? (ans.file.filename || path.basename(ans.file.filePath || '')) : null,
            fileSize: docFile ? `${Math.max(1, Math.round(fs.statSync(docFile).size / 1024))} kB` : '',
            sources: ans.sources,
          });
          // Butang bawah kad: copy schema / gambar asal / teks penuh —
          // kad gambar tak boleh copy, jadi kandungan sebenar tetap boleh capai.
          const RC = require('./reply-card');
          const senderJid = msg.key.participant || msg.key.remoteJid;
          const schemaText = ans.schema ? JSON.stringify(ans.schema, null, 2) : '';
          const fullText = [ans.intro, schemaText ? '```\n' + schemaText + '\n```' : '', ans.hasil, ans.closing]
            .filter(Boolean).join('\n\n');
          RC.setCardSession(senderJid, { fullText, imagePath: imgFile, sources: ans.sources || [] });
          // Popup panel "See details" (single_select bottom sheet, gaya
          // Sources panel Muse — Munn 2026-12-11): sources + kandungan.
          const detailSections = [];
          if (ans.sources && ans.sources.length) {
            detailSections.push({
              title: 'Sources',
              rows: ans.sources.map((s, i) => ({
                id: `src:${i}`,
                title: String(s.title).slice(0, 60),
                description: (() => { try { return new URL(s.url).hostname; } catch { return ''; } })(),
              })),
            });
          }
          const contentRows = [{ id: 'card-text', title: '📄 Teks penuh', description: 'Versi teks + code block, boleh copy' }];
          if (imgFile) contentRows.push({ id: 'card-img', title: '🖼 Gambar asal', description: 'Media asal full size' });
          detailSections.push({ title: 'Kandungan', rows: contentRows });
          const cardButtons = [
            { sections: detailSections, displayText: '🔍 See details' },
          ];
          if (schemaText) cardButtons.push({ copyText: schemaText, displayText: '📋 Copy schema' });
          try {
            await require('./buttons').sendImageButtons(sock, from, {
              imageBuffer: card,
              // Body kosong: semua teks dah dalam kad gambar, jangan ulang.
              text: ' ', 
              buttons: cardButtons,
            }, msg);
          } catch {
            await sock.sendMessage(from, { image: card, caption: '' }, { quoted: msg });
          }
          if (docFile) {
            await sock.sendMessage(from, {
              document: fs.readFileSync(docFile),
              fileName: ans.file.filename || path.basename(docFile),
              mimetype: ans.file.mimetype || 'application/octet-stream',
              caption: (ans.file.caption || '').slice(0, 1024),
            }, { quoted: msg });
          }
          return true;
        } catch (e) { console.error('reply-card gagal, fallback bundle biasa:', e.message); }
      }
      // Fallback: caption gambar bawa teks penuh (had caption WA 1024 aksara).
      const fitsCaption = text.length <= 1024;
      if (imgFile || ans.image?.url) {
        const caption = fitsCaption ? text : (ans.image.caption || '');
        if (!fitsCaption && text) await sock.sendMessage(from, { text }, { quoted: msg });
        if (imgFile) await sock.sendMessage(from, { image: fs.readFileSync(imgFile), caption }, { quoted: msg });
        else await sock.sendMessage(from, { image: { url: ans.image.url }, caption }, { quoted: msg });
      } else if (text) {
        await sock.sendMessage(from, { text }, { quoted: msg });
      }
      if (docFile) {
        await sock.sendMessage(from, {
          document: fs.readFileSync(docFile),
          fileName: ans.file.filename || path.basename(docFile),
          mimetype: ans.file.mimetype || 'application/octet-stream',
          caption: (ans.file.caption || '').slice(0, 1024),
        }, { quoted: msg });
      }
      return true;
    }
    if (ans.type === 'image') {
      const caption = (ans.caption || ans.text || '').slice(0, 1024);
      if (ans.url && /^https?:\/\//i.test(ans.url)) {
        await sock.sendMessage(from, { image: { url: ans.url }, caption }, { quoted: msg });
        return true;
      }
      const file = museBridge.resolveAnswerFile(ans);
      if (file) {
        await sock.sendMessage(from, { image: fs.readFileSync(file), caption }, { quoted: msg });
        return true;
      }
      await fallback();
      return true;
    }
    if (ans.type === 'file') {
      const file = museBridge.resolveAnswerFile(ans);
      if (file) {
        await sock.sendMessage(from, {
          document: fs.readFileSync(file),
          fileName: ans.filename || path.basename(file),
          mimetype: ans.mimetype || 'application/octet-stream',
          caption: (ans.caption || ans.text || '').slice(0, 1024),
        }, { quoted: msg });
        return true;
      }
      await fallback();
      return true;
    }
    if (ans.type === 'video') {
      // Video mp4 — MAIN TERUS dalam WA (tap play dalam chat, tak buka browser)
      const caption = (ans.caption || ans.text || '').slice(0, 1024);
      if (ans.url && /^https?:\/\//i.test(ans.url)) {
        await sock.sendMessage(from, { video: { url: ans.url }, caption }, { quoted: msg });
        return true;
      }
      const file = museBridge.resolveAnswerFile(ans);
      if (file) {
        await sock.sendMessage(from, { video: fs.readFileSync(file), caption, mimetype: 'video/mp4' }, { quoted: msg });
        return true;
      }
      await fallback();
      return true;
    }
    if (ans.type === 'audio') {
      // Audio mp3 — MAIN TERUS dalam WA
      const caption = (ans.caption || ans.text || '').slice(0, 1024);
      if (ans.url && /^https?:\/\//i.test(ans.url)) {
        const mt = /\.m4a(\?|$)/i.test(ans.url) ? 'audio/mp4' : (ans.mimetype || 'audio/mpeg');
        await sock.sendMessage(from, { audio: { url: ans.url }, mimetype: mt, ptt: false }, { quoted: msg });
        if (caption) await sock.sendMessage(from, { text: caption }, { quoted: msg });
        return true;
      }
      const file = museBridge.resolveAnswerFile(ans);
      if (file) {
        await sock.sendMessage(from, { audio: fs.readFileSync(file), mimetype: ans.mimetype || 'audio/mpeg', ptt: false }, { quoted: msg });
        if (caption) await sock.sendMessage(from, { text: caption }, { quoted: msg });
        return true;
      }
      await fallback();
      return true;
    }
    if (ans.type === 'link') {
      // Preview MUNCUL DISINI: hantar sebagai gambar thumbnail + caption,
      // bukan link text saja — WA tak selalu generate preview card sendiri.
      // YouTube: thumbnail https://i.ytimg.com/vi/<id>/hqdefault.jpg
      // Lain: cuba OG image via link-preview-js, fallback ke text link.
      const caption = [text, ans.url].filter(Boolean).join('\n').slice(0, 1024);
      try {
        let thumb = null;
        const yt = String(ans.url || '').match(/(?:youtube\.com\/watch\?[^ ]*v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
        if (yt) thumb = `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`;
        if (!thumb) {
          try {
            const { getLinkPreview } = await import('link-preview-js');
            const info = await getLinkPreview(ans.url, { timeout: 8000 });
            if (info?.images?.length) thumb = info.images[0];
          } catch {}
        }
        if (thumb) {
          await sock.sendMessage(from, { image: { url: thumb }, caption }, { quoted: msg });
          return true;
        }
      } catch {}
      const parts = [];
      if (text) parts.push(text);
      if (ans.url) parts.push(ans.url);
      await sock.sendMessage(from, { text: parts.join('\n') }, { quoted: msg });
      return true;
    }
    // text (default) — pulangkan mesej yang dihantar supaya caller boleh
    // track ID dia (reply-to-AI: user reply mesej ni = follow-up .ai).
    const sent = await sock.sendMessage(from, { text: text || 'ok.' }, { quoted: msg });
    return sent;
  } catch (e) {
    try { await fallback(); } catch {}
    return true;
  }
}

// .help — ringkas: command teras + menu kategori. Bukan dump full semua
// (Munn 2026-12-11: split ikut katalog, biar tersusun).
function buildHelpText() {
  const CM = require('./catalog-menu');
  return CM.schema(CM.helpObj(config.prefix));
}

// Katalog FITUR grup AI — dari templates.js (tpl.katalog). BUKAN jualan:
// grup ni AI-auto saja, topup/jualan adalah track berasingan (bot store lain).
// Command Digiflazz (.games/.harga/.topup/.status/.saldo/.confirm/.bayar)
// masih wujud dalam kod untuk track store berasingan, tapi TIDAK disenaraikan
// dalam .help grup ni.

// .play / .yt body — dipisah jadi fungsi supaya queue boleh panggil dia
// (processQueue panggil doPlaySong untuk lagu seterusnya dalam queue).
async function doPlaySong(sock, from, msg, q, reply) {
  await reply(`cari "${q}" dulu, sekejap...\nNota: download audio YouTube boleh langgar ToS YouTube — guna atas risiko sendiri.`);
  let res = null;
  try {
    res = await playSong(q);
    await sock.sendMessage(from, { audio: fs.readFileSync(res.file), mimetype: 'audio/mpeg', ptt: false }, { quoted: msg });
    // Tunggu upload betul-betul siap sebelum padam fail temp —
    // WhatsApp linked device kadang fail "no longer available"
    // kalau fail dipadam terlalu cepat.
    await new Promise((r) => setTimeout(r, 5000));
    await reply(`${res.title}${res.uploader ? ` - ${res.uploader}` : ''}\n${res.url}`);
    // Sekalikan semua: video full + details sumber, sama macam .ai lagu.
    let vid = null;
    try {
      vid = await playVideo(q);
      const mins = vid.duration ? `${Math.floor(vid.duration / 60)}:${String(Math.floor(vid.duration % 60)).padStart(2, '0')}` : '-';
      const details = [`📺 ${vid.title}`, `Channel: ${vid.uploader || '-'}`, `Durasi: ${mins} • Saiz: ${(vid.size / 1048576).toFixed(1)}MB`, `Sumber: YouTube`, `${vid.url}`].join('\n');
      await sock.sendMessage(from, { video: fs.readFileSync(vid.file), caption: details, mimetype: 'video/mp4' }, { quoted: msg });
      await new Promise((r) => setTimeout(r, 5000));
    } catch (e2) {
      await reply(`Video penuh tak dapat dihantar (${e2.message}).\nVideo penuh: ${res.url}`);
    } finally { if (vid) vid.cleanup(); }
  } catch (e) {
    if (e.tooBig) { await reply(`Lagu ni terlalu besar (${e.sizeMB}MB > 50MB), tak boleh hantar sebagai audio.\nLink: ${e.url || ''}`); return; }
    if (e.tooLong) { await reply(`Lagu ni terlalu panjang (~${e.minutes} minit, had 10 minit).\n${e.title}\nLink: ${e.url}`); return; }
    // Download/carian YouTube gagal — fallback preview 30 saat (legal).
    try {
      const pv = await previewSong(q);
      await sock.sendMessage(from, { audio: { url: pv.previewUrl }, mimetype: 'audio/mp4', ptt: false }, { quoted: msg });
      const cap = [`${pv.title}${pv.artist ? ` - ${pv.artist}` : ''}`, 'download penuh gagal, ni preview 30 saat — main terus dalam WA'];
      if (pv.trackViewUrl) cap.push(`Lagu penuh: ${pv.trackViewUrl}`);
      await reply(cap.join('\n'));
    } catch (e2) {
      await reply(`play gagal: ${e.message}\nCuba .ai preview ${q} untuk link YouTube.`);
    }
  } finally {
    if (res) res.cleanup();
  }
}

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('auth');
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: ['WA Scraper Bot', 'Chrome', '1.0.0'],
    // Link preview terus dalam WA: Baileys generate preview card (tajuk + gambar)
    // dari URL — perlukan link-preview-js (dah install).
    generateHighQualityLinkPreview: true,
  });

  // Track mesej terakhir bot per grup (untuk .unsend). Bungkus sendMessage
  // sekali saja di sini — semua hantaran bot lalu sini. Mesej delete sendiri
  // tak direkod, supaya .unsend kedua tak cuba padam mesej delete tu.
  const lastBotMsg = new Map();
  const _sendMessage = sock.sendMessage.bind(sock);
  sock.sendMessage = async (...a) => {
    const sent = await _sendMessage(...a);
    try {
      if (sent?.key?.remoteJid && !a[1]?.delete) lastBotMsg.set(sent.key.remoteJid, sent.key);
    } catch {}
    return sent;
  };

  sock.ev.on('creds.update', saveCreds);

  // Pairing code (untuk hosting / Coolify — QR dalam log susah nak scan).
  // Set WA_PAIRING_CODE_PHONE=60123456789 (nombor bot, tanpa +), bot akan
  // print 8-digit code. Masukkan kat WhatsApp > Linked Devices > Link with phone number.
  if (!state.creds.registered && process.env.WA_PAIRING_CODE_PHONE) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(process.env.WA_PAIRING_CODE_PHONE.replace(/\D/g, ''));
        console.log('\nPairing code (8 digit):', code, '\n');
      } catch (e) { console.log('Pairing code gagal:', e.message); }
    }, 3000);
  }

  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log('\n📱 Scan QR ini dengan WhatsApp > Linked Devices:\n');
      qrcode.generate(qr, { small: true });
      try { require('fs').writeFileSync('data/qr.txt', qr); console.log('QR_SAVED_TO data/qr.txt'); } catch {}
    }
    if (connection === 'open') {
      console.log('✅ Bot dah connect ke WhatsApp!');
      // Free API versi kita (gaya Fonnte, tapi FREE — kongsi socket ni, jangan
      // buka connection Baileys baru). Guard supaya reconnect tak double-start.
      try {
        require('./send').initSend(sock);
        if (!global.__freeApiStarted) {
          global.__freeApiStarted = true;
          require('./api-server').start();
        }
        // Webhook gaya forward (bot.js, port 3003) — start sekali saja.
        if (!global.__webhookStarted) {
          global.__webhookStarted = true;
          require('./bot').start();
        }
      } catch (e) { console.error('free-api gagal start:', e.message); }
      // Reminder yang tersimpan: jadualkan semula lepas restart
      try { X.scheduleAllReminders(sock); } catch {}
      // Monitor site yang tersimpan (.monitor): check tiap 30 minit
      try { X.scheduleAllMonitors(sock); } catch {}
    }
    if (connection === 'close') {
      const shouldReconnect =
        lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      console.log('❌ Connection tutup. Reconnect?', shouldReconnect);
      if (shouldReconnect) start();
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return;

    const from = msg.key.remoteJid;
    const sender = msg.key.participant || from;
    // Owner check: normalisasi JID — Baileys kadang bagi 6014...:12@s.whatsapp.net
    // atau @lid (2255...@lid, nombor phone disembunyi). Banding digit saja.
    const normDigits = (j) => String(j || '').split(':')[0].split('@')[0].replace(/\D/g, '');
    const ownerDigits = normDigits(config.ownerNumber);
    const ownerLids = String(process.env.OWNER_LID || '').split(',').map((s) => normDigits(s)).filter(Boolean);
    let senderAlt = msg.key.participantAlt || '';
    let isOwner = !!ownerDigits && (normDigits(sender) === ownerDigits || normDigits(senderAlt) === ownerDigits || normDigits(from) === ownerDigits)
      || ownerLids.includes(normDigits(sender)) || ownerLids.includes(normDigits(senderAlt));
    const isGroup = from.endsWith('@g.us');
    // NO DM: bot hanya layan grup. DM di-ignore senyap, tak reply.
    // DM khas: Darren saja (LID dari vCard Munn, 2026-12-09) — forward ke Muse
    // bridge supaya 1-1 interaktif; DM orang lain masih ignore senyap.
    const DARREN_LID = '140763962855664@lid';
    if (!isGroup && from === DARREN_LID) {
      try {
        if (!MUSE_BRIDGE) { await sock.sendMessage(from, { text: 'merlyn tak aktif buat masa ni.' }, { quoted: msg }); return; }
        const innerDm = msg.message.viewOnceMessageV2?.message || msg.message.viewOnceMessage?.message || msg.message;
        const dmText = innerDm.conversation || innerDm.extendedTextMessage?.text || innerDm.imageMessage?.caption || innerDm.videoMessage?.caption || '';
        if (!String(dmText).trim()) return;
        const qid = await museBridge.enqueue(String(dmText).trim(), from, from);
        const ans = await museBridge.waitForAnswer(qid, 120000);
        if (ans) { await deliverBridgeAnswer(sock, from, msg, ans); return; }
        await sock.sendMessage(from, { text: 'merlyn lambat sikit, cuba lagi sekejap.' }, { quoted: msg });
      } catch (e) { console.error('DM Darren error:', e.message); }
      return;
    }
    // DM khas: Qiu (6281944432565, vCard Munn 2026-12-10) — bot tak boleh DM dia
    // direct sebelum dia mesej dulu (send direct kena bad-request). Log SEMUA DM
    // ke data/dm-inbox.json supaya watcher boleh kesan Qiu walaupun dia mesej
    // guna LID (bukan nombor phone) — flag maybeQiu kalau nombor/text match.
    const QIU_DIGITS = '6281944432565';
    if (!isGroup) {
      try {
        const innerQ = msg.message.viewOnceMessageV2?.message || msg.message.viewOnceMessage?.message || msg.message;
        const qText = innerQ.conversation || innerQ.extendedTextMessage?.text || innerQ.imageMessage?.caption || innerQ.videoMessage?.caption || '';
        const qTextStr = String(qText).trim();
        if (qTextStr) {
          const inboxPath = path.join(__dirname, 'data', 'dm-inbox.json');
          let inbox = [];
          try { inbox = JSON.parse(fs.readFileSync(inboxPath, 'utf8')); if (!Array.isArray(inbox)) inbox = []; } catch {}
          inbox.push({ from, sender, text: qTextStr.slice(0, 500), ts: Date.now(), handled: false, maybeQiu: normDigits(from) === QIU_DIGITS || normDigits(sender) === QIU_DIGITS || /qiu/i.test(qTextStr) });
          fs.writeFileSync(inboxPath, JSON.stringify(inbox.slice(-50), null, 2));
        }
      } catch (e) { console.error('DM log error:', e.message); }
    }
    if (!isGroup) return;
    // LID resolve: sender @lid -> cari nombor phone sebenar dalam groupMetadata
    // participants ada {id: '6014...@s.whatsapp.net', lid: '2255...@lid'}
    if (String(sender).endsWith('@lid') && !isOwner) {
      try {
        const meta = await sock.groupMetadata(from);
        const p = (meta.participants || []).find((x) => x.lid === sender || x.id === sender);
        if (p?.id) { senderAlt = p.id; isOwner = normDigits(p.id) === ownerDigits || ownerLids.includes(normDigits(p.id)); }
      } catch {}
    }
    // Owner khusus grup (settings.groupOwners[gid] = [digit...]): isOwner
    // hanya dalam grup tu saja, bukan global. Cth: Chaca di chawberry.
    if (!isOwner && isGroup) {
      try {
        const settings = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'settings.json'), 'utf8'));
        const list = (settings.groupOwners && settings.groupOwners[from]) || [];
        if (list.includes(normDigits(sender)) || list.includes(normDigits(senderAlt))) isOwner = true;
      } catch {}
    }
    const inner = msg.message.viewOnceMessageV2?.message || msg.message.viewOnceMessage?.message || msg.message;
    const imageMsg = inner.imageMessage;
    const videoMsg = inner.videoMessage;
    let text =
      inner.conversation ||
      inner.extendedTextMessage?.text ||
      imageMsg?.caption ||
      inner.videoMessage?.caption ||
      '';
    // Tag @bot = panggil Muse macam normal user: tukar jadi .ai <soalan>
    const ctxInfo = inner.extendedTextMessage?.contextInfo || inner.imageMessage?.contextInfo || {};
    const mentionedJid = ctxInfo.mentionedJid || [];
    const botId = (sock.user?.id || '').split(':')[0];
    const isMentioned = botId && mentionedJid.some((j) => String(j).split(':')[0] === botId || String(j).startsWith(botId));
    if (isMentioned && !text.startsWith(config.prefix)) {
      const q = text.replace(/@\d+/g, '').trim();
      if (q) text = `${config.prefix}ai ${q}`;
    }
    // Reply-to-AI: user reply-quote jawapan AI bot -> follow-up .ai, dengan
    // jawapan sebelum ni sebagai konteks. Hanya kalau quoted mesej tu mesej
    // jawapan AI (tracked dalam data/ai-replies.json) — reply ke mesej bot
    // lain (.menu, .play, audio) TAK trigger. Kalau user taip command
    // (.play dll) masa reply, command tu jalan macam biasa.
    let followUpCtx = null;
    {
      const prev = LM.isReplyToAi(ctxInfo, sock.user?.id || '');
      if (prev) {
        followUpCtx = `Soalan sebelum ini: ${prev.q}\nJawapan AI sebelum ini: ${prev.a}`;
        if (!text.startsWith(config.prefix) && text.trim()) text = `${config.prefix}ai ${text.trim()}`;
      }
    }
    // Reply-to-CONTINUE (feature): reply mesej hasil fitur -> sambung fitur tu.
    // Hanya kalau quoted mesej tu mesej fitur yang di-track (bukan jawapan AI)
    // dan user taip teks biasa (bukan command).
    let featureCtx = null;
    if (!followUpCtx) {
      const feat = LM.isReplyToFeature(ctxInfo, sock.user?.id || '');
      if (feat && !text.startsWith(config.prefix) && text.trim()) featureCtx = feat;
    }
    // Foto tanpa caption: simpan senyap untuk .ai baca foto tadi (grup authorized saja)
    if (imageMsg && !text.startsWith(config.prefix) && groups.isAuthorized(from)) {
      try {
        const buf = await downloadMediaMessage(msg, 'buffer', {}, { logger: pino({ level: 'silent' }) });
        if (buf && buf.length < 5 * 1024 * 1024) lastImage.set(from, { buffer: buf, mime: imageMsg.mimetype || 'image/jpeg', at: Date.now() });
      } catch {}
      return;
    }
    // Katalog butang: tap kategori dalam list message -> balas senarai command kategori tu
    const listResp = inner.listResponseMessage?.singleSelectReply?.selectedRowId;
    if (listResp && String(listResp).startsWith('cat:')) {
      const CM = require('./catalog-menu');
      const B = require('./buttons');
      const cat = CM.resolveCategory(String(listResp).slice(4));
      if (cat) {
        const fo = CM.fiturObj([cat]);
        CM.setSession(sender, fo.view);
        try {
          const img = await require('./schema-image').renderSchemaImage(fo.obj, fo.key);
          await B.sendImageButtons(sock, from, { imageBuffer: img, text: fo.body, buttons: fo.buttons }, msg);
        } catch {
          try { await B.sendQuickReply(sock, from, { text: CM.schema(fo.obj), buttons: fo.buttons }, msg); }
          catch { await sock.sendMessage(from, { text: X.catalogText(String(listResp).slice(4)) }, { quoted: msg }); }
        }
      }
      return;
    }
    if (listResp && String(listResp).startsWith('cmd:')) {
      const CM = require('./catalog-menu');
      const B = require('./buttons');
      const name = String(listResp).slice(4);
      const obj = CM.panduanObj(name);
      if (obj) {
        try {
          const img = await require('./schema-image').renderSchemaImage(obj, `panduan-${name}`);
          await B.sendImageButtons(sock, from, { imageBuffer: img, text: obj.usage, buttons: CM.panduanButtons(name) }, msg);
        } catch {
          try { await B.sendQuickReply(sock, from, { text: CM.schema(obj), buttons: CM.panduanButtons(name) }, msg); }
          catch { await sock.sendMessage(from, { text: CM.schema(obj) }, { quoted: msg }); }
        }
      }
      return;
    }
    // Butang quick-reply (Start chatting / Semua Fitur / Play Lagu bawah menu)
    const btnId = require('./buttons').buttonResponseId(inner);
    if (btnId) {
      const CM = require('./catalog-menu');
      const B = require('./buttons');
      const sendMenu = async (text) => {
        try { await B.sendQuickReply(sock, from, { text, buttons: B.MENU_BUTTONS }, msg); }
        catch { await sock.sendMessage(from, { text }, { quoted: msg }); }
      };
      const sendSchemaImage = async (fo, fallbackText) => {
        CM.setSession(sender, fo.view);
        try {
          const img = await require('./schema-image').renderSchemaImage(fo.obj, fo.key);
          await B.sendImageButtons(sock, from, { imageBuffer: img, text: fo.body, buttons: fo.buttons }, msg);
        } catch {
          try { await B.sendQuickReply(sock, from, { text: fallbackText, buttons: fo.buttons }, msg); }
          catch { await sock.sendMessage(from, { text: fallbackText }, { quoted: msg }); }
        }
      };
      if (btnId === 'start-chat') {
        await sock.sendMessage(from, { text: CM.schema({ ai_chat: 'ready', input: '.ai <soalan>', example: '.ai buatkan pantun kopi', media: 'foto/video + caption .ai baca ni' }) }, { quoted: msg });
        return;
      }
      if (btnId === 'play-lagu') {
        await sock.sendMessage(from, { text: CM.schema({ music: 'ready', input: '.play <nama lagu>', example: '.play oliviarodrigo the cure' }) }, { quoted: msg });
        return;
      }
      if (btnId === 'fitur-semua') { await sendSchemaImage(CM.fiturObj(['semua']), CM.allText(1)); return; }
      if (btnId === 'fitur-menu') { await sendSchemaImage(CM.fiturObj([]), CM.menuText()); return; }
      if (btnId === 'next') {
        // Page seterusnya ikut sesi orang yang tap (per orang, tak kacau lain).
        const view = CM.getSession(sender);
        if (view && view.kind === 'category') {
          await sendSchemaImage(CM.fiturObj([view.cat, String(view.page + 1)]), CM.categoryText(view.cat, view.page + 1));
        } else if (view && view.kind === 'all') {
          await sendSchemaImage(CM.fiturObj(['semua', String(view.page + 1)]), CM.allText(view.page + 1));
        } else {
          await sendSchemaImage(CM.fiturObj([]), CM.menuText());
        }
        return;
      }
      if (btnId.startsWith('src:')) {
        const s = require('./reply-card').getCardSession(sender);
        const item = s && s.sources && s.sources[Number(btnId.slice(4))];
        if (!item) {
          await sock.sendMessage(from, { text: 'Sesi kad dah tamat (10 minit). Minta semula dengan .ai.' }, { quoted: msg });
        } else {
          await sock.sendMessage(from, { text: `🔗 ${item.title}\n${item.url}` }, { quoted: msg });
        }
        return;
      }
      if (btnId === 'card-sources') {
        const s = require('./reply-card').getCardSession(sender);
        if (!s || !s.sources || !s.sources.length) {
          await sock.sendMessage(from, { text: 'Sesi kad dah tamat (10 minit). Minta semula dengan .ai.' }, { quoted: msg });
        } else {
          const list = s.sources.map((x, i) => `${i + 1}. ${x.title}\n${x.url}`).join('\n\n');
          await sock.sendMessage(from, { text: `🔗 Sources\n\n${list}` }, { quoted: msg });
        }
        return;
      }
      if (btnId === 'card-img' || btnId === 'card-text') {
        const s = require('./reply-card').getCardSession(sender);
        if (!s) {
          await sock.sendMessage(from, { text: 'Sesi kad dah tamat (10 minit). Minta semula dengan .ai.' }, { quoted: msg });
        } else if (btnId === 'card-img' && s.imagePath) {
          await sock.sendMessage(from, { image: fs.readFileSync(s.imagePath), caption: '' }, { quoted: msg });
        } else {
          await sock.sendMessage(from, { text: s.fullText }, { quoted: msg });
        }
        return;
      }
      if (btnId.startsWith('cat:')) {
        const cat = CM.resolveCategory(btnId.slice(4));
        if (cat) await sendSchemaImage(CM.fiturObj([cat]), X.catalogText(btnId.slice(4)));
        else await sendSchemaImage(CM.fiturObj([]), CM.menuText());
        return;
      }
    }
    // AFK: sender balik -> clear; orang tag user AFK -> beritahu
    {
      const afk = X.getAfk();
      if (afk[sender]) {
        X.clearAfk(sender);
        try { await sock.sendMessage(from, { text: 'Welcome back! Kau dah tak AFK.' }, { quoted: msg }); } catch {}
      }
      const mentionedAfk = (mentionedJid || []).filter((j) => afk[j]);
      if (mentionedAfk.length && !text.startsWith(config.prefix)) {
        const a = afk[mentionedAfk[0]];
        try { await sock.sendMessage(from, { text: `dia AFK: ${a.reason || 'AFK'}` }, { quoted: msg }); } catch {}
      }
    }
    // Reply-to-CONTINUE: jalankan sambungan fitur (beasiswa / loker / quiz / docx)
    if (featureCtx) {
      if (!groups.isAuthorized(from)) return;
      const replyFn = (t) => sock.sendMessage(from, { text: t }, { quoted: msg });
      try {
        const handled = await X.continueFeature(sock, from, msg, featureCtx, text, { reply: replyFn, sender, senderName: sender, isOwner, imageBuffer: null, imageMime: null, groupName: '' });
        if (handled) return;
      } catch (e) { await replyFn(`gagal: ${e.message}`); return; }
    }
    // Taip nombor/nama SAJA pun sambung sesi (tak perlu reply-quote mesej bot):
    // user taip "19" lepas .beasiswa -> detail #19. Guna sesi aktif user dalam
    // grup ni (2 jam). Guard: hanya bila teks tu betul-betul input sesi
    // (nombor dalam range / nama beasiswa / next) — chat biasa tak diganggu.
    if (!text.startsWith(config.prefix) && text.trim() && groups.isAuthorized(from)) {
      try {
        const mine = SESS.userSessions(from, sender).filter((s) => s.kind === 'beasiswa' || s.kind === 'loker');
        const s = mine[mine.length - 1];
        if (s) {
          const t = text.trim();
          let isInput = false;
          if (s.kind === 'beasiswa') {
            const n = parseInt(t, 10);
            const listIds = (s.data && s.data.list) || [];
            if (!isNaN(n) && n >= 1 && n <= listIds.length) isInput = true;
            else if (X.findBeasiswa(X.loadBeasiswa().items || [], t)) isInput = true;
          } else if (s.kind === 'loker') {
            const n = parseInt(t, 10);
            const res = (s.data && s.data.results) || [];
            if (!isNaN(n) && n >= 1 && n <= res.length) isInput = true;
            else if (/^(next|lanjut|lagi|more)$/i.test(t)) isInput = true;
          }
          if (isInput) {
            const replyFn = (t2) => sock.sendMessage(from, { text: t2 }, { quoted: msg });
            const feat = s.kind === 'beasiswa'
              ? { kind: 'beasiswa', data: { list: (s.data && s.data.list) || [], session: s.code } }
              : { kind: 'loker', data: { code: s.code } };
            const handled = await X.continueFeature(sock, from, msg, feat, text, { reply: replyFn, sender, senderName: sender, isOwner, imageBuffer: null, imageMime: null, groupName: '' });
            if (handled) return;
          }
        }
      } catch {}
    }
    // Sesi katalog per orang: lepas tengok menu/kategori, taip nombor module
    // / nama module / "next" saja pun sambung — ikut sesi orang tu sendiri.
    if (!text.startsWith(config.prefix) && text.trim() && groups.isAuthorized(from)) {
      try {
        const CM = require('./catalog-menu');
        const view = CM.getSession(sender);
        if (view) {
          const t = text.trim().toLowerCase();
          let fo = null;
          if (/^(next|lagi|more|seterusnya)$/.test(t)) {
            if (view.kind === 'category') fo = CM.fiturObj([view.cat, String(view.page + 1)]);
            else if (view.kind === 'all') fo = CM.fiturObj(['semua', String(view.page + 1)]);
          } else if (/^\d{1,2}$/.test(t) && CM.resolveCategory(t)) {
            fo = CM.fiturObj([t]);
          } else if (/^[a-z]+$/.test(t) && CM.resolveCategory(t)) {
            fo = CM.fiturObj([t]);
          }
          if (fo) {
            CM.setSession(sender, fo.view);
            const B = require('./buttons');
            try {
              const img = await require('./schema-image').renderSchemaImage(fo.obj, fo.key);
              await B.sendImageButtons(sock, from, { imageBuffer: img, text: fo.body, buttons: fo.buttons }, msg);
            } catch {
              try { await B.sendQuickReply(sock, from, { text: CM.schema(fo.obj), buttons: fo.buttons }, msg); }
              catch { await sock.sendMessage(from, { text: CM.schema(fo.obj) }, { quoted: msg }); }
            }
            return;
          }
        }
      } catch {}
    }
    if (!text.startsWith(config.prefix)) return;

    const [cmdRaw, ...args] = text.slice(config.prefix.length).trim().split(/\s+/);
    const cmd = (cmdRaw || '').toLowerCase();
    const reply = (t) => sock.sendMessage(from, { text: t }, { quoted: msg });
    X.bumpStats(cmd);

    try {
      // ---- Group auth: .auth dulu, baru command lain jalan ----
      if (cmd === 'auth') {
        if (!config.ownerNumber) { await reply('OWNER_NUMBER belum isi dalam .env. Isi dulu, baru boleh .auth'); return; }
        if (!isOwner) { await reply('Owner saja boleh .auth'); return; }
        let name = '';
        try { const meta = await sock.groupMetadata(from); name = meta.subject || ''; } catch {}
        const g = groups.authorize(from, name, sender);
        await reply(`grup authorized\nnama: ${g.name || '(tak dapat baca nama)'}\nbot dah boleh guna dalam grup ni.`);
        return;
      }
      if (cmd === 'unauth') {
        if (!isOwner) { await reply('Owner saja.'); return; }
        groups.unauthorize(from);
        await reply('grup ni dah di-unauthorize. Bot takkan layan lagi sampai .auth semula.');
        return;
      }
      if (cmd === 'groups') {
        if (!isOwner) { await reply('Owner saja.'); return; }
        const list = groups.load().filter((g) => g.authorized);
        await reply(list.length ? `grup authorized:\n${list.map((g) => `- ${g.name || g.jid}`).join('\n')}` : 'Belum ada grup authorized. Pergi grup tu dan .auth');
        return;
      }
      if (cmd === 'id') {
        const digits = (j) => String(j || '').split(':')[0].split('@')[0].replace(/\D/g, '');
        await reply(`id kau:\n- sender: ${sender}\n- senderAlt: ${senderAlt || '-'}\n- nombor: ${digits(sender) || digits(senderAlt) || '-'}\n- grup: ${from}\n- bot: ${sock.user?.id || '-'}\n- owner set: ${config.ownerNumber || '(kosong)'}\n- isOwner: ${isOwner ? 'YA' : 'TIDAK'}\n\ncopy paste mesej ni kat owner / kat Muse.`);
        return;
      }
      // Grup belum authorize: tolak semua command lain
      if (!groups.isAuthorized(from)) {
        await reply('Grup ni belum authorized. Owner kena taip .auth dulu dalam grup ni.');
        return;
      }
      // Auto-detect nama: update bila .ping (elak call metadata setiap mesej)
      // ---- .dl : yt-dlp universal downloader (repo "illegal-like") ----
      if (cmd === 'dl' || cmd === 'download') {
        const url = (args[0] || '').trim();
        if (!url) { await reply('Guna: .dl <url> — TikTok/IG/X/FB/YouTube/Reddit dll, maks 50MB'); return; }
        await reactTo(sock, msg, '⬇️');
        try {
          const r = await require('./illegal-like').downloadMedia(url);
          const isAudio = ['mp3', 'm4a', 'ogg', 'opus', 'wav'].includes(r.ext);
          const isImage = ['jpg', 'jpeg', 'png', 'webp'].includes(r.ext);
          const payload = isAudio
            ? { audio: fs.readFileSync(r.filePath), mimetype: 'audio/mpeg' }
            : isImage
              ? { image: fs.readFileSync(r.filePath), caption: `${r.title} (${r.sizeMB}MB)` }
              : { video: fs.readFileSync(r.filePath), caption: `${r.title} (${r.sizeMB}MB)`, mimetype: 'video/mp4' };
          await sock.sendMessage(from, payload, { quoted: msg });
          fs.unlinkSync(r.filePath);
          await reactTo(sock, msg, '✨');
        } catch (e) {
          await reply(`Gagal download: ${e.message}`);
        }
        return;
      }

      // ---- .stalk : cek nickname game dari ID (MLBB/MCGG/PUBG/dll) ----
      if (cmd === 'stalk' || cmd === 'cekid') {
        const [game, id, zone] = args;
        if (!game || !id) {
          await reply('Pakai: .stalk <game> <id> [zone]\nContoh: .stalk mlbb 1114917746 13486\nGame: mlbb, mcgg, pubg, ff, codm, valo, gi, hsr, aov, pb, sm, sus, zzz, hi');
          return;
        }
        await reactTo(sock, msg, '🕵️');
        try {
          const r = await require('./stalk').stalk(game, id, zone);
          const schema = { game: r.game, nickname: r.name, id: r.id };
          if (r.zone) schema.zone = r.zone;
          if (r.country) schema.negara = r.country;
          await reply('🕵️ Hasil stalk:\n```\n' + JSON.stringify(schema, null, 2) + '\n```');
          await reactTo(sock, msg, '✨');
        } catch (e) {
          await reply(`Gagal stalk: ${e.message}`);
        }
        return;
      }

      // ---- .sherlock : semak username di 30 platform (profil public) ----
      if (cmd === 'sherlock' || cmd === 'username') {
        const u = (args[0] || '').trim();
        if (!u) { await reply('Guna: .sherlock <username>'); return; }
        await reactTo(sock, msg, '🕵️');
        try {
          const r = await require('./illegal-like').sherlock(u);
          const lines = r.found.map((f) => `• ${f.name}: ${f.url}`);
          await reply(
            `🕵️ Sherlock: @${r.username}\nJumpa ${r.found.length}/${r.total} platform:\n` +
            (lines.join('\n') || '— tak jumpa di mana-mana') +
            '\n\nNota: profil public saja, nama sama tak semestinya orang sama.'
          );
          await reactTo(sock, msg, '✨');
        } catch (e) {
          await reply(`Gagal: ${e.message}`);
        }
        return;
      }

      if (cmd === 'ping') {
        try { const meta = await sock.groupMetadata(from); groups.touchName(from, meta.subject || ''); } catch {}
        await reply('pong - bot hidup');
        return;
      }

      // ---- .unsend : padam mesej bot (delete for everyone) ----
      // Reply mesej bot + .unsend = padam mesej tu. Taip .unsend saja =
      // padam mesej terakhir bot dalam grup ni. Owner saja. Bot hanya
      // boleh padam mesej dia sendiri (limit WhatsApp).
      if (cmd === 'unsend') {
        if (!isOwner) { await reply('Owner saja boleh .unsend'); return; }
        let target = null;
        const qId = ctxInfo.stanzaId;
        if (qId) {
          const qPart = String(ctxInfo.participant || '');
          const botDigits = normDigits(sock.user?.id || '');
          if (qPart && normDigits(qPart) !== botDigits) {
            await reply('Itu bukan mesej bot — bot hanya boleh unsend mesej dia sendiri. Reply mesej bot, atau taip .unsend saja untuk mesej bot terakhir.');
            return;
          }
          target = { remoteJid: from, fromMe: true, id: qId, participant: sock.user?.id || '' };
        } else {
          target = lastBotMsg.get(from);
          if (!target) { await reply('Tak ada mesej bot terakhir yang direkod. Reply mesej bot dengan .unsend.'); return; }
        }
        try {
          await sock.sendMessage(from, { delete: target });
          lastBotMsg.delete(from);
        } catch (e) { await reply(`Gagal unsend: ${e.message}`); }
        return;
      }

      // ---- .play / .yt : lagu penuh main terus dalam WA (audio Opus) ----
      // RISIKO ToS: download audio YouTube boleh langgar ToS YouTube.
      // Munn terima risiko ni (2026-12-07). Bot ingatkan user setiap kali.
      // Kalau download gagal, fallback ke preview rasmi 30 saat (iTunes).
      if (cmd === 'play' || cmd === 'yt') {
        const q = args.join(' ').trim();
        if (!q) { await reply(`Guna: ${config.prefix}play <nama lagu>\nContoh: ${config.prefix}play oliviarodrigo the cure`); return; }
        if (playMod.isBusy()) {
          X1.addQueue({ query: q, by: sender, at: new Date().toISOString() });
          await reply(`Bot tengah download lagu lain. "${q}" dah masuk queue (#${X1.getQueue().length}). Taip .queue untuk tengok.`);
          return;
        }
        await doPlaySong(sock, from, msg, q, reply);
        await X.processQueue(sock, from, msg, (s2, f2, m2, query) => doPlaySong(s2, f2, m2, query, (t) => s2.sendMessage(f2, { text: t }, { quoted: m2 })));
        return;
      }

      // ---- .panel / .main : kad panel Merlyn Playground ----
      // InteractiveMessage Baileys gagal ("Invalid media type", 2026-12-07),
      // jadi panel = gambar OG + caption + link. WA tak boleh run canvas
      // DALAM bubble — tap link tu buka canvas dalam browser.
      if (cmd === 'panel' || cmd === 'main') {
        const hub = 'https://muhdmunir961-byte.github.io/merlyn-playground/';
        const caption = '🎮 Merlyn Playground\n176 canvas games + retro arcade + soundboard viral.\n\nTap butang bawah untuk main.';
        const og = path.join(__dirname, '..', 'merlyn-playground-hub', 'og.png');
        try {
          // Panel dengan BUTANG dalam grup — template buttons (hydrated).
          // Ni paling dekat dengan popup Allow/Deny tu dalam WA.
          const img = fs.existsSync(og) ? fs.readFileSync(og) : { url: hub + 'og.png' };
          await sock.sendMessage(from, {
            image: img, caption, footer: 'Merlyn • toko meyrn',
            templateButtons: [
              { index: 1, urlButton: { displayText: '▶ Main Canvas', url: hub } },
              { index: 2, urlButton: { displayText: '🎵 Soundboard', url: 'https://maximilianfeix.github.io/plinkfx/' } },
              { index: 3, quickReplyButton: { displayText: '🎵 Play Lagu', id: '.play oliviarodrigo the cure' } },
            ],
          }, { quoted: msg });
        } catch (e) {
          // Kalau butang tak jalan, fallback kad gambar + link biasa.
          const cap2 = caption + '\n\n▶ Main Canvas:\n' + hub + '\n\n🎵 Soundboard:\nhttps://maximilianfeix.github.io/plinkfx/';
          if (fs.existsSync(og)) await sock.sendMessage(from, { image: fs.readFileSync(og), caption: cap2 }, { quoted: msg });
          else await reply(cap2);
        }
        return;
      }

      // .catalog = katalog butang (batch 8). .katalog/.catalogue kekal katalog store.
      if (cmd === 'catalog') {
        const ok = await X.sendCatalog(sock, from, msg);
        if (!ok) {
          // Fallback: menu kategori saja — jangan terpampang full semua.
          await reply(require('./catalog-menu').menuText());
        }
        return;
      }

      if (cmd === 'katalog' || cmd === 'catalogue') {
        await reply(tpl.katalog());
        return;
      }

      if (cmd === 'help') {
        const B = require('./buttons');
        const CM = require('./catalog-menu');
        CM.setSession(sender, { kind: 'help' });
        try {
          const img = await require('./schema-image').renderSchemaImage(CM.helpObj(config.prefix), 'help');
          await B.sendImageButtons(sock, from, { imageBuffer: img, text: '.fitur <module> • .panduan <command>', buttons: CM.helpButtons(config.prefix) }, msg);
          return;
        } catch { /* gambar gagal — fallback bawah */ }
        try {
          await B.sendQuickReply(sock, from, { text: buildHelpText(), buttons: CM.helpButtons(config.prefix) }, msg);
        } catch {
          await reply(buildHelpText());
        }
        return;
      }

      if (cmd === 'sites') {
        const names = Object.keys(config.sites);
        await reply(
          names.length
            ? `website dikonfigurasi:\n${names.map((n) => `- ${n}`).join('\n')}`
            : 'Belum ada website dikonfigurasi. Tambah dalam config.js > sites.'
        );
        return;
      }

      if (cmd === 'scarp' || cmd === 'scrape') {
        // Format: .scarp <url> <target> [dynamic]
        // <target> = tujuan scrape: harga, tajuk, deskripsi, stok, semua,
        //            atau CSS selector seperti .product-price
        let targetUrl = args[0];
        const dynamic = args.includes('dynamic');
        // target = arg pertama yang bukan url dan bukan 'dynamic'
        const target = args
          .slice(1)
          .find((a) => a.toLowerCase() !== 'dynamic');

        // Helper: hantar gambar + caption detail terus dalam 1 mesej
        // WA caption max ~1024 aksara — potong description kalau panjang.
        const detailCaption = (data) => {
          const lines = [];
          if (data.title) lines.push(data.title);
          if (data.price) lines.push(`harga: ${data.price}`);
          if (data.description) lines.push('', data.description.length > 400 ? data.description.slice(0, 400) + '…' : data.description);
          lines.push('', `link: ${data.url}`);
          if (data.images?.length) lines.push(`gambar: 1/${data.images.length}`);
          return lines.join('\n').slice(0, 1024);
        };
        const replyScrape = async (result, tgt) => {
          const isImg = /^(gambar|image|foto|photo)$/i.test(tgt || '');
          const isAll = !tgt || /^(semua|all)$/i.test(tgt);
          const imgs = result.data?.images || (result.data?.image ? [result.data.image] : []);
          // gambar / semua: hantar foto pertama + caption detail terus
          if ((isImg || isAll) && imgs.length) {
            try {
              await sock.sendMessage(from, { image: { url: imgs[0] }, caption: detailCaption(result.data) }, { quoted: msg });
              // Kalau ada gambar lain, bagi link dia dalam mesej kedua (ringkas)
              if (imgs.length > 1) await reply(`gambar lain:\n${imgs.slice(1).map((u, i) => `${i + 2}. ${u}`).join('\n')}`);
              return;
            } catch {}
          }
          await reply(result.text);
        };
        // Benarkan guna nama site dari config.js, contoh: .scarp myshop harga
        if (targetUrl && config.sites[targetUrl]) {
          const site = config.sites[targetUrl];
          await reply(`scraping ${targetUrl}${target ? ` - target: ${target}` : ''}...`);
          const result = await scrapeTarget(site.url, target, site.selectors || {}, { dynamic });
          await replyScrape(result, target);
          return;
        }

        if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
          await reply(
            `Guna: ${config.prefix}scarp <url> <target>\nContoh:\n${config.prefix}scarp https://example.com/produk/123\n${config.prefix}scarp https://example.com/produk/123 harga\n${config.prefix}scarp https://example.com/produk/123 .product-price`
          );
          return;
        }

        await reply(
          `scraping ${targetUrl}${target ? ` - target: ${target}` : ''}...`
        );
        const result = await scrapeTarget(targetUrl, target, {}, { dynamic });
        await replyScrape(result, target);
        return;
      }

      if (cmd === 'cari') {
        const q = args.join(' ').trim();
        if (!q) {
          await reply(`Guna: ${config.prefix}cari <soalan>`);
          return;
        }
        const out = await searchGoogle(q);
        if (out.error && !process.env.SERPAPI_API_KEY) {
          // Free fallback (batch 3): DuckDuckGo Instant Answer, no key
          await reply(await X2.searchDDG(q));
          return;
        }
        await reply(out.error || formatResults(out));
        return;
      }

      if (cmd === 'berita') {
        const q = args.join(' ').trim() || 'FOMC';
        const out = await searchNews(q);
        if (out.error && !process.env.SERPAPI_API_KEY) {
          await reply(await X2.getNewsFree());
          return;
        }
        await reply(out.error || formatResults(out));
        return;
      }

      if (cmd === 'ai') {
        const question = args.join(' ').trim();
        if (!question) {
          await reply(
            `Guna: ${config.prefix}ai <soalan>\nContoh:\n${config.prefix}ai apa itu scraping?\n${config.prefix}ai berapa harga di https://example.com/produk/123 ?\nFoto: hantar foto dengan caption ${config.prefix}ai baca foto ni\nVideo: hantar video dengan caption ${config.prefix}ai <soalan> — atau reply video dengan ${config.prefix}ai <soalan> (max 50MB / 5 minit, bot baca 4 frame)`
          );
          return;
        }
        // .ai status — provider mana yang configure (nama saja, tak tunjuk key/URL)
        if (question.toLowerCase() === 'status') {
          const cfg = customAi.getConfig();
          const has = (k) => process.env[k] ? 'ada key' : 'takde key';
          const lines = [
            `Muse bridge: ${MUSE_BRIDGE ? 'on' : 'off'}`,
            `Custom AI: ${cfg.model || cfg.url ? (cfg.model || 'setup, model belum pilih') : 'tak setup'}`,
            `Gemini: ${has('GEMINI_API_KEY')}`,
            `Groq: ${has('GROQ_API_KEY')}`,
            `OpenRouter: ${has('OPENROUTER_API_KEY')}`,
          ];
          if (!isOwner) { await reply(`Muse bridge: ${MUSE_BRIDGE ? 'on' : 'off'}\nStatus penuh owner saja.`); return; }
          await reply(`AI status:\n${lines.join('\n')}`);
          return;
        }
        // ---- .ai cara guna <command> — jawab dari katalog, tak perlu bridge ----
        // Wajib AI guide cara guna semua: .ai cara guna play / beasiswa / loker...
        {
          const m = question.match(/cara guna|panduan|macam mana (?:guna|pakai)|how (?:to|do i) use/i);
          if (m) {
            const after = question.slice(m.index + m[0].length).trim().replace(/^\.?/, '');
            const cand = (after.split(/[\s,?!.]+/)[0] || '').toLowerCase();
            const g = CATALOG.findCommand(cand);
            if (g) { await reply(tpl.panduan(g)); return; }
            await reply('Nak panduan command mana?\nContoh: .ai cara guna play\nAtau taip .panduan <command> — contoh: .panduan beasiswa\nTaip .fitur untuk senarai semua command.');
            return;
          }
        }
        // ---- Vision: foto dalam mesej yang sama, foto yang di-reply, atau foto tadi ----
        // Reply-to-photo: ".ai rate jokes ni" reply ke foto orang lain — download
        // gambar quoted tu, layan macam caption foto biasa. Soalan .ai tu sendiri
        // kekal sebagai prompt vision.
        const cached = lastImage.get(from);
        let photo = null;
        try {
          photo = await resolveAiPhoto({ msg, imageMsg, quotedMessage: ctxInfo.quotedMessage, ctxInfo, from, cached, question, downloadMediaMessage });
        } catch (e) {
          if (e && e.code === 'QUOTED_EXPIRED') {
            await reply('Foto yang di-reply tu dah tak boleh download (mesej lama / media dah expired).\nHantar semula foto tu dengan caption .ai <soalan> — atau hantar foto dulu, lepas tu .ai baca foto tadi.');
            return;
          }
          await reply(`baca foto gagal: ${e.message}`);
          return;
        }
        if (photo) {
          try {
            const buf = photo.buffer; const mime = photo.mime || 'image/jpeg';
            if (!buf || buf.length > 5 * 1024 * 1024) { await reply('Foto terlalu besar / gagal download. Cuba foto bawah 5MB.'); return; }
            lastImage.set(from, { buffer: buf, mime, at: Date.now() });
            await reply('baca foto sekejap...');
            const v = await askVision(buf, mime, question);
            const sentV = await reply(v.text);
            try { if (sentV && sentV.key && sentV.key.id) LM.trackAiReply(sentV.key.id, question, v.text); LM.recordAiExchange(from, sender, question, v.text); } catch {}
            return;
          } catch (e) { await reply(`baca foto gagal: ${e.message}`); return; }
        }
        // ---- Vision video: video caption .ai, atau reply video dengan .ai ----
        // Bot tak "tonton" video penuh — download, ambil 4 frame (mula, 1/3,
        // 2/3, hujung), vision baca 4 frame sekali. Caps 50MB / 5 minit.
        // Prioriti foto dulu (atas): mesej WA tak boleh ada foto + video sekali.
        {
          let video = null;
          try {
            video = await resolveAiVideo({ msg, videoMsg, quotedMessage: ctxInfo.quotedMessage, ctxInfo, from, downloadMediaMessage });
          } catch (e) {
            if (e && e.code === 'QUOTED_EXPIRED') {
              await reply('Video yang di-reply tu dah tak boleh download (mesej lama / media dah expired).\nHantar semula video tu dengan caption .ai <soalan> — max 50MB / 5 minit.');
              return;
            }
            if (e && (e.code === 'VIDEO_TOO_BIG' || e.code === 'VIDEO_TOO_LONG')) {
              await reply(`${e.message}\nCuba video bawah 50MB dan bawah 5 minit — atau potong bahagian penting je.`);
              return;
            }
            await reply(`baca video gagal: ${e.message}`);
            return;
          }
          if (video) {
            try {
              const times = video.frames.map((f) => `${f.at}s`).join(', ');
              await reply(`baca video sekejap... (${Math.round(video.duration)}s, 4 frame)`);
              const prompt = `Ini 4 frame dari sebuah video berdurasi ${Math.round(video.duration)} saat (frame pada ${times}). Jawab soalan ini tentang isi video tersebut, dalam bahasa yang sama dengan soalan, ringkas:\n${question}`;
              const v = await askVisionMulti(video.frames, prompt);
              const sentV = await reply(v.text);
              try { if (sentV && sentV.key && sentV.key.id) LM.trackAiReply(sentV.key.id, question, v.text); LM.recordAiExchange(from, sender, question, v.text); } catch {}
              return;
            } catch (e) { await reply(`baca video gagal: ${e.message}`); return; }
          }
        }
        // ---- .ai nak lagu: AI hantar PANEL ada lagu + video terus, tanpa .panel/.play ----
        // Flow Munn (2026-12-07): ".ai nak lagu oliviarodrigo" -> bot hantar
        // panel (gambar + tajuk) + audio mp3 + video mp4, semua main dalam WA.
        const songQ = question.replace(/^(nak|tolong|minta|bagi|mainkan|putarkan|carikan)\s+/i, '').replace(/^(lagu|song|musik|music)\s+/i, '').trim();
        if (/lagu|song|musik|music|nyanyi|preview|play|yt\b|oliviarodrigo|olivia/i.test(question) && songQ) {
          // Munn 2026-12-07: JANGAN hantar link panel dalam .ai lagu —
          // terus hantar audio + video saja.
          if (playMod.isBusy()) {
            X1.addQueue({ query: songQ, by: sender, at: new Date().toISOString() });
            await reply(`Bot tengah download lagu lain. "${songQ}" dah masuk queue (#${X1.getQueue().length}). Taip .queue untuk tengok.`);
            return;
          }
          await reply(`🎵 cari "${songQ}" dulu, sekejap...`);
          let res = null;
          try {
            res = await playSong(songQ);
            await sock.sendMessage(from, { audio: fs.readFileSync(res.file), mimetype: 'audio/mpeg', ptt: false }, { quoted: msg });
            await new Promise((r) => setTimeout(r, 5000));
            await reply(`${res.title}${res.uploader ? ` - ${res.uploader}` : ''}\n${res.url}`);
          } catch (e) {
            try {
              const pv = await previewSong(songQ);
              await sock.sendMessage(from, { audio: { url: pv.previewUrl }, mimetype: 'audio/mp4', ptt: false }, { quoted: msg });
              await reply(`${pv.title}${pv.artist ? ` - ${pv.artist}` : ''}\npreview 30 saat — main terus dalam WA\nLagu penuh: ${pv.trackViewUrl || ''}`);
            } catch { await reply(`tak jumpa lagu "${songQ}" — cuba .play ${songQ}`); }
          } finally { if (res) res.cleanup(); }
          // Video FULL mp4 + details sumber (macam "see details"):
          // tajuk, channel, durasi, saiz, link YouTube asal dia ambil.
          let vid = null;
          try {
            vid = await playVideo(songQ);
            const mins = vid.duration ? `${Math.floor(vid.duration / 60)}:${String(Math.floor(vid.duration % 60)).padStart(2, '0')}` : '-';
            const details = [
              `📺 ${vid.title}`,
              `Channel: ${vid.uploader || '-'}`,
              `Durasi: ${mins} • Saiz: ${(vid.size / 1048576).toFixed(1)}MB`,
              `Sumber: YouTube`,
              `${vid.url}`,
            ].join('\n');
            await sock.sendMessage(from, { video: fs.readFileSync(vid.file), caption: details, mimetype: 'video/mp4' }, { quoted: msg });
            await new Promise((r) => setTimeout(r, 5000));
          } catch (e) {
            // Video penuh gagal / terlalu besar — bagi link YouTube je.
            if (res) await reply(`Video penuh tak dapat dihantar (${e.message}).\nLagu audio kat atas tu dah main terus dalam WA.\nVideo penuh: ${res.url}`);
          } finally { if (vid) vid.cleanup(); }
          return;
        }
        // ---- Bahasa + both memory: detect bahasa soalan, jawab bahasa sama;
        // konteks = memory grup (10) + per-user (6) + follow-up reply-to-AI.
        const aiLang = LM.getGroupLangForce(from)
          ? LM.getGroupLang(from)
          : LM.detectLang(question, LM.getGroupLang(from));
        const aiCtx = LM.getAiContext(from, sender);
        const langLine = LM.LANG_LINE[aiLang];
        const ctxParts = [];
        if (followUpCtx) ctxParts.push(followUpCtx);
        if (aiCtx) ctxParts.push(aiCtx);
        const ctxText = ctxParts.join('\n\n');
        const bridgeQuestion = `${langLine}\n${ctxText ? `Konteks:\n${ctxText}\n\n` : ''}Soalan: ${question}`;
        // Rekod jawapan AI: track mesej ID (untuk reply-to-AI) + memory.
        const recordAnswer = (sent, answerText) => {
          try {
            if (sent && sent.key && sent.key.id) LM.trackAiReply(sent.key.id, question, answerText);
            LM.recordAiExchange(from, sender, question, answerText);
          } catch {}
        };
        // ---- Muse bridge: .ai dijawab merlyn (Muse) via queue ----
        if (MUSE_BRIDGE) {
          await reactTo(sock, msg, '🔮');
          const prog = await startProgress(sock, from, msg, aiLang);
          const qid = await museBridge.enqueue(bridgeQuestion, from, sender);
          const ans = await museBridge.waitForAnswer(qid, 120000);
          if (ans) {
            const sent = await deliverBridgeAnswer(sock, from, msg, ans);
            await prog.done(true);
            await reactTo(sock, msg, '✨');
            if (sent && sent.key && sent.key.id) recordAnswer(sent, ans.text || ans.caption || '');
            else if (ans.type === 'text') LM.recordAiExchange(from, sender, question, ans.text || '');
            return;
          }
          await prog.done(false);
        }
        // Custom AI fallback (batch 9): Muse bridge -> custom OpenAI-compatible
        // -> Gemini -> Groq -> OpenRouter. Key tak pernah dilog/tunjuk.
        const customAns = await customAi.askCustom(question, `${langLine}${ctxText ? `\nKonteks perbualan sebelum ini:\n${ctxText}` : ''}`).catch(() => null);
        if (customAns) { const sent = await reply(customAns); recordAnswer(sent, customAns); return; }
        // Full control hanya untuk owner (lihat config/ai-default.js).
        // isOwner dah dikira kat atas guna sender (participant dalam grup).
        await reactTo(sock, msg, '🤔');
        const result = await runAgent(
          question,
          { scrapeTarget, saveData },
          { isOwner, userId: from, extraContext: `${langLine}${ctxText ? `\n${ctxText}` : ''}` }
        );
        const sentFinal = await reply(result.text);
        recordAnswer(sentFinal, result.text);
        return;
      }

      // ---- Menu grup AI ----
      if (cmd === 'menu') { await reply(tpl.menu()); return; }
      // Jualan / topup BUKAN dalam grup ni (AI-auto saja) — command ni
      // diarahkan ke track store berasingan, bukan diproses kat sini.
      if (cmd === 'order' || cmd === 'promo' || cmd === 'admin') {
        await reply('Grup ni AI saja, takde jualan / topup kat sini.\nTopup game di bot store berasingan.\nTaip .menu untuk menu grup AI.');
        return;
      }

      if (cmd === 'games') {
        if (!digiflazz.configured()) { await reply('Digiflazz belum setup. Isi DIGIFLAZZ_USERNAME + DIGIFLAZZ_API_KEY dalam .env'); return; }
        const list = await digiflazz.getPriceList('prepaid');
        const brands = [...new Set(list.filter((p) => String(p.category || '').toLowerCase().includes('game')).map((p) => p.brand))].filter(Boolean).sort();
        await reply(brands.length ? `game topup:\n${brands.map((b) => `- ${b}`).join('\n')}\n\ncontoh: ${config.prefix}harga ml 86` : 'Tiada game dalam price list Digiflazz.');
        return;
      }

      if (cmd === 'harga') {
        const game = args[0]; const pack = args[1];
        if (!game) { await reply(`Guna: ${config.prefix}harga <game> [pack]\nContoh: ${config.prefix}harga ml 86`); return; }
        const list = await digiflazz.getPriceList('prepaid');
        const items = digiflazz.matchProduct(list, digiflazz.resolveBrand(game), pack).slice(0, 15);
        if (!items.length) { await reply('Pack tak jumpa. Cuba .games dulu, lepas tu .harga <game>'); return; }
        await reply(`${digiflazz.resolveBrand(game)}:\n` + items.map((p) => `- ${p.product_name} - ${digiflazz.fmtRm(digiflazz.toRm(p.price))} (Rp${p.price})`).join('\n') + `\n\norder: ${config.prefix}topup ${game} <pack> <id> [zone]`);
        return;
      }

      if (cmd === 'topup') {
        const game = args[0]; const pack = args[1]; const id = args[2]; const zone = args[3];
        if (!game || !pack || !id) { await reply(`Guna: ${config.prefix}topup <game> <pack> <id> [zone]\nContoh ML: ${config.prefix}topup ml 86 12345678 1234\nContoh FF: ${config.prefix}topup ff 140 123456789`); return; }
        const list = await digiflazz.getPriceList('prepaid');
        const items = digiflazz.matchProduct(list, digiflazz.resolveBrand(game), pack);
        if (!items.length) { await reply('Pack tak jumpa. Check dulu dengan .harga <game>'); return; }
        const p = items[0];
        const customerNo = zone ? `${id}(${zone})` : id;
        const refId = digiflazz.newRefId();
        const priceRm = digiflazz.toRm(p.price);
        digiflazz.saveOrder({ ref_id: refId, game: digiflazz.resolveBrand(game), product_name: p.product_name, buyer_sku_code: p.buyer_sku_code, customer_no: customerNo, price_idr: p.price, price_rm: priceRm, buyer: sender, status: 'PENDING_PAYMENT', createdAt: new Date().toISOString() });
        await reply(`order created\nref: ${refId}\nproduk: ${p.product_name}\nid: ${customerNo}\nharga: ${digiflazz.fmtRm(priceRm)}\n\nbayar ke: ${digiflazz.paymentInfo || 'DM owner untuk no DuitNow'}\nletak Reference: ${refId}\nlepas bayar, hantar foto resit dengan caption .bayar ${refId} — bot auto-check + topup\natau owner .confirm ${refId} manual`);
        return;
      }

      if (cmd === 'bayar') {
        const refId = args[0];
        const order = refId && digiflazz.findOrder(refId);
        if (!order) { await reply(`Order tak jumpa. Guna: hantar foto resit dengan caption ${config.prefix}bayar <ref>\nContoh: ${config.prefix}bayar DG-20261207-AB12`); return; }
        if (order.status === 'SUKSES') { await reply(`Order ${refId} dah sukses, jangan bayar 2x.`); return; }
        const cached = lastImage.get(from);
        if (!imageMsg && !cached) { await reply(`Kena attach foto resit. Hantar foto resit dengan caption ${config.prefix}bayar ${refId}`); return; }
        try {
          let buf = cached?.buffer; let mime = cached?.mime || 'image/jpeg';
          if (imageMsg) { buf = await downloadMediaMessage(msg, 'buffer', {}, { logger: pino({ level: 'silent' }) }); mime = imageMsg.mimetype || 'image/jpeg'; }
          await reply('baca resit sekejap...');
          const receipt = await payment.readReceipt(buf, mime);
          const check = payment.matchReceipt(order, receipt);
          if (!check.ok) {
            await reply(`resit tak match, owner kena check manual\nref: ${refId}\nsebab: ${check.reasons.join('; ')}\nresit baca: RM${receipt.amount ?? '?'} ${receipt.date ?? ''} ${receipt.reference ?? ''}`);
            return;
          }
          digiflazz.updateOrder(refId, { status: 'PAID', receipt });
          await reply(`bayaran sah — RM${receipt.amount} match\nref: ${refId}\nhantar ke Digiflazz...`);
          const res = await digiflazz.topup(order.buyer_sku_code, order.customer_no, order.ref_id);
          const d = res?.data || {};
          digiflazz.updateOrder(refId, { status: d.status || 'PENDING', tr_id: d.tr_id });
          await reply(`status: ${d.status || 'PENDING'}\nref: ${refId}\nproduk: ${order.product_name}\nid: ${order.customer_no}\ncheck: ${config.prefix}status ${refId}`);
        } catch (e) { await reply(`baca resit gagal: ${e.message}\nOwner boleh .confirm ${refId} manual.`); }
        return;
      }

      if (cmd === 'confirm') {
        if (!isOwner) { await reply('Owner saja boleh confirm.'); return; }
        const refId = args[0];
        const order = refId && digiflazz.findOrder(refId);
        if (!order) { await reply(`Order tak jumpa. Guna: ${config.prefix}confirm <ref>`); return; }
        if (order.status === 'SUKSES') { await reply(`Order ${refId} dah sukses.`); return; }
        await reply(`hantar ke Digiflazz... ref ${refId}`);
        const res = await digiflazz.topup(order.buyer_sku_code, order.customer_no, order.ref_id);
        const d = res?.data || {};
        digiflazz.updateOrder(refId, { status: d.status || 'PENDING', tr_id: d.tr_id, message: d.message });
        await reply(`status: ${d.status || 'PENDING'}\nref: ${refId}\nproduk: ${order.product_name}\nid: ${order.customer_no}\n${d.message ? 'nota: ' + d.message : ''}\ncheck: ${config.prefix}status ${refId}`);
        return;
      }

      if (cmd === 'status') {
        const refId = args[0];
        const order = refId && digiflazz.findOrder(refId);
        if (!order) { await reply(`Order tak jumpa. Guna: ${config.prefix}status <ref>`); return; }
        if (order.status === 'PENDING_PAYMENT') { await reply(`ref: ${refId}\nstatus: BELUM BAYAR\nproduk: ${order.product_name}\nharga: ${digiflazz.fmtRm(order.price_rm)}`); return; }
        const res = await digiflazz.checkStatus(order.buyer_sku_code, order.customer_no, order.ref_id);
        const d = res?.data || {};
        if (d.status) digiflazz.updateOrder(refId, { status: d.status });
        await reply(`ref: ${refId}\nstatus: ${d.status || order.status}\nproduk: ${order.product_name}\nid: ${order.customer_no}`);
        return;
      }

      if (cmd === 'saldo') {
        if (!isOwner) { await reply('Owner saja.'); return; }
        const res = await digiflazz.getBalance();
        await reply(`baki Digiflazz: Rp${res?.data?.deposit ?? '?'}`);
        return;
      }

      // ---- Extra features (batch 1-9 + registry 300 fitur) ----
      {
        let imageBuffer = null; let imageMime = null;
        if (imageMsg) {
          try { imageBuffer = await downloadMediaMessage(msg, 'buffer', {}, { logger: pino({ level: 'silent' }) }); imageMime = imageMsg.mimetype; } catch {}
        }
        // Reply ke gambar (quoted image) untuk .sticker / .tulis
        const quotedImg = ctxInfo.quotedMessage?.imageMessage;
        if (quotedImg && !imageBuffer) {
          try {
            imageBuffer = await downloadMediaMessage({ key: { remoteJid: from, id: ctxInfo.stanzaId, participant: ctxInfo.participant }, message: { imageMessage: quotedImg } }, 'buffer', {}, { logger: pino({ level: 'silent' }) });
            imageMime = quotedImg.mimetype;
          } catch {}
        }
        let groupName = '';
        try { const meta = await sock.groupMetadata(from); groupName = meta.subject || ''; } catch {}
        const handled = await X.handleExtra(sock, from, msg, cmd, args, { reply, sender, senderName: sender, isOwner, imageBuffer, imageMime, groupName });
        if (handled) return;
      }

      await reply(`Arahan tak dikenali. Taip ${config.prefix}help`);
    } catch (err) {
      console.error(err);
      await reply(`gagal: ${err.message}`);
    }
  });
}

// Auto-update (batch 9, .autoupdate): bila ON, check GitHub repo setiap 30 minit;
// kalau ada commit baru di main, git pull + restart proses (process.exit —
// Coolify/container restart policy hidupkan balik bot. Download yang sedang
// jalan akan terganggu masa restart). Default OFF.
if (!global.__autoupdateTimer) {
  global.__autoupdateTimer = setInterval(() => {
    try {
      const s = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'settings.json'), 'utf8'));
      if (!s.autoupdate) return;
      const { execFile } = require('child_process');
      execFile('git', ['fetch', 'origin', 'main'], { cwd: __dirname }, (err) => {
        if (err) return;
        execFile('git', ['rev-list', 'HEAD..origin/main', '--count'], { cwd: __dirname }, (err2, out) => {
          if (err2 || !parseInt(String(out).trim(), 10)) return;
          console.log('autoupdate: commit baru, pull + restart');
          execFile('git', ['pull', 'origin', 'main'], { cwd: __dirname }, () => process.exit(0));
        });
      });
    } catch {}
  }, 30 * 60 * 1000);
}

// Heartbeat (auto-reconnect watchdog): tulis timestamp setiap 60s ke data/heartbeat.json
// supaya watchdog cron boleh bezakan "bot hidup di instance lain" vs "bot betul-betul mati".
// data/ di-gitignore, takkan ter-push.
if (!global.__heartbeatTimer) {
  global.__heartbeatTimer = setInterval(() => {
    try { fs.writeFileSync(path.join(__dirname, 'data', 'heartbeat.json'), JSON.stringify({ ts: Date.now() })); } catch {}
  }, 60 * 1000);
}

start();
