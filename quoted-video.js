// quoted-video.js — video yang dihantar / di-reply untuk .ai vision
// Munn 2026-12-10: "bot boleh baca video?" — jawab: baca frame, bukan video
// penuh. Flow sama macam quoted-image.js (own captioned video / quoted video):
// download video -> ffprobe semak durasi -> ffmpeg ambil 4 frame (mula,
// 1/3, 2/3, hujung) -> vision baca 4 frame sekali (askVisionMulti).
// Caps: max ~50MB, max ~5 minit. Over cap / download gagal -> throw error
// berkod, caller balas jujur — jangan reka rating.
// Temp file dalam os.tmpdir(), sentiasa dibersih (finally).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const pino = require('pino');

const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 300; // 5 minit
const FRAME_FRACTIONS = [0.05, 0.35, 0.65, 0.95];
const FRAME_MAX_WIDTH = 1280;

function execFileP(file, args, opts) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { ...opts, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error(`${file} gagal: ${err.message} ${String(stderr || '').slice(0, 200)}`));
      else resolve(stdout);
    });
  });
}

// Unwrap videoMessage dari quotedMessage — boleh terus videoMessage, atau
// dalam viewOnceMessageV2 / viewOnceMessage / ephemeralMessage.
function unwrapQuotedVideo(quotedMessage) {
  if (!quotedMessage || typeof quotedMessage !== 'object') return null;
  return quotedMessage.videoMessage
    || quotedMessage.viewOnceMessageV2?.message?.videoMessage
    || quotedMessage.viewOnceMessage?.message?.videoMessage
    || quotedMessage.ephemeralMessage?.message?.videoMessage
    || quotedMessage.viewOnceMessageV2?.message?.viewOnceMessage?.message?.videoMessage
    || null;
}

// Bina objek mesej palsu untuk downloadMediaMessage (pattern sama quoted-image.js).
function buildQuotedMessage(from, ctxInfo, videoMessage) {
  return {
    key: { remoteJid: from, id: ctxInfo?.stanzaId, participant: ctxInfo?.participant },
    message: { videoMessage },
  };
}

// Durasi video (saat) via ffprobe. Throw kalau ffprobe gagal.
async function probeDuration(file) {
  const out = await execFileP('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { timeout: 15000 });
  const d = parseFloat(String(out).trim());
  if (!isFinite(d) || d <= 0) throw new Error('ffprobe: durasi tak dapat dibaca');
  return d;
}

// Ambil 4 frame dari fail video. Return [{ buffer, mime, at }] — at = saat frame tu.
// Fail temp dibersih oleh caller (resolveAiVideo) — frame buffer dibaca ke memori dulu.
async function extractVideoFrames(videoFile, duration) {
  const frames = [];
  for (let i = 0; i < FRAME_FRACTIONS.length; i++) {
    const at = Math.max(0, Math.min(duration - 0.1, duration * FRAME_FRACTIONS[i]));
    const outFile = path.join(path.dirname(videoFile), `frame-${i}.jpg`);
    await execFileP('ffmpeg', ['-y', '-v', 'error', '-ss', String(at.toFixed(2)), '-i', videoFile, '-frames:v', '1', '-vf', `scale='min(${FRAME_MAX_WIDTH},iw)':-2`, '-q:v', '4', outFile], { timeout: 30000 });
    const buf = fs.readFileSync(outFile);
    if (!buf || buf.length < 1000) throw new Error(`ffmpeg: frame ${i + 1} gagal / kosong`);
    try { fs.unlinkSync(outFile); } catch {}
    frames.push({ buffer: buf, mime: 'image/jpeg', at: Number(at.toFixed(1)) });
  }
  return frames;
}

function fileLengthOf(videoMsg) {
  const v = videoMsg?.fileLength;
  if (v == null) return null;
  const n = typeof v === 'number' ? v : parseInt(String(v), 10);
  return Number.isFinite(n) ? n : null;
}

function secondsOf(videoMsg) {
  const s = videoMsg?.seconds;
  if (s == null) return null;
  const n = typeof s === 'number' ? s : parseFloat(String(s));
  return Number.isFinite(n) ? n : null;
}

// Tentukan video mana yang .ai patut baca, ikut prioriti:
//   1. video dalam mesej yang sama (caption .ai)
//   2. video yang di-reply (quoted video)
// Return { frames, duration, source: 'own'|'quoted' } atau null (tiada video).
// Throw error berkod:
//   VIDEO_TOO_BIG — fail > 50MB (pre-check fileLength, atau post-download)
//   VIDEO_TOO_LONG — durasi > 5 minit (pre-check seconds, atau ffprobe)
//   QUOTED_EXPIRED — quoted ada tapi download gagal (media dah expired)
async function resolveAiVideo({ msg, videoMsg, quotedMessage, ctxInfo, from, downloadMediaMessage }) {
  const quotedVid = unwrapQuotedVideo(quotedMessage);
  if (!videoMsg && !quotedVid) return null;
  const logOpt = { logger: pino({ level: 'silent' }) };

  const target = videoMsg || quotedVid;
  const source = videoMsg ? 'own' : 'quoted';
  // Pre-check caps dari metadata (elak download fail besar/panjang)
  const preLen = fileLengthOf(target);
  if (preLen != null && preLen > MAX_VIDEO_BYTES) {
    const err = new Error(`Video terlalu besar (${(preLen / 1048576).toFixed(1)}MB, max 50MB)`);
    err.code = 'VIDEO_TOO_BIG';
    throw err;
  }
  const preSec = secondsOf(target);
  if (preSec != null && preSec > MAX_VIDEO_SECONDS) {
    const err = new Error(`Video terlalu panjang (${Math.round(preSec)}s, max 5 minit)`);
    err.code = 'VIDEO_TOO_LONG';
    throw err;
  }

  // Download
  let buf;
  try {
    buf = videoMsg
      ? await downloadMediaMessage(msg, 'buffer', {}, logOpt)
      : await downloadMediaMessage(buildQuotedMessage(from, ctxInfo, quotedVid), 'buffer', {}, logOpt);
  } catch (e) {
    if (!videoMsg) {
      const err = new Error('quoted video tak boleh download: ' + (e?.message || e));
      err.code = 'QUOTED_EXPIRED';
      err.cause = e;
      throw err;
    }
    throw new Error('download video gagal: ' + (e?.message || e));
  }
  if (!buf || !buf.length) throw new Error('download video gagal: fail kosong');
  if (buf.length > MAX_VIDEO_BYTES) {
    const err = new Error(`Video terlalu besar (${(buf.length / 1048576).toFixed(1)}MB, max 50MB)`);
    err.code = 'VIDEO_TOO_BIG';
    throw err;
  }

  // Tulis temp, ffprobe durasi, extract frame, bersih
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-video-'));
  const videoFile = path.join(dir, 'video.mp4');
  try {
    fs.writeFileSync(videoFile, buf);
    const duration = await probeDuration(videoFile);
    if (duration > MAX_VIDEO_SECONDS) {
      const err = new Error(`Video terlalu panjang (${Math.round(duration)}s, max 5 minit)`);
      err.code = 'VIDEO_TOO_LONG';
      throw err;
    }
    const frames = await extractVideoFrames(videoFile, duration);
    return { frames, duration, source };
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
}

module.exports = { unwrapQuotedVideo, buildQuotedMessage, resolveAiVideo, extractVideoFrames, probeDuration, MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS };
