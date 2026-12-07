// docx.js — DOCX generator minimal, pure Node (zlib saja, tiada dependency baru).
// DOCX = ZIP dengan [Content_Types].xml + _rels/.rels + word/document.xml
// (+ word/styles.xml untuk Title/Heading1/Heading2). Boleh dibuka Word /
// LibreOffice / Google Docs. Jalan di VM + Coolify tanpa ubah Dockerfile.
const zlib = require('zlib');

// ---------- CRC32 (ZIP perlukan) ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// ---------- ZIP writer minimal (deflate) ----------
function zipFile(files) {
  // files: [{ name, data: Buffer }]
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const nameBuf = Buffer.from(f.name, 'utf8');
    const deflated = zlib.deflateRawSync(f.data);
    const crc = crc32(f.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // flags: UTF-8
    local.writeUInt16LE(8, 8); // method: deflate
    local.writeUInt16LE(0, 10); // time
    local.writeUInt16LE(0, 12); // date
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(deflated.length, 18);
    local.writeUInt32LE(f.data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, nameBuf, deflated);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4); // version made by
    cen.writeUInt16LE(20, 6); // version needed
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(8, 10);
    cen.writeUInt16LE(0, 12);
    cen.writeUInt16LE(0, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(deflated.length, 20);
    cen.writeUInt32LE(f.data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt16LE(0, 30); // extra
    cen.writeUInt16LE(0, 32); // comment
    cen.writeUInt16LE(0, 34); // disk
    cen.writeUInt16LE(0, 36); // int attrs
    cen.writeUInt32LE(0, 38); // ext attrs
    cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += local.length + nameBuf.length + deflated.length;
  }
  const centralSize = central.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...chunks, ...central, end]);
}

// ---------- XML ----------
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`;

const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-MY"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="240"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="200" w:after="80"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style></w:styles>`;

// Para: { text, style: 'Title'|'Heading1'|'Heading2'|'Normal', bold, italic, align: 'center'|'right'|'left', bullet: bool }
function paraXml(p) {
  const style = p.style || 'Normal';
  const jc = p.align ? `<w:jc w:val="${p.align}"/>` : '';
  const pPr = `<w:pPr><w:pStyle w:val="${style}"/>${jc}${p.bullet ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : ''}</w:pPr>`;
  const rPr = (p.bold || p.italic) ? `<w:rPr>${p.bold ? '<w:b/>' : ''}${p.italic ? '<w:i/>' : ''}</w:rPr>` : '';
  // Baris kosong -> run kosong (kekalkan spacing)
  const text = p.text === '' ? '<w:r><w:t xml:space="preserve"></w:t></w:r>' : `<w:r>${rPr}<w:t xml:space="preserve">${esc(p.text)}</w:t></w:r>`;
  return `<w:p>${pPr}${text}</w:p>`;
}

function buildDocx({ title, author, paras }) {
  const t = title || 'Dokumen';
  const body = (paras || []).map(paraXml).join('');
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(t)}</dc:title><dc:creator>${esc(author || 'Merlyn')}</dc:creator><cp:lastModifiedBy>${esc(author || 'Merlyn')}</cp:lastModifiedBy></cp:coreProperties>`;
  const appXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Merlyn Bot</Application></Properties>`;
  return zipFile([
    { name: '[Content_Types].xml', data: Buffer.from(CONTENT_TYPES, 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(RELS, 'utf8') },
    { name: 'word/_rels/document.xml.rels', data: Buffer.from(DOC_RELS, 'utf8') },
    { name: 'word/document.xml', data: Buffer.from(documentXml, 'utf8') },
    { name: 'word/styles.xml', data: Buffer.from(STYLES, 'utf8') },
    { name: 'docProps/core.xml', data: Buffer.from(coreXml, 'utf8') },
    { name: 'docProps/app.xml', data: Buffer.from(appXml, 'utf8') },
  ]);
}

// ---------- Teks -> paras ----------
// "# " -> Heading1, "## " -> Heading2, "- " / "• " -> bullet, baris kosong -> spacing
function textToParas(text) {
  const paras = [];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (line.startsWith('# ')) paras.push({ text: line.slice(2).trim(), style: 'Heading1' });
    else if (line.startsWith('## ')) paras.push({ text: line.slice(3).trim(), style: 'Heading2' });
    else if (/^[-•]\s/.test(line)) paras.push({ text: line.replace(/^[-•]\s/, ''), bullet: true });
    else paras.push({ text: line });
  }
  return paras;
}

// ---------- Template siap (isi melalui reply-to-continue) ----------
const TEMPLATES = {
  surat: {
    title: 'Surat Rasmi',
    fields: ['Nama pengirim', 'Alamat pengirim', 'Nama penerima', 'Jawatan penerima', 'Alamat penerima', 'Perkara (tajuk surat)', 'Isi surat (1-3 ayat)'],
    hint: 'Reply mesej ni dengan maklumat, satu baris satu field, ikut turutan:\nNama kau\nAlamat kau\nNama penerima\nJawatan penerima\nAlamat penerima\nPerkara surat\nIsi surat',
    build: (v) => [
      { text: v[0] || '[Nama]', bold: true },
      { text: v[1] || '[Alamat]' },
      { text: '' },
      { text: v[2] || '[Nama penerima]' },
      { text: v[3] || '[Jawatan]' },
      { text: v[4] || '[Alamat penerima]' },
      { text: '' },
      { text: 'Tuan/Puan,', },
      { text: '' },
      { text: (v[5] || '[Perkara]').toUpperCase(), bold: true },
      { text: '' },
      { text: v[6] || '[Isi surat]' },
      { text: '' },
      { text: 'Sekian, terima kasih.' },
      { text: '' },
      { text: 'Yang benar,' },
      { text: '' },
      { text: v[0] || '[Nama]', bold: true },
    ],
  },
  resume: {
    title: 'Resume / CV',
    fields: ['Nama penuh', 'No telefon', 'Email', 'Alamat', 'Jawatan dipohon', 'Pendidikan (sekolah/universiti + tahun)', 'Pengalaman kerja (atau "Tiada")', 'Kemahiran (pisah koma)'],
    hint: 'Reply mesej ni dengan maklumat, satu baris satu field, ikut turutan:\nNama penuh\nNo telefon\nEmail\nAlamat\nJawatan dipohon\nPendidikan\nPengalaman kerja\nKemahiran (pisah koma)',
    build: (v) => [
      { text: v[0] || '[Nama]', style: 'Title' },
      { text: `${v[1] || '[Telefon]'}  |  ${v[2] || '[Email]'}`, align: 'center' },
      { text: v[3] || '[Alamat]', align: 'center' },
      { text: '' },
      { text: `Jawatan dipohon: ${v[4] || '[Jawatan]'}`, bold: true },
      { text: '' },
      { text: 'Pendidikan', style: 'Heading1' },
      { text: v[5] || '[Pendidikan]' },
      { text: 'Pengalaman Kerja', style: 'Heading1' },
      { text: v[6] || '[Pengalaman]' },
      { text: 'Kemahiran', style: 'Heading1' },
      ...(String(v[7] || '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => ({ text: s, bullet: true }))),
    ],
  },
  tugasan: {
    title: 'Tugasan',
    fields: ['Nama penuh', 'No matrik / ID pelajar', 'Kursus / subjek', 'Tajuk tugasan', 'Nama pensyarah', 'Isi tugasan (ringkas, boleh banyak baris)'],
    hint: 'Reply mesej ni dengan maklumat, satu baris satu field, ikut turutan:\nNama penuh\nNo matrik\nKursus\nTajuk tugasan\nNama pensyarah\nIsi tugasan (boleh banyak baris, baris "# " jadi tajuk besar, "- " jadi bullet)',
    build: (v) => {
      const head = [
        { text: v[3] || '[Tajuk tugasan]', style: 'Title' },
        { text: '' },
        { text: `Nama: ${v[0] || '[Nama]'}`, bold: true },
        { text: `No Matrik: ${v[1] || '[No matrik]'}` },
        { text: `Kursus: ${v[2] || '[Kursus]'}` },
        { text: `Pensyarah: ${v[4] || '[Pensyarah]'}` },
        { text: '' },
      ];
      return head.concat(textToParas(v.slice(5).join('\n') || '[Isi tugasan]'));
    },
  },
};

function safeFilename(s) {
  return String(s || 'dokumen').replace(/[^\w\- ]/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'dokumen';
}

module.exports = { buildDocx, textToParas, TEMPLATES, safeFilename };
