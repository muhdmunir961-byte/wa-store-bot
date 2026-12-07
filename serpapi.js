// serpapi.js — carian Google / Google News melalui SerpApi, untuk bot WA
// Daftar 2026-12-07: akaun SerpApi Munn dah aktif (free plan).
// Free plan: 250 searches/bulan, max 50/jam, successful search saja dikira.
// Key simpan dalam .env sebagai SERPAPI_API_KEY — JANGAN paste key dalam chat / commit.
// Guna: searchGoogle('harga emas hari ini') atau searchNews('FOMC')
// Format output ikut gaya bot: plain text, minimal, tiada fancy font.
const axios = require('axios');

const API_KEY = process.env.SERPAPI_API_KEY || '';
const BASE_URL = 'https://serpapi.com/search.json';

function needKey() {
  return 'SERPAPI_API_KEY belum set dalam .env.\nIsi key dari serpapi.com/manage-api-key, lepas tu restart bot.';
}

async function searchSerpApi(params) {
  if (!API_KEY) return { error: needKey() };
  const res = await axios.get(BASE_URL, {
    params: { api_key: API_KEY, ...params },
    timeout: 20000,
  });
  return res.data;
}

// Carian Google biasa — pulangkan top organic results (tajuk + link + snippet)
async function searchGoogle(query, num = 5) {
  const data = await searchSerpApi({ engine: 'google', q: query, num });
  if (data.error) return { error: data.error };
  const results = (data.organic_results || []).slice(0, num).map((r) => ({
    title: r.title || '',
    link: r.link || '',
    snippet: r.snippet || '',
  }));
  return { query, results };
}

// Google News — berguna untuk scout Merlyn / semak berita Red Folder
async function searchNews(query, num = 5) {
  const data = await searchSerpApi({ engine: 'google_news', q: query, num });
  if (data.error) return { error: data.error };
  const results = (data.news_results || []).slice(0, num).map((r) => ({
    title: r.title || '',
    link: r.link || '',
    snippet: r.snippet || '',
    source: r.source?.name || '',
    date: r.date || '',
  }));
  return { query, results };
}

function formatResults({ query, results }) {
  if (!results.length) return `cari: ${query}\ntiada hasil.`;
  const lines = [`cari: ${query}`, ``];
  results.forEach((r, i) => {
    lines.push(`${i + 1}. ${r.title}`);
    if (r.source || r.date) lines.push(`   ${[r.source, r.date].filter(Boolean).join(' · ')}`);
    lines.push(`   ${r.link}`);
    if (r.snippet) lines.push(`   ${r.snippet.slice(0, 200)}`);
    lines.push(``);
  });
  lines.push(`guna .scarp <link> untuk scrape salah satu hasil di atas.`);
  return lines.join('\n').trim();
}

// Contoh wiring dalam index.js (tambah dalam handler command):
//   if (cmd === 'cari') {
//     const q = args.join(' ');
//     if (!q) return reply(`Guna: ${config.prefix}cari <soalan>`);
//     const out = await searchGoogle(q);
//     return reply(out.error || formatResults(out));
//   }
//   if (cmd === 'berita') {
//     const q = args.join(' ') || 'FOMC';
//     const out = await searchNews(q);
//     return reply(out.error || formatResults(out));
//   }

module.exports = { searchGoogle, searchNews, formatResults };
