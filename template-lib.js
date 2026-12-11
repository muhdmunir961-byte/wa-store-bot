// template-lib.js — template teks siap copy-paste (gaya draf aduan OJK).
// .template -> senarai. .template <nama> -> bot hantar template dengan
// placeholder [Field]. Reply mesej tu dengan maklumat (satu baris satu
// field, ikut turutan — atau "Field: nilai") -> bot isi dan hantar versi siap.
// Semua template generik — tiada data peribadi sesiapa dalam fail ni.

const TEMPLATES = {
  'aduan-ojk': {
    title: 'Pengaduan ke OJK (Bahasa Indonesia)',
    fields: ['Nama lengkap', 'No KTP', 'No HP', 'Nama aplikasi/perusahaan', 'Jumlah tagihan', 'Kronologi kejadian', 'Tanggal'],
    body: `Subjek: Pengaduan Praktik Penagihan Intimidatif — [Nama aplikasi/perusahaan]

Yth. Otoritas Jasa Keuangan,

Saya yang bertanda tangan di bawah ini:
Nama: [Nama lengkap]
No. KTP: [No KTP]
No. HP: [No HP]

Dengan ini mengadukan [Nama aplikasi/perusahaan] atas praktik penagihan yang intimidatif dan mengandung ancaman oleh debt collector pihak ketiga.

Kronologi:
- Saya memiliki pinjaman di [Nama aplikasi/perusahaan] dengan jumlah tagihan [Jumlah tagihan].
- [Kronologi kejadian]

Ancaman dan intimidasi tersebut melanggar ketentuan pelindungan konsumen (POJK Nomor 22 Tahun 2023) dan merupakan praktik penagihan yang dilarang OJK.

Saya mohon OJK menindaklanjuti pengaduan ini dan meminta [Nama aplikasi/perusahaan] menghentikan praktik penagihan intimidatif tersebut. Bukti berupa tangkapan layar pesan ancaman dan tagihan terlampir.

Atas perhatian dan tindak lanjutnya, saya ucapkan terima kasih.

Hormat saya,
[Nama lengkap]
[Tanggal]`,
  },
  'aduan': {
    title: 'Surat aduan rasmi (BM)',
    fields: ['Nama penuh', 'No IC', 'No telefon', 'Alamat', 'Pihak diadu', 'Perkara aduan', 'Kronologi', 'Tarikh'],
    body: `[Nama penuh]
[Alamat]
No. Tel: [No telefon]

Tarikh: [Tarikh]

Kepada:
[Pihak diadu]

Tuan/Puan,

ADUAN BERKENAAN [Perkara aduan]

Dengan segala hormatnya, saya [Nama penuh] (No. IC: [No IC]) ingin membuat aduan berkenaan perkara di atas.

2. Kronologi kejadian adalah seperti berikut:
[Kronologi]

3. Sehubungan itu, saya memohon pihak tuan/puan menyiasat perkara ini dan mengambil tindakan sewajarnya. Segala kerjasama dan perhatian pihak tuan/puan amat saya hargai.

Sekian, terima kasih.

Yang benar,

[Nama penuh]`,
  },
  'surat-rasmi': {
    title: 'Surat rasmi umum (BM)',
    fields: ['Nama penuh', 'Alamat pengirim', 'No telefon', 'Penerima', 'Alamat penerima', 'Perkara', 'Isi surat', 'Tarikh'],
    body: `[Nama penuh]
[Alamat pengirim]
No. Tel: [No telefon]

Tarikh: [Tarikh]

Kepada:
[Penerima]
[Alamat penerima]

Tuan/Puan,

[Perkara]

Dengan segala hormatnya, perkara di atas adalah dirujuk.

2. [Isi surat]

3. Segala perhatian dan kerjasama pihak tuan/puan dalam perkara ini amat saya hargai dan didahului dengan ucapan terima kasih.

Sekian.

Yang benar,

[Nama penuh]`,
  },
  'email-rasmi': {
    title: 'Email rasmi (BM)',
    fields: ['Nama penerima', 'Perkara', 'Isi email', 'Nama penuh', 'Jawatan/organisasi', 'No telefon'],
    body: `Subjek: [Perkara]

Assalamualaikum dan salam sejahtera [Nama penerima],

[Isi email]

Segala perhatian dan kerjasama pihak tuan/puan amat saya hargai.

Sekian, terima kasih.

Yang benar,
[Nama penuh]
[Jawatan/organisasi]
No. Tel: [No telefon]`,
  },
  'cuti': {
    title: 'Permohonan cuti (BM)',
    fields: ['Nama penuh', 'Jawatan', 'Bahagian/syarikat', 'Nama penyelia', 'Tarikh mula cuti', 'Tarikh tamat cuti', 'Sebab cuti', 'Tarikh'],
    body: `[Nama penuh]
[Jawatan]
[Bahagian/syarikat]

Tarikh: [Tarikh]

Kepada:
[Nama penyelia]

Tuan/Puan,

PERMOHONAN CUTI DARI [Tarikh mula cuti] HINGGA [Tarikh tamat cuti]

Dengan segala hormatnya, saya [Nama penuh] ingin memohon cuti bermula [Tarikh mula cuti] hingga [Tarikh tamat cuti] atas sebab [Sebab cuti].

2. Sepanjang tempoh cuti, tugas-tugas saya akan diserahkan kepada rakan sekerja yang berkenaan dan saya boleh dihubungi sekiranya ada perkara kecemasan.

3. Pertimbangan dan kelulusan pihak tuan/puan amat saya hargai.

Sekian, terima kasih.

Yang benar,

[Nama penuh]`,
  },
  'berhenti-kerja': {
    title: 'Surat berhenti kerja (BM)',
    fields: ['Nama penuh', 'Jawatan', 'Syarikat', 'Nama penyelia/HR', 'Tarikh akhir bekerja', 'Sebab (pilihan)', 'Tarikh'],
    body: `[Nama penuh]
[Jawatan]
[Syarikat]

Tarikh: [Tarikh]

Kepada:
[Nama penyelia/HR]

Tuan/Puan,

NOTIS BERHENTI KERJA

Dengan segala hormatnya, saya [Nama penuh] ingin memaklumkan bahawa saya akan berhenti kerja sebagai [Jawatan] di [Syarikat], dan hari terakhir saya bekerja ialah pada [Tarikh akhir bekerja].

2. Sebab: [Sebab (pilihan)].

3. Saya mengucapkan terima kasih atas peluang, bimbingan dan pengalaman yang diberikan sepanjang saya berkhidmat di sini. Saya akan memastikan penyerahan tugas dibuat dengan teratur sebelum tarikh akhir tersebut.

Sekian, terima kasih.

Yang benar,

[Nama penuh]`,
  },
  'permohonan-kerja': {
    title: 'Surat permohonan kerja (BM)',
    fields: ['Nama penuh', 'Alamat', 'No telefon', 'Email', 'Jawatan dipohon', 'Nama syarikat', 'Pengalaman/kemahiran ringkas', 'Tarikh'],
    body: `[Nama penuh]
[Alamat]
No. Tel: [No telefon]
Email: [Email]

Tarikh: [Tarikh]

Kepada:
Pengurus Sumber Manusia
[Nama syarikat]

Tuan/Puan,

PERMOHONAN JAWATAN [Jawatan dipohon]

Dengan segala hormatnya, saya [Nama penuh] ingin memohon jawatan [Jawatan dipohon] di [Nama syarikat] seperti yang diiklankan.

2. Ringkasan pengalaman dan kemahiran saya: [Pengalaman/kemahiran ringkas].

3. Bersama-sama ini saya sertakan resume untuk pertimbangan pihak tuan/puan. Saya bersedia menghadiri temu duga pada bila-bila masa yang ditetapkan.

Segala perhatian pihak tuan/puan amat saya hargai.

Sekian, terima kasih.

Yang benar,

[Nama penuh]`,
  },
  'tuntutan': {
    title: 'Tuntutan bayaran balik / refund (BM)',
    fields: ['Nama penuh', 'No telefon', 'Pihak dituntut', 'Produk/perkhidmatan', 'Tarikh transaksi', 'Jumlah dituntut', 'Sebab tuntutan', 'Tarikh'],
    body: `[Nama penuh]
No. Tel: [No telefon]

Tarikh: [Tarikh]

Kepada:
[Pihak dituntut]

Tuan/Puan,

TUNTUTAN BAYARAN BALIK — [Produk/perkhidmatan]

Dengan segala hormatnya, saya [Nama penuh] ingin menuntut bayaran balik sebanyak [Jumlah dituntut] bagi [Produk/perkhidmatan] yang dibeli/dilanggan pada [Tarikh transaksi].

2. Sebab tuntutan: [Sebab tuntutan].

3. Saya memohon bayaran balik dibuat dalam tempoh 14 hari dari tarikh surat ini. Bukti transaksi disertakan bersama.

Segala kerjasama pihak tuan/puan amat saya hargai.

Sekian, terima kasih.

Yang benar,

[Nama penuh]`,
  },
  'jemputan': {
    title: 'Jemputan majlis (BM)',
    fields: ['Nama penganjur', 'Nama majlis', 'Tarikh majlis', 'Masa', 'Tempat', 'No telefon RSVP'],
    body: `Assalamualaikum dan salam sejahtera,

Dengan segala hormatnya, [Nama penganjur] menjemput tuan/puan ke [Nama majlis] yang akan diadakan seperti butiran berikut:

Tarikh: [Tarikh majlis]
Masa: [Masa]
Tempat: [Tempat]

Kehadiran tuan/puan amat kami alu-alukan. Sila sahkan kehadiran melalui [No telefon RSVP].

Sekian, terima kasih.

[Nama penganjur]`,
  },
};

function listText() {
  const keys = Object.keys(TEMPLATES);
  const lines = keys.map((k, i) => `${i + 1}. .template ${k} — ${TEMPLATES[k].title}`);
  return `📋 Template siap copy-paste:\n\n${lines.join('\n')}\n\nTaip .template <nama> untuk dapat template. Lepas tu reply mesej template dengan maklumat kau (satu baris satu field, ikut turutan) — bot isi siap untuk copy-paste.`;
}

function getTemplate(name) {
  const q = String(name || '').trim().toLowerCase().replace(/\s+/g, '-');
  if (!q) return null;
  if (TEMPLATES[q]) return { key: q, ...TEMPLATES[q] };
  const keys = Object.keys(TEMPLATES);
  const hit = keys.find((k) => k.startsWith(q)) || keys.find((k) => k.includes(q));
  return hit ? { key: hit, ...TEMPLATES[hit] } : null;
}

// Isi placeholder [Field] dari input user.
// Input: baris-baris teks. Kalau baris bentuk "Field: nilai" dan Field
// sepadan dengan nama field (tak kira huruf besar/kecil), guna padanan tu.
// Baris lain diisi ikut turutan field yang belum terisi.
function fillTemplate(tpl, input) {
  const fields = tpl.fields || [];
  const values = {};
  const lines = String(input || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const plain = [];
  for (const line of lines) {
    const m = line.match(/^([^:]{2,40}):\s*(.+)$/);
    let matched = false;
    if (m) {
      const f = fields.find((x) => x.toLowerCase() === m[1].trim().toLowerCase());
      if (f) { values[f] = m[2].trim(); matched = true; }
    }
    if (!matched) plain.push(line);
  }
  let pi = 0;
  for (const f of fields) {
    if (!(f in values) && pi < plain.length) values[f] = plain[pi++];
  }
  let text = tpl.body;
  const missing = [];
  for (const f of fields) {
    if (values[f]) text = text.split(`[${f}]`).join(values[f]);
    else missing.push(f);
  }
  return { text, missing };
}

function templateMessage(tpl) {
  // Body dalam blok ``` supaya WA render sebagai code block (monospace,
  // senang copy) — gaya draf aduan yang Munn tunjuk 2026-12-11.
  return `📋 Template: ${tpl.title}\n\n\`\`\`\n${tpl.body}\n\`\`\`\n\n—\nNak bot isi siap? Reply mesej ni dengan maklumat kau, satu baris satu field ikut turutan:\n${tpl.fields.map((f, i) => `${i + 1}. ${f}`).join('\n')}`;
}

module.exports = { TEMPLATES, listText, getTemplate, fillTemplate, templateMessage };
