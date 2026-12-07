// Konfigurasi utama bot
// Tukar nilai di sini, atau buat fail .env ikut .env.example

module.exports = {
  botName: 'WA Scraper Bot',
  prefix: '.',
  // Nombor owner (format: 60123456789@s.whatsapp.net) - kosongkan kalau nak benarkan semua orang
  ownerNumber: process.env.OWNER_NUMBER || '',

  // User-Agent supaya website tak block request kita
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',

  // Selector biasa yang dicuba dulu. Bot akan ambil yang pertama jumpa.
  defaultSelectors: {
    title: ['h1', 'title', 'meta[property="og:title"]'],
    price: [
      '[class*="price"]',
      '[id*="price"]',
      '[data-price]',
      '.price',
      '#price',
    ],
    description: [
      'meta[name="description"]',
      'meta[property="og:description"]',
      'p',
    ],
    image: ['meta[property="og:image"]', 'img'],
  },

  // Alias untuk <target> dalam .scarp <url> <target>
  // Contoh: .scarp <url> harga  -> sama dengan price
  //         .scarp <url> tajuk  -> sama dengan title
  targetAliases: {
    tajuk: 'title',
    nama: 'title',
    title: 'title',
    harga: 'price',
    price: 'price',
    deskripsi: 'description',
    description: 'description',
    desc: 'description',
    gambar: 'image',
    image: 'image',
    stok: 'stock',
    stock: 'stock',
    rating: 'rating',
    semua: 'all',
    all: 'all',
  },

  // CONTOH: daftar website yang selalu di-scrape.
  // Bila dah tahu URL + data yang nak, tambah di sini.
  // Contoh guna: .scarp myshop
  // Format: { nama: { url, selectors: { title, price, ... } } }
  sites: {
    // contoh: {
    //   url: 'https://example.com/produk/123',
    //   selectors: {
    //     title: 'h1.product-title',
    //     price: '.product-price',
    //     stock: '.stock-status',
    //   },
    // },
  },
};
