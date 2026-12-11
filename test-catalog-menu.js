// test-catalog-menu.js — katalog split ikut kategori: menu, resolve, paging.
const assert = require('assert');
const CM = require('./catalog-menu');
const CATALOG = require('./command-catalog');

let passed = 0;
function ok(name, fn) {
  try { fn(); passed++; console.log('ok -', name); }
  catch (e) { console.error('FAIL -', name, '\n ', e.message); process.exitCode = 1; }
}

ok('menu: semua kategori data muncul, jumlah = total command', () => {
  const cats = CM.orderedCategories();
  const dataCats = CATALOG.categories().map((c) => c.cat).sort();
  assert.deepStrictEqual(cats.map((c) => c.cat).sort(), dataCats);
  assert.strictEqual(cats.reduce((s, c) => s + c.count, 0), CATALOG.allCommands().length);
  const menu = CM.menuText();
  for (const c of cats) assert(menu.includes(c.cat), `menu tiada ${c.cat}`);
  // Menu tak patut dump nama command — semak beberapa command tak muncul
  assert(!menu.includes('.play —'), 'menu dump command');
});

ok('resolveCategory: nombor, nama, alias, tak wujud', () => {
  const cats = CM.orderedCategories();
  assert.strictEqual(CM.resolveCategory('1'), cats[0].cat);
  assert.strictEqual(CM.resolveCategory(String(cats.length)), cats[cats.length - 1].cat);
  assert.strictEqual(CM.resolveCategory('tools'), 'Tools');
  assert.strictEqual(CM.resolveCategory('game'), 'Games');
  assert.strictEqual(CM.resolveCategory('grup'), 'Group');
  assert.strictEqual(CM.resolveCategory('999'), null);
  assert.strictEqual(CM.resolveCategory('xyzabc'), null);
});

ok('categoryText: hanya command kategori tu, paging betul', () => {
  const tools = CATALOG.commandsByCat('Tools');
  const p1 = CM.categoryText('Tools', 1);
  assert(p1.includes(`Tools — ${tools.length} command`));
  const listed = p1.split('\n').filter((l) => /^\.[a-z0-9]+( —|$)/.test(l));
  assert(listed.length <= 25, `page 1 ada ${listed.length} baris`);
  for (const line of listed) {
    const name = line.slice(1).split(' ')[0].split('—')[0].trim();
    assert(tools.some((c) => c.name === name), `${name} bukan Tools`);
  }
  if (tools.length > 25) {
    assert(p1.includes('.fitur tools 2'));
    const p2 = CM.categoryText('Tools', 2);
    assert(p2.includes('halaman 2/'));
  }
});

ok('fiturReply: menu / kategori / semua / tak wujud', () => {
  assert.strictEqual(CM.fiturReply([]), CM.menuText());
  assert(CM.fiturReply(['tools']).includes('Tools —'));
  assert(CM.fiturReply(['5']).includes('command (halaman'));
  assert(CM.fiturReply(['semua']).includes('Semua Fitur'));
  assert(CM.fiturReply(['semua', '2']).includes('halaman 2/'));
  const bad = CM.fiturReply(['xyzabc']);
  assert(bad.includes('tak jumpa') && bad.includes('Katalog Fitur'));
});

console.log(`\n${passed} tests passed`);
