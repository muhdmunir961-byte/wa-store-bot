// digiflazz.js — Digiflazz topup game untuk WA Scraper Bot
// API: https://api.digiflazz.com/v1
// Docs rasmi: developer.digiflazz.com
// Sign formula (MD5, lowercase):
//   price list: md5(username + apiKey + "pricelist")
//   balance:    md5(username + apiKey + "depo")
//   transaction: md5(username + apiKey + ref_id)
// Key JANGAN paste dalam chat / commit ke repo. Isi dalam .env saja:
//   DIGIFLAZZ_USERNAME=xxx
//   DIGIFLAZZ_API_KEY=xxx
//   DIGIFLAZZ_TESTING=false
//   DIGIFLAZZ_IDR_TO_RM=0.00028
//   DIGIFLAZZ_MARKUP_PCT=10
//   DIGIFLAZZ_DUITNOW=0123456789 Nama Bank - Nama Store
//   DIGIFLAZZ_OWNER_NUMBER=60123456789@s.whatsapp.net (sama macam OWNER_NUMBER)
const axios = require('axios');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const BASE = 'https://api.digiflazz.com/v1';
const username = process.env.DIGIFLAZZ_USERNAME || '';
const apiKey = process.env.DIGIFLAZZ_API_KEY || '';
const testing = (process.env.DIGIFLAZZ_TESTING || 'false').toLowerCase() === 'true';
const idrToRm = parseFloat(process.env.DIGIFLAZZ_IDR_TO_RM || '0.00028');
const markupPct = parseFloat(process.env.DIGIFLAZZ_MARKUP_PCT || '10');

function configured() {
  return Boolean(username && apiKey);
}

function md5(s) {
  return crypto.createHash('md5').update(s).digest('hex');
}

function toRm(idrPrice) {
  const raw = idrPrice * idrToRm * (1 + markupPct / 100);
  // bundarkan ke 10 sen terdekat, min RM0.50
  return Math.max(0.5, Math.ceil(raw * 10) / 10);
}

function fmtRm(n) {
  return 'RM' + n.toFixed(2);
}

function newRefId() {
  const d = new Date();
  const ymd = d.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `DG-${ymd}-${rand}`;
}

// ---- orders store: data/orders.json ----
function ordersFile() {
  const dir = path.join(__dirname, 'data');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'orders.json');
}
function loadOrders() {
  const f = ordersFile();
  if (!fs.existsSync(f)) return [];
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return []; }
}
function saveOrders(arr) {
  fs.writeFileSync(ordersFile(), JSON.stringify(arr, null, 2));
}
function saveOrder(order) {
  const arr = loadOrders();
  arr.push(order);
  saveOrders(arr);
  return order;
}
function findOrder(refId) {
  return loadOrders().find((o) => o.ref_id === refId);
}
function updateOrder(refId, patch) {
  const arr = loadOrders();
  const i = arr.findIndex((o) => o.ref_id === refId);
  if (i < 0) return null;
  arr[i] = { ...arr[i], ...patch, updatedAt: new Date().toISOString() };
  saveOrders(arr);
  return arr[i];
}

// ---- Digiflazz API ----
async function getBalance() {
  if (!configured()) throw new Error('Digiflazz belum setup. Isi DIGIFLAZZ_USERNAME + DIGIFLAZZ_API_KEY dalam .env');
  const sign = md5(username + apiKey + 'depo');
  const res = await axios.post(`${BASE}/cek-saldo`, { cmd: 'deposit', username, sign }, { timeout: 20000 });
  return res.data;
}

async function getPriceList(cmd = 'prepaid') {
  if (!configured()) throw new Error('Digiflazz belum setup. Isi DIGIFLAZZ_USERNAME + DIGIFLAZZ_API_KEY dalam .env');
  const sign = md5(username + apiKey + 'pricelist');
  const res = await axios.post(`${BASE}/daftar-harga`, { cmd, username, sign }, { timeout: 30000 });
  return res.data?.data || [];
}

// Cari produk game. brand contoh: Mobile Legends, Free Fire, PUBG Mobile,
// Genshin Impact, Valorant, Roblox. keyword contoh: 86, 172, 257, weekly.
// Digiflazz category untuk game selalunya "Games".
function matchProduct(list, brandQuery, keyword) {
  const bq = (brandQuery || '').toLowerCase();
  const kw = (keyword || '').toLowerCase();
  return list.filter((p) => {
    const brand = String(p.brand || '').toLowerCase();
    const name = String(p.product_name || '').toLowerCase();
    const cat = String(p.category || '').toLowerCase();
    const brandOk = !bq || brand.includes(bq) || cat.includes(bq);
    const kwOk = !kw || name.includes(kw) || String(p.buyer_sku_code || '').toLowerCase() === kw;
    return brandOk && kwOk && p.seller_product_status === true;
  });
}

const GAME_ALIASES = {
  ml: 'Mobile Legends',
  mlbb: 'Mobile Legends',
  mobilelegends: 'Mobile Legends',
  ff: 'Free Fire',
  freefire: 'Free Fire',
  pubg: 'PUBG Mobile',
  pubgm: 'PUBG Mobile',
  genshin: 'Genshin Impact',
  gi: 'Genshin Impact',
  valorant: 'Valorant',
  valo: 'Valorant',
  roblox: 'Roblox',
  robux: 'Roblox',
  hok: 'Honor of Kings',
  codm: 'Call of Duty',
};

function resolveBrand(q) {
  const key = (q || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return GAME_ALIASES[key] || q;
}

async function topup(sku, customerNo, refId) {
  if (!configured()) throw new Error('Digiflazz belum setup.');
  const sign = md5(username + apiKey + refId);
  const body = { username, buyer_sku_code: sku, customer_no: customerNo, ref_id: refId, sign };
  if (testing) body.testing = true;
  const res = await axios.post(`${BASE}/transaction`, body, { timeout: 30000 });
  return res.data;
}

// Check status: hantar semula payload yang sama dengan ref_id yang sama.
// Digiflazz tak buat transaksi duplicate untuk ref_id yang sama —
// dia pulangkan status transaksi sedia ada.
async function checkStatus(sku, customerNo, refId) {
  return topup(sku, customerNo, refId);
}

module.exports = {
  configured, testing, toRm, fmtRm, newRefId,
  getBalance, getPriceList, matchProduct, resolveBrand,
  topup, checkStatus,
  loadOrders, saveOrder, findOrder, updateOrder,
  paymentInfo: process.env.DIGIFLAZZ_DUITNOW || '',
};
