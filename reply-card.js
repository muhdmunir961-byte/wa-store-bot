// reply-card.js — render satu reply penuh jadi SATU gambar kad (gaya bubble
// Muse): intro, panel code JSON schema bewarna, ayat hasil, gambar, kad
// file, soalan penutup. WhatsApp satu mesej satu jenis saja, jadi kad gambar
// ni cara paling dekat dengan "sekaligus" yang Munn wajibkan (2026-12-11).
const fs = require('fs');
const sharp = require('sharp');
const { CAT_COLORS } = require('./catalog-menu');

const COL = {
  bg: '#1f2428', panel: '#161a1e', txt: '#e6edf3', muted: '#8b949e',
  key: '#79c0ff', str: '#7ee787', num: '#ffa657', pun: '#8b949e',
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Wrap teks ikut lebar aksara anggaran.
function wrap(text, maxChars) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > maxChars) { lines.push(cur); cur = w; }
    else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) lines.push(cur);
  return lines;
}

// Baris schema berwarna dari objek (Map kekal susunan).
function schemaLines(obj) {
  const lines = [];
  const renderVal = (v, indent) => {
    if (v instanceof Map) return renderPairs([...v.entries()], indent);
    if (Array.isArray(v)) {
      if (v.every((x) => typeof x !== 'object')) {
        return ['[' + v.map((x) => (typeof x === 'number'
          ? `<tspan fill="${COL.num}">${x}</tspan>`
          : `<tspan fill="${strColor(x)}">${esc(JSON.stringify(x))}</tspan>`))
          .join(`<tspan fill="${COL.pun}">, </tspan>`) + `<tspan fill="${COL.pun}">]</tspan>`];
      }
      const out = [`<tspan fill="${COL.pun}">[</tspan>`];
      v.forEach((x, i) => {
        const sub = renderVal(x, indent + 2);
        sub[0] = ' '.repeat(indent + 2) + sub[0];
        if (i < v.length - 1) sub[sub.length - 1] += `<tspan fill="${COL.pun}">,</tspan>`;
        out.push(...sub);
      });
      out.push(' '.repeat(indent) + `<tspan fill="${COL.pun}">]</tspan>`);
      return out;
    }
    if (v && typeof v === 'object') return renderPairs(Object.entries(v), indent);
    if (typeof v === 'number') return [`<tspan fill="${COL.num}">${v}</tspan>`];
    return [`<tspan fill="${strColor(v)}">${esc(JSON.stringify(String(v)))}</tspan>`];
  };
  const renderPairs = (pairs, indent) => {
    const out = [`<tspan fill="${COL.pun}">{</tspan>`];
    pairs.forEach(([k, v], i) => {
      const sub = renderVal(v, indent + 2);
      sub[0] = ' '.repeat(indent + 2)
        + `<tspan fill="${COL.key}">${esc(JSON.stringify(k))}</tspan>`
        + `<tspan fill="${COL.pun}">: </tspan>` + sub[0];
      if (i < pairs.length - 1) sub[sub.length - 1] += `<tspan fill="${COL.pun}">,</tspan>`;
      out.push(...sub);
    });
    out.push(' '.repeat(indent) + `<tspan fill="${COL.pun}">}</tspan>`);
    return out;
  };
  const strColor = (s) => {
    const clean = String(s).replace(/^[^\w]+/, '').trim().toUpperCase();
    return CAT_COLORS[clean] || COL.str;
  };
  return renderVal(obj, 0);
}

// {intro, schema, hasil, closing, imagePath, fileName, fileSize}
// -> Buffer PNG kad penuh.
async function renderReplyCard({ intro, schema, hasil, closing, imagePath, fileName, fileSize, sources }) {
  const W = 900;
  const PAD = 36;
  const els = [];
  let y = PAD;
  const text = (s, yy, size = 27, fill = COL.txt, weight = 'normal') => {
    els.push(`<text x="${PAD}" y="${yy}" font-family="DejaVu Sans" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(s)}</text>`);
  };
  const para = (s, gapAfter = 52) => {
    for (const ln of wrap(s, 58)) { text(ln, y + 27); y += 38; }
    y += gapAfter - 38;
  };

  if (intro) para(intro);
  if (schema) {
    const lines = schemaLines(schema);
    const panelH = 24 + lines.length * 34 + 16;
    els.push(`<rect x="${PAD}" y="${y}" width="${W - PAD * 2}" height="${panelH}" rx="16" fill="${COL.panel}"/>`);
    let cy = y + 24;
    for (const ln of lines) {
      els.push(`<text x="${PAD + 22}" y="${cy + 24}" font-family="DejaVu Sans Mono" font-size="24" xml:space="preserve">${ln}</text>`);
      cy += 34;
    }
    y += panelH + 30;
  }
  if (hasil) para(hasil);
  if (imagePath) {
    // Punca bug .live 2026-12-11: screenshot JPEG di-embed sebagai
    // data:image/png — librsvg tolak senyap, kad nampak kosong. Jadi
    // normalize SEMUA imej ke JPEG sebenar dulu + sahkan metadata.
    // Gagal = tulis amaran dalam kad, bukan senyap.
    let prepared = null;
    let imgError = '';
    try {
      if (!fs.existsSync(imagePath)) throw new Error('fail imej tiada');
      const meta = await sharp(imagePath).metadata();
      if (!meta.width || !meta.height) throw new Error('imej tak sah');
      const buf = await sharp(imagePath)
        .rotate()
        .resize({ width: W - PAD * 2, withoutEnlargement: false })
        .jpeg({ quality: 82 })
        .toBuffer();
      const outMeta = await sharp(buf).metadata();
      prepared = { b64: buf.toString('base64'), w: outMeta.width, h: outMeta.height };
    } catch (e) {
      imgError = e.message || 'imej gagal dibaca';
    }
    if (prepared) {
      const imgW = W - PAD * 2;
      // Ikut nisbah asal (screenshot portrait nampak besar), cap 1100px.
      const imgH = Math.max(320, Math.min(1100, Math.round(imgW * prepared.h / prepared.w)));
      els.push(`<clipPath id="imgclip"><rect x="${PAD}" y="${y}" width="${imgW}" height="${imgH}" rx="16"/></clipPath>`);
      els.push(`<image x="${PAD}" y="${y}" width="${imgW}" height="${imgH}" preserveAspectRatio="xMidYMin slice" clip-path="url(#imgclip)" href="data:image/jpeg;base64,${prepared.b64}"/>`);
      y += imgH + 24;
    } else {
      els.push(`<rect x="${PAD}" y="${y}" width="${W - PAD * 2}" height="84" rx="14" fill="${COL.panel}"/>`);
      text(`⚠️ Gambar gagal dipapar: ${imgError}`.slice(0, 58), y + 52, 24, '#ffa657');
      y += 84 + 24;
    }
  }
  if (fileName) {
    const ext = (fileName.split('.').pop() || 'FILE').toUpperCase().slice(0, 4);
    els.push(`<rect x="${PAD}" y="${y}" width="${W - PAD * 2}" height="84" rx="14" fill="${COL.panel}"/>`);
    els.push(`<rect x="${PAD + 18}" y="${y + 18}" width="48" height="48" rx="8" fill="#2ea043"/>`);
    els.push(`<text x="${PAD + 24}" y="${y + 50}" font-family="DejaVu Sans" font-size="20" font-weight="bold" fill="#ffffff">${esc(ext)}</text>`);
    els.push(`<text x="${PAD + 84}" y="${y + 38}" font-family="DejaVu Sans" font-size="26" font-weight="bold" fill="${COL.txt}">${esc(fileName)}</text>`);
    els.push(`<text x="${PAD + 84}" y="${y + 68}" font-family="DejaVu Sans" font-size="22" fill="${COL.muted}">${esc(fileSize || '')}</text>`);
    y += 84 + 34;
  }
  if (closing) para(closing, 38);
  if (Array.isArray(sources) && sources.length) {
    y += 6;
    els.push(`<line x1="${PAD}" y1="${y}" x2="${W - PAD}" y2="${y}" stroke="#30363d" stroke-width="1"/>`);
    y += 18;
    text('Sources', y + 24, 24, COL.txt, 'bold');
    y += 44;
    for (const s of sources.slice(0, 7)) {
      const title = String(s.title || s.url || '');
      const domain = (() => { try { return new URL(s.url).hostname; } catch { return ''; } })();
      els.push(`<circle cx="${PAD + 16}" cy="${y + 16}" r="15" fill="none" stroke="${COL.muted}" stroke-width="2"/>`);
      els.push(`<ellipse cx="${PAD + 16}" cy="${y + 16}" rx="7" ry="15" fill="none" stroke="${COL.muted}" stroke-width="1.5"/>`);
      els.push(`<line x1="${PAD + 1}" y1="${y + 16}" x2="${PAD + 31}" y2="${y + 16}" stroke="${COL.muted}" stroke-width="1.5"/>`);
      const t = title.length > 52 ? title.slice(0, 51) + '…' : title;
      els.push(`<text x="${PAD + 48}" y="${y + 16}" font-family="DejaVu Sans" font-size="23" fill="${COL.txt}">${esc(t)}</text>`);
      if (domain) els.push(`<text x="${PAD + 48}" y="${y + 42}" font-family="DejaVu Sans" font-size="20" fill="${COL.muted}">${esc(domain)}</text>`);
      y += 58;
    }
    y += 4;
  }

  const H = y + PAD - 10;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">`
    + `<rect width="100%" height="100%" rx="24" fill="${COL.bg}"/>`
    + els.join('') + '</svg>';
  return sharp(Buffer.from(svg)).png().toBuffer();
}


// Sesi kad per orang (10 minit): untuk butang "Gambar asal" / "Teks penuh"
// bawah kad — user nak tengok/copy kandungan sebenar, bukan gambar saja.
const cardSessions = new Map();
function setCardSession(sender, data) {
  cardSessions.set(sender, { ...data, at: Date.now() });
}
function getCardSession(sender) {
  const s = cardSessions.get(sender);
  if (!s || Date.now() - s.at > 10 * 60 * 1000) return null;
  return s;
}

module.exports = { renderReplyCard, setCardSession, getCardSession };
