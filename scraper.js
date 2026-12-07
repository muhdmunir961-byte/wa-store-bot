// scraper.js — scraping statik (axios + cheerio) & dinamik (puppeteer)
const axios = require('axios');
const cheerio = require('cheerio');
const puppeteer = require('puppeteer');
const config = require('./config');

function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function pickText($, selectors) {
  for (const sel of selectors) {
    // meta tag
    if (sel.startsWith('meta')) {
      const val = $(sel).attr('content');
      if (val) return clean(val);
      continue;
    }
    const el = $(sel).first();
    if (el.length) {
      const val = el.attr('content') || el.text();
      if (clean(val)) return clean(val);
    }
  }
  return '';
}

function extractImages($, url) {
  const out = [];
  const add = (src) => {
    if (!src || typeof src !== 'string') return;
    src = src.trim().split(' ')[0];
    if (!src || src.startsWith('data:')) return;
    try { src = new URL(src, url).href; } catch { return; }
    if (!/^https?:\/\//i.test(src)) return;
    if (!out.includes(src)) out.push(src);
  };
  add($('meta[property="og:image"]').attr('content'));
  add($('meta[name="twitter:image"]').attr('content'));
  $('img').each((i, el) => {
    if (out.length >= 5) return false;
    add($(el).attr('src') || $(el).attr('data-src') || $(el).attr('data-lazy-src'));
  });
  return out;
}

function extractFromHtml(html, url, selectors = {}) {
  const $ = cheerio.load(html);
  const merged = {
    title: selectors.title || config.defaultSelectors.title,
    price: selectors.price || config.defaultSelectors.price,
    description: selectors.description || config.defaultSelectors.description,
  };
  // Benarkan selector string tunggal atau array
  const norm = (v) => (Array.isArray(v) ? v : [v]);

  const images = extractImages($, url);
  const data = {
    url,
    title: pickText($, norm(merged.title)),
    price: pickText($, norm(merged.price)),
    description: pickText($, norm(merged.description)),
    image: images[0] || '',
    images,
  };

  // Field custom lain, contoh: stock, rating, dll
  for (const [key, sel] of Object.entries(selectors)) {
    if (['title', 'price', 'description'].includes(key)) continue;
    data[key] = pickText($, norm(sel));
  }

  // Fallback: kalau title kosong, ambil <title>
  if (!data.title) data.title = clean($('title').text());
  return data;
}

async function scrapeStatic(url, selectors = {}) {
  const res = await axios.get(url, {
    headers: { 'User-Agent': config.userAgent, Accept: 'text/html' },
    timeout: 20000,
    maxRedirects: 5,
  });
  return extractFromHtml(res.data, url, selectors);
}

// Untuk website JavaScript-heavy (React / SPA / Shopee / dll)
async function scrapeDynamic(url, selectors = {}) {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  try {
    const page = await browser.newPage();
    await page.setUserAgent(config.userAgent);
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
    // Bagi masa untuk JS render
    await new Promise((r) => setTimeout(r, 2000));
    const html = await page.content();
    return extractFromHtml(html, url, selectors);
  } finally {
    await browser.close();
  }
}

// Cuba statik dulu (laju), kalau data kosong, cuba dinamik
async function scrape(url, selectors = {}, { dynamic = false } = {}) {
  if (dynamic) return scrapeDynamic(url, selectors);
  const data = await scrapeStatic(url, selectors);
  const hasData = data.title || data.price || data.description;
  if (hasData) return data;
  return scrapeDynamic(url, selectors);
}

function formatResult(data) {
  // Gaya minimal (teks biasa saja) — ikut pilihan Kjj 2026-11-25.
  const lines = [`${data.title || 'tiada tajuk'}`, ``, `link: ${data.url}`];
  if (data.price) lines.push(`harga: ${data.price}`);
  if (data.description) {
    const desc =
      data.description.length > 500
        ? data.description.slice(0, 500) + '…'
        : data.description;
    lines.push(``, `${desc}`);
  }
  if (data.images && data.images.length) {
    lines.push(``, `gambar (${data.images.length}):`);
    data.images.forEach((u, i) => lines.push(`${i + 1}. ${u}`));
  }
  // Field custom
  for (const [key, val] of Object.entries(data)) {
    if (['url', 'title', 'price', 'description', 'image', 'images'].includes(key)) continue;
    if (val) lines.push(`${key}: ${val}`);
  }
  return lines.join('\n');
}

// Selesaikan <target> dalam .scarp <url> <target>
// - kosong / semua / all -> semua field
// - harga / tajuk / deskripsi / stok / dll -> field tersebut (alias dalam config.js)
// - .nama-class / #id / [attr] -> CSS selector terus, ambil teks elemen tu
// - perkataan lain -> cuba sebagai nama field custom dalam config.js
function resolveTarget(rawTarget) {
  if (!rawTarget) return { type: 'all' };
  const raw = String(rawTarget).trim();
  const lower = raw.toLowerCase();
  const alias = config.targetAliases?.[lower];
  if (alias === 'all') return { type: 'all' };
  if (alias) return { type: 'field', field: alias };
  if (/^[.#\[]/.test(raw) || raw.includes('>') || raw.includes(':')) {
    return { type: 'selector', selector: raw };
  }
  return { type: 'field', field: lower };
}

function extractSelector(html, selector) {
  const $ = cheerio.load(html);
  const els = $(selector);
  if (!els.length) return '';
  const vals = [];
  els.each((i, el) => {
    if (i >= 5) return false;
    const t = clean($(el).text() || $(el).attr('content') || '');
    if (t) vals.push(t);
  });
  return vals.join(' | ');
}

async function fetchHtml(url, dynamic = false) {
  if (!dynamic) {
    const res = await axios.get(url, {
      headers: { 'User-Agent': config.userAgent, Accept: 'text/html' },
      timeout: 20000,
      maxRedirects: 5,
    });
    return res.data;
  }
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  try {
    const page = await browser.newPage();
    await page.setUserAgent(config.userAgent);
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
    await new Promise((r) => setTimeout(r, 2000));
    return await page.content();
  } finally {
    await browser.close();
  }
}

async function scrapeTarget(url, rawTarget, siteSelectors = {}, opts = {}) {
  const resolved = resolveTarget(rawTarget);
  if (resolved.type === 'all') {
    const data = await scrape(url, siteSelectors, opts);
    return { data, text: formatResult(data) };
  }
  if (resolved.type === 'selector') {
    const html = await fetchHtml(url, opts.dynamic);
    const value = extractSelector(html, resolved.selector);
    return {
      data: { url, [resolved.selector]: value },
      text: value
        ? `${resolved.selector}\nlink: ${url}\n\n${value}`
        : `selector ${resolved.selector} tak jumpa dalam ${url}`,
    };
  }
  // field
  const data = await scrape(url, siteSelectors, opts);
  const value = data[resolved.field];
  if (value) {
    return {
      data,
      text: `${resolved.field}\nlink: ${url}\n\n${value}`,
    };
  }
  // Field custom tak ada dalam data biasa — cuba selector generik
  // contoh: .scarp <url> stok -> cuba [class*="stok"], [id*="stok"]
  const html = await fetchHtml(url, opts.dynamic);
  const fallback = extractSelector(
    html,
    `[class*="${resolved.field}"], [id*="${resolved.field}"]`
  );
  return {
    data,
    text: fallback
      ? `${resolved.field}\nlink: ${url}\n\n${fallback}`
      : `target '${resolved.field}' tak jumpa.\ncuba: semua, tajuk, harga, deskripsi, stok - atau bagi CSS selector, contoh: .product-price`,
  };
}

module.exports = { scrape, scrapeStatic, scrapeDynamic, formatResult, scrapeTarget, resolveTarget };
