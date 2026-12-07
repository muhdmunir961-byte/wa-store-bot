// loker.js — cari lowongan kerja terkini (Malaysia + Indonesia).
// Sumber sebenar saja: carian DuckDuckGo HTML (free, no key) atas portal
// kerja awam (JobStreet, Indeed, LinkedIn, Glints, Karir, JobStreet ID).
// JANGAN reka jawatan/syarikat/gaji/link — setiap listing mesti dari hasil
// carian sebenar dengan link. Kalau carian live gagal/kosong, bot bagi link
// carian rasmi sebagai fallback, bukan fake listing.
const cheerio = require('cheerio');

// html.duckduckgo.com bagi HTTP 202 kosong dari VM ni (bot-check) —
// lite.duckduckgo.com pula bagi 200 + hasil sebenar. Guna lite.
const DDG_HTML = 'https://lite.duckduckgo.com/lite/?q=';

function cleanDdgUrl(href) {
  if (!href) return '';
  try {
    // DDG redirect: //duckduckgo.com/l/?uddg=<url-encoded>&rut=...
    const u = new URL(href.startsWith('//') ? 'https:' + href : href, 'https://duckduckgo.com');
    const uddg = u.searchParams.get('uddg');
    if (uddg) return decodeURIComponent(uddg);
    if (u.hostname === 'duckduckgo.com') return '';
    return u.toString();
  } catch { return href; }
}

function domainOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

async function ddgSearch(query, limit = 5) {
  // DDG bagi 202 bot-check kalau Accept-Encoding ada 'br' (default undici/axios)
  // — header minimal + identity saja dapat 200 + hasil sebenar.
  const res = await fetch(DDG_HTML + encodeURIComponent(query), {
    headers: {
      'User-Agent': 'Mozilla/5.0',
      'Accept': 'text/html,application/xhtml+xml',
      'Accept-Encoding': 'identity',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`carian gagal (HTTP ${res.status})`);
  const html = await res.text();
  const $ = cheerio.load(html);
  const out = [];
  $('a.result-link').each((_, el) => {
    if (out.length >= limit) return;
    const url = cleanDdgUrl($(el).attr('href'));
    const title = $(el).text().trim().replace(/\s+/g, ' ');
    if (!url || !title) return;
    // snippet: td.result-snippet dalam row selepas link
    const snippet = $(el).closest('tr').next('tr').find('.result-snippet').text().trim().replace(/\s+/g, ' ').slice(0, 160);
    out.push({ title, url, snippet, source: domainOf(url) });
  });
  return out;
}

// query builder: keyword + kota -> dua carian (MY + ID), gabung + dedup ikut URL
async function searchLoker({ keyword = '', kota = '' }) {
  const kw = [keyword, kota].filter(Boolean).join(' ').trim();
  const queries = kw
    ? [`lowongan kerja ${kw}`, `jawatan kosong ${kw}`]
    : ['lowongan kerja terbaru Indonesia', 'jawatan kosong Malaysia terkini'];
  const seen = new Set();
  const results = [];
  for (const q of queries) {
    try {
      const list = await ddgSearch(q, 5);
      for (const r of list) {
        if (seen.has(r.url)) continue;
        seen.add(r.url);
        results.push(r);
      }
    } catch {}
    if (results.length >= 8) break;
  }
  return results.slice(0, 8);
}

function formatList(results, kwLabel) {
  const lines = results.map((r, i) => {
    const t = r.title.length > 90 ? r.title.slice(0, 90) + '…' : r.title;
    return `${i + 1}. ${t}\n   [${r.source}] ${r.url}${r.snippet ? `\n   ${r.snippet}` : ''}`;
  });
  return `💼 Loker${kwLabel ? ` — ${kwLabel}` : ' terkini (MY + ID)'}:\n\n${lines.join('\n\n')}\n\nReply nombor (contoh: 2) untuk detail + link apply, atau reply keyword lain untuk cari lagi.`;
}

function fallbackLinks(kw) {
  const q = encodeURIComponent(kw || 'kerja');
  return `Carian live tak dapat buat masa ni. Cari terus kat portal rasmi:\n\n- JobStreet MY: https://www.jobstreet.com.my/jobs?keywords=${q}\n- JobStreet ID: https://www.jobstreet.co.id/id/job-search/${q}-jobs/\n- Indeed MY: https://my.indeed.com/jobs?q=${q}\n- Indeed ID: https://id.indeed.com/jobs?q=${q}\n- LinkedIn: https://www.linkedin.com/jobs/search/?keywords=${q}\n- Glints ID: https://glints.com/id/jobs?query=${q}\n- Karir: https://karir.com/search?q=${q}`;
}

module.exports = { searchLoker, formatList, fallbackLinks, ddgSearch };
