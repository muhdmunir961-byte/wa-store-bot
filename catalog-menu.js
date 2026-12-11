// catalog-menu.js — katalog fitur SPLIT ikut kategori, gaya JSON schema
// dalam blok monospace (Munn, 2026-12-11: "schema json je la" — fully AI,
// bukan gaya store). .fitur/.help tunjuk menu module saja, bukan full dump.
// .fitur <nombor|kategori> [page] — command module tu saja.
// .fitur semua [page] — senarai penuh (flat, berpaging).
const CATALOG = require('./command-catalog');

// Emoji = warna kategori (WA teks takde color formatting — Munn nak bewarna).
const CAT_ORDER = [
  ['AI', '🟣'], ['Lagu', '🟢'], ['Musik', '🟡'], ['Games', '🔴'],
  ['Tools', '🔵'], ['Info', '⚪'], ['Fun', '🟠'], ['Student', '🟪'],
  ['Kerjaya', '🟩'], ['Bisnes', '🟧'], ['Indo', '🟥'], ['Group', '🟦'],
  ['Umum', '⬛'], ['Store', '🟫'],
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

// Render JSON schema dalam blok monospace WA. Renderer sendiri sebab
// JSON.stringify kembangkan array jadi multi-line dan susun semula key
// nombor ("10" sebelum "01"). Map kekalkan susunan module.
function renderValue(v, indent) {
  if (v instanceof Map) return renderPairs([...v.entries()], indent);
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x !== 'object')) {
      return '[' + v.map((x) => JSON.stringify(x)).join(', ') + ']';
    }
    const pad = ' '.repeat(indent + 2);
    return '[\n' + v.map((x) => pad + renderValue(x, indent + 2)).join(',\n')
      + '\n' + ' '.repeat(indent) + ']';
  }
  if (v && typeof v === 'object') return renderPairs(Object.entries(v), indent);
  return JSON.stringify(v);
}
function renderPairs(pairs, indent = 0) {
  const pad = ' '.repeat(indent + 2);
  const lines = pairs.map(([k, v]) => pad + JSON.stringify(k) + ': ' + renderValue(v, indent + 2));
  return '{\n' + lines.join(',\n') + '\n' + ' '.repeat(indent) + '}';
}
function schema(obj) {
  return '```\n' + renderValue(obj, 0) + '\n```';
}

function modulesObj() {
  const modules = new Map();
  orderedCategories().forEach((c, i) => {
    modules.set(String(i + 1).padStart(2, '0'), [`${c.emoji} ${c.cat.toUpperCase()}`, c.count]);
  });
  return modules;
}

function menuText() {
  const cats = orderedCategories();
  const total = cats.reduce((s, c) => s + c.count, 0);
  return schema({
    system: 'MERLYN AI',
    status: 'online 🟢',
    commands: total,
    modules: modulesObj(),
    input: '.fitur <module>',
    help: '.panduan <command>',
  });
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
  const obj = {
    module: `${emoji} ${cat.toUpperCase()}`, 
    commands: cmds.length,
    page: `${p}/${totalPages}`,
    list: slice.map((c) => `.${c.name}`),
  };
  if (p < totalPages) obj.next = `.fitur ${cat.toLowerCase()} ${p + 1}`;
  obj.back = '.fitur';
  obj.help = '.panduan <command>';
  return schema(obj);
}

// Senarai penuh (flat semua command, berpaging 30).
function allText(page) {
  const per = 30;
  const all = CATALOG.allCommands().slice().sort((a, b) => a.name.localeCompare(b.name));
  const totalPages = Math.ceil(all.length / per);
  const p = Math.max(1, Math.min(totalPages, page || 1));
  const obj = {
    system: 'MERLYN AI',
    commands: all.length,
    page: `${p}/${totalPages}`,
    list: all.slice((p - 1) * per, p * per).map((c) => `.${c.name} [${c.cat}]`),
  };
  if (p < totalPages) obj.next = `.fitur semua ${p + 1}`;
  obj.back = '.fitur';
  return schema(obj);
}

// Router .fitur: [] -> menu | [semua, page?] -> flat | [nombor|kategori, page?] -> kategori
function fiturReply(args) {
  const a = (args || []).map((x) => String(x).trim()).filter(Boolean);
  if (!a.length) return menuText();
  if (/^(semua|all|full)$/i.test(a[0])) return allText(parseInt(a[1], 10) || 1);
  const cat = resolveCategory(a[0]);
  if (!cat) {
    return schema({
      error: `module "${a[0]}" tak jumpa`,
      input: '.fitur <module>',
      modules: modulesObj(),
    });
  }
  return categoryText(cat, parseInt(a[1], 10) || 1);
}

module.exports = { menuText, categoryText, allText, fiturReply, resolveCategory, orderedCategories, schema, modulesObj };
