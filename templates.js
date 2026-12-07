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
AI / MERLYN
1. Tanya AI - .ai <soalan> / tag @merlyn
2. Baca foto - foto caption .ai baca foto ni
3. Preview lagu - .ai preview <lagu>
4. Scrape web - .scarp <url> [target]
5. Cari / berita - .cari <soalan> / .berita <topik>

LAIN
6. ID kau - .id
7. Ping - .ping
8. Admin - DM owner

Contoh: .ai preview the cure
Contoh: .ai bosan la
Contoh: .scarp https://example.com gambar`;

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
