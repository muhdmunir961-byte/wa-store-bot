// catalog-menu.js — katalog fitur SPLIT ikut kategori (Munn, 2026-12-11):
// .fitur / .help tunjuk menu kategori saja, bukan terpampang full semua.
// .fitur <nombor|kategori> [page] — command kategori tu saja.
// .fitur semua [page] — senarai penuh lama (flat, berpaging).
const CATALOG = require('./command-catalog');

const CAT_ORDER = [
  ['AI', '🤖'], ['Lagu', '🎵'], ['Musik', '🎸'], ['Games', '🎮'],
  ['Tools', '🛠️'], ['Info', 'ℹ️'], ['Fun', '🎲'], ['Student', '🎓'],
  ['Kerjaya', '💼'], ['Bisnes', '🏪'], ['Indo', '🇮🇩'], ['Group', '👥'],
  ['Umum', '⚙️'], ['Store', '🛒'],
];

const ALIASES = {
  ai: 'AI', lagu: 'Lagu', musik: 'Musik', music: 'Musik', gitar: 'Musik',
  game: 'Games', games: 'Games', permainan: 'Games',
  tool: 'Tools', tools: 'Tools', info: 'Info', fun: 'Fun', seronok: 'Fun',
  student: 'Student', pelajar: 'Student', belajar: 'Student',
  kerjaya: 'Kerjaya', kerja: 'Kerjaya', loker: 'Kerjaya',
  bisnes: 'Bisnes', bisnis: 'Bisnes', indo: 'Indo', indonesia: 'Indo',
  group: 'Group', grup: 'Group', umum: 'Umum', sistem: 'Umum',
  store: 'Store', topup: 'Store', kedai: 'Store',
};

// Kategori yang betul-betul wujud dalam data, ikut susunan tetap.
// Kategori baru yang takde dalam CAT_ORDER masuk hujung (emoji 📌).
function orderedCategories() {
  const counts = new Map(CATALOG.categories().map((c) => [c.cat, c.count]));
  const out = [];
  for (const [cat, emoji] of CAT_ORDER) {
    if (counts.has(cat)) { out.push({ cat, emoji, count: counts.get(cat) }); counts.delete(cat); }
  }
  for (const [cat, count] of counts) out.push({ cat, emoji: '📌', count });
  return out;
}

function menuText() {
  const cats = orderedCategories();
  const total = cats.reduce((s, c) => s + c.count, 0);
  const lines = cats.map((c, i) => `${i + 1}. ${c.emoji} ${c.cat} (${c.count})`);
  return `📋 Katalog Fitur Merlyn — ${total} command, ${cats.length} kategori\n\n${lines.join('\n')}\n\nTaip .fitur <nombor> atau .fitur <kategori> — contoh: .fitur 5 / .fitur tools\n.panduan <command> untuk cara guna. .fitur semua untuk senarai penuh.`;
}

function resolveCategory(input) {
  const t = String(input || '').trim().toLowerCase();
  if (!t) return null;
  const cats = orderedCategories();
  if (/^\d+$/.test(t)) {
    const idx = parseInt(t, 10) - 1;
    return cats[idx] ? cats[idx].cat : null;
  }
  if (ALIASES[t]) return ALIASES[t];
  const hit = cats.find((c) => c.cat.toLowerCase() === t)
    || cats.find((c) => c.cat.toLowerCase().startsWith(t));
  return hit ? hit.cat : null;
}

const PER_PAGE = 25;
function categoryText(cat, page) {
  const cmds = CATALOG.commandsByCat(cat);
  const totalPages = Math.max(1, Math.ceil(cmds.length / PER_PAGE));
  const p = Math.max(1, Math.min(totalPages, page || 1));
  const slice = cmds.slice((p - 1) * PER_PAGE, p * PER_PAGE);
  const emoji = (CAT_ORDER.find(([c]) => c === cat) || [null, '📌'])[1];
  const lines = slice.map((c) => {
    const desc = String(c.desc || '').replace(/\s+/g, ' ').trim();
    const short = desc.length > 64 ? desc.slice(0, 61) + '…' : desc;
    return short ? `.${c.name} — ${short}` : `.${c.name}`;
  });
  let footer = `\n\n.panduan <command> untuk cara guna. .fitur untuk menu kategori.`;
  if (p < totalPages) footer = `\n\nTaip .fitur ${cat.toLowerCase()} ${p + 1} untuk halaman seterusnya.` + footer;
  return `${emoji} ${cat} — ${cmds.length} command (halaman ${p}/${totalPages})\n\n${lines.join('\n')}${footer}`;
}

// Senarai penuh lama (flat semua command, berpaging 30).
function allText(page) {
  const per = 30;
  const all = CATALOG.allCommands().slice().sort((a, b) => a.name.localeCompare(b.name));
  const totalPages = Math.ceil(all.length / per);
  const p = Math.max(1, Math.min(totalPages, page || 1));
  const lines = all.slice((p - 1) * per, p * per).map((c) => `.${c.name} [${c.cat}]`);
  let footer = `\n\n.fitur untuk menu kategori, .panduan <command> untuk cara guna.`;
  if (p < totalPages) footer = `\n\nTaip .fitur semua ${p + 1} untuk halaman seterusnya.` + footer;
  return `📋 Semua Fitur (${all.length} command) — halaman ${p}/${totalPages}\n\n${lines.join('\n')}${footer}`;
}

// Router .fitur: [] -> menu | [semua, page?] -> flat | [nombor|kategori, page?] -> kategori
function fiturReply(args) {
  const a = (args || []).map((x) => String(x).trim()).filter(Boolean);
  if (!a.length) return menuText();
  if (/^(semua|all|full)$/i.test(a[0])) return allText(parseInt(a[1], 10) || 1);
  const cat = resolveCategory(a[0]);
  if (!cat) return `Kategori "${a[0]}" tak jumpa.\n\n${menuText()}`;
  return categoryText(cat, parseInt(a[1], 10) || 1);
}

module.exports = { menuText, categoryText, allText, fiturReply, resolveCategory, orderedCategories };
