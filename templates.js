// templates.js — template chat store, gaya minimal plain text saja
// Ikut citarasa Munn: no fancy font, no box drawing, no emoji overload.
// Bahasa: BM Malaysia, harga RM, bayar DuitNow. Tukar nama store / payment
// dalam .env: STORE_NAME, DIGIFLAZZ_DUITNOW
const STORE = process.env.STORE_NAME || 'Meyrn';
const PAY = process.env.DIGIFLAZZ_DUITNOW || 'DM owner untuk no DuitNow';

const welcome = () => `Selamat datang ke ${STORE}
Topup game murah, proses 1-5 minit lepas bayar.

Taip .menu untuk menu, .games untuk senarai game.`;

const menu = () => `${STORE} - menu utama
TOPUP
1. Topup game - .topup <game> <pack> <id> [zone]
2. Harga / promo - .harga <game> [pack]
3. Cek pesanan - .status <ref>
4. Bayar resit - foto resit caption .bayar <ref>
5. Senarai game - .games

AI / MERLYN
6. Tanya AI - .ai <soalan> / tag @merlyn
7. Baca foto - foto caption .ai baca foto ni
8. Preview lagu - .ai preview <lagu>
9. Scrape web - .scarp <url> [target]
10. Cari / berita - .cari <soalan> / .berita <topik>

LAIN
11. ID kau - .id
12. Ping - .ping
13. Admin - DM owner

Contoh: .topup ml 86 12345678 1234
Contoh: .harga ml 86 sekarang
Contoh: .ai preview the cure`;

const orderFormat = () => `Format order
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

const paymentReceived = (o) => `Pembayaran diterima
Order: ${o.ref_id}
Produk: ${o.product_name}
ID: ${o.customer_no}
Total: RM${Number(o.price_rm).toFixed(2)}
Status: Diproses, tunggu 1-5 minit.

Jangan spam chat supaya order tak delay.`;

const orderSuccess = (o) => `Order selesai
Order: ${o.ref_id}
Produk: ${o.product_name}
ID: ${o.customer_no}
Status: Sukses

Terima kasih order di ${STORE}.`;

const orderFailed = (o, note) => `Order gagal
Order: ${o.ref_id}
Produk: ${o.product_name}
ID: ${o.customer_no}
Status: Gagal${note ? `\nNota: ${note}` : ''}

DM admin untuk refund / order semula.`;

const closing = () => `Terima kasih order di ${STORE}
Kalau puas, share kat kawan-kawan ya.`;

module.exports = { STORE, PAY, welcome, menu, orderFormat, paymentReceived, orderSuccess, orderFailed, closing };
