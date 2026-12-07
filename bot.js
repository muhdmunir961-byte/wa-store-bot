// bot.js — webhook server gaya forward (Fonnte-style), tapi FREE versi kita.
// API berbayar hantar webhook bila chat masuk — kita buat benda sama, tapi
// webhook datang ke server ni, dan dia balas guna Free API kita
// (kirimViaApi -> POST /send). Tiada provider berbayar, tiada token pihak ketiga.
// Guna Node http saja (tiada express — express tak ada dalam package.json).
//
// POST /webhook  { sender, message, isGroup, groupId }
//   target = groupId kalau isGroup, else sender
//   'hi' / 'menu' / '1'  -> T.menu()
//   '2'                  -> T.musicHelp()
//   '3'                  -> T.katalog()
//   '4' / 'admin'        -> T.admin()
//   '!ai ...' / '!muse ...' -> tanyaAI() -> kirim(T.aiPrefix(jawapan))
//   lain-lain            -> 200 {ok:true, ignored:true}
// GET  /health           -> {ok:true} (public)
// Auth: POST /webhook perlukan header x-api-key == FREE_API_KEY (sama key
// dengan Free API). Kalau FREE_API_KEY tak set, semua POST ditolak 401.
// Port: WEBHOOK_PORT, default 3003 (bridge 3001, Free API 3002 — jangan clash).
// Run standalone (test saja): FREE_API_KEY=test node bot.js
require('dotenv').config();
const http = require('http');
const cfg = require('./free-api-config');
const T = require('./templates');
const { tanyaAI, kirimViaApi } = require('./send');

const MAX_BODY = 1024 * 1024; // 1MB

function readBody(req) {
  return new Promise((resolve) => {
    let d = '';
    req.on('data', (c) => { d += c; if (d.length > MAX_BODY) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(d || '{}')); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}

function checkAuth(req, res) {
  if (!cfg.apiKey) {
    sendJson(res, 401, { ok: false, error: 'free_api_key_not_set', hint: 'Set FREE_API_KEY dalam .env dan restart bot' });
    return false;
  }
  if (req.headers['x-api-key'] !== cfg.apiKey) {
    sendJson(res, 401, { ok: false, error: 'bad_api_key' });
    return false;
  }
  return true;
}

// Route satu mesej webhook — return teks yang dihantar, atau null kalau ignore.
async function handleWebhook(b) {
  const sender = b.sender || '';
  const message = String(b.message || '');
  const target = b.isGroup ? (b.groupId || sender) : sender;
  if (!target || !message.trim()) return null;
  const text = message.toLowerCase().trim();

  if (text === 'hi' || text === 'menu' || text === '1') {
    await kirimViaApi(target, T.menu());
    return T.menu();
  }
  if (text === '2') {
    await kirimViaApi(target, T.musicHelp());
    return T.musicHelp();
  }
  if (text === '3') {
    await kirimViaApi(target, T.katalog());
    return T.katalog();
  }
  if (text === '4' || text === 'admin') {
    await kirimViaApi(target, T.admin());
    return T.admin();
  }
  if (text.startsWith('!ai') || text.startsWith('!muse')) {
    const soalan = message.replace(/^!ai|^!muse/i, '').trim();
    if (!soalan) {
      const usage = 'Taip !ai <soalan> — contoh: !ai buatkan pantun tentang kopi';
      await kirimViaApi(target, usage);
      return usage;
    }
    const jawapan = await tanyaAI(soalan, sender);
    const out = T.aiPrefix(jawapan);
    await kirimViaApi(target, out);
    return out;
  }
  return null; // mesej lain: ignore, balas 200 saja
}

function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    try {
      if (req.method === 'GET' && (url.pathname === '/health' || url.pathname === '/')) {
        return sendJson(res, 200, { ok: true, service: 'meyrn-webhook' });
      }
      if (req.method === 'POST' && url.pathname === '/webhook') {
        if (!checkAuth(req, res)) return;
        const b = await readBody(req);
        const sent = await handleWebhook(b);
        return sendJson(res, 200, { ok: true, sent: !!sent });
      }
      return sendJson(res, 404, { ok: false, error: 'not_found' });
    } catch (e) {
      console.error('webhook error:', e.message);
      return sendJson(res, 500, { ok: false, error: e.message });
    }
  });
}

// Start sekali saja — index.js guard dengan global.__webhookStarted.
function start(port) {
  const p = port || cfg.webhookPort;
  const server = createServer();
  server.listen(p, () => console.log(`✅ Webhook jalan di port ${p} (POST /webhook perlukan x-api-key)`));
  return server;
}

if (require.main === module) start();

module.exports = { start, createServer, handleWebhook };
