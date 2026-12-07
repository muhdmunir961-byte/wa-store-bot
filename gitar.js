// gitar.js — nota gitar: chord lagu, diagram chord, skala, tuning, capo, tab.
// Sumber chord lagu: Ultimate Guitar (search + tab page, boleh diakses dari VM
// — search.php 200, tab page ada field "content" dengan [ch] chord).
// JANGAN reka chord lagu — kalau UG tak jumpa / tak boleh baca, bot cakap
// plainly + bagi link carian UG / Chordify. Diagram chord asas + skala adalah
// pengetahuan muzik standard — ditulis terus (bukan rekaan).
const CHEERIO_OK = true;
let cheerio = null;
try { cheerio = require('cheerio'); } catch { cheerio = null; }

// ---------- Transpose ----------
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function normRoot(root) {
  const flats = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };
  return flats[root] || root;
}
function transposeNote(note, n) {
  const idx = SHARP.indexOf(normRoot(note));
  if (idx < 0) return note;
  return SHARP[((idx + n) % 12 + 12) % 12];
}
// Chord penuh: "C#m7/G#" -> transpose root + bass, suffix dikekalkan
function transposeChord(ch, n) {
  if (!n) return ch;
  const m = String(ch).match(/^([A-G])([#b]?)([^/]*)(\/([A-G][#b]?))?$/);
  if (!m) return ch;
  const root = transposeNote(m[1] + (m[2] || ''), n);
  const bass = m[5] ? '/' + transposeNote(m[5], n) : '';
  return root + (m[3] || '') + bass;
}
// Transpose kandungan UG: hanya dalam tag [ch]...[/ch] (lirik tak disentuh)
function transposeContent(content, n) {
  if (!n) return content;
  return String(content).replace(/\[ch\]([^\[]+?)\[\/ch\]/g, (_, c) => `[ch]${transposeChord(c.trim(), n)}[/ch]`);
}

// ---------- Diagram chord (standard, fret dari senar E rendah -> e tinggi) ----------
// Format setiap chord: { frets: 'x32010' (E A D G B e), fingers: '032010' (0 = open, x = mute), barre: null | {fret, from, to} }
const CHORDS = {
  'C': { frets: 'x32010', fingers: '032010', note: 'C major — jari: telunjuk B(1), tengah D(2), manis A(3)' },
  'G': { frets: '320003', fingers: '210003', note: 'G major — jari: tengah E(3), telunjuk A(2), manis e(3)' },
  'Am': { frets: 'x02210', fingers: '023100', note: 'A minor — jari: telunjuk B(1), tengah D(2), manis G(2)' },
  'Em': { frets: '022000', fingers: '023000', note: 'E minor — jari: tengah A(2), manis D(2)' },
  'D': { frets: 'xx0232', fingers: '000132', note: 'D major — jari: telunjuk G(2), tengah e(2), manis B(3)' },
  'Dm': { frets: 'xx0231', fingers: '000231', note: 'D minor — jari: telunjuk e(1), tengah G(2), manis B(3)' },
  'E': { frets: '022100', fingers: '023100', note: 'E major — jari: telunjuk G(1), tengah A(2), manis D(2)' },
  'A': { frets: 'x02220', fingers: '011120', note: 'A major — jari: telunjuk D(2), tengah G(2), manis B(2)' },
  'F': { frets: '133211', fingers: '134211', barre: 1, note: 'F major — BARRE fret 1 (telunjuk tekan semua senar fret 1)' },
  'Bm': { frets: 'x24432', fingers: '013421', barre: 2, note: 'B minor — BARRE fret 2 (telunjuk tekan semua senar fret 2)' },
  'B': { frets: 'x24442', fingers: '013411', barre: 2, note: 'B major — BARRE fret 2' },
  'Cadd9': { frets: 'x32030', fingers: '032030', note: 'Cadd9 — macam C, tambah jari kelingking e(3)' },
  'G7': { frets: '320001', fingers: '210001', note: 'G7 — macam G, telunjuk e(1)' },
  'D7': { frets: 'xx0212', fingers: '000213', note: 'D7 — D + telunjuk B(1)' },
  'E7': { frets: '020100', fingers: '020100', note: 'E7 — E + telunjuk G(1)' },
  'A7': { frets: 'x02020', fingers: '002030', note: 'A7 — A tanpa jari kat G' },
  'B7': { frets: 'x21202', fingers: '021202', note: 'B7 — jari: telunjuk D(1), tengah A(2), manis G(2), kelingking e(2)' },
  'Fmaj7': { frets: 'xx3210', fingers: '003210', note: 'Fmaj7 — F tanpa barre (senang)' },
  'Em7': { frets: '020000', fingers: '020000', note: 'Em7 — Em tanpa jari kat D' },
  'Am7': { frets: 'x02010', fingers: '002010', note: 'Am7 — Am tanpa jari kat G' },
  'Dm7': { frets: 'xx0211', fingers: '000211', note: 'Dm7 — Dm + telunjuk B(1)' },
  'Cmaj7': { frets: 'x32000', fingers: '032000', note: 'Cmaj7 — C tanpa jari kat B' },
  'Gmaj7': { frets: '320002', fingers: '210002', note: 'Gmaj7 — G + jari e(2)' },
  'Dadd9': { frets: 'xx0230', fingers: '000130', note: 'Dadd9 — D tanpa jari kat B' },
  'Aadd9': { frets: 'x02200', fingers: '001100', note: 'Aadd9 — A tanpa jari kat B' },
  'Csus4': { frets: 'x33010', fingers: '034010', note: 'Csus4 — C + jari G(3)' },
  'Dsus4': { frets: 'xx0233', fingers: '000134', note: 'Dsus4 — D + jari B(3) + e(3)' },
  'Asus4': { frets: 'x02230', fingers: '002230', note: 'Asus4 — A + jari B(3)' },
  'Esus4': { frets: '022200', fingers: '023400', note: 'Esus4 — E + jari G(2)' },
  'F#m': { frets: '244222', fingers: '134111', barre: 2, note: 'F# minor — BARRE fret 2' },
  'C#m': { frets: 'x46654', fingers: '013641', barre: 4, note: 'C# minor — BARRE fret 4' },
  'G#m': { frets: '466444', fingers: '134111', barre: 4, note: 'G# minor — BARRE fret 4' },
  'Bb': { frets: 'x13331', fingers: '012341', barre: 1, note: 'Bb major — BARRE fret 1' },
  'Eb': { frets: 'xx1343', fingers: '001234', note: 'Eb major — barre separa fret 3' },
  'Cm': { frets: 'x35543', fingers: '013541', barre: 3, note: 'C minor — BARRE fret 3' },
  'Gm': { frets: '355333', fingers: '134111', barre: 3, note: 'G minor — BARRE fret 3' },
};

function chordDiagram(name) {
  const key = Object.keys(CHORDS).find((k) => k.toLowerCase() === String(name || '').toLowerCase());
  if (!key) return null;
  const c = CHORDS[key];
  const strings = ['e', 'B', 'G', 'D', 'A', 'E'];
  // frets string susunan E A D G B e (rendah -> tinggi) — flip untuk paparan e -> E
  const f = c.frets.split('');
  const order = [5, 4, 3, 2, 1, 0]; // e B G D A E
  const lines = strings.map((s, i) => {
    const v = f[order[i]];
    return `${s}|-${v === 'x' ? 'x' : v}-|`;
  });
  const barre = c.barre ? `\nBarre: fret ${c.barre} (telunjuk tekan semua senar)` : '';
  return `🎸 ${key}${barre}\n${lines.join('\n')}\n\n${c.note}\n\nSenar dari atas (e nipis) ke bawah (E tebal). 0 = open, x = jangan main.`;
}

// ---------- Skala ----------
const SCALES = {
  'major': { name: 'Major (Ionian)', notes: (r) => majorNotes(r), box: 'e|-----|-----|-----|--R--|-----|-----|\nB|-----|-----|-----|--3--|--4--|-----|\nG|-----|--2--|-----|--3--|-----|-----|\nD|-----|--2--|--R--|-----|-----|-----|\nA|-----|--2--|--3--|-----|-----|-----|\nE|-----|--R--|-----|--2--|-----|-----|\n(R = root, nombor = darjah skala)' },
  'minor': { name: 'Natural Minor (Aeolian)', notes: (r) => minorNotes(r), box: 'e|-----|-----|-----|--R--|-----|-----|\nB|-----|-----|-----|--6--|--7--|-----|\nG|-----|--4--|-----|--5--|-----|-----|\nD|-----|--5--|--6--|-----|-----|-----|\nA|-----|--5--|--6--|-----|-----|-----|\nE|-----|--R--|-----|--2--|-----|-----|\n(R = root)' },
  'pentatonic minor': { name: 'Minor Pentatonic', notes: (r) => pentaMinNotes(r), box: 'e|--R--|-----|--3--|-----|\nB|--R--|-----|--3--|-----|\nG|--R--|-----|--2--|-----|\nD|--R--|-----|--2--|-----|\nA|--R--|-----|--2--|-----|\nE|--R--|-----|--3--|-----|\nBox 1 (paling famous — contoh A minor pentatonic: fret 5)' },
  'pentatonic major': { name: 'Major Pentatonic', notes: (r) => pentaMajNotes(r), box: 'e|--2--|-----|--R--|-----|\nB|--2--|-----|--R--|-----|\nG|--2--|-----|--R--|-----|\nD|--2--|-----|--4--|-----|\nA|--2--|-----|--4--|-----|\nE|--2--|-----|--R--|-----|\nBox 1 (contoh C major pentatonic: fret 8)' },
  'blues': { name: 'Blues', notes: (r) => bluesNotes(r), box: 'e|--R--|-----|--3--|-----|\nB|--R--|-----|--3--|-----|\nG|--R--|--b5--|--2--|-----|\nD|--R--|-----|--2--|-----|\nA|--R--|-----|--2--|-----|\nE|--R--|-----|--3--|-----|\nMinor pentatonic + blue note (b5) — contoh A blues: fret 5' },
};
const SCALE_ALIAS = { 'mayor': 'major', 'minor pentatonik': 'pentatonic minor', 'pentatonik minor': 'pentatonic minor', 'pentatonik': 'pentatonic minor', 'pentatonic': 'pentatonic minor', 'pentatonik mayor': 'pentatonic major', 'blues scale': 'blues', 'major pentatonik': 'pentatonic major', 'natural minor': 'minor', 'minor scale': 'minor', 'major scale': 'major' };

function scaleNotes(root, intervals) {
  const i = SHARP.indexOf(normRoot(root));
  if (i < 0) return null;
  return intervals.map((s) => SHARP[(i + s) % 12]);
}
const majorNotes = (r) => scaleNotes(r, [0, 2, 4, 5, 7, 9, 11]);
const minorNotes = (r) => scaleNotes(r, [0, 2, 3, 5, 7, 8, 10]);
const pentaMinNotes = (r) => scaleNotes(r, [0, 3, 5, 7, 10]);
const pentaMajNotes = (r) => scaleNotes(r, [0, 2, 4, 7, 9]);
const bluesNotes = (r) => scaleNotes(r, [0, 3, 5, 6, 7, 10]);

function scaleInfo(name, root) {
  const key = SCALE_ALIAS[name] || name;
  const s = SCALES[key];
  if (!s) return null;
  const notes = s.notes(root || 'A');
  if (!notes) return null;
  return `🎸 Skala ${s.name} — root ${root || 'A'}\nNota: ${notes.join(' - ')}\n\n${s.box}`;
}

// ---------- Tuning / Capo (teks standard) ----------
const TUNING_TEXT = `🎸 Standard Tuning (E Standard)

E (tebal, senar 6) — A — D — G — B — e (nipis, senar 1)
Dari rendah ke tinggi: E2 A2 D3 G3 B3 E4

Cara tune (kaedah fret 5):
- Senar 6 (E) jadi rujukan
- Tekan fret 5 senar 6 = bunyi A -> samakan dengan senar 5 open
- Tekan fret 5 senar 5 = D -> samakan senar 4 open
- Tekan fret 5 senar 4 = G -> samakan senar 3 open
- Tekan fret 4 senar 3 = B -> samakan senar 2 open (ni je fret 4!)
- Tekan fret 5 senar 2 = e -> samakan senar 1 open

Tuning lain: Drop D (D A D G B e), Half-step down (Eb Ab Db Gb Bb Eb).`;

function capoTable(fret) {
  const n = parseInt(fret, 10);
  if (isNaN(n) || n < 1 || n > 7) return null;
  const keys = ['C', 'G', 'D', 'A', 'E', 'F', 'Am', 'Em', 'Dm'];
  const rows = keys.map((k) => {
    // Nak bunyi key K dengan capo fret n -> main chord transpose(K, -n)
    const m = k.match(/^([A-G][#b]?)(.*)$/);
    const play = transposeNote(m[1], -n) + (m[2] || '');
    return `${k} -> main ${play}`;
  });
  return `🎸 Capo fret ${n}\n\nNak bunyi key asal, main chord ni (capo ${n}):\n${rows.join('\n')}\n\nContoh: lagu key G, capo fret 2 -> main chord F (bunyi jadi G).\nLagu key C, capo fret 5 -> main chord G.`;
}
const CAPO_GUIDE = `🎸 Capo — panduan ringkas

Capo naikkan key lagu tanpa tukar bentuk chord.
- Capo fret 1 = naik 1 semitone (setengah nada)
- Capo fret 2 = naik 1 nada penuh
- Paling biasa: fret 1-5 (lebih dari tu bunyi nipis)

Cara pilih capo:
- Lagu susah nyanyi? Letak capo fret 1-2 untuk naikkan key ikut suara kau.
- Chord barre susah (F, Bm)? Capo boleh tukar key supaya chord jadi open (C, G, Am...).

Guna: .capo <fret> untuk jadual transpose
Contoh: .capo 2 — tunjuk chord apa nak main untuk setiap key dengan capo fret 2.`;

// ---------- Ultimate Guitar: cari chord/tab lagu ----------
const UG_SEARCH = 'https://www.ultimate-guitar.com/search.php?search_type=title&value=';
const UG_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml',
  'Accept-Encoding': 'identity',
  'Accept-Language': 'en-US,en;q=0.9',
};

function unescapeUg(s) {
  return String(s || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

async function searchUg(query, wantType) {
  const res = await fetch(UG_SEARCH + encodeURIComponent(query), { headers: UG_HEADERS, signal: AbortSignal.timeout(20000) });
  if (res.status === 404) return []; // UG bagi 404 bila tiada hasil — bukan error
  if (!res.ok) throw new Error(`carian UG gagal (HTTP ${res.status})`);
  const html = unescapeUg(await res.text());
  // Susunan field sebenar dalam JSON page:
  // "song_name":"...","artist_name":"...","type":"Chords","votes":2526,"rating":4.59,
  // "tonality_name":"F#m", ... "tab_url":"https://tabs.ultimate-guitar.com/tab/..."
  // Cari tab_url dulu, lepas tu baca field dari window 3000 aksara SEBELUM dia.
  const out = [];
  const urlRe = /"tab_url":"(https:\/\/tabs\.ultimate-guitar\.com\/tab\/[^"]+)"/g;
  let m;
  while ((m = urlRe.exec(html)) && out.length < 10) {
    const win = html.slice(Math.max(0, m.index - 3000), m.index);
    const pick = (re) => { const x = re.exec(win); return x ? x[1] : ''; };
    const song = pick(/"song_name":"([^"]+)"/);
    const artist = pick(/"artist_name":"([^"]+)"/);
    const type = pick(/"type":"(Chords|Tab)"/);
    const rating = parseFloat(pick(/"rating":([0-9.]+)/) || '0');
    const votes = parseInt(pick(/"votes":(\d+)/) || '0', 10);
    const key = pick(/"tonality_name":"([^"]*)"/);
    if (!song || !type) continue;
    out.push({ url: m[1], song, artist, type, rating, votes, key });
  }
  // Susun: type yang diminta dulu, rating tertinggi
  const want = (wantType || 'Chords').toLowerCase();
  out.sort((a, b) => ((b.type.toLowerCase() === want) - (a.type.toLowerCase() === want)) || (b.rating - a.rating) || (b.votes - a.votes));
  return out;
}

function parseUgContent(html) {
  // Field: "content":"[tab]...[ch]Em7[/ch]...[/tab]..." (JSON-escaped)
  const m = /"content":"((?:\\.|[^"\\])*)"/.exec(html);
  if (!m) return null;
  let content;
  try { content = JSON.parse(`"${m[1]}"`); } catch { return null; }
  // Kekalkan tag [ch]...[/ch] dalam simpanan (untuk transpose) — paparan
  // guna renderChords() yang buang tag tu. [tab] dibuang terus.
  return content
    .replace(/\[tab\]/g, '').replace(/\[\/tab\]/g, '')
    .replace(/\r\n/g, '\n').replace(/\r/g, '\n')
    .replace(/\n{3,}/g, '\n\n').trim();
}

// Paparan: buang tag [ch]...[/ch] (chord kekal sebagai teks biasa)
function renderChords(content) {
  return String(content || '').replace(/\[ch\]/g, '').replace(/\[\/ch\]/g, '');
}

async function fetchUgTab(url) {
  const res = await fetch(url, { headers: UG_HEADERS, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`tak dapat baca tab (HTTP ${res.status})`);
  // Page guna &quot; (HTML-escaped) dalam data-content — unescape dulu.
  const html = unescapeUg(await res.text());
  const content = parseUgContent(html);
  if (!content) throw new Error('isi tab tak dapat dibaca (mungkin tab rasmi / paywall)');
  return content;
}

function ugSearchLinks(query) {
  const q = encodeURIComponent(query);
  return `Cari chord lagu ni kat:\n- Ultimate Guitar: https://www.ultimate-guitar.com/search.php?search_type=title&value=${q}\n- Chordify: https://chordify.net/search/${q}\n- e-chords: https://www.e-chords.com/search/all/${q}`;
}

module.exports = { CHORDS, chordDiagram, SCALES, scaleInfo, transposeChord, transposeContent, renderChords, TUNING_TEXT, capoTable, CAPO_GUIDE, searchUg, fetchUgTab, parseUgContent, ugSearchLinks };
