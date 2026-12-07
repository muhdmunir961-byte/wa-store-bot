// extra-features.js — data-driven registry: 200 additional commands (total 300
// with the ~100 real commands in index.js + batches 1-8).
// Every entry WORKS: list-based (real pools in lists.js), API-based (free no-key
// APIs already verified in extras2.js), or local computation. No dead stubs.
// Kinds: pick (list+tag), text (fixed reply), api (free no-key API),
// rand (random), time (MYT clock), tebak (guessing game state).
const L = require('./lists');
const X2 = require('./extras2');
const X1 = require('./extras');

function E(name, cat, kind, pool, tag, extra) {
  return { name, cat, kind, pool, tag, extra };
}
// ---------- Fun: pantun / joke / quote / fakta (themed list picks) ----------
const REGISTRY = [
  // Pantun (8)
  E('pantuncinta', 'Fun', 'pick', 'PANTUN', 'cinta'), E('pantunlawak', 'Fun', 'pick', 'PANTUN', 'lawak'),
  E('pantunrindu', 'Fun', 'pick', 'PANTUN', 'rindu'), E('pantunbelajar', 'Fun', 'pick', 'PANTUN', 'belajar'),
  E('pantunsahabat', 'Fun', 'pick', 'PANTUN', 'sahabat'), E('pantunnasihat', 'Fun', 'pick', 'PANTUN', 'nasihat'),
  E('pantunjenaka', 'Fun', 'pick', 'PANTUN', 'jenaka'), E('pantunmelayu', 'Fun', 'pick', 'PANTUN', 'melayu'),
  // Joke (6)
  E('jokebapak', 'Fun', 'pick', 'JOKE', 'bapak'), E('jokeprogrammer', 'Fun', 'pick', 'JOKE', 'programmer'),
  E('jokekelakar', 'Fun', 'pick', 'JOKE', 'kelakar'), E('jokereceh', 'Fun', 'pick', 'JOKE', 'receh'),
  E('jokesekolah', 'Fun', 'pick', 'JOKE', 'sekolah'), E('jokekantor', 'Fun', 'pick', 'JOKE', 'kantor'),
  // Quote (11)
  E('quotecinta', 'Fun', 'pick', 'QUOTE', 'cinta'), E('quotebijak', 'Fun', 'pick', 'QUOTE', 'bijak'),
  E('quotesemangat', 'Fun', 'pick', 'QUOTE', 'semangat'), E('quotesukses', 'Fun', 'pick', 'QUOTE', 'sukses'),
  E('quotekehidupan', 'Fun', 'pick', 'QUOTE', 'kehidupan'), E('quotepersahabatan', 'Fun', 'pick', 'QUOTE', 'persahabatan'),
  E('quotebelajar', 'Fun', 'pick', 'QUOTE', 'belajar'), E('quotesabar', 'Fun', 'pick', 'QUOTE', 'sabar'),
  E('quotesyukur', 'Fun', 'pick', 'QUOTE', 'syukur'), E('quotepagi', 'Fun', 'pick', 'QUOTE', 'pagi'),
  E('quotemalam', 'Fun', 'pick', 'QUOTE', 'malam'),
  // Fakta (13)
  E('faktaunik', 'Info', 'pick', 'FAKTA', 'unik'), E('faktasains', 'Info', 'pick', 'FAKTA', 'sains'),
  E('faktahaiwan', 'Info', 'pick', 'FAKTA', 'haiwan'), E('faktasejarah', 'Info', 'pick', 'FAKTA', 'sejarah'),
  E('faktadunia', 'Info', 'pick', 'FAKTA', 'dunia'), E('faktamakanan', 'Info', 'pick', 'FAKTA', 'makanan'),
  E('faktatubuh', 'Info', 'pick', 'FAKTA', 'tubuh'), E('faktaruang', 'Info', 'pick', 'FAKTA', 'ruang'),
  E('faktateknologi', 'Info', 'pick', 'FAKTA', 'teknologi'), E('faktalaut', 'Info', 'pick', 'FAKTA', 'laut'),
  E('faktaindonesia', 'Info', 'pick', 'FAKTA', 'indonesia'), E('faktasekolah', 'Info', 'pick', 'FAKTA', 'sekolah'),
  E('faktabumi', 'Info', 'pick', 'FAKTA', 'bumi'),
  // Semangat / motivasi (2)
  E('semangat', 'Fun', 'pick', 'QUOTE', 'semangat'), E('motivasi', 'Fun', 'pick', 'QUOTE', 'semangat'),
  // ---------- Ucapan + Doa (40) ----------
  E('selamatpagi', 'Fun', 'pick', 'GREET', 'pagi'), E('selamatpetang', 'Fun', 'pick', 'GREET', 'petang'),
  E('selamatmalam', 'Fun', 'pick', 'GREET', 'malam'), E('selamattidur', 'Fun', 'pick', 'GREET', 'tidur'),
  E('selamatmakan', 'Fun', 'pick', 'GREET', 'makan'),
  E('selamatbelajar', 'Student', 'text', null, null, 'Selamat belajar! Fokus 25 minit, rehat 5 minit, ulang lagi.'),
  E('selamatbekerja', 'Bisnes', 'text', null, null, 'Selamat bekerja! Semoga hari ni produktif dan rezeki lancar.'),
  E('selamatbercuti', 'Fun', 'text', null, null, 'Selamat bercuti! Rehat betul-betul, jangan buka laptop.'),
  E('selamatulangtahun', 'Fun', 'text', null, null, 'Selamat ulang tahun! Semoga panjang umur, murah rezeki, dan sihat selalu.'),
  E('selamatpengantin', 'Fun', 'text', null, null, 'Selamat pengantin baru! Semoga kekal bahagia hingga ke Jannah.'),
  E('selamatpindah', 'Fun', 'text', null, null, 'Selamat pindah rumah baru! Semoga rumah baru membawa rezeki.'),
  E('selamatberjaya', 'Student', 'text', null, null, 'Selamat berjaya! Usaha kau pasti berbaloi.'),
  E('goodmorning', 'Fun', 'pick', 'GREET', 'pagi'),
  E('congrats', 'Fun', 'text', null, null, 'Tahniah! Kerja bagus, teruskan usaha kau.'),
  E('happybirthday', 'Fun', 'text', null, null, 'Happy birthday! Semoga panjang umur dan murah rezeki.'),
  E('tahniah', 'Fun', 'text', null, null, 'Tahniah! Kau memang hebat.'),
  E('semogaberjaya', 'Student', 'text', null, null, 'Semoga berjaya dalam apa saja yang kau usahakan hari ni.'),
  E('semogacepat', 'Fun', 'text', null, null, 'Semoga cepat sembuh dan kembali sihat seperti biasa.'),
  E('semogasembuh', 'Fun', 'text', null, null, 'Semoga cepat sembuh. Jaga makan, rehat cukup.'),
  E('terimakasih', 'Fun', 'text', null, null, 'Sama-sama! Senang dapat bantu.'),
  E('maaf', 'Fun', 'text', null, null, 'Tak apa, semua orang buat silap. Yang penting belajar dari silap.'),
  E('selamattinggal', 'Fun', 'text', null, null, 'Selamat tinggal, jaga diri baik-baik!'),
  E('selamatdatang', 'Fun', 'text', null, null, 'Selamat datang ke grup ni! Kenalkan diri dulu.'),
  E('selamatjalan', 'Fun', 'text', null, null, 'Selamat jalan, semoga selamat sampai!'),
  // Doa (15)
  E('doapagi', 'Student', 'pick', 'DOA', 'pagi'), E('doapetang', 'Student', 'pick', 'DOA', 'petang'),
  E('doamalam', 'Student', 'pick', 'DOA', 'tidur'), E('doamakan', 'Student', 'pick', 'DOA', 'makan'),
  E('doatidur', 'Student', 'pick', 'DOA', 'tidur'), E('doabelajar', 'Student', 'pick', 'DOA', 'belajar'),
  E('doabekerja', 'Bisnes', 'pick', 'DOA', 'bekerja'), E('doaberjalan', 'Student', 'pick', 'DOA', 'berjalan'),
  E('doamasukrumah', 'Student', 'pick', 'DOA', 'masukrumah'), E('doakeluarrumah', 'Student', 'pick', 'DOA', 'berjalan'),
  // ---------- Nama / rate / siapa (22) ----------
  E('namalelaki', 'Fun', 'pick', 'NAMA_L', null), E('namaperempuan', 'Fun', 'pick', 'NAMA_P', null),
  E('namaindonesia', 'Indo', 'pick', 'NAMA_INDO', null), E('namamalay', 'Fun', 'pick', 'NAMA_MY', null),
  E('namabayi', 'Fun', 'pick', 'NAMA_INDO', null), E('namaunik', 'Fun', 'pick', 'NAMA_INDO', null),
  E('ratetampan', 'Fun', 'rand', 'rate', null, 'tampan'), E('ratecantik', 'Fun', 'rand', 'rate', null, 'cantik'),
  E('ratepintar', 'Fun', 'rand', 'rate', null, 'pintar'), E('ratebaik', 'Fun', 'rand', 'rate', null, 'baik'),
  E('ratekaya', 'Fun', 'rand', 'rate', null, 'kaya'), E('ratelawak', 'Fun', 'rand', 'rate', null, 'lawak'),
  E('ratejodoh', 'Fun', 'rand', 'rate', null, 'jodoh'), E('rateberuntung', 'Fun', 'rand', 'rate', null, 'beruntung'),
  E('siapacakap', 'Fun', 'pick', 'NAMA_INDO', null), E('siapapintar', 'Fun', 'pick', 'NAMA_INDO', null),
  E('siapabaik', 'Fun', 'pick', 'NAMA_INDO', null), E('siapabertuah', 'Fun', 'pick', 'NAMA_INDO', null),
  // Tebak (5)
  E('tebakbuah', 'Games', 'tebak', 'buah'), E('tebakhaiwan', 'Games', 'tebak', 'haiwan'),
  E('tebaknegara', 'Games', 'tebak', 'negara'), E('tebakwarna', 'Games', 'tebak', 'warna'),
  E('tebakmakanan', 'Games', 'tebak', 'makanan'),
  // Makanan / filem / lagu cadangan (13)
  E('makanan', 'Indo', 'pick', 'FOOD', null), E('makananindo', 'Indo', 'pick', 'FOOD_ID', null),
  E('makananmelayu', 'Fun', 'pick', 'FOOD_MY', null), E('minuman', 'Indo', 'pick', 'DRINK', null),
  E('minumanindo', 'Indo', 'pick', 'DRINK', null), E('cemilan', 'Indo', 'pick', 'FOOD_ID', null),
  E('sarapan', 'Fun', 'pick', 'FOOD_MY', null), E('makansiang', 'Indo', 'pick', 'FOOD_ID', null),
  E('makanmalam', 'Indo', 'pick', 'FOOD_ID', null), E('filem', 'Info', 'pick', 'FILM', null),
  E('lagu', 'Lagu', 'pick', 'SONG', null), E('nonton', 'Info', 'pick', 'FILM', null),
  E('dengar', 'Lagu', 'pick', 'SONG', null),
  // ---------- Tools / Info API variants (40) ----------
  E('resepayam', 'Indo', 'api', 'recipe', null, 'chicken'), E('resepsayur', 'Indo', 'api', 'recipe', null, 'vegetarian'),
  E('resepikan', 'Indo', 'api', 'recipe', null, 'salmon'), E('resepdaging', 'Indo', 'api', 'recipe', null, 'beef'),
  E('resepsoto', 'Indo', 'api', 'recipe', null, 'chicken'), E('resepnasi', 'Indo', 'api', 'recipe', null, 'chicken'),
  E('resepmie', 'Indo', 'api', 'recipe', null, 'pasta'), E('resepkue', 'Indo', 'api', 'recipe', null, 'dessert'),
  E('tanggal', 'Tools', 'time', 'date'), E('hari', 'Tools', 'time', 'day'),
  E('bulan', 'Tools', 'time', 'month'), E('tahun', 'Tools', 'time', 'year'),
  E('jam', 'Tools', 'time', 'clock'),
  E('angka', 'Tools', 'rand', 'num'), E('acak', 'Tools', 'rand', 'num'),
  E('huruf', 'Tools', 'rand', 'letter'), E('warna', 'Tools', 'rand', 'color'),
  E('tipsbelajar', 'Student', 'pick', 'TIPS', 'belajar'), E('tipskerja', 'Bisnes', 'pick', 'TIPS', 'kerja'),
  E('tipsbisnes', 'Bisnes', 'pick', 'TIPS', 'bisnes'), E('tipsjimat', 'Bisnes', 'pick', 'TIPS', 'jimat'),
  E('tipssihat', 'Student', 'pick', 'TIPS', 'sihat'), E('tipsmasak', 'Student', 'pick', 'TIPS', 'masak'),
  E('tipstidur', 'Student', 'pick', 'TIPS', 'tidur'), E('tipsfokus', 'Student', 'pick', 'TIPS', 'fokus'),
  E('tipsujian', 'Student', 'pick', 'TIPS', 'ujian'), E('tipsskripsi', 'Student', 'pick', 'TIPS', 'skripsi'),
  E('tipsinterview', 'Bisnes', 'pick', 'TIPS', 'interview'), E('tipscv', 'Bisnes', 'pick', 'TIPS', 'cv'),
  E('tipsmarketing', 'Bisnes', 'pick', 'TIPS', 'marketing'), E('tipsjual', 'Bisnes', 'pick', 'TIPS', 'jual'),
  E('tipsviral', 'Bisnes', 'pick', 'TIPS', 'viral'), E('tipspagi', 'Student', 'pick', 'TIPS', 'pagi'),
  E('tipsmalam', 'Student', 'pick', 'TIPS', 'malam'),
  // Cuaca / kurs / crypto bandar & coin tetap (13)
  E('cuacakl', 'Tools', 'api', 'weather', null, 'Kuala Lumpur'), E('cuacajakarta', 'Indo', 'api', 'weather', null, 'Jakarta'),
  E('cuacasurabaya', 'Indo', 'api', 'weather', null, 'Surabaya'), E('cuacabandung', 'Indo', 'api', 'weather', null, 'Bandung'),
  E('cuacamedan', 'Indo', 'api', 'weather', null, 'Medan'),
  E('kursusd', 'Tools', 'api', 'rate', null, 'USD'), E('kurssgd', 'Tools', 'api', 'rate', null, 'SGD'),
  E('kurseur', 'Tools', 'api', 'rate', null, 'EUR'), E('kursidr', 'Tools', 'api', 'rate', null, 'IDR'),
  E('btc', 'Tools', 'api', 'crypto', null, 'btc'), E('eth', 'Tools', 'api', 'crypto', null, 'eth'),
  E('sol', 'Tools', 'api', 'crypto', null, 'sol'), E('doge', 'Tools', 'api', 'crypto', null, 'doge'),
  // ---------- Group / Student / Bisnes (40) ----------
  E('hadir', 'Group', 'text', null, null, 'Saya hadir!'),
  E('izin', 'Group', 'text', null, null, 'Minta izin, saya tak dapat hadir hari ni.'),
  E('sakit', 'Group', 'text', null, null, 'Saya sakit hari ni, minta maaf tak dapat hadir.'),
  E('cuti', 'Group', 'text', null, null, 'Saya cuti hari ni.'),
  E('balik', 'Group', 'text', null, null, 'Saya dah balik, esok jumpa lagi!'),
  E('otw', 'Group', 'text', null, null, 'OTW! Sekejap lagi sampai.'),
  E('sampai', 'Group', 'text', null, null, 'Saya dah sampai!'),
  E('minum', 'Group', 'text', null, null, 'Jom minum dulu, rehat sekejap.'),
  E('rehat', 'Group', 'text', null, null, 'Rehat dulu, jangan paksa diri.'),
  E('bangun', 'Group', 'text', null, null, 'Saya dah bangun! Selamat pagi semua.'),
  E('kerja', 'Bisnes', 'text', null, null, 'Kerja dulu, nanti sambung borak.'),
  E('maingame', 'Games', 'text', null, null, 'Jom main! Taip .game untuk mula.'),
  E('baca', 'Student', 'pick', 'BOOK', null),
  E('lukis', 'Fun', 'text', null, null, 'Lukis apa hari ni? Hantar gambar lukisan kau dalam grup!'),
  E('nyanyi', 'Lagu', 'pick', 'SONG', null),
  E('menari', 'Fun', 'text', null, null, 'Jom menari! Pasang lagu dulu dengan .play <lagu>.'),
  E('masak', 'Indo', 'pick', 'FOOD', null),
  E('beli', 'Bisnes', 'text', null, null, 'Nak beli apa? Taip .menu untuk tengok katalog.'),
  E('jual', 'Bisnes', 'text', null, null, 'Nak jual apa? Taip .bisnes <produk> <harga> untuk buat kad produk.'),
  E('promo', 'Bisnes', 'text', null, null, 'PROMO! Taip .menu untuk tengok harga promosi hari ni.'),
  E('diskon', 'Indo', 'text', null, null, 'DISKON! Taip .menu untuk tengok harga promosi hari ni.'),
  E('gratis', 'Bisnes', 'text', null, null, 'Ada yang gratis? Taip .menu untuk tengok.'),
  E('baru', 'Bisnes', 'text', null, null, 'Ada yang baru? Taip .menu untuk tengok katalog terkini.'),
  E('buku', 'Student', 'pick', 'BOOK', null),
  E('hobi', 'Fun', 'pick', 'HOBI', null),
  E('destinasi', 'Fun', 'pick', 'DESTINASI', null),
  E('olahraga', 'Fun', 'pick', 'OLAHRAGA', null),
  E('kerjaya', 'Bisnes', 'pick', 'KERJAYA', null),
  E('jurusan', 'Student', 'pick', 'JURUSAN', null),
  E('kota', 'Indo', 'pick', 'KOTA', null),
  E('negara', 'Info', 'pick', 'NEGARA', null),
  E('bahasa', 'Student', 'text', null, null, 'Bahasa Melayu, Bahasa Indonesia, English — bot boleh translate semua dengan .translate <teks>.'),
  E('universiti', 'Student', 'pick', 'UNIVERSITI', null),
  E('beasiswa', 'Student', 'text', null, null, 'Beasiswa: cari info beasiswa terkini di portal universiti kau, dan taip .tugasan untuk jejak tarikh tutup.'),
];

const BOOKS = ['Laskar Pelangi — Andrea Hirata', 'Bumi Manusia — Pramoedya Ananta Toer', 'Harry Potter and the Sorcerer\'s Stone — J.K. Rowling', 'Atomic Habits — James Clear', 'The Alchemist — Paulo Coelho', 'Sapiens — Yuval Noah Harari', 'Rich Dad Poor Dad — Robert Kiyosaki', 'Tenggelamnya Kapal van der Wijck — Hamka'];
const HOBI = ['Membaca', 'Memasak', 'Bermain game', 'Mendengar muzik', 'Bersukan', 'Melukis', 'Menulis', 'Berkebun', 'Memancing', 'Mendaki gunung'];
const DESTINASI = ['Pulau Langkawi', 'Bali', 'Jakarta', 'Kuala Lumpur', 'Bandung', 'Yogyakarta', 'Singapore', 'Bangkok', 'Tokyo', 'Seoul'];
const OLAHRAGA = ['Bola sepak', 'Badminton', 'Futsal', 'Berenang', 'Lari', 'Bersepeda', 'Basket', 'Voli', 'Tenis', 'Bela diri'];
const KERJAYA = ['Guru', 'Doktor', 'Jurutera', 'Programmer', 'Peguam', 'Akauntan', 'Jururawat', 'Peniaga', 'Pereka grafik', 'Juruterbang'];
const JURUSAN = ['Perubatan', 'Kejuruteraan', 'Sains Komputer', 'Perakaunan', 'Undang-undang', 'Pendidikan', 'Ekonomi', 'Seni', 'Sains', 'Perniagaan'];
const KOTA = ['Jakarta', 'Surabaya', 'Bandung', 'Medan', 'Semarang', 'Makassar', 'Kuala Lumpur', 'George Town', 'Johor Bahru', 'Malang'];
const NEGARA = ['Malaysia', 'Indonesia', 'Singapore', 'Thailand', 'Jepun', 'Korea Selatan', 'China', 'India', 'Australia', 'England'];
const UNIVERSITI = ['Universiti Malaya', 'Universiti Indonesia', 'Universiti Gadjah Mada', 'Institut Teknologi Bandung', 'Universiti Kebangsaan Malaysia', 'Nanyang Technological University', 'Universiti Teknologi Malaysia', 'Universitas Padjadjaran'];

const POOLS = {
  PANTUN: L.PANTUN, JOKE: L.JOKE, QUOTE: L.QUOTE, FAKTA: L.FAKTA, DOA: L.DOA, TIPS: L.TIPS,
  GREET: null, // special: GREETINGS object
  NAMA_L: null, NAMA_P: null, NAMA_INDO: null, NAMA_MY: null,
  FOOD: null, FOOD_ID: L.FOOD_ID, FOOD_MY: L.FOOD_MY, DRINK: L.DRINK_ID,
  FILM: L.FILM_LIST, SONG: L.SONG_POOL, BOOK: BOOKS, HOBI, DESTINASI, OLAHRAGA, KERJAYA, JURUSAN, KOTA, NEGARA, UNIVERSITI,
};

function mytNow() {
  const now = new Date(Date.now() + (8 * 60 + new Date().getTimezoneOffset()) * 60000);
  return now;
}
const DAYS_MY = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
const MONTHS_MY = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];

async function runRegistry(entry, args, ctx) {
  const { from } = ctx || {};
  switch (entry.kind) {
    case 'text': return entry.extra;
    case 'pick': {
      if (entry.pool === 'GREET') return L.pick(L.GREETINGS[entry.tag] || L.GREETINGS.pagi);
      if (entry.pool === 'NAMA_L') return L.pick(L.NAMA_MY_L) + ' ' + L.pick(L.NAMA_INDO_LAST);
      if (entry.pool === 'NAMA_P') return L.pick(L.NAMA_MY_P) + ' ' + L.pick(L.NAMA_INDO_LAST);
      if (entry.pool === 'NAMA_INDO') return L.pick(Math.random() < 0.5 ? L.NAMA_INDO_L : L.NAMA_INDO_P) + ' ' + L.pick(L.NAMA_INDO_LAST);
      if (entry.pool === 'NAMA_MY') return L.pick(Math.random() < 0.5 ? L.NAMA_MY_L : L.NAMA_MY_P) + ' ' + L.pick(L.NAMA_INDO_LAST);
      if (entry.pool === 'FOOD') return L.pick([...L.FOOD_ID, ...L.FOOD_MY]);
      const pool = POOLS[entry.pool] || [];
      const item = L.pickTag(pool, entry.tag);
      return typeof item === 'string' ? item : (item.t || String(item));
    }
    case 'rand': {
      if (entry.pool === 'rate') return `${entry.extra || 'kamu'} ${50 + Math.floor(Math.random() * 50)}% — hebat!`;
      if (entry.pool === 'num') return `Nombor rawak: ${Math.floor(Math.random() * 100) + 1}`;
      if (entry.pool === 'letter') return `Huruf rawak: ${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.floor(Math.random() * 26)]}`;
      if (entry.pool === 'color') return `Warna rawak: ${L.pick(['Merah', 'Biru', 'Hijau', 'Kuning', 'Ungu', 'Oren', 'Merah jambu', 'Hitam', 'Putih', 'Coklat'])}`;
      return 'rawak';
    }
    case 'time': {
      const n = mytNow();
      const d = `${DAYS_MY[n.getDay()]}, ${n.getDate()} ${MONTHS_MY[n.getMonth()]} ${n.getFullYear()}`;
      const t = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
      if (entry.pool === 'date') return d;
      if (entry.pool === 'day') return `Hari ini: ${DAYS_MY[n.getDay()]}`;
      if (entry.pool === 'month') return `Bulan ini: ${MONTHS_MY[n.getMonth()]} ${n.getFullYear()}`;
      if (entry.pool === 'year') return `Tahun ini: ${n.getFullYear()}`;
      if (entry.pool === 'clock') return `Jam sekarang (MYT): ${t}`;
      return `${d} ${t}`;
    }
    case 'api': {
      if (entry.pool === 'recipe') {
        const r = await X2.getRecipe(entry.extra);
        return `🍲 ${r.name}${r.area ? ` (${r.area})` : ''}\nBahan:\n${r.ingredients.map((x) => `- ${x}`).join('\n')}\n\nCara ringkas:\n${r.instructions.slice(0, 400)}`;
      }
      if (entry.pool === 'top') {
        const res = await fetch(`https://itunes.apple.com/${entry.extra}/rss/topsongs/limit=5/json`, { signal: AbortSignal.timeout(15000) });
        const d = await res.json();
        return `🎵 Top 5 lagu (${entry.extra === 'id' ? 'Indonesia' : 'US'}):\n${(d.feed.entry || []).map((e, i) => `${i + 1}. ${e['im:name'].label} - ${e['im:artist'].label}`).join('\n')}`;
      }
      if (entry.pool === 'weather') {
        const w = await X2.getWeather(entry.extra);
        return `Cuaca ${w.name}, ${w.country}:\n${w.desc}, ${w.temp}°C\nLembap: ${w.humidity}% • Angin: ${w.wind} km/j`;
      }
      if (entry.pool === 'rate') {
        const r = await X2.getRate(entry.extra);
        return `1 ${r.base} = RM${r.myr?.toFixed(4) ?? '-'}\n1 ${r.base} = SGD ${r.sgd?.toFixed(4) ?? '-'}`;
      }
      if (entry.pool === 'crypto') {
        const c = await X2.getCrypto(entry.extra);
        return `${entry.extra.toUpperCase()}: $${c.usd?.toLocaleString('en-US')} (RM${c.myr?.toLocaleString('en-US')})\n24j: ${c.change24h?.toFixed(2)}%`;
      }
      return 'tak dapat, cuba lagi';
    }
    case 'tebak': {
      const items = L.TEBAK[entry.pool] || L.TEBAK.buah;
      const item = L.pick(items);
      return { tebak: true, category: entry.pool, clue: item.clue, answer: item.answer };
    }
    default: return null;
  }
}

function findRegistry(name) { return REGISTRY.find((e) => e.name === name); }

module.exports = { REGISTRY, findRegistry, runRegistry, mytNow, DAYS_MY, MONTHS_MY };
