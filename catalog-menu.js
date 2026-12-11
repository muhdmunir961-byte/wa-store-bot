// catalog-menu.js — katalog fitur SPLIT ikut kategori, gaya JSON schema
// dalam blok monospace (Munn, 2026-12-11: "schema json je la" — fully AI,
// bukan gaya store). .fitur/.help tunjuk menu module saja, bukan full dump.
// .fitur <nombor|kategori> [page] — command module tu saja.
// .fitur semua [page] — senarai penuh (flat, berpaging).
const CATALOG = require('./command-catalog');
const { toId } = require('./i18n');

// Emoji + hex = warna kategori. Teks WA takde color formatting, jadi warna
// teks sebenar render sebagai gambar (schema-image.js) — Munn nak bewarna.
const CAT_ORDER = [
  ['AI', '🟣', '#c792ea'], ['Lagu', '🟢', '#7ee787'], ['Musik', '🟡', '#ffd866'],
  ['Games', '🔴', '#ff7b72'], ['Tools', '🔵', '#79c0ff'], ['Info', '⚪', '#e6edf3'],
  ['Fun', '🟠', '#ffa657'], ['Student', '🟪', '#d2a8ff'], ['Kerjaya', '🟩', '#56d364'],
  ['Bisnes', '🟧', '#f0883e'], ['Indo', '🟥', '#ff6b6b'], ['Group', '🟦', '#58a6ff'],
  ['Umum', '⬛', '#8b949e'],
];
const CAT_COLORS = Object.fromEntries(CAT_ORDER.map(([cat, , hex]) => [cat.toUpperCase(), hex]));

const ALIASES = {
  ai: 'AI', lagu: 'Lagu', musik: 'Musik', music: 'Musik', gitar: 'Musik',
  game: 'Games', games: 'Games', permainan: 'Games',
  tool: 'Tools', tools: 'Tools', info: 'Info', fun: 'Fun', seronok: 'Fun',
  student: 'Student', pelajar: 'Student', belajar: 'Student',
  kerjaya: 'Kerjaya', kerja: 'Kerjaya', loker: 'Kerjaya',
  bisnes: 'Bisnes', bisnis: 'Bisnes', indo: 'Indo', indonesia: 'Indo',
  group: 'Group', grup: 'Group', umum: 'Umum', sistem: 'Umum',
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

function menuObj() {
  const cats = orderedCategories();
  const total = cats.reduce((s, c) => s + c.count, 0);
  return {
    system: 'MERLYN AI',
    status: 'online 🟢',
    commands: total,
    modules: modulesObj(),
    input: '.fitur <module>',
    help: '.panduan <command>',
  };
}
function menuText() { return schema(menuObj()); }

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
function categoryObj(cat, page) {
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
  return obj;
}
function categoryText(cat, page) { return schema(categoryObj(cat, page)); }

// Senarai penuh (flat semua command, berpaging 30).
function allObj(page) {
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
  return obj;
}
function allText(page) { return schema(allObj(page)); }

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

// --- Template butang siap awal, ikut isi gambar (Munn 2026-12-11:
// "apa yang ada di foto, itu button nya juga — readykan template awal awal") ---
// Menu: senarai module dalam gambar jadi pilihan. Kategori/semua: senarai
// command dalam gambar jadi pilihan. Help: core command dalam gambar.
function plainSchema(obj) {
  return schema(obj).replace(/^```\n/, '').replace(/\n```$/, '');
}
function moduleRows() {
  return orderedCategories().map((c, i) => ({
    id: `cat:${c.cat.toLowerCase()}`,
    title: `${c.emoji} ${String(i + 1).padStart(2, '0')} ${c.cat.toUpperCase()}`.slice(0, 24),
    description: `${c.count} command`,
  }));
}
function commandRows(cmds, lang) {
  return cmds.map((c) => ({
    id: `cmd:${c.name}`,
    title: `.${c.name}`.slice(0, 24),
    description: (lang === 'id' ? toId(String(c.desc || c.usage || '')) : String(c.desc || c.usage || '')).replace(/\s+/g, ' ').trim().slice(0, 60),
  }));
}
function menuButtons() {
  const rows = moduleRows();
  return [
    {
      displayText: '📂 Pilih Module',
      sections: [
        { title: 'Module 01-07', rows: rows.slice(0, 7) },
        { title: 'Module 08-14', rows: rows.slice(7) },
      ],
    },
    { id: 'start-chat', displayText: '🤖 Start chatting' },
    { copyText: plainSchema(menuObj()), displayText: '📋 Copy' },
  ];
}
function helpButtons(prefix) {
  return [
    { id: 'start-chat', displayText: '🤖 .ai — Start chatting' },
    { id: 'play-lagu', displayText: '🎵 .play — Play Lagu' },
    { copyText: plainSchema(helpObj(prefix)), displayText: '📋 Copy' },
  ];
}
function categoryButtons(cat, page, lang) {
  const cmds = CATALOG.commandsByCat(cat);
  const totalPages = Math.max(1, Math.ceil(cmds.length / PER_PAGE));
  const p = Math.max(1, Math.min(totalPages, page || 1));
  const slice = cmds.slice((p - 1) * PER_PAGE, p * PER_PAGE);
  return [
    {
      displayText: '📂 Pilih Command',
      sections: [{ title: `${cat.toUpperCase()} — page ${p}/${totalPages}`, rows: commandRows(slice, lang) }],
    },
    p < totalPages
      ? { id: 'next', displayText: `➡️ Page ${p + 1}/${totalPages}` }
      : { id: 'fitur-menu', displayText: '⬅️ Menu' },
    { copyText: plainSchema(categoryObj(cat, p)), displayText: '📋 Copy' },
  ];
}
function allButtons(page, lang) {
  const all = CATALOG.allCommands().slice().sort((a, b) => a.name.localeCompare(b.name));
  const totalPages = Math.ceil(all.length / 30);
  const p = Math.max(1, Math.min(totalPages, page || 1));
  const slice = all.slice((p - 1) * 30, p * 30);
  return [
    {
      displayText: '📂 Pilih Command',
      sections: [{ title: `Semua — page ${p}/${totalPages}`, rows: commandRows(slice, lang) }],
    },
    p < totalPages
      ? { id: 'next', displayText: `➡️ Page ${p + 1}/${totalPages}` }
      : { id: 'fitur-menu', displayText: '⬅️ Menu' },
    { copyText: plainSchema(allObj(p)), displayText: '📋 Copy' },
  ];
}

// Panduan satu command — gaya schema sama, untuk tap row Pilih Command.
function panduanObj(name, lang) {
  const g = CATALOG.findCommand(name);
  if (!g) return null;
  const emoji = (CAT_ORDER.find(([c]) => c === g.cat) || [null, '📌'])[1];
  return {
    command: `.${g.name}`,
    module: `${emoji} ${g.cat.toUpperCase()}`,
    usage: g.usage,
    example: g.example,
    desc: lang === 'id' ? toId(g.desc) : g.desc,
  };
}
function panduanButtons(name) {
  const g = CATALOG.findCommand(name);
  return [
    { copyText: g ? g.usage : `.${name}`, displayText: '📋 Copy usage' },
    { id: 'fitur-menu', displayText: '⬅️ Menu' },
    { id: 'start-chat', displayText: '🤖 Start chatting' },
  ];
}

// --- Sesi per orang: paparan terakhir setiap user (module + page) ---
// Butang "next" dan taip nombor saja sambung ikut sesi orang tu sendiri,
// tak kacau orang lain dalam grup. TTL 10 minit.
const sessions = new Map();
const SESSION_TTL_MS = 10 * 60 * 1000;
function setSession(sender, view) {
  if (!sender) return;
  sessions.set(sender, { view, at: Date.now() });
  if (sessions.size > 500) {
    const cutoff = Date.now() - SESSION_TTL_MS;
    for (const [k, v] of sessions) if (v.at < cutoff) sessions.delete(k);
  }
}
function getSession(sender) {
  const s = sender && sessions.get(sender);
  if (!s) return null;
  if (Date.now() - s.at > SESSION_TTL_MS) { sessions.delete(sender); return null; }
  return s.view;
}

// Objek + cache key + body + butang konteks + view sesi untuk paparan gambar.
// Return null bila kategori tak wujud (caller guna teks error schema).
function fiturObj(args, lang) {
  const a = (args || []).map((x) => String(x).trim()).filter(Boolean);
  if (!a.length) {
    return { obj: menuObj(), key: 'menu', body: '.fitur <module> • .panduan <command>', buttons: menuButtons(), view: { kind: 'menu' } };
  }
  if (/^(semua|all|full)$/i.test(a[0])) {
    const p = parseInt(a[1], 10) || 1;
    return { obj: allObj(p), key: `all-${p}`, body: '.fitur semua <page> • .fitur', buttons: allButtons(p, lang), view: { kind: 'all', page: p } };
  }
  const cat = resolveCategory(a[0]);
  if (!cat) return null;
  const p = parseInt(a[1], 10) || 1;
  return { obj: categoryObj(cat, p), key: `cat-${cat}-${p}`, body: `.fitur ${cat.toLowerCase()} <page> • .fitur`, buttons: categoryButtons(cat, p, lang), view: { kind: 'category', cat, page: p } };
}

function helpObj(prefix) {
  const total = orderedCategories().reduce((s, c) => s + c.count, 0);
  return {
    system: 'MERLYN AI',
    status: 'online 🟢',
    prefix,
    core: {
      '.ai': 'tanya apa saja (foto/video: caption .ai ...)',
      '.play': 'lagu penuh audio + video',
      '.template': 'template teks copy-paste',
      '.panduan': 'cara guna command',
      '.ping': 'test bot hidup',
    },
    commands: total,
    modules: modulesObj(),
    input: '.fitur <module>',
  };
}

module.exports = { menuText, categoryText, allText, fiturReply, fiturObj, helpObj, menuButtons, helpButtons, categoryButtons, allButtons, panduanObj, panduanButtons, setSession, getSession, resolveCategory, orderedCategories, schema, modulesObj, CAT_COLORS, menuObj, categoryObj, allObj };
