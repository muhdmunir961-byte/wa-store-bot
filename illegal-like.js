// illegal-like.js — repo "tak sepatutnya ada" yang viral, implemented terus
// (Munn 2026-12-11: "cari repo github yang tak sepatutnya ada, illegal like,
// kita implemented terus").
//
// .dl <url>       — yt-dlp (214k stars): download video/audio dari ribuan
//                   site (TikTok, IG, X, FB, YouTube, Reddit...). Risiko ToS
//                   sama kelas dengan .play yang Munn dah terima.
// .sherlock <user>— Sherlock (122k stars): semak username wujud di ~30
//                   platform sosial (data awam saja, profil public).
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const YTDLP = fs.existsSync(path.join(__dirname, 'bin', 'yt-dlp'))
  ? path.join(__dirname, 'bin', 'yt-dlp')
  : 'yt-dlp';
const TMP_DIR = path.join(__dirname, 'data', 'tmp-dl');
const MAX_BYTES = 50 * 1024 * 1024;

function run(cmd, args, timeoutMs) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error(String(stderr || err.message).slice(-400)));
      else resolve(stdout);
    });
  });
}

let dlBusy = false;

// Download media dari URL. Return {filePath, title, sizeMB} — caller padam fail.
async function downloadMedia(url) {
  if (!/^https?:\/\//i.test(url)) throw new Error('bagi URL penuh (http/https)');
  if (dlBusy) throw new Error('bot tengah download benda lain, cuba kejap lagi');
  dlBusy = true;
  try {
    fs.mkdirSync(TMP_DIR, { recursive: true });
    const stamp = Date.now();
    const outTpl = path.join(TMP_DIR, `dl-${stamp}.%(ext)s`);
    // Metadata dulu: tajuk + anggaran saiz, tolak awal kalau >50MB.
    const meta = JSON.parse(await run(YTDLP, [
      '--no-playlist', '--dump-json', '--no-warnings', url,
    ], 60000));
    const title = meta.title || 'media';
    const approx = meta.filesize || meta.filesize_approx || 0;
    if (approx > MAX_BYTES) {
      throw new Error(`fail terlalu besar (~${Math.round(approx / 1048576)}MB, had 50MB)`);
    }
    await run(YTDLP, [
      '--no-playlist', '--no-warnings',
      '-f', 'bv*[ext=mp4][filesize<50M]+ba[ext=m4a]/b[ext=mp4][filesize<50M]/b[filesize<50M]/bv*+ba/b',
      '--merge-output-format', 'mp4',
      '--max-filesize', '50M',
      '-o', outTpl, url,
    ], 180000);
    const file = fs.readdirSync(TMP_DIR).find((f) => f.startsWith(`dl-${stamp}.`));
    if (!file) throw new Error('download siap tapi fail tak jumpa');
    const filePath = path.join(TMP_DIR, file);
    const size = fs.statSync(filePath).size;
    if (size > MAX_BYTES) {
      fs.unlinkSync(filePath);
      throw new Error(`fail ${Math.round(size / 1048576)}MB, lebih had 50MB`);
    }
    return { filePath, title, sizeMB: (size / 1048576).toFixed(1), ext: path.extname(file).slice(1) };
  } finally {
    dlBusy = false;
  }
}

// Sherlock-lite: semak username di platform utama (profil public saja).
const SITES = [
  ['GitHub', 'https://github.com/{}'],
  ['GitLab', 'https://gitlab.com/{}'],
  ['Instagram', 'https://www.instagram.com/{}/'],
  ['TikTok', 'https://www.tiktok.com/@{}'],
  ['X/Twitter', 'https://x.com/{}'],
  ['Reddit', 'https://www.reddit.com/user/{}'],
  ['YouTube', 'https://www.youtube.com/@{}'],
  ['Twitch', 'https://www.twitch.tv/{}'],
  ['Pinterest', 'https://www.pinterest.com/{}/'],
  ['Snapchat', 'https://www.snapchat.com/add/{}'],
  ['Telegram', 'https://t.me/{}'],
  ['Spotify', 'https://open.spotify.com/user/{}'],
  ['SoundCloud', 'https://soundcloud.com/{}'],
  ['Medium', 'https://medium.com/@{}'],
  ['Dev.to', 'https://dev.to/{}'],
  ['CodePen', 'https://codepen.io/{}'],
  ['Steam', 'https://steamcommunity.com/id/{}'],
  ['Roblox', 'https://www.roblox.com/user.aspx?username={}'],
  ['Pexels', 'https://www.pexels.com/@{}/'],
  ['Unsplash', 'https://unsplash.com/@{}'],
  ['Flickr', 'https://www.flickr.com/people/{}'],
  ['Vimeo', 'https://vimeo.com/{}'],
  ['Behance', 'https://www.behance.net/{}'],
  ['Dribbble', 'https://dribbble.com/{}'],
  ['ProductHunt', 'https://www.producthunt.com/@{}'],
  ['HackerNews', 'https://news.ycombinator.com/user?id={}'],
  ['Kaggle', 'https://www.kaggle.com/{}'],
  ['LeetCode', 'https://leetcode.com/u/{}/'],
  ['Replit', 'https://replit.com/@{}'],
  ['Linktree', 'https://linktr.ee/{}'],
];

async function sherlock(username) {
  const u = String(username || '').trim().replace(/^@/, '');
  if (!/^[A-Za-z0-9._-]{2,30}$/.test(u)) throw new Error('username tak sah');
  const checks = SITES.map(async ([name, tpl]) => {
    const url = tpl.replace('{}', encodeURIComponent(u));
    try {
      const r = await fetch(url, {
        method: 'GET', redirect: 'follow',
        headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36' },
        signal: AbortSignal.timeout(8000),
      });
      // 200 = wujud (sesetengah site balas 200 untuk semua — tapis yang
      // redirect ke login/homepage tanpa username dalam URL akhir).
      if (r.status === 200 && r.url.toLowerCase().includes(u.toLowerCase())) {
        return { name, url };
      }
    } catch {}
    return null;
  });
  const found = (await Promise.all(checks)).filter(Boolean);
  return { username: u, total: SITES.length, found };
}

module.exports = { downloadMedia, sherlock, isDlBusy: () => dlBusy };
