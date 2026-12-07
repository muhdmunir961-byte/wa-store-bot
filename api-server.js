// api-server.js — Free API versi kita (gaya Fonnte, tapi FREE, tiada provider
// berbayar). Kongsi socket Baileys bot yang sedia ada — JANGAN buka connection
// Baileys baru di sini. Server ni start dari index.js lepas bot connect.
// Guna Node http saja (tiada express — sama macam bridge-server.js).
// Endpoints:
//   GET  /health                         -> {ok:true} (public)
//   POST /send        {target, message}  -> hantar teks
//   POST /send-media  {target, url|filePath, caption, type} -> hantar media
//   GET  /templates                      -> senarai template Meyrn
//   POST /template    {target, name, args} -> render template + hantar
// Auth: semua POST perlukan header x-api-key == FREE_API_KEY.
// Kalau FREE_API_KEY tak set, semua POST ditolak 401.
// Run standalone (test saja): FREE_API_KEY=test node api-server.js
// (standalone tak ada sock — /send akan error 'send belum init', itu expected.)
require('dotenv').config();
const http = require('http');
const { initSend, kirim, kirimMedia } = require('./send');
const cfg = require('./free-api-config');
const T = require('./templates');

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
    console.log('FREE_API_KEY not set — POST ditolak');
    sendJson(res, 401, { ok: false, error: 'free_api_key_not_set', hint: 'Set FREE_API_KEY dalam .env dan restart bot' });
    return false;
  }
  if (req.headers['x-api-key'] !== cfg.apiKey) {
    sendJson(res, 401, { ok: false, error: 'bad_api_key' });
    return false;
  }
  return true;
}

// Template JUALAN yang boleh dihantar via /template (semua tentang jualan).
// No-arg: welcome, menu, katalog, orderFormat, closing, admin.
// promo(text): args.text atau string. harga(game, items): args.game + args.items.
// bayar / cekOrder / paymentReceived / orderSuccess ambil objek order.
// orderFailed ambil (order, note). outOfStock ambil nama produk.
const TEMPLATE_NAMES = ['welcome', 'menu', 'katalog', 'promo', 'harga', 'orderFormat', 'bayar', 'cekOrder', 'paymentReceived', 'orderSuccess', 'orderFailed', 'outOfStock', 'admin', 'closing'];

function renderTemplate(name, args) {
  if (!TEMPLATE_NAMES.includes(name)) throw new Error(`template tak wujud: ${name}`);
  const fn = T[name];
  if (name === 'orderFailed') return fn(args && args.order ? args.order : args, args && args.note);
  if (name === 'promo') return fn(args && args.text !== undefined ? args.text : (typeof args === 'string' ? args : ''));
  if (name === 'harga') return fn(args && args.game ? args.game : '', args && args.items ? args.items : []);
  if (name === 'outOfStock') return fn(args && args.product ? args.product : (typeof args === 'string' ? args : ''));
  if (name === 'bayar' || name === 'cekOrder' || name === 'paymentReceived' || name === 'orderSuccess') return fn(args || {});
  return fn();
}

function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    try {
      if (req.method === 'GET' && (url.pathname === '/health' || url.pathname === '/')) {
        return sendJson(res, 200, { ok: true, service: 'meyrn-free-api' });
      }
      if (req.method === 'GET' && url.pathname === '/templates') {
        return sendJson(res, 200, { ok: true, templates: TEMPLATE_NAMES, store: T.STORE });
      }
      if (req.method !== 'POST') return sendJson(res, 404, { ok: false, error: 'not_found' });
      if (!checkAuth(req, res)) return;
      const b = await readBody(req);

      if (url.pathname === '/send') {
        if (!b.target || !b.message) return sendJson(res, 400, { ok: false, error: 'perlukan target + message' });
        await kirim(b.target, b.message);
        return sendJson(res, 200, { ok: true });
      }
      if (url.pathname === '/send-media') {
        if (!b.target || (!b.url && !b.filePath)) return sendJson(res, 400, { ok: false, error: 'perlukan target + url/filePath' });
        await kirimMedia(b.target, { url: b.url, filePath: b.filePath, caption: b.caption || '', type: b.type || 'image', filename: b.filename, mimetype: b.mimetype });
        return sendJson(res, 200, { ok: true });
      }
      if (url.pathname === '/template') {
        if (!b.target || !b.name) return sendJson(res, 400, { ok: false, error: 'perlukan target + name' });
        const text = renderTemplate(b.name, b.args);
        await kirim(b.target, text);
        return sendJson(res, 200, { ok: true, template: b.name });
      }
      return sendJson(res, 404, { ok: false, error: 'not_found' });
    } catch (e) {
      console.error('free-api error:', e.message);
      return sendJson(res, 500, { ok: false, error: e.message });
    }
  });
}

// Start sekali saja — index.js guard dengan global.__freeApiStarted.
function start(port) {
  const p = port || cfg.port;
  const server = createServer();
  server.listen(p, () => console.log(`✅ Free API jalan di port ${p} (POST perlukan x-api-key)`));
  return server;
}

if (require.main === module) start();

module.exports = { start, createServer, initSend, renderTemplate, TEMPLATE_NAMES };
