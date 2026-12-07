// templates.js — template JUALAN store Meyrn. SEMUA tentang jualan saja.
// Gaya minimal plain text (citarasa Munn): no fancy font, no box drawing.
// Harga RM, bayar DuitNow. Nama store / no DuitNow dalam .env:
// STORE_NAME, DIGIFLAZZ_DUITNOW. Yang bukan jualan (menu AI, contoh
// kedai lama) dah DIBUANG — fail ni jualan saja.
const STORE = process.env.STORE_NAME || 'Meyrn';
const PAY = process.env.DIGIFLAZZ_DUITNOW || 'DM owner untuk no DuitNow';

// Game yang dijual (topup). Senarai ringkas — harga ikut .harga <game>.
const GAMES = ['MLBB', 'Free Fire', 'PUBG Mobile', 'Genshin Impact', 'Honkai: Star Rail', 'Valorant', 'Roblox', 'Honor of Kings', 'CODM'];

const welcome = () => `Selamat datang ke ${STORE}
Kedai topup game — murah, proses 1-5 minit lepas bayar.

Taip .menu untuk menu jualan
Taip .katalog untuk senarai game
Taip .harga <game> untuk harga
Contoh: .harga ml 86`;

const menu = () => `${STORE} - menu jualan

1. Katalog game - .katalog
2. Harga topup - .harga <game> [pack]
   contoh: .harga ml 86
3. Order topup - .topup <game> <pack> <id> [zone]
   contoh: .topup ml 86 12345678 1234
4. Bayar - DuitNow, letak Reference order
5. Cek status order - .status <ref>
6. Promo hari ini - .promo
7. Format order - .order
8. Admin - .admin

Bayar: DuitNow
${PAY}`;

const katalog = () => `${STORE} - katalog topup game

${GAMES.map((g, i) => `${i + 1}. ${g}`).join('\n')}

Harga: .harga <game> [pack]
contoh: .harga ml 86
contoh: .harga ff 140

Order: .topup <game> <pack> <id> [zone]
contoh: .topup ml 86 12345678 1234

Bayar: DuitNow, letak Reference order
${PAY}`;

const promo = (text) => {
  const t = String(text || '').trim();
  if (t) return `Promo hari ini - ${STORE}\n\n${t}\n\nOrder: .topup <game> <pack> <id>\nBayar: DuitNow (${PAY})`;
  return `Promo hari ini - ${STORE}\n\nBelum ada promo hari ini.\nTaip .harga <game> untuk harga semasa.\ncontoh: .harga ml 86`;
};

const harga = (game, items) => {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return `${game || 'Game'} - harga\n\nTaip .harga <game> [pack] untuk senarai pack.\ncontoh: .harga ml 86`;
  const lines = list.map((p) => {
    const name = p.product_name || p.name || '';
    const rm = p.price_rm != null ? `RM${Number(p.price_rm).toFixed(2)}` : (p.price ? `Rp${p.price}` : '');
    return `- ${name}${rm ? ` - ${rm}` : ''}`;
  });
  return `${game || 'Game'} - harga\n\n${lines.join('\n')}\n\nOrder: .topup ${String(game || '').toLowerCase().split(' ')[0]} <pack> <id>\nBayar: DuitNow (${PAY})`;
};

const orderFormat = () => `Format order - ${STORE}
Nama:
Game:
ID Game:
Zone/Server:
Item:
Bayaran: DuitNow

Contoh:
Nama: Mun
Game: MLBB
ID: 12345678 (1234)
Item: 86 Diamond
Bayaran: DuitNow

Atau terus guna: .topup ml 86 12345678 1234`;

const bayar = (o) => {
  const r = o || {};
  return `Bayar order - ${STORE}
Ref: ${r.ref_id || r.ref || '-'}
Produk: ${r.product_name || r.produk || '-'}
ID: ${r.customer_no || r.id || '-'}
Total: ${r.price_rm != null ? `RM${Number(r.price_rm).toFixed(2)}` : (r.total || '-')}
Bayar ke: ${PAY}
Letak Reference: ${r.ref_id || r.ref || '-'}

Lepas bayar, hantar foto resit dengan caption .bayar ${r.ref_id || r.ref || '<ref>'} — bot auto-check + topup.`;
};

const cekOrder = (o) => {
  const r = o || {};
  return `Cek order - ${STORE}
Ref: ${r.ref_id || r.ref || '-'}
Produk: ${r.product_name || r.produk || '-'}
ID: ${r.customer_no || r.id || '-'}
Status: ${r.status || '-'}
${r.price_rm != null ? `Total: RM${Number(r.price_rm).toFixed(2)}\n` : ''}check lagi: .status ${r.ref_id || r.ref || '<ref>'}`;
};

const paymentReceived = (o) => `Pembayaran diterima - ${STORE}
Order: ${o.ref_id}
Produk: ${o.product_name}
ID: ${o.customer_no}
Total: RM${Number(o.price_rm).toFixed(2)}
Status: Diproses, tunggu 1-5 minit.

Jangan spam chat supaya order tak delay.`;

const orderSuccess = (o) => `Order selesai - ${STORE}
Order: ${o.ref_id}
Produk: ${o.product_name}
ID: ${o.customer_no}
Status: Sukses

Terima kasih order di ${STORE}.`;

const orderFailed = (o, note) => `Order gagal - ${STORE}
Order: ${o.ref_id}
Produk: ${o.product_name}
ID: ${o.customer_no}
Status: Gagal${note ? `\nNota: ${note}` : ''}

DM admin untuk refund / order semula.`;

const outOfStock = (product) => `Maaf, ${product || 'item tu'} habis stok buat masa ni.
${STORE} akan restock secepat mungkin.
Taip .katalog untuk tengok game lain, atau DM admin untuk pre-order.`;

const admin = () => `Admin ${STORE}
DM owner untuk bantuan order / bayar / refund.
Taip .status <ref> untuk cek status order kau dulu.
contoh: .status DG-20261207-AB12`;

const closing = () => `Terima kasih order di ${STORE}
Kalau puas, share kat kawan-kawan ya.
Rate kami ⭐⭐⭐⭐⭐ ?`;

module.exports = { STORE, PAY, GAMES, welcome, menu, katalog, promo, harga, orderFormat, bayar, cekOrder, paymentReceived, orderSuccess, orderFailed, outOfStock, admin, closing };
