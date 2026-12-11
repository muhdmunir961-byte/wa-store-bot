// .browse — buka page public: title + teks utama + screenshot.
// Keselamatan: http/https public sahaja, block localhost/private/metadata,
// had saiz + timeout, tiada login/paywall bypass.
const dns = require('dns').promises;
const net = require('net');

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 169 && b === 254) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === '::1' || v.startsWith('fe80') || v.startsWith('fc') || v.startsWith('fd') || v === '::';
}

async function assertPublicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error('URL tak sah'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('Hanya http/https');
  const host = u.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) throw new Error('Host private disekat');
  if (net.isIP(host)) { if (isPrivateIp(host)) throw new Error('IP private disekat'); return u; }
  const addrs = await dns.lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new Error('Domain tak dapat resolve');
  if (addrs.some((a) => isPrivateIp(a.address))) throw new Error('Domain resolve ke IP private, disekat');
  return u;
}

function stripHtml(html) {
  const title = (html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || '';
  const desc = (html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) || [])[1] || '';
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ').trim();
  return { title: title.trim(), desc: desc.trim(), text: body };
}

async function fetchPage(rawUrl) {
  const u = await assertPublicUrl(rawUrl);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(u.href, {
      signal: ctrl.signal, redirect: 'follow',
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; MeyrnBot/1.0)', accept: 'text/html' },
    });
    await assertPublicUrl(res.url); // redirect tak boleh lari ke private
    const type = res.headers.get('content-type') || '';
    if (!/text\/html|text\/plain/.test(type)) throw new Error(`Jenis kandungan tak disokong: ${type.split(';')[0]}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 2 * 1024 * 1024) throw new Error('Page terlalu besar (>2MB)');
    const { title, desc, text } = stripHtml(buf.toString('utf8'));
    return { url: res.url, status: res.status, title: title || u.hostname, desc, text: text.slice(0, 4000), words: text.split(/\s+/).length };
  } finally { clearTimeout(timer); }
}

async function screenshot(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(`https://image.thum.io/get/width/1000/${url}`, { signal: ctrl.signal });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 5000 && buf.length < 5 * 1024 * 1024 ? buf : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

module.exports = { assertPublicUrl, fetchPage, screenshot, stripHtml, isPrivateIp };
