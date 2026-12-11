// live-browser.js — sesi Chromium headless interaktif per user+grup.
// .live <url> buka, .klik/.taip/.enter/.scroll/.back/.refresh/.url/.tutup kawal.
// Keselamatan: public URL sahaja (reuse assertPublicUrl browse.js pada SETIAP
// request termasuk redirect), tiada bypass login/paywall/CAPTCHA, maks 3 sesi,
// idle 10 minit auto tutup.
//
// Nota VM: Chromium tak boleh lalu proxy env terus (ERR_TUNNEL/NO_SUPPORTED),
// jadi semua request di-intercept dan di-fetch oleh Node (proxy env dihormati),
// response diberi balik ke Chromium. Cookie jar manual per sesi.
const puppeteer = require('puppeteer');
const { assertPublicUrl } = require('./browse');

const MAX_SESSIONS = 3;
const IDLE_MS = 10 * 60 * 1000;
const MAX_BODY = 8 * 1024 * 1024;
const sessions = new Map(); // key -> session
const hostCache = new Map(); // host -> Promise<ok> (elak DNS lookup berulang)

function assertPublicCached(url) {
  let host;
  try { host = new URL(url).hostname.toLowerCase(); } catch { return Promise.reject(new Error('URL tak sah')); }
  if (!hostCache.has(host)) {
    hostCache.set(host, assertPublicUrl(url).then(() => true, (e) => { hostCache.delete(host); throw e; }));
  }
  return hostCache.get(host);
}

function keyOf(from, sender) { return `${from}|${sender}`; }
function hasSession(from, sender) { return sessions.has(keyOf(from, sender)); }
function sessionCount() { return sessions.size; }

async function closeSession(key, reason) {
  const s = sessions.get(key);
  if (!s) return false;
  sessions.delete(key);
  clearTimeout(s.idleTimer);
  try { await s.browser.close(); } catch {}
  s.closedReason = reason || 'tutup';
  return true;
}

function touch(s) {
  s.lastAt = Date.now();
  clearTimeout(s.idleTimer);
  s.idleTimer = setTimeout(() => { closeSession(s.key, 'idle 10 minit').catch(() => {}); }, IDLE_MS);
  if (s.idleTimer.unref) s.idleTimer.unref();
}

function cookieHeader(s, url) {
  const host = new URL(url).hostname.toLowerCase();
  const pairs = [];
  for (const [name, c] of s.cookies) {
    if (host === c.domain || host.endsWith('.' + c.domain)) pairs.push(`${name}=${c.value}`);
  }
  return pairs.join('; ');
}

function storeCookies(s, res, url) {
  let list = [];
  try { list = res.headers.getSetCookie ? res.headers.getSetCookie() : []; } catch {}
  const reqHost = new URL(url).hostname.toLowerCase();
  for (const raw of list) {
    const [pair, ...attrs] = String(raw).split(';');
    const eq = pair.indexOf('=');
    if (eq < 1) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    let domain = reqHost;
    let dead = false;
    for (const a of attrs) {
      const [k, v] = a.split('=').map((x) => (x || '').trim());
      if (/^domain$/i.test(k) && v) domain = v.replace(/^\./, '').toLowerCase();
      if (/^max-age$/i.test(k) && Number(v) <= 0) dead = true;
      if (/^expires$/i.test(k) && v && new Date(v).getTime() < Date.now()) dead = true;
    }
    if (dead) s.cookies.delete(name);
    else s.cookies.set(name, { value, domain });
  }
}

async function wireInterception(s) {
  const page = s.page;
  await page.setRequestInterception(true);
  page.on('request', async (req) => {
    try {
      const url = req.url();
      if (!/^https?:/i.test(url)) { await req.continue().catch(() => {}); return; }
      await assertPublicCached(url); // private/localhost/metadata disekat
      const headers = { ...req.headers() };
      delete headers['accept-encoding'];
      const ck = cookieHeader(s, url);
      if (ck) headers.cookie = ck;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 30000);
      let res;
      try {
        res = await fetch(url, {
          method: req.method(),
          headers,
          body: ['GET', 'HEAD'].includes(req.method()) ? undefined : (req.postData() || undefined),
          redirect: 'manual',
          signal: ctrl.signal,
        });
      } finally { clearTimeout(timer); }
      storeCookies(s, res, url);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > MAX_BODY) { await req.abort('blockedbyclient').catch(() => {}); return; }
      const h = {};
      res.headers.forEach((v, k) => {
        if (!['content-encoding', 'content-length', 'transfer-encoding', 'set-cookie'].includes(k)) h[k] = v;
      });
      await req.respond({ status: res.status, headers: h, body: buf }).catch(() => {});
    } catch {
      try { await req.abort('blockedbyclient'); } catch {}
    }
  });
  page.on('dialog', async (d) => { try { await d.dismiss(); } catch {} });
}

async function settle(page) {
  try { await page.waitForNetworkIdle({ idleTime: 600, timeout: 6000 }); } catch {}
  await new Promise((r) => setTimeout(r, 500));
}

async function collectElements(page) {
  return page.evaluate(() => {
    document.querySelectorAll('[data-live-idx]').forEach((e) => e.removeAttribute('data-live-idx'));
    const sel = 'a[href], button, input:not([type=hidden]), textarea, select, [role=button], [onclick]';
    const vh = window.innerHeight;
    const out = [];
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      if (r.width < 2 || r.height < 2 || st.visibility === 'hidden' || st.display === 'none') continue;
      const tag = el.tagName.toLowerCase();
      let kind = 'klik';
      if (tag === 'a') kind = 'link';
      else if (tag === 'input') kind = (el.type === 'password' ? 'password' : ['submit', 'button', 'checkbox', 'radio'].includes(el.type) ? 'button' : 'input');
      else if (tag === 'textarea') kind = 'input';
      else if (tag === 'select') kind = 'select';
      else if (tag === 'button') kind = 'button';
      let label = (el.innerText || el.value || el.placeholder || el.getAttribute('aria-label') || el.title || el.name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!label && tag === 'a') label = (el.getAttribute('href') || '').slice(0, 60);
      if (!label) label = kind;
      out.push({ el, kind, label, inView: r.top >= -50 && r.top < vh, top: r.top + window.scrollY });
    }
    out.sort((a, b) => (b.inView - a.inView) || (a.top - b.top));
    return out.slice(0, 30).map((o, i) => {
      o.el.setAttribute('data-live-idx', String(i + 1));
      return { n: i + 1, kind: o.kind, label: o.label };
    });
  }).catch(() => []);
}

async function detectGate(page) {
  return page.evaluate(() => {
    const txt = (document.body ? document.body.innerText : '').slice(0, 6000).toLowerCase();
    const hasPassword = !!document.querySelector('input[type=password]');
    const captcha = /captcha|verify you are human|are you a robot|cloudflare.*checking|just a moment/.test(txt)
      || !!document.querySelector('iframe[src*="captcha"], iframe[src*="turnstile"], .g-recaptcha, .h-captcha');
    const paywall = /subscribe to (continue|read)|paywall|sign in to continue|log in to continue/.test(txt);
    return { hasPassword, captcha, paywall };
  }).catch(() => ({ hasPassword: false, captcha: false, paywall: false }));
}

async function snapshot(s) {
  const page = s.page;
  let shotError = '';
  const [title, elements, gate, shot] = await Promise.all([
    page.title().catch(() => ''),
    collectElements(page),
    detectGate(page),
    page.screenshot({ type: 'jpeg', quality: 65 }).catch((e) => { shotError = e.message || 'screenshot gagal'; return null; }),
  ]);
  s.elements = elements;
  const notes = [];
  if (gate.captcha) notes.push('captcha');
  if (gate.hasPassword) notes.push('login');
  if (gate.paywall) notes.push('paywall');
  return { title: title || page.url(), url: page.url(), elements, notes, shot: shot ? Buffer.from(shot) : null, shotError };
}

function getSession(from, sender) {
  const s = sessions.get(keyOf(from, sender));
  if (!s) throw new Error('NO_SESSION');
  touch(s);
  return s;
}

async function openSession(from, sender, rawUrl) {
  const key = keyOf(from, sender);
  const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  await assertPublicUrl(url);
  if (sessions.has(key)) await closeSession(key, 'ganti sesi baru');
  if (sessions.size >= MAX_SESSIONS) throw new Error(`Had ${MAX_SESSIONS} sesi live serentak penuh. Cuba lagi lepas sesi lain tutup (idle 10 minit auto tutup).`);
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });
  const s = { key, from, sender, browser, page: null, cookies: new Map(), elements: [], lastAt: Date.now(), idleTimer: null };
  try {
    s.page = await browser.newPage();
    await s.page.setViewport({ width: 900, height: 1300 });
    await s.page.setUserAgent('Mozilla/5.0 (Linux; Android 13; Tablet) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0 Mobile Safari/537.36');
    await wireInterception(s);
    sessions.set(key, s);
    touch(s);
    await s.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await settle(s.page);
    await assertPublicUrl(s.page.url());
    return snapshot(s);
  } catch (e) {
    await closeSession(key, 'gagal buka').catch(() => {});
    try { await browser.close(); } catch {}
    throw e;
  }
}

async function act(from, sender, action, arg) {
  const s = getSession(from, sender);
  const page = s.page;
  const waitNav = async (fn) => {
    await Promise.race([
      page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => null),
      (async () => { await fn(); await new Promise((r) => setTimeout(r, 1200)); })(),
    ]);
    await settle(page);
  };
  if (action === 'click') {
    let n = parseInt(arg, 10);
    if (!Number.isFinite(n)) {
      const q = String(arg || '').toLowerCase();
      const hit = (s.elements || []).find((e) => e.label.toLowerCase().includes(q));
      if (!hit) throw new Error(`Elemen "${arg}" tak jumpa. Taip .klik <nombor> dari senarai.`);
      n = hit.n;
    }
    const handle = await page.$(`[data-live-idx="${n}"]`);
    if (!handle) throw new Error(`Elemen ${n} dah tak ada (page berubah). Screenshot baru dihantar lepas .refresh.`);
    await handle.evaluate((el) => el.scrollIntoView({ block: 'center' })).catch(() => {});
    await waitNav(async () => { await handle.click({ delay: 30 }).catch(async () => {
      await handle.evaluate((el) => el.click());
    }); });
  } else if (action === 'type') {
    const text = String(arg || '');
    if (!text) throw new Error('Guna .taip <teks>');
    const focused = await page.evaluate(() => {
      const a = document.activeElement;
      return a && /INPUT|TEXTAREA/.test(a.tagName) && a.type !== 'password' ? a.getAttribute('data-live-idx') : null;
    }).catch(() => null);
    if (!focused) {
      const first = (s.elements || []).find((e) => e.kind === 'input');
      if (!first) throw new Error('Tiada input teks dalam page ni.');
      await page.click(`[data-live-idx="${first.n}"]`).catch(() => {});
    }
    await page.keyboard.type(text, { delay: 15 });
    await new Promise((r) => setTimeout(r, 600));
  } else if (action === 'enter') {
    await waitNav(async () => { await page.keyboard.press('Enter'); });
  } else if (action === 'scroll') {
    const up = /atas|up/i.test(String(arg || ''));
    await page.evaluate((dy) => window.scrollBy(0, dy), up ? -1000 : 1000);
    await new Promise((r) => setTimeout(r, 700));
  } else if (action === 'back') {
    await page.goBack({ waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => null);
    await settle(page);
  } else if (action === 'refresh') {
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => null);
    await settle(page);
  } else if (action === 'goto') {
    const url = /^https?:\/\//i.test(arg) ? arg : `https://${arg}`;
    await assertPublicUrl(url);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await settle(page);
  } else {
    throw new Error(`Aksi tak dikenali: ${action}`);
  }
  await assertPublicUrl(page.url()).catch(async (e) => { await closeSession(s.key, 'redirect private'); throw e; });
  touch(s);
  return snapshot(s);
}

async function close(from, sender) {
  return closeSession(keyOf(from, sender), 'user tutup');
}

module.exports = { openSession, act, close, hasSession, sessionCount, MAX_SESSIONS };
