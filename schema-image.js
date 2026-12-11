// schema-image.js — render JSON schema jadi gambar PNG bewarna (syntax
// highlight gaya code editor). Teks WA tak boleh bewarna, jadi menu/katalog
// dihantar sebagai gambar + butang (Munn, 2026-12-11: "text tu bewarna").
const sharp = require('sharp');
const { CAT_COLORS } = require('./catalog-menu');

const COL = {
  bg: '#0d1117',
  key: '#79c0ff',
  str: '#7ee787',
  num: '#ffa657',
  pun: '#8b949e',
  txt: '#e6edf3',
  dot: '#3fb950',
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const span = (s, color) => `<tspan fill="${color}">${esc(s)}</tspan>`;

// Warna string ikut isi: nama module ikut warna kategori, status dot hijau.
function stringColor(s) {
  const clean = String(s).replace(/^[^\w]+/, '').trim().toUpperCase();
  if (CAT_COLORS[clean]) return CAT_COLORS[clean];
  return COL.str;
}

// Hasilkan baris-baris tspan berwarna dari objek schema (Map kekal susunan).
function valueLines(v, indent) {
  if (v instanceof Map) return pairsLines([...v.entries()], indent);
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x !== 'object')) {
      const item = (x) => (typeof x === 'number'
        ? span(String(x), COL.num)
        : span(JSON.stringify(x), stringColor(x)));
      if (v.length <= 4) {
        return [span('[', COL.pun) + v.map(item).join(span(', ', COL.pun)) + span(']', COL.pun)];
      }
      // List panjang: 3 item sebaris supaya gambar tak terlalu lebar.
      const lines = [span('[', COL.pun)];
      for (let i = 0; i < v.length; i += 3) {
        const chunk = v.slice(i, i + 3);
        const last = i + 3 >= v.length;
        lines.push(' '.repeat(indent + 2)
          + chunk.map(item).join(span(', ', COL.pun))
          + (last ? '' : span(',', COL.pun)));
      }
      lines.push(' '.repeat(indent) + span(']', COL.pun));
      return lines;
    }
    const lines = [span('[', COL.pun)];
    v.forEach((x, i) => {
      const sub = valueLines(x, indent + 2);
      sub[0] = ' '.repeat(indent + 2) + sub[0];
      if (i < v.length - 1) sub[sub.length - 1] += span(',', COL.pun);
      lines.push(...sub);
    });
    lines.push(' '.repeat(indent) + span(']', COL.pun));
    return lines;
  }
  if (v && typeof v === 'object') return pairsLines(Object.entries(v), indent);
  if (typeof v === 'number') return [span(String(v), COL.num)];
  // String biasa; "online 🟢" — dot hijau berasingan
  const s = String(v);
  if (s.endsWith(' 🟢')) {
    return [span(JSON.stringify(s.slice(0, -3)), COL.str) + ' ' + span('●', COL.dot)];
  }
  return [span(JSON.stringify(s), stringColor(s))];
}

function pairsLines(pairs, indent) {
  const lines = [span('{', COL.pun)];
  pairs.forEach(([k, v], i) => {
    const sub = valueLines(v, indent + 2);
    sub[0] = ' '.repeat(indent + 2) + span(JSON.stringify(k), COL.key) + span(': ', COL.pun) + sub[0];
    if (i < pairs.length - 1) sub[sub.length - 1] += span(',', COL.pun);
    lines.push(...sub);
  });
  lines.push(' '.repeat(indent) + span('}', COL.pun));
  return lines;
}

// Anggaran panjang teks baris (buang tag tspan) untuk lebar gambar.
function plainLen(line) {
  return line.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').length;
}

const cache = new Map();
async function renderSchemaImage(obj, cacheKey) {
  if (cacheKey && cache.has(cacheKey)) return cache.get(cacheKey);
  const lines = valueLines(obj, 0);
  const FS = 34;
  const LH = 46;
  const PAD = 48;
  const charW = FS * 0.602; // DejaVu Sans Mono advance ~0.602em
  const maxChars = Math.max(...lines.map(plainLen));
  const W = Math.ceil(PAD * 2 + maxChars * charW);
  const H = PAD * 2 + LH * lines.length;
  const els = lines.map((ln, i) =>
    `<text x="${PAD}" y="${PAD + LH * i + FS}" xml:space="preserve">${ln}</text>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">`
    + `<rect width="100%" height="100%" rx="28" fill="${COL.bg}"/>`
    + `<g font-family="DejaVu Sans Mono" font-size="${FS}" fill="${COL.txt}">`
    + els.join('') + '</g></svg>';
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  if (cacheKey) {
    if (cache.size > 40) cache.clear();
    cache.set(cacheKey, buf);
  }
  return buf;
}

module.exports = { renderSchemaImage };
