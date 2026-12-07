// lists.js — local content pools (free, no API, no key) for the 300-command registry
// and the fun commands. Items carry a `tag` so themed commands can filter.
// Pools: pantun, joke, quote, fakta, truth, dare, doa, tips, tebak, names, food, etc.
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const pickTag = (arr, tag) => {
  const f = arr.filter((x) => !tag || x.tag === tag);
  return pick(f.length ? f : arr);
};

const PANTUN = [
  { tag: 'cinta', t: 'Pergi ke kedai membeli kain,\nKain dibeli warna biru.\nKalau sayang jangan main-main,\nHati ini hanya untukmu.' },
  { tag: 'cinta', t: 'Bunga melati harum baunya,\nTumbuh subur di tepi kali.\nKalau rindu sebut namanya,\nDalam hati sentiasa diingati.' },
  { tag: 'cinta', t: 'Burung merpati terbang tinggi,\nHinggap sebentar di dahan jati.\nCinta sejati takkan pergi,\nWalau jauh tetap di hati.' },
  { tag: 'lawak', t: 'Makan nasi dengan sambal,\nSambal pedas sampai berair.\nKalau nak gelak jangan malu,\nKetawa saja sampai berair.' },
  { tag: 'lawak', t: 'Kucing belang makan ikan,\nIkan digoreng sampai garing.\nKalau kawan suka bergurau,\nHidup ini jadi ceria girang.' },
  { tag: 'rindu', t: 'Anak itik berenang di kali,\nBerenang jauh mencari ibu.\nRindu ini sukar diubati,\nHanya bertemu penawar rindu.' },
  { tag: 'rindu', t: 'Pohon kelapa di tepi pantai,\nDaun melambai ditiup bayu.\nJauh di mata dekat di hati,\nRindu ini hanya padamu.' },
  { tag: 'belajar', t: 'Pergi ke sekolah membawa buku,\nBuku dibaca setiap hari.\nRajin belajar jadi pandai,\nMasa depan cerah menanti.' },
  { tag: 'belajar', t: 'Tanam padi di sawah luas,\nSawah subur hasilnya banyak.\nIlmu dicari jangan malas,\nKelak berjaya hidup senang.' },
  { tag: 'sahabat', t: 'Bunga mawar di taman indah,\nHarum semerbak penyejuk hati.\nSahabat sejati susah senang,\nSentiasa ada di sisi.' },
  { tag: 'nasihat', t: 'Air yang tenang jangan disangka,\nTiada buaya di dalamnya.\nOrang yang diam jangan disangka,\nTiada ilmu di dadanya.' },
  { tag: 'nasihat', t: 'Buah cempedak di luar pagar,\nAmbil galah tolong jolokkan.\nHidup ini janganlah malas,\nRajin berusaha pasti berjaya.' },
  { tag: 'jenaka', t: 'Makan durian di tengah malam,\nDurian runtuh rezeki datang.\nKalau nak kaya jangan mengelam,\nRajin bekerja rezeki datang.' },
  { tag: 'melayu', t: 'Pulau Pandan jauh ke tengah,\nGunung Daik bercabang tiga.\nHancur badan dikandung tanah,\nBudi yang baik dikenang juga.' },
  { tag: 'cinta', t: 'Pisang emas dibawa belayar,\nMasak sebiji di atas peti.\nHutang emas boleh dibayar,\nHutang budi dibawa mati.' },
];

const JOKE = [
  { tag: 'bapak', t: 'Kenapa komputer tak pernah lapar? Sebab dia selalu ada byte.' },
  { tag: 'bapak', t: 'Apa beza wifi dengan isteri? Wifi kalau lemah boleh restart, isteri kalau lemah kena pujuk.' },
  { tag: 'bapak', t: 'Kenapa ayam menyeberang jalan? Sebab nak ke seberang, itu saja.' },
  { tag: 'programmer', t: 'Programmer tak mandi sebab takut bug — dia debug saja.' },
  { tag: 'programmer', t: 'Ada 10 jenis orang: yang faham binary dan yang tidak.' },
  { tag: 'programmer', t: 'Kenapa programmer suka kopi? Sebab kopi boleh di-java.' },
  { tag: 'kelakar', t: 'Saya tanya kucing saya kenapa dia asyik tidur. Dia jawab: sebab saya tak ada kerja.' },
  { tag: 'kelakar', t: 'Hidup ini macam wifi — kadang kuat, kadang hilang tanpa sebab.' },
  { tag: 'receh', t: 'Kenapa nasi goreng tak pernah kahwin? Sebab dia selalu digoreng.' },
  { tag: 'receh', t: 'Apa kata pensil pada pemadam? Kau selalu padamkan kesalahan aku.' },
  { tag: 'sekolah', t: 'Cikgu: kenapa kerja rumah tak siap? Murid: sebab kerja rumah saya, cikgu.' },
  { tag: 'sekolah', t: 'Kenapa buku matematik sedih? Sebab dia ada terlalu banyak masalah.' },
  { tag: 'kantor', t: 'Kerja dari rumah itu enak — sampai bos tahu kau kerja dari katil.' },
  { tag: 'kantor', t: 'Meeting boleh jadi email, tapi bos suka tengok muka kita mengantuk.' },
  { tag: 'kelakar', t: 'Saya bukan pemalas, saya cuma dalam mod penjimatan tenaga.' },
];

const QUOTE = [
  { tag: 'cinta', t: 'Cinta bukan tentang memiliki, tapi tentang menjaga. — Anonim' },
  { tag: 'cinta', t: 'Cinta sejati tidak datang dari mata, tapi dari hati yang ikhlas. — Anonim' },
  { tag: 'bijak', t: 'Ilmu itu cahaya, dan ia tidak akan sampai kepada hati yang malas. — Imam Syafie' },
  { tag: 'bijak', t: 'Jangan tanya apa yang negara boleh buat untukmu, tanya apa yang kau boleh buat untuk negara. — JFK' },
  { tag: 'semangat', t: 'Jangan pernah menyerah, kerana permulaan yang sukar selalunya membawa kejayaan. — Anonim' },
  { tag: 'semangat', t: 'Kegagalan adalah guru terbaik, asalkan kita mahu belajar darinya. — Anonim' },
  { tag: 'sukses', t: 'Sukses bukan kunci kebahagiaan, kebahagiaan adalah kunci sukses. — Albert Schweitzer' },
  { tag: 'sukses', t: 'Kerja keras mengalahkan bakat apabila bakat tidak bekerja keras. — Tim Notke' },
  { tag: 'kehidupan', t: 'Hidup itu 10% apa yang berlaku, 90% bagaimana kita bertindak balas. — Charles Swindoll' },
  { tag: 'kehidupan', t: 'Waktu yang paling gelap adalah sebelum fajar. — Peribahasa' },
  { tag: 'persahabatan', t: 'Sahabat sejati adalah keluarga yang kita pilih sendiri. — Anonim' },
  { tag: 'belajar', t: 'Belajarlah seolah-olah kau akan hidup selamanya, hiduplah seolah-olah kau akan mati esok. — Gandhi' },
  { tag: 'sabar', t: 'Sabar itu separuh daripada iman. — Hadis' },
  { tag: 'syukur', t: 'Bersyukur atas apa yang ada, nescaya yang tiada akan datang. — Anonim' },
  { tag: 'pagi', t: 'Setiap pagi adalah peluang baru untuk menjadi lebih baik dari semalam. — Anonim' },
  { tag: 'malam', t: 'Malam yang tenang adalah masa terbaik untuk merancang esok yang lebih baik. — Anonim' },
];

const FAKTA = [
  { tag: 'unik', t: 'Madu tidak pernah basi — madu berusia 3000 tahun yang dijumpai dalam kubur Mesir masih boleh dimakan.' },
  { tag: 'unik', t: 'Otak manusia menghasilkan elektrik yang cukup untuk menyalakan sebiji mentol kecil.' },
  { tag: 'sains', t: 'Air panas boleh membeku lebih cepat daripada air sejuk — dipanggil kesan Mpemba.' },
  { tag: 'sains', t: 'Cahaya matahari mengambil masa 8 minit 20 saat untuk sampai ke Bumi.' },
  { tag: 'haiwan', t: 'Gurita ada tiga jantung dan darahnya berwarna biru.' },
  { tag: 'haiwan', t: 'Kucing menghabiskan 70% hidupnya untuk tidur.' },
  { tag: 'sejarah', t: 'Tembok Besar China diikat dengan pulut sebagai bahan pelekat.' },
  { tag: 'sejarah', t: 'Perpustakaan pertama di dunia dibina lebih 4000 tahun lalu di Iraq.' },
  { tag: 'dunia', t: 'Terdapat lebih banyak cara untuk susun kad 52 helai daripada atom di Bumi.' },
  { tag: 'dunia', t: 'Negara terkecil di dunia ialah Vatican City, lebih kecil daripada kebanyakan taman.' },
  { tag: 'makanan', t: 'Pisang adalah beri secara botani, tapi strawberi bukan.' },
  { tag: 'makanan', t: 'Coklat pernah digunakan sebagai mata wang oleh orang Aztec.' },
  { tag: 'tubuh', t: 'Tulang manusia lebih kuat daripada konkrit dengan berat yang sama.' },
  { tag: 'tubuh', t: 'Jantung manusia berdegup kira-kira 100,000 kali sehari.' },
  { tag: 'ruang', t: 'Satu hari di Venus lebih lama daripada satu tahun di Venus.' },
  { tag: 'ruang', t: 'Terdapat lebih banyak bintang di alam semesta daripada butir pasir di semua pantai Bumi.' },
  { tag: 'teknologi', t: 'Emel pertama dihantar pada tahun 1971, sebelum internet wujud seperti hari ini.' },
  { tag: 'teknologi', t: 'Telefon pintar moden lebih berkuasa daripada komputer yang menghantar manusia ke bulan.' },
  { tag: 'laut', t: 'Lebih 80% lautan dunia masih belum diterokai manusia.' },
  { tag: 'laut', t: 'Ikan paus biru adalah haiwan terbesar yang pernah hidup di Bumi.' },
  { tag: 'indonesia', t: 'Indonesia mempunyai lebih 17,000 pulau — negara kepulauan terbesar di dunia.' },
  { tag: 'indonesia', t: 'Bahasa Indonesia dituturkan oleh lebih 270 juta orang.' },
  { tag: 'sekolah', t: 'Perpustakaan sekolah pertama di Malaysia dibuka pada tahun 1950-an.' },
  { tag: 'bumi', t: 'Bumi bukan bulat sempurna — ia sedikit leper di kutub dan membonjol di khatulistiwa.' },
];

const TRUTH = [
  { tag: 'cinta', t: 'Siapa orang terakhir yang kau rindukan sebelum tidur?' },
  { tag: 'cinta', t: 'Pernah tak kau suka seseorang tapi tak berani cakap? Siapa?' },
  { tag: 'cinta', t: 'Apa perkara paling romantik yang pernah kau buat?' },
  { tag: 'kawan', t: 'Siapa kawan paling rapat kau dalam grup ni, dan kenapa?' },
  { tag: 'kawan', t: 'Pernah tak kau berbohong pada kawan baik kau? Tentang apa?' },
  { tag: 'biasa', t: 'Apa makanan paling pelik yang pernah kau makan?' },
  { tag: 'biasa', t: 'Apa perkara paling memalukan yang pernah terjadi pada kau?' },
  { tag: 'biasa', t: 'Kalau boleh tukar satu perkara tentang diri kau, apa dia?' },
  { tag: 'biasa', t: 'Apa ketakutan terbesar kau?' },
  { tag: 'biasa', t: 'Pernah tak kau menangis tengok filem? Filem apa?' },
  { tag: 'kawan', t: 'Siapa dalam grup ni yang paling kelakar menurut kau?' },
  { tag: 'cinta', t: 'Apa ciri pasangan ideal bagi kau?' },
  { tag: 'biasa', t: 'Apa impian kau yang belum tercapai?' },
  { tag: 'biasa', t: 'Kalau diberi RM1 juta hari ini, apa kau buat dulu?' },
  { tag: 'kawan', t: 'Pernah tak kau cemburu dengan kawan kau? Kenapa?' },
  { tag: 'biasa', t: 'Lagu apa yang kau dengar berulang kali minggu ni?' },
  { tag: 'biasa', t: 'Apa rahsia kecil yang tak ramai orang tahu tentang kau?' },
  { tag: 'cinta', t: 'Pernah tak kau ditolak cinta? Cerita sikit.' },
  { tag: 'biasa', t: 'Kalau boleh hidup di mana saja, kau pilih mana?' },
  { tag: 'biasa', t: 'Apa perkara pertama kau buat bila bangun tidur?' },
];

const DARE = [
  { tag: 'berani', t: 'Hantar voice note nyanyi lagu kegemaran kau selama 10 saat.' },
  { tag: 'berani', t: 'Tukar gambar profil kau jadi gambar kucing selama 1 jam.' },
  { tag: 'berani', t: 'Taip "saya sayang grup ni" 3 kali dalam chat.' },
  { tag: 'lawak', t: 'Buat muka paling lawak dan hantar sebagai gambar / sticker.' },
  { tag: 'lawak', t: 'Cakap dengan loghat Kelantan selama 5 mesej seterusnya.' },
  { tag: 'lawak', t: 'Hantar emoji paling pelik yang kau ada.' },
  { tag: 'berani', t: 'Call kawan kau dan cakap kau rindu dia — sekarang.' },
  { tag: 'berani', t: 'Makan cili dan rakam reaksi kau.' },
  { tag: 'lawak', t: 'Tulis nama kau dengan kaki (guna jari kaki taip) — cuba saja.' },
  { tag: 'lawak', t: 'Berpura-pura jadi ayam selama 1 minit dalam voice note.' },
  { tag: 'berani', t: 'Hantar screenshot home screen telefon kau.' },
  { tag: 'berani', t: 'Cakap "aku sayang kamu" pada orang terakhir yang chat dengan kau.' },
  { tag: 'lawak', t: 'Nyanyi lagu kanak-kanak dengan suara paling serius.' },
  { tag: 'lawak', t: 'Buat pantun tentang grup ni sekarang juga.' },
  { tag: 'berani', t: 'Post status "saya sedang jatuh cinta" selama 10 minit.' },
  { tag: 'berani', t: 'Minta maaf pada seseorang yang kau pernah sakiti hati dia.' },
  { tag: 'lawak', t: 'Tiru gaya berjalan model selama 10 langkah dan rakam.' },
  { tag: 'lawak', t: 'Cakap bahasa Jawa / loghat lain selama 3 mesej.' },
  { tag: 'berani', t: 'Hantar gambar makanan terakhir yang kau makan.' },
  { tag: 'berani', t: 'Dedahkan satu rahsia kecil kau dalam grup ni.' },
];

const DOA = [
  { tag: 'makan', t: 'Doa makan:\nAllahumma barik lana fima razaktana waqina azabannar.\nMaksud: Ya Allah, berkatilah rezeki yang Engkau berikan kepada kami dan peliharalah kami dari azab api neraka.' },
  { tag: 'tidur', t: 'Doa tidur:\nBismika Allahumma ahya wa bismika amut.\nMaksud: Dengan nama-Mu Ya Allah aku hidup dan dengan nama-Mu aku mati.' },
  { tag: 'belajar', t: 'Doa belajar:\nRabbi zidni ilma warzuqni fahma.\nMaksud: Ya Tuhanku, tambahkanlah ilmuku dan berikanlah aku kefahaman.' },
  { tag: 'pagi', t: 'Doa pagi:\nAllahumma bika asbahna wa bika amsaina wa bika nahya wa bika namut wa ilaikan nusyur.\nMaksud: Ya Allah, dengan-Mu kami berpagi-pagi dan dengan-Mu kami berpetang-petang, dengan-Mu kami hidup dan dengan-Mu kami mati, dan kepada-Mu kami kembali.' },
  { tag: 'petang', t: 'Doa petang:\nAllahumma bika amsaina wa bika asbahna wa bika nahya wa bika namut wa ilaikal masir.\nMaksud: Ya Allah, dengan-Mu kami berpetang-petang dan dengan-Mu kami berpagi-pagi, dengan-Mu kami hidup dan dengan-Mu kami mati, dan kepada-Mu tempat kembali.' },
  { tag: 'bekerja', t: 'Doa bekerja:\nAllahumma inni as-aluka rizqan tayyiban wa ilman nafia wa amalan mutaqabbala.\nMaksud: Ya Allah, aku mohon rezeki yang baik, ilmu yang bermanfaat dan amalan yang diterima.' },
  { tag: 'berjalan', t: 'Doa keluar rumah:\nBismillahi tawakkaltu alallah, la hawla wa la quwwata illa billah.\nMaksud: Dengan nama Allah, aku bertawakal kepada Allah, tiada daya dan kekuatan kecuali dengan Allah.' },
  { tag: 'hujan', t: 'Doa hujan:\nAllahumma sayyiban nafia.\nMaksud: Ya Allah, jadikanlah hujan ini hujan yang bermanfaat.' },
  { tag: 'masukrumah', t: 'Doa masuk rumah:\nAllahumma inni as-aluka khairal mawlaji wa khairal makhraji, bismillahi walajna wa bismillahi kharajna wa alallahi rabbina tawakkalna.\nMaksud: Ya Allah, aku mohon kebaikan tempat masuk dan kebaikan tempat keluar.' },
  { tag: 'makan', t: 'Doa selepas makan:\nAlhamdulillahillazi at-amana wa saqana wa jaalana minal muslimin.\nMaksud: Segala puji bagi Allah yang memberi kami makan dan minum dan menjadikan kami orang Islam.' },
];

const TIPS = [
  { tag: 'belajar', t: 'Tips belajar: belajar 25 minit, rehat 5 minit (teknik Pomodoro). Ulang 4 kali, kemudian rehat panjang 15 minit.' },
  { tag: 'belajar', t: 'Tips belajar: ajar orang lain apa yang kau belajar — kalau kau boleh ajar, maksudnya kau faham.' },
  { tag: 'kerja', t: 'Tips kerja: buat senarai 3 tugas paling penting setiap pagi, siapkan yang paling susah dulu.' },
  { tag: 'kerja', t: 'Tips kerja: matikan notifikasi 1 jam untuk kerja fokus — hasilnya berganda.' },
  { tag: 'bisnes', t: 'Tips bisnes: pelanggan yang puas akan bawa 3 pelanggan baru. Jaga yang sedia ada dulu.' },
  { tag: 'bisnes', t: 'Tips bisnes: catat setiap sen masuk dan keluar — bisnes yang tak dicatat, susah nak membesar.' },
  { tag: 'jimat', t: 'Tips jimat: masak sendiri 4 hari seminggu boleh jimat sampai RM200 sebulan.' },
  { tag: 'jimat', t: 'Tips jimat: tunggu 24 jam sebelum beli barang bukan keperluan — kalau masih nak, baru beli.' },
  { tag: 'sihat', t: 'Tips sihat: minum air 8 gelas sehari dan jalan 30 minit — badan rasa lain dalam seminggu.' },
  { tag: 'sihat', t: 'Tips sihat: tidur 7-8 jam lebih penting daripada kopi pagi.' },
  { tag: 'masak', t: 'Tips masak: panaskan kuali dulu sebelum masuk minyak, makanan tak melekat.' },
  { tag: 'tidur', t: 'Tips tidur: jauhkan telefon 30 minit sebelum tidur, otak lebih cepat mengantuk.' },
  { tag: 'fokus', t: 'Tips fokus: satu tugas pada satu masa — multitasking sebenarnya melambatkan kerja.' },
  { tag: 'ujian', t: 'Tips ujian: tidur cukup malam sebelum ujian lebih berguna daripada berjaga sampai pagi.' },
  { tag: 'skripsi', t: 'Tips skripsi: tulis 200 patah perkataan sehari — dalam sebulan, skripsi siap.' },
  { tag: 'interview', t: 'Tips interview: datang 10 minit awal, senyum, dan sediakan 2 soalan untuk penemuduga.' },
  { tag: 'cv', t: 'Tips CV: 1 muka surat saja untuk pengalaman bawah 5 tahun, fokus pada hasil bukan tugas.' },
  { tag: 'marketing', t: 'Tips marketing: cerita pelanggan lebih meyakinkan daripada iklan sendiri.' },
  { tag: 'jual', t: 'Tips jual: jual manfaat, bukan ciri — orang beli sebab apa ia buat untuk mereka.' },
  { tag: 'viral', t: 'Tips viral: 3 saat pertama video tentukan orang scroll atau tengok sampai habis.' },
  { tag: 'pagi', t: 'Tips pagi: bangun, minum air, kena cahaya matahari 5 minit — badan terus segar.' },
  { tag: 'malam', t: 'Tips malam: tulis 3 perkara yang kau syukuri hari ini sebelum tidur.' },
];

const TEBAK = {
  buah: [
    { clue: 'Kulit berduri, isi kuning manis, raja buah.', answer: 'durian' },
    { clue: 'Bulat merah, kalau makan kena kupas, ada biji banyak.', answer: 'epal' },
    { clue: 'Kuning panjang, monyet suka makan.', answer: 'pisang' },
    { clue: 'Bulat oren, kaya vitamin C, kupas kulitnya.', answer: 'oren' },
    { clue: 'Isi putih, air manis, kulit keras coklat.', answer: 'kelapa' },
    { clue: 'Kecil-kecil ungu, tumbuh berkelompok, boleh buat jus.', answer: 'anggur' },
    { clue: 'Besar hijau, isi merah, biji hitam banyak.', answer: 'tembikai' },
    { clue: 'Kulit berbulu, isi hijau, kaya vitamin C.', answer: 'kiwi' },
    { clue: 'Manis, isi kuning, tumbuh di pokok tinggi, daun panjang.', answer: 'mangga' },
    { clue: 'Bulat kecil merah, masam manis, selalu dalam kek.', answer: 'ceri' },
  ],
  haiwan: [
    { clue: 'Raja hutan, bunyi mengaum, bulu keemasan.', answer: 'singa' },
    { clue: 'Belang hitam oren, lari paling laju di darat.', answer: 'harimau' },
    { clue: 'Boleh terbang waktu malam, tidur terbalik.', answer: 'kelawar' },
    { clue: 'Leher panjang, makan daun pokok tinggi.', answer: 'zirafah' },
    { clue: 'Berenang di laut, mamalia terbesar di dunia.', answer: 'paus' },
    { clue: 'Lompat tinggi, ada poket untuk anaknya.', answer: 'kanggaru' },
    { clue: 'Badan berbelang hitam putih, seperti kuda.', answer: 'zebra' },
    { clue: 'Paruh besar warna-warni, boleh tiru suara manusia.', answer: 'kakak tua' },
    { clue: 'Merangkak perlahan, bawa rumah di belakang.', answer: 'siput' },
    { clue: 'Hidup di air dan darat, melompat, bunyi "kong".', answer: 'katak' },
  ],
  negara: [
    { clue: 'Negara ini ada Menara Eiffel.', answer: 'perancis' },
    { clue: 'Negara ini ada Tembok Besar.', answer: 'china' },
    { clue: 'Negara ini ada Menara Pisa yang condong.', answer: 'itali' },
    { clue: 'Negara ini ada kanggaru dan koala.', answer: 'australia' },
    { clue: 'Negara ini ada piramid Giza.', answer: 'mesir' },
    { clue: 'Negara ini ada Taj Mahal.', answer: 'india' },
    { clue: 'Negara ini ada sakura dan sushi.', answer: 'jepun' },
    { clue: 'Negara ini ada Menara Petronas.', answer: 'malaysia' },
    { clue: 'Negara ini ada Candi Borobudur.', answer: 'indonesia' },
    { clue: 'Negara ini ada Big Ben dan London Bridge.', answer: 'england' },
  ],
  warna: [
    { clue: 'Warna langit waktu siang.', answer: 'biru' },
    { clue: 'Warna darah dan cili.', answer: 'merah' },
    { clue: 'Warna daun dan rumput.', answer: 'hijau' },
    { clue: 'Warna matahari dan pisang masak.', answer: 'kuning' },
    { clue: 'Warna langit malam.', answer: 'hitam' },
    { clue: 'Warna awan dan susu.', answer: 'putih' },
    { clue: 'Warna oren + merah jambu, bunga mawar.', answer: 'merah jambu' },
    { clue: 'Warna buah oren.', answer: 'oren' },
  ],
  makanan: [
    { clue: 'Nasi + sambal + ayam, makanan kebangsaan Malaysia.', answer: 'nasi lemak' },
    { clue: 'Mee goreng dengan telur dan sayur, popular di pasar malam.', answer: 'mee goreng' },
    { clue: 'Roti canai + kuah dal, sarapan kegemaran.', answer: 'roti canai' },
    { clue: 'Sup berempah dengan daging, dimakan dengan nasi impit.', answer: 'soto' },
    { clue: 'Ayam goreng berempah dari Indonesia, pedas.', answer: 'ayam geprek' },
    { clue: 'Nasi goreng dengan kicap manis, ada telur mata.', answer: 'nasi goreng' },
    { clue: 'Bebola daging dalam sup, dari Indonesia.', answer: 'bakso' },
    { clue: 'Makanan Jepun: nasi + ikan mentah.', answer: 'sushi' },
  ],
};

const NAMA_INDO_L = ['Budi', 'Agus', 'Joko', 'Rudi', 'Dedi', 'Andi', 'Bambang', 'Slamet', 'Wawan', 'Eko', 'Fajar', 'Rizky', 'Putra', 'Dimas', 'Arif'];
const NAMA_INDO_P = ['Siti', 'Dewi', 'Ayu', 'Rina', 'Maya', 'Putri', 'Sari', 'Lestari', 'Ratna', 'Intan', 'Nadia', 'Fitri', 'Wulan', 'Rani', 'Tania'];
const NAMA_INDO_LAST = ['Santoso', 'Wijaya', 'Pratama', 'Saputra', 'Kusuma', 'Hidayat', 'Nugroho', 'Setiawan', 'Gunawan', 'Laksmana', 'Maharani', 'Anggraini', 'Puspita', 'Utama', 'Firmansyah'];
const NAMA_MY_L = ['Ahmad', 'Ali', 'Abu', 'Hassan', 'Ibrahim', 'Ismail', 'Kumar', 'Raj', 'Wei', 'Chong', 'Azman', 'Faizal', 'Hakim', 'Nizam', 'Syed'];
const NAMA_MY_P = ['Aisyah', 'Fatimah', 'Siti', 'Nurul', 'Mei', 'Li', 'Priya', 'Devi', 'Aminah', 'Zainab', 'Farah', 'Hana', 'Lina', 'Mira', 'Sofia'];

const FOOD_ID = ['Nasi Goreng', 'Mie Ayam', 'Bakso', 'Soto Ayam', 'Ayam Geprek', 'Rendang', 'Gado-Gado', 'Nasi Padang', 'Sate Ayam', 'Pecel Lele', 'Rawon', 'Gudeg', 'Pempek', 'Ketoprak', 'Nasi Uduk'];
const FOOD_MY = ['Nasi Lemak', 'Roti Canai', 'Mee Goreng', 'Laksa', 'Char Kway Teow', 'Nasi Kerabu', 'Satay', 'Rendang Daging', 'Ayam Percik', 'Ikan Bakar', 'Mee Rebus', 'Nasi Ayam', 'Cendol', 'Rojak', 'Kaya Toast'];
const DRINK_ID = ['Es Teh Manis', 'Es Jeruk', 'Kopi Tubruk', 'Es Kopi Susu', 'Jus Alpukat', 'Es Campur', 'Teh Tarik', 'Es Cendol', 'Wedang Jahe', 'Es Kelapa Muda'];
const FILM_LIST = ['Josee, the Tiger and the Fish', 'A Silent Voice', 'Your Name', 'Spirited Away', 'Coco', 'Up', 'Toy Story', 'Frozen', 'Moana', 'Inside Out', 'Soul', 'Encanto', 'Turning Red', 'Luca', 'Raya and the Last Dragon'];
const SONG_POOL = ['drivers license', 'the cure', 'take me home', 'vampire', 'good 4 u', 'deja vu', 'traitor', 'brutal', 'happier', 'favorite crime'];
const GREETINGS = {
  pagi: ['Selamat pagi! Semoga hari ni lebih baik dari semalam.', 'Pagi! Minum air dulu, baru mula kerja.', 'Selamat pagi semua — hari baru, semangat baru.'],
  petang: ['Selamat petang! Rehat sekejap, minum petang dulu.', 'Petang ni jangan lupa rehat, esok masih panjang.'],
  malam: ['Selamat malam! Rehat elok-elok, esok bangun segar.', 'Malam ni tidur awal sikit, badan perlukan rehat.'],
  tidur: ['Selamat tidur! Mimpi indah.', 'Tidur dulu, esok kita sambung.'],
  makan: ['Selamat makan! Jangan lupa baca doa dulu.', 'Makan sedap-sedap, jangan diet hari ni.'],
};

module.exports = { pick, pickTag, PANTUN, JOKE, QUOTE, FAKTA, TRUTH, DARE, DOA, TIPS, TEBAK, NAMA_INDO_L, NAMA_INDO_P, NAMA_INDO_LAST, NAMA_MY_L, NAMA_MY_P, FOOD_ID, FOOD_MY, DRINK_ID, FILM_LIST, SONG_POOL, GREETINGS };
