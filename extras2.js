// extras2.js — batch 2-7 API helpers, semua FREE / no-key / open-source.
//   .movie    Wikipedia REST summary (imdbot gagal error 103, OMDb perlu key)
//   .meme     meme-api.com (free, no key)
//   .wallpaper picsum.photos (free, no key; fetch ikut redirect)
//   .cuaca    Open-Meteo geocoding + forecast (free, no key; had harian
//             kadang habis dari IP ini — error akan disampaikan plainly)
//   .berita   rss2json + Free Malaysia Today RSS (free tier, no key)
//   .qr       api.qrserver.com (free, no key)
//   .kira     calculator selamat (regex sahaja, tiada eval)
//   .tts      Google Translate TTS unofficial (free, no key)
//   .jadual/.jadwal  Aladhan timingsByCity (free, no key)
//   .horoskop horoscope-app-api.vercel.app (free, no key)
//   .short    is.gd (free, no key)
//   .joke     JokeAPI v2 (official-joke-api 503 dari VM ini)
//   .quote    dummyjson quotes (quotable.io tak boleh capai dari VM ini)
//   .crypto   CoinGecko simple price (Binance block dari lokasi ini)
//   .kurs     open.er-api.com (free, no key)
//   .resep    TheMealDB search (free, no key; nama makanan English lebih tepat)
//   .cari     DuckDuckGo Instant Answer (fallback bila SerpApi takde key)
//   .emas     XAUS spot API (free, no key; fallback Standard Bullion USD/oz -> MYR)
//   .cuacaindo BMKG prakiraan-cuaca (free, no key; 20 kota Indo, adm4 verified live)
//   .anime    Wikipedia EN + ID (AniList blocked, Jikan unreachable dari VM ini)
const fs = require('fs');
const path = require('path');

async function fetchJson(url, timeoutMs = 15000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { 'User-Agent': 'MeyrnBot/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// ---------- .movie (Wikipedia) ----------
async function getMovie(title) {
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
  const d = await fetchJson(url);
  if (!d || d.type === 'disambiguation' || !d.extract) throw new Error(`filem "${title}" tak jumpa`);
  return { title: d.title, desc: d.description || '', extract: d.extract.slice(0, 900), url: d.content_urls?.desktop?.page || '' };
}

// ---------- .meme ----------
async function getMeme(subreddit) {
  const url = subreddit ? `https://meme-api.com/gimme/${encodeURIComponent(subreddit)}` : 'https://meme-api.com/gimme';
  const d = await fetchJson(url);
  if (!d.url) throw new Error('meme tak jumpa, cuba lagi');
  return { title: d.title || 'meme', url: d.url, nsfw: !!d.nsfw };
}

// ---------- .wallpaper ----------
async function getWallpaper() {
  // picsum redirect ke URL gambar sebenar — fetch ikut redirect, ambil final URL
  const res = await fetch('https://picsum.photos/1080/1920', { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error('wallpaper gagal, cuba lagi');
  return { url: res.url, author: '' };
}

// ---------- .cuaca ----------
const WEATHER_CODE = { 0: 'Cerah', 1: 'Cerah sikit', 2: 'Berawan sikit', 3: 'Mendung', 45: 'Berkabus', 48: 'Berkabus berais', 51: 'Gerimis ringan', 53: 'Gerimis', 55: 'Gerimis lebat', 61: 'Hujan ringan', 63: 'Hujan', 65: 'Hujan lebat', 71: 'Salji ringan', 80: 'Hujan renyai', 81: 'Hujan', 82: 'Hujan lebat', 95: 'Ribut petir' };
async function getWeather(city) {
  const geo = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`);
  const place = (geo.results || [])[0];
  if (!place) throw new Error(`bandar "${city}" tak jumpa`);
  const w = await fetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m`);
  if (w.error) throw new Error('had harian cuaca habis — cuba esok');
  const c = w.current;
  return { name: place.name, country: place.country || '', temp: c.temperature_2m, humidity: c.relative_humidity_2m, wind: c.wind_speed_10m, desc: WEATHER_CODE[c.weather_code] || `kod ${c.weather_code}` };
}

// ---------- .berita (free RSS fallback) ----------
async function getNewsFree() {
  const d = await fetchJson('https://api.rss2json.com/v1/api.json?rss_url=https://www.freemalaysiatoday.com/feed/');
  const items = (d.items || []).slice(0, 5);
  if (!items.length) throw new Error('berita tak dapat, cuba lagi');
  return items.map((i, n) => `${n + 1}. ${i.title}\n   ${i.link}`).join('\n');
}

// ---------- .qr ----------
function qrUrl(text) { return `https://api.qrserver.com/v1/create-qr-code/?size=512x512&data=${encodeURIComponent(text)}`; }

// ---------- .kira (selamat, tiada eval) ----------
function calc(expr) {
  const clean = String(expr || '').replace(/\s+/g, '').replace(/x/gi, '*').replace(/÷/g, '/').replace(/,/g, '.');
  if (!/^[0-9+\-*/().%]+$/.test(clean) || !clean) throw new Error('ungkapan tak sah — guna nombor dan + - * / ( ) % saja');
  if (/\*\*|\/\/|\(\)/.test(clean)) throw new Error('ungkapan tak sah');
  // Parser selamat: shunting-yard kecil untuk + - * / % ( )
  const tokens = clean.match(/(\d+\.?\d*|\+|-|\*|\/|%|\(|\))/g);
  if (!tokens || tokens.join('') !== clean) throw new Error('ungkapan tak sah');
  let pos = 0;
  function parseExpr() { let v = parseTerm(); while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) { const op = tokens[pos++]; const r = parseTerm(); v = op === '+' ? v + r : v - r; } return v; }
  function parseTerm() { let v = parseFactor(); while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/' || tokens[pos] === '%')) { const op = tokens[pos++]; const r = parseFactor(); if ((op === '/' || op === '%') && r === 0) throw new Error('bahagi sifar tak boleh'); v = op === '*' ? v * r : op === '/' ? v / r : v % r; } return v; }
  function parseFactor() {
    if (tokens[pos] === '-') { pos++; return -parseFactor(); }
    if (tokens[pos] === '+') { pos++; return parseFactor(); }
    if (tokens[pos] === '(') { pos++; const v = parseExpr(); if (tokens[pos] !== ')') throw new Error('kurungan tak tutup'); pos++; return v; }
    const t = tokens[pos++];
    if (!/^\d+\.?\d*$/.test(t)) throw new Error('ungkapan tak sah');
    return parseFloat(t);
  }
  const result = parseExpr();
  if (pos !== tokens.length || !isFinite(result)) throw new Error('ungkapan tak sah');
  return result;
}

// ---------- .tts ----------
async function getTts(text, lang = 'ms') {
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text)}&tl=${lang}&client=tw-ob`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error('TTS gagal, cuba lagi');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 500) throw new Error('TTS gagal, cuba lagi');
  return buf;
}

// ---------- .jadual / .jadwal (Aladhan) ----------
async function getPrayerTimes(city, country) {
  const d = await fetchJson(`https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(city)}&country=${encodeURIComponent(country)}&method=8`);
  const t = d.data.timings;
  return { date: d.data.date.readable, hijri: d.data.date.hijri.date, timings: { Subuh: t.Fajr, Syuruk: t.Sunrise, Zohor: t.Dhuhr, Asar: t.Asr, Maghrib: t.Maghrib, Isyak: t.Isha } };
}

// ---------- .horoskop ----------
const SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
async function getHoroscope(sign) {
  const s = String(sign || '').toLowerCase();
  if (!SIGNS.includes(s)) throw new Error(`zodiak tak sah — pilih: ${SIGNS.join(', ')}`);
  const d = await fetchJson(`https://horoscope-app-api.vercel.app/api/v1/get-horoscope/daily?sign=${s}&day=today`);
  if (!d.data?.horoscope) throw new Error('horoskop tak dapat, cuba lagi');
  return { sign: d.data.sign, date: d.data.date, text: d.data.horoscope };
}

// ---------- .short ----------
async function shorten(url) {
  if (!/^https?:\/\//i.test(url)) throw new Error('link tak sah — mula dengan http:// atau https://');
  const d = await fetchJson(`https://is.gd/create.php?format=json&url=${encodeURIComponent(url)}`);
  if (!d.shorturl) throw new Error('pendekkan link gagal, cuba lagi');
  return d.shorturl;
}

// ---------- .joke ----------
async function getJoke() {
  const d = await fetchJson('https://v2.jokeapi.dev/joke/Any?type=single&lang=en&blacklistFlags=nsfw,religious,racist,sexist');
  if (d.error || !d.joke) throw new Error('jenaka tak dapat, cuba lagi');
  return d.joke;
}

// ---------- .quote ----------
async function getQuote() {
  try {
    const d = await fetchJson('https://dummyjson.com/quotes/random');
    if (d.quote) return { text: d.quote, author: d.author || 'Anonim' };
    throw new Error('x');
  } catch {
    const d = await fetchJson('https://zenquotes.io/api/random');
    if (Array.isArray(d) && d[0]?.q) return { text: d[0].q, author: d[0].a || 'Anonim' };
    throw new Error('quote tak dapat, cuba lagi');
  }
}

// ---------- .crypto (CoinGecko) ----------
const COINS = { btc: 'bitcoin', eth: 'ethereum', sol: 'solana', xrp: 'ripple', doge: 'dogecoin', ada: 'cardano', bnb: 'binancecoin', usdt: 'tether', ltc: 'litecoin', trx: 'tron', avax: 'avalanche-2', dot: 'polkadot', link: 'chainlink', near: 'near', ton: 'toncoin', shib: 'shiba-inu', pepe: 'pepe' };
async function getCrypto(sym) {
  const id = COINS[String(sym || 'btc').toLowerCase()] || String(sym || 'btc').toLowerCase();
  const d = await fetchJson(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(id)}&vs_currencies=usd,myr&include_24hr_change=true`);
  const c = d[id];
  if (!c) throw new Error(`coin "${sym}" tak jumpa — cuba: ${Object.keys(COINS).join(', ')}`);
  return { id, usd: c.usd, myr: c.myr, change24h: c.usd_24h_change };
}

// ---------- .kurs ----------
async function getRate(base) {
  const b = String(base || 'USD').toUpperCase();
  const d = await fetchJson(`https://open.er-api.com/v6/latest/${b}`);
  if (d.result !== 'success' || !d.rates) throw new Error(`matawang "${b}" tak sah`);
  return { base: b, myr: d.rates.MYR, usd: d.rates.USD, eur: d.rates.EUR, sgd: d.rates.SGD, idr: d.rates.IDR };
}

// ---------- .resep (TheMealDB) ----------
async function getRecipe(q) {
  const d = await fetchJson(`https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(q)}`);
  const m = (d.meals || [])[0];
  if (!m) throw new Error(`resep "${q}" tak jumpa — cuba nama makanan English (contoh: chicken, beef, pasta)`);
  const ing = [];
  for (let i = 1; i <= 20 && ing.length < 8; i++) {
    const item = m[`strIngredient${i}`], measure = m[`strMeasure${i}`];
    if (item && item.trim()) ing.push(`${measure ? measure.trim() + ' ' : ''}${item.trim()}`);
  }
  return { name: m.strMeal, area: m.strArea || '', category: m.strCategory || '', ingredients: ing, instructions: (m.strInstructions || '').slice(0, 700), thumb: m.strMealThumb || '', source: m.strSource || '' };
}

// ---------- .cari fallback (DuckDuckGo) ----------
async function searchDDG(q) {
  const d = await fetchJson(`https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`);
  const out = [];
  if (d.AbstractText) out.push(d.AbstractText.slice(0, 500));
  (d.RelatedTopics || []).slice(0, 3).forEach((t) => { if (t.Text) out.push(t.Text.slice(0, 200)); });
  if (!out.length) throw new Error(`tak jumpa apa-apa untuk "${q}"`);
  return out.join('\n\n');
}

// ---------- .emas / .gold (XAUS, free, no key) ----------
async function getGoldPrice() {
  try {
    const d = await fetchJson('https://xaus.com/api/v1/spot?currency=MYR&unit=gram');
    if (d?.xau?.price) return { perGramMyr: d.xau.price, spotUsdOz: d.spot_usd_oz, source: 'xaus.com' };
    throw new Error('x');
  } catch {
    // Fallback: Standard Bullion USD/oz -> MYR/gram (1 troy oz = 31.1035 g)
    const d = await fetchJson('https://standardbullion.com/spot-prices.json');
    const xau = (d.metals || []).find((m) => m.symbol === 'XAU');
    if (!xau?.ask) throw new Error('harga emas tak dapat, cuba lagi');
    const r = await fetchJson('https://open.er-api.com/v6/latest/USD');
    const myr = r?.rates?.MYR;
    if (!myr) throw new Error('harga emas tak dapat, cuba lagi');
    return { perGramMyr: (xau.ask / 31.1035) * myr, spotUsdOz: xau.ask, source: 'standardbullion.com' };
  }
}

// ---------- .cuaca indo (BMKG, free, no key) ----------
// adm4 codes verified live 2026-12-07 via api.bmkg.go.id/publik/prakiraan-cuaca
const BMKG_CITIES = {
  jakarta: '31.71.01.1001', 'jakarta pusat': '31.71.01.1001', 'jakarta selatan': '31.74.01.1001',
  'jakarta barat': '31.73.01.1001', 'jakarta timur': '31.75.01.1001', 'jakarta utara': '31.72.01.1001',
  bandung: '32.73.01.1001', bekasi: '32.75.01.1001', bogor: '32.71.01.1001',
  depok: '32.76.03.1001', tangerang: '36.71.01.1001', surabaya: '35.78.01.1001',
  medan: '12.71.01.1001', yogyakarta: '34.71.01.1001', jogja: '34.71.01.1001',
  semarang: '33.74.01.1001', makassar: '73.71.01.1001', palembang: '16.71.01.1001',
  denpasar: '51.71.01.1001', bali: '51.71.01.1001', balikpapan: '64.71.01.1001',
  pekanbaru: '14.71.02.1001', batam: '21.71.02.1001',
};
async function getWeatherBmkg(city) {
  const key = String(city || 'jakarta').toLowerCase().trim();
  const adm4 = BMKG_CITIES[key];
  if (!adm4) {
    const supported = Object.keys(BMKG_CITIES).filter((k) => !k.includes(' '));
    throw new Error(`kota "${city}" takde dalam senarai BMKG — cuba: ${supported.join(', ')}`);
  }
  const d = await fetchJson(`https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=${adm4}`);
  if (!d?.lokasi || !d?.data?.length) throw new Error('cuaca BMKG tak dapat, cuba lagi');
  const entries = d.data.flatMap((b) => b.cuaca || []).flat().filter((e) => e && e.local_datetime);
  if (!entries.length) throw new Error('cuaca BMKG tak dapat, cuba lagi');
  const now = Date.now();
  const e = entries.find((x) => new Date(`${x.local_datetime.replace(' ', 'T')}+07:00`).getTime() >= now - 3600000) || entries[0];
  return {
    name: d.lokasi.kotkab || city, kecamatan: d.lokasi.kecamatan || '', provinsi: d.lokasi.provinsi || '',
    temp: e.t, desc: e.weather_desc || '', humidity: e.hu, wind: e.ws, localTime: e.local_datetime || '',
  };
}

// ---------- .anime (Wikipedia EN + ID; AniList blocked, Jikan unreachable dari VM ini) ----------
async function getAnime(title) {
  for (const host of ['en.wikipedia.org', 'id.wikipedia.org']) {
    try {
      const d = await fetchJson(`https://${host}/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
      if (d?.type === 'disambiguation' || !d?.extract) continue;
      return { title: d.title, desc: d.description || '', extract: d.extract.slice(0, 900), url: d.content_urls?.desktop?.page || '' };
    } catch {}
  }
  throw new Error(`anime "${title}" tak jumpa — cuba tajuk penuh (contoh: .anime Naruto)`);
}

module.exports = {
  getMovie, getMeme, getWallpaper, getWeather, getNewsFree, qrUrl, calc, getTts,
  getPrayerTimes, getHoroscope, SIGNS, shorten, getJoke, getQuote, getCrypto, COINS,
  getRate, getRecipe, searchDDG, getGoldPrice, getWeatherBmkg, BMKG_CITIES, getAnime,
};
