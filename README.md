# WA Scraper Bot — JavaScript

Bot WhatsApp untuk data scraping dari website lain.
Stack: Node.js + Baileys (WhatsApp) + axios/cheerio (scraping statik) + Puppeteer (scraping web JS berat).

## Cara pasang

```bash
npm install
npm start
```

1. Scan QR yang keluar di terminal dengan WhatsApp > Linked Devices.
2. Sesi disimpan dalam folder `auth/` — jangan share folder tu.

## Arahan bot

Prefix: `.` — bot open, semua orang boleh guna

| Arahan | Fungsi |
|---|---|
| `.help` | Menu bantuan |
| `.ping` | Test bot |
| `.scarp <url>` | Scrape semua (tajuk, harga & deskripsi) |
| `.scarp <url> <target>` | Scrape target saja: `harga`, `tajuk`, `deskripsi`, `stok`, `semua`, atau CSS selector |
| `.scarp <url> <target> dynamic` | Guna Puppeteer untuk web React/SPA |
| `.sites` | Senarai website dalam `config.js` |

Contoh dalam WhatsApp:
```
.scarp https://example.com/produk/123
.scarp https://example.com/produk/123 harga
.scarp https://example.com/produk/123 tajuk
.scarp https://example.com/produk/123 .product-price
.scarp https://example.com/produk/123 harga dynamic
```

## Nak scrape website spesifik?

Tambah dalam `config.js` > `sites`:

```js
sites: {
  myshop: {
    url: 'https://contoh.com/produk/123',
    selectors: {
      title: 'h1.product-title',
      price: '.product-price',
      stock: '.stock-status',
    },
  },
}
```

Lepas tu guna:
```
.scarp myshop
.scarp myshop harga
```

Cara cari selector: buka website dalam Chrome > right-click pada harga/tajuk > Inspect > copy selector.

## Nota penting

- Hormati `robots.txt` dan Terms of Service website tersebut. Jangan scrape terlalu laju / terlalu kerap — boleh kena block IP.
- Sesetengah website (Shopee, Lazada, dll) ada anti-bot yang kuat. Kalau `.scarp` biasa gagal, cuba `dynamic`. Kalau masih gagal, selalunya perlukan API rasmi atau login.
- Jangan kongsi QR / folder `auth/` — itu sama macam bagi akses WhatsApp anda.
