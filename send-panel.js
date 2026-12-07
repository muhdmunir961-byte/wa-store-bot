// send-panel.js — hantar panel Merlyn Playground terus ke grup toko meyrn.
// Guna sekali saja, lepas tu bot utama restart balik.
const pino = require('pino');
const { default: makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion, proto } = require('@whiskeysockets/baileys');

(async () => {
  const { state, saveCreds } = await useMultiFileAuthState('auth');
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({ version, auth: state, logger: pino({ level: 'silent' }), printQRInTerminal: false });
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', async ({ connection }) => {
    if (connection === 'open') {
      // InteractiveMessage gagal ("Invalid media type") — fallback ke
      // kad gambar + caption + link, ni panel yang WA boleh tunjuk.
      const hub = 'https://muhdmunir961-byte.github.io/merlyn-playground/';
      const fs = require('fs');
      const og = '/home/hatch/workspace/merlyn-playground-hub/og.png';
      const caption = '🎮 Merlyn Playground\n176 canvas games + retro arcade + soundboard viral.\n\n▶ Main Canvas:\n' + hub + '\n\n🎵 Soundboard:\nhttps://maximilianfeix.github.io/plinkfx/';
      if (fs.existsSync(og)) {
        await sock.sendMessage('120363429604436653@g.us', { image: fs.readFileSync(og), caption });
      } else {
        await sock.sendMessage('120363429604436653@g.us', { text: caption });
      }
      console.log('PANEL_SENT');
      await sock.end();
      process.exit(0);
    }
  });
  setTimeout(() => { console.log('PANEL_TIMEOUT'); process.exit(1); }, 120000);
})();
