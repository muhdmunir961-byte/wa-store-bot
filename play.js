// play.js — .play / .yt : lagu main terus dalam WA (audio, tap play).
//
// RISIKO ToS (baca dulu): download audio dari YouTube boleh melanggar
// YouTube Terms of Service. Munn dah terima risiko ni secara eksplisit
// (2026-12-07: "bot wa playable and risiko tos juga mau") — command ni
// dibina atas persetujuan tu, dan setiap .play akan ingatkan user.
// Guna atas risiko sendiri; kalau YouTube block / bot kena flag, padam
// command ni dan guna preview 30 saat iTunes saja.
//
// Cara kerja (ikut plugin YouTube Audio Player Kashiwada-MultiDevice):
//   cari -> yt-dlp audio-only -> convert ke MP3 -> hantar sebagai audio
//   (bukan voice note ptt, tapi audio biasa supaya nampak player muzik)
//   MP3, bukan Opus: Opus dari yt-dlp kadang keluar "This audio is no
//   longer available" bila tap dalam WA (2026-12-07, Olivia 5:14) —
//   MP3 (audio/mpeg) jauh lebih stabil dimainkan WhatsApp.
// Had: max 50MB, max durasi ~10 minit, 1 download pada satu masa,
// fail temp dipadam lepas hantar (finally).
//
// Fallback legal: kalau carian/download YouTube gagal, previewSong()
// guna iTunes Search API (free, tanpa key) — preview rasmi 30 saat
// (.m4a) yang Apple sediakan untuk didengarkan. Tiada fail penuh
// disimpan dalam mod fallback.
//
// Nota teknikal (diuji 2026-12-07):
// - yt-dlp standalone binary ada di bin/yt-dlp (v2026.12.06).
//   pip install rosak dalam VM ni (modul tak jumpa dalam sys.path).
// - ytsearch TANPA --flat-playlist pulangkan entries: [] — mesti guna
//   --flat-playlist, dan ytsearch1 kadang 0 hasil — guna ytsearch5.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const YTDLP = fs.existsSync(path.join(__dirname, 'bin', 'yt-dlp'))
  ? path.join(__dirname, 'bin', 'yt-dlp')
  : 'yt-dlp';
const TMP_DIR = path.join(__dirname, 'data', 'tmp-play');
const MAX_BYTES = 50 * 1024 * 1024; // 50MB — ikut had voice note Kashiwada
const MAX_DURATION_S = 10 * 60; // 10 minit
const ITUNES_SEARCH = 'https://itunes.apple.com/search';

let busy = false;

function run(cmd, args, timeoutMs) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error((stderr || err.message || '').trim().split('\n').slice(-2).join(' ') || err.message));
      resolve(stdout);
    });
  });
}

function cleanup(file) {
  try { if (file && fs.existsSync(file)) fs.unlinkSync(file); } catch {}
  try { if (fs.existsSync(TMP_DIR) && fs.readdirSync(TMP_DIR).length === 0) fs.rmdirSync(TMP_DIR); } catch {}
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// YouTube kadang hiccup sekejap (rate-limit / network) — retry sendiri 2x
// sebelum bagi error kat user. Jangan suruh user buat apa-apa.
async function searchVideo(query) {
  let out = '';
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      out = await run(YTDLP, ['--flat-playlist', '--dump-single-json', '--no-playlist', '--no-warnings', `ytsearch5:${query}`], 60000);
      break;
    } catch (e) { lastErr = e; if (attempt < 3) await sleep(3000); }
  }
  if (!out) throw lastErr || new Error('lagu tak jumpa di YouTube');
  const info = JSON.parse(out);
  const entry = (info.entries || [])[0];
  if (!entry || !entry.url) throw new Error('lagu tak jumpa di YouTube');
  const videoUrl = String(entry.url).startsWith('http') ? entry.url : `https://www.youtube.com/watch?v=${entry.id}`;
  let metaOut = '';
  lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      metaOut = await run(YTDLP, ['--dump-single-json', '--no-playlist', '--no-warnings', videoUrl], 60000);
      break;
    } catch (e) { lastErr = e; if (attempt < 3) await sleep(3000); }
  }
  if (!metaOut) throw lastErr || new Error('lagu tak jumpa di YouTube');
  const meta = JSON.parse(metaOut);
  if (!meta || !meta.webpage_url) throw new Error('lagu tak jumpa di YouTube');
  return {
    title: meta.title || entry.title || query,
    url: meta.webpage_url,
    duration: meta.duration || 0,
    uploader: meta.uploader || '',
  };
}

async function downloadAudio(url) {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  const outTpl = path.join(TMP_DIR, 'audio.%(ext)s');
  await run(YTDLP, [
    '-f', 'bestaudio', '--no-playlist', '--no-warnings',
    '-x', '--audio-format', 'mp3',
    '--max-filesize', '50M',
    '-o', outTpl, url,
  ], 180000);
  const files = fs.readdirSync(TMP_DIR).filter((f) => f.startsWith('audio.'));
  if (!files.length) throw new Error('download gagal — fail audio tak wujud');
  const file = path.join(TMP_DIR, files[0]);
  const size = fs.statSync(file).size;
  if (size > MAX_BYTES) { cleanup(file); const e = new Error('too big'); e.tooBig = true; e.sizeMB = (size / 1048576).toFixed(1); throw e; }
  if (size === 0) { cleanup(file); throw new Error('download gagal — fail kosong'); }
  return { file, size };
}

// Cari + download satu lagu penuh (audio-only).
// Return { kind:'full', title, url, file, size, cleanup }.
// Caller MESTI panggil cleanup() dalam finally selepas hantar.
async function playSong(query) {
  if (busy) throw new Error('bot tengah download lagu lain — tunggu sekejap, cuba lagi');
  busy = true;
  try {
    const info = await searchVideo(query);
    if (info.duration && info.duration > MAX_DURATION_S) {
      const e = new Error('too long');
      e.tooLong = true; e.url = info.url; e.title = info.title;
      e.minutes = Math.round(info.duration / 60);
      throw e;
    }
    const dl = await downloadAudio(info.url);
    return { kind: 'full', title: info.title, url: info.url, uploader: info.uploader, file: dl.file, size: dl.size, cleanup: () => cleanup(dl.file) };
  } finally {
    busy = false;
  }
}

// Download VIDEO penuh (mp4, max 480p supaya bawah 50MB) — untuk .ai nak lagu:
// bot hantar audio penuh + video penuh, dengan details sumber (tajuk, channel,
// YouTube URL, durasi) dalam caption — macam "see details".
async function downloadVideo(url) {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  const outTpl = path.join(TMP_DIR, 'video.%(ext)s');
  await run(YTDLP, [
    // WAJIB H.264 (avc1) + AAC — YouTube default sekarang AV1/Opus, WhatsApp tak boleh play AV1
    '-f', 'bestvideo[ext=mp4][vcodec^=avc1][height<=480]+bestaudio[ext=m4a]/bestvideo[vcodec^=avc1][height<=480]+bestaudio/best[height<=480]/best',
    '--merge-output-format', 'mp4', '--no-playlist', '--no-warnings',
    '--max-filesize', '50M',
    '-o', outTpl, url,
  ], 300000);
  const files = fs.readdirSync(TMP_DIR).filter((f) => f.startsWith('video.'));
  if (!files.length) throw new Error('download video gagal');
  const file = path.join(TMP_DIR, files[0]);
  const size = fs.statSync(file).size;
  if (size > MAX_BYTES) { cleanup(file); const e = new Error('too big'); e.tooBig = true; e.sizeMB = (size / 1048576).toFixed(1); throw e; }
  if (size === 0) { cleanup(file); throw new Error('download video gagal — fail kosong'); }
  return { file, size };
}

// Cari + download video penuh (mp4). Return { title, url, uploader, duration, file, size, cleanup }.
async function playVideo(query) {
  const info = await searchVideo(query);
  if (info.duration && info.duration > MAX_DURATION_S) {
    const e = new Error('too long'); e.tooLong = true; e.url = info.url; e.title = info.title;
    e.minutes = Math.round(info.duration / 60); throw e;
  }
  const dl = await downloadVideo(info.url);
  return { title: info.title, url: info.url, uploader: info.uploader, duration: info.duration, file: dl.file, size: dl.size, cleanup: () => cleanup(dl.file) };
}

// Fallback legal: preview rasmi 30 saat dari iTunes Search API.
// Return { kind:'preview', title, artist, previewUrl, trackViewUrl }.
async function previewSong(query) {
  const url = `${ITUNES_SEARCH}?term=${encodeURIComponent(query)}&media=music&entity=song&limit=1`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error('carian iTunes gagal, cuba lagi');
  const data = await res.json();
  const t = (data.results || [])[0];
  if (!t || !t.previewUrl) throw new Error(`tak jumpa preview untuk "${query}"`);
  return {
    kind: 'preview',
    title: t.trackName || query,
    artist: t.artistName || '',
    previewUrl: t.previewUrl,
    trackViewUrl: t.trackViewUrl || '',
  };
}

module.exports = { playSong, playVideo, previewSong, MAX_BYTES, isBusy: () => busy };
