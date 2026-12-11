// stalk.js — .stalk <game> <id> [zone]: cek nickname dari ID game.
// Sumber: api.isan.eu.org/nickname (gratis, tanpa key) + mlbb-api.isan.eu.org
// fallback khusus MLBB. Data publik saja (nickname + negara).
const GAMES = {
  mlbb: { route: 'ml', name: 'Mobile Legends: Bang Bang', zone: true },
  ml: { route: 'ml', name: 'Mobile Legends: Bang Bang', zone: true },
  mcgg: { route: 'mcgg', name: 'Magic Chess: Go Go', zone: true },
  ff: { route: 'ff', name: 'Garena Free Fire' },
  pubg: { route: 'pubgm', name: 'PUBG Mobile' },
  pubgm: { route: 'pubgm', name: 'PUBG Mobile' },
  codm: { route: 'codm', name: 'Call of Duty Mobile' },
  valo: { route: 'valo', name: 'VALORANT' },
  valorant: { route: 'valo', name: 'VALORANT' },
  gi: { route: 'gi', name: 'Genshin Impact' },
  genshin: { route: 'gi', name: 'Genshin Impact' },
  hsr: { route: 'hsr', name: 'Honkai: Star Rail' },
  aov: { route: 'aov', name: 'Arena of Valor' },
  pb: { route: 'pb', name: 'Point Blank' },
  sm: { route: 'sm', name: 'Sausage Man' },
  sus: { route: 'sus', name: 'Super Sus' },
  zzz: { route: 'zzz', name: 'Zenless Zone Zero' },
  hi: { route: 'hi', name: 'Honkai Impact 3rd' },
};

async function fetchJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  const t = await r.text();
  try { return JSON.parse(t); } catch { return null; }
}

// Return {game, id, zone, name, country} atau throw Error dengan pesan jujur.
async function stalk(gameKey, id, zone) {
  const g = GAMES[String(gameKey || '').toLowerCase()];
  if (!g) {
    throw new Error(`game tak dikenal. Pilihan: ${[...new Set(Object.keys(GAMES))].join(', ')}`);
  }
  if (!id) throw new Error('bagi ID dulu');
  // Format gabungan MLBB/MCGG: 12345678(1234)
  const m = String(id).match(/^(\d+)\((\d+)\)$/);
  if (m) { id = m[1]; zone = zone || m[2]; }
  if (g.zone && !zone) throw new Error(`${g.name} perlu zone/server: .stalk ${gameKey} ${id} <zone>`);

  const q = `id=${encodeURIComponent(id)}${zone ? `&zone=${encodeURIComponent(zone)}` : ''}`;
  let data = await fetchJson(`https://api.isan.eu.org/nickname/${g.route}?${q}`).catch(() => null);
  if ((!data || !data.success) && g.route === 'ml') {
    data = await fetchJson(`https://mlbb-api.isan.eu.org/find?${q}`).catch(() => null);
    if (data && data.success) {
      return { game: g.name, id, zone, name: data.name, country: data.countryName || data.country || '' };
    }
  }
  if (!data) throw new Error('API stalk lagi down, coba lagi nanti');
  if (!data.success || !data.name) {
    throw new Error(`ID ${id}${zone ? ` (${zone})` : ''} tidak ditemukan di ${g.name}`);
  }
  return {
    game: data.game || g.name,
    id: data.id || id,
    zone: data.server || zone || '',
    name: data.name,
    country: data.country || '',
  };
}

module.exports = { stalk, GAMES };
