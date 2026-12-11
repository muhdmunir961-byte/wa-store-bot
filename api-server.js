// api-server.js — Free API versi kita (gaya Fonnte, tapi FREE, tiada provider
// berbayar). Kongsi socket Baileys bot yang sedia ada — JANGAN buka connection
// Baileys baru di sini. Server ni start dari index.js lepas bot connect.
// Guna Node http saja (tiada express — sama macam bridge-server.js).
// Endpoints:
//   GET  /health                         -> {ok:true} (public)
//   POST /send        {target, message}  -> hantar teks
//   POST /send-buttons {target, message, buttons?, footer?} -> teks + butang quick-reply
//   POST /send-media  {target, url|filePath, caption, type} -> hantar media
//   GET  /templates                      -> senarai template Meyrn
//   POST /template    {target, name, args} -> render template + hantar
// Auth: semua POST perlukan header x-api-key == FREE_API_KEY.
// Kalau FREE_API_KEY tak set, semua POST ditolak 401.
// Run standalone (test saja): FREE_API_KEY=test node api-server.js
// (standalone tak ada sock — /send akan error 'send belum init', itu expected.)
require('dotenv').config();
const http = require('http');
const { initSend, kirim, kirimMedia, kirimButang, editMesej } = require('./send');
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

// Template GRUP AI yang boleh dihantar via /template (BUKAN jualan —
// grup ni AI-auto saja, jualan/topup adalah track berasingan).
// Pattern T-object (templates.js): no-arg kecuali aiPrefix (args.text)
// dan groupWelcome (args.name). T.error ialah string, bukan function.
const TEMPLATE_NAMES = ['welcome', 'menu', 'katalog', 'aiHelp', 'musicHelp', 'closing', 'aiPrefix', 'groupWelcome', 'admin', 'error'];

function renderTemplate(name, args) {
  if (!TEMPLATE_NAMES.includes(name)) throw new Error(`template tak wujud: ${name}`);
  const a = args || {};
  if (name === 'error') return T.error;
  if (name === 'aiPrefix') return T.aiPrefix(a.text || a[0] || '');
  if (name === 'groupWelcome') return T.groupWelcome(a.name || a[0] || '');
  return T[name]();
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
        const sent = await kirim(b.target, b.message);
        return sendJson(res, 200, { ok: true, key: sent && sent.key });
      }
      if (url.pathname === '/send-buttons') {
        if (!b.target) return sendJson(res, 400, { ok: false, error: 'perlukan target' });
        // {fitur:[args]} / {help:true} — render gambar JSON schema bewarna.
        if (Array.isArray(b.fitur) || b.help) {
          const CM = require('./catalog-menu');
          const fo = b.help
            ? { obj: CM.helpObj('.'), key: 'help', body: '.fitur <module> • .panduan <command>', buttons: CM.helpButtons('.') }
            : CM.fiturObj(b.fitur);
          if (!fo) return sendJson(res, 400, { ok: false, error: 'module tak jumpa' });
          const img = await require('./schema-image').renderSchemaImage(fo.obj, fo.key);
          await kirimButang(b.target, b.message || fo.body, b.buttons || fo.buttons, b.footer, { imageBuffer: img });
          return sendJson(res, 200, { ok: true });
        }
        // {card:{intro,schema,hasil,closing,imagePath,filePath,fileName}} —
        // kad reply penuh satu gambar + butang copy/gambar asal/teks penuh.
        if (b.card && typeof b.card === 'object') {
          const RC = require('./reply-card');
          const fs = require('fs');
          const path = require('path');
          const c = b.card;
          const schemaText = c.schema ? JSON.stringify(c.schema, null, 2) : '';
          const fullText = [c.intro, schemaText ? '```\n' + schemaText + '\n```' : '', c.hasil, c.closing]
            .filter(Boolean).join('\n\n');
          RC.setCardSession(b.target, { fullText, imagePath: c.imagePath || null, sources: c.sources || [] });
          const card = await RC.renderReplyCard({
            intro: c.intro, schema: c.schema, hasil: c.hasil, closing: c.closing,
            imagePath: c.imagePath || null,
            fileName: c.fileName || (c.filePath ? path.basename(c.filePath) : null),
            fileSize: c.filePath && fs.existsSync(c.filePath)
              ? `${Math.max(1, Math.round(fs.statSync(c.filePath).size / 1024))} kB` : '',
            sources: c.sources,
          });
          const detailSections = [];
          if (c.sources && c.sources.length) {
            detailSections.push({
              title: 'Sources',
              rows: c.sources.map((s, i) => ({
                id: `src:${i}`,
                title: String(s.title).slice(0, 60),
                description: (() => { try { return new URL(s.url).hostname; } catch { return ''; } })(),
              })),
            });
          }
          const contentRows = [{ id: 'card-text', title: '📄 Teks penuh', description: 'Versi teks + code block, boleh copy' }];
          if (c.imagePath) contentRows.push({ id: 'card-img', title: '🖼 Gambar asal', description: 'Media asal full size' });
          detailSections.push({ title: 'Kandungan', rows: contentRows });
          const buttons = [{ sections: detailSections, displayText: '🔍 See details' }];
          if (Array.isArray(c.options) && c.options.length) {
            buttons.unshift({
              displayText: '👉 Pilih',
              sections: [{
                title: 'Pilihan',
                rows: c.options.slice(0, 10).map((o) => ({
                  id: (o && o.id) || `opt:${typeof o === 'string' ? o : o.title}`,
                  title: String(typeof o === 'string' ? o : o.title).slice(0, 60),
                  description: String((o && o.description) || '').slice(0, 72),
                })),
              }],
            });
          }
          if (schemaText) buttons.push({ copyText: schemaText, displayText: '📋 Copy schema' });
          await kirimButang(b.target, ' ', buttons, b.footer, { imageBuffer: card });
          if (c.filePath) {
            await kirimMedia(b.target, { filePath: c.filePath, caption: c.fileCaption || '', type: 'file', filename: c.fileName });
          }
          return sendJson(res, 200, { ok: true });
        }
        if (!b.message) return sendJson(res, 400, { ok: false, error: 'perlukan target + message' });
        await kirimButang(b.target, b.message, b.buttons, b.footer);
        return sendJson(res, 200, { ok: true });
      }
      if (url.pathname === '/edit') {
        if (!b.target || !b.key || !b.message) return sendJson(res, 400, { ok: false, error: 'perlukan target + key + message' });
        await editMesej(b.target, b.key, b.message);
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
