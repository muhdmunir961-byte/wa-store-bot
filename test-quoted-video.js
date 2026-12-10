// test-quoted-video.js — mock test .ai baca video (tanpa WhatsApp / tanpa API key)
// Jana video ujian kecil dengan ffmpeg, extract frame, semak resolver + caps,
// dan semak askVisionMulti hantar 4 gambar dalam 1 call (fetch di-mock).
// Jalankan: node test-quoted-video.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const {
  unwrapQuotedVideo, resolveAiVideo, extractVideoFrames, probeDuration,
  MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS,
} = require('./quoted-video');
const { askVisionMulti } = require('./vision');

const TEST_VIDEO = path.join(os.tmpdir(), 'test-quoted-video-src.mp4');
const results = [];
function check(name, ok, extra) {
  results.push({ name, ok: !!ok, extra: extra || '' });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
}
function execP(file, args, opts) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { ...opts, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error(`${file}: ${err.message} ${String(stderr || '').slice(0, 200)}`));
      else resolve(stdout);
    });
  });
}
const isJpeg = (buf) => buf && buf.length > 1000 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

(async () => {
  // 0. Jana video ujian 6s (testsrc 320x240) kalau belum ada
  if (!fs.existsSync(TEST_VIDEO)) {
    await execP('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=6:size=320x240:rate=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', TEST_VIDEO], { timeout: 60000 });
  }
  const videoBuf = fs.readFileSync(TEST_VIDEO);
  check('video ujian wujud', videoBuf.length > 10000, `${(videoBuf.length / 1024).toFixed(0)}KB`);

  // 1. probeDuration
  const dur = await probeDuration(TEST_VIDEO);
  check('probeDuration ~6s', Math.abs(dur - 6) < 0.5, `dur=${dur}`);

  // 2. extractVideoFrames — 4 frame JPEG valid
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-video-test-'));
  const copy = path.join(dir, 'video.mp4');
  fs.writeFileSync(copy, videoBuf);
  const frames = await extractVideoFrames(copy, dur);
  check('extract 4 frames', frames.length === 4, `n=${frames.length}`);
  check('semua frame JPEG valid', frames.every((f) => isJpeg(f.buffer)));
  check('frame ada timestamp menaik', frames.map((f) => f.at).join(',') === frames.map((f) => f.at).sort((a, b) => a - b).join(',') && frames[0].at < frames[3].at, frames.map((f) => f.at).join(','));
  fs.rmSync(dir, { recursive: true, force: true });

  // Mock downloadMediaMessage — sentiasa pulangkan video ujian
  const dlOk = async () => Buffer.from(videoBuf);
  const dlFail = async () => { throw new Error('media expired'); };
  const base = { msg: {}, from: '120363429604436653@g.us', ctxInfo: {}, downloadMediaMessage: dlOk };

  // 3. resolveAiVideo — own captioned video
  const own = await resolveAiVideo({ ...base, videoMsg: { mimetype: 'video/mp4', seconds: 6, fileLength: videoBuf.length }, quotedMessage: null });
  check('own video -> 4 frames', own && own.frames.length === 4 && own.source === 'own', own ? `source=${own.source}` : 'null');

  // 4. resolveAiVideo — quoted video
  const quoted = await resolveAiVideo({ ...base, videoMsg: null, quotedMessage: { videoMessage: { mimetype: 'video/mp4', seconds: 6 } } });
  check('quoted video -> 4 frames', quoted && quoted.frames.length === 4 && quoted.source === 'quoted', quoted ? `source=${quoted.source}` : 'null');

  // 5. quoted video dalam viewOnceMessageV2
  const vo = await resolveAiVideo({ ...base, videoMsg: null, quotedMessage: { viewOnceMessageV2: { message: { videoMessage: { mimetype: 'video/mp4', seconds: 6 } } } } });
  check('quoted viewOnce video', vo && vo.source === 'quoted');

  // 6. tiada video -> null
  const none = await resolveAiVideo({ ...base, videoMsg: null, quotedMessage: null });
  check('tiada video -> null', none === null);

  // 7. unwrapQuotedVideo — direct + null
  check('unwrap direct', !!unwrapQuotedVideo({ videoMessage: { seconds: 5 } }));
  check('unwrap null', unwrapQuotedVideo(null) === null && unwrapQuotedVideo({}) === null);

  // 8. Cap durasi (metadata) -> VIDEO_TOO_LONG, tanpa download
  let code = '';
  try { await resolveAiVideo({ ...base, videoMsg: { seconds: 301 }, downloadMediaMessage: async () => { throw new Error('should not download'); } }); } catch (e) { code = e.code; }
  check('cap durasi 301s -> VIDEO_TOO_LONG', code === 'VIDEO_TOO_LONG', `code=${code}`);

  // 9. Cap saiz (metadata) -> VIDEO_TOO_BIG, tanpa download
  code = '';
  try { await resolveAiVideo({ ...base, videoMsg: { fileLength: MAX_VIDEO_BYTES + 1 }, downloadMediaMessage: async () => { throw new Error('should not download'); } }); } catch (e) { code = e.code; }
  check('cap saiz >50MB -> VIDEO_TOO_BIG', code === 'VIDEO_TOO_BIG', `code=${code}`);

  // 10. Quoted download gagal -> QUOTED_EXPIRED
  code = '';
  try { await resolveAiVideo({ ...base, videoMsg: null, quotedMessage: { videoMessage: { seconds: 6 } }, downloadMediaMessage: dlFail }); } catch (e) { code = e.code; }
  check('quoted gagal download -> QUOTED_EXPIRED', code === 'QUOTED_EXPIRED', `code=${code}`);

  // 11. askVisionMulti — fetch di-mock, pastikan 4 inline_data dalam 1 call (Gemini)
  // (key dummy: askVisionMulti semak env key dulu sebelum fetch)
  process.env.GEMINI_API_KEY = 'test-dummy-key';
  process.env.GROQ_API_KEY = 'test-dummy-key';
  const realFetch = global.fetch;
  let geminiBody = null;
  global.fetch = async (url, opts) => {
    geminiBody = JSON.parse(opts.body);
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Video menunjukkan kucing main bola.' }] } }] }) };
  };
  try {
    const r = await askVisionMulti(own.frames, 'Apa isi video ni?');
    const parts = geminiBody.contents[0].parts;
    check('askVisionMulti Gemini 1 call 4 gambar', parts.filter((p) => p.inline_data).length === 4, `parts=${parts.length}`);
    check('askVisionMulti prompt ikut soalan', parts[0].text.includes('Apa isi video ni?'));
    check('askVisionMulti return teks', r.text.includes('kucing'));
  } finally { global.fetch = realFetch; }

  // 12. askVisionMulti — Gemini gagal -> fallback Groq (fetch mock ikut URL)
  let calls = [];
  let groqBody = null;
  global.fetch = async (url, opts) => {
    calls.push(String(url));
    if (String(url).includes('generativelanguage')) return { ok: false, status: 500, text: async () => 'err' };
    groqBody = JSON.parse(opts.body);
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'Groq kata: kucing main bola.' } }] }) };
  };
  try {
    const r2 = await askVisionMulti(own.frames, 'Apa isi video ni?');
    check('askVisionMulti fallback Groq', r2.provider === 'groq' && r2.text.includes('Groq kata'), `provider=${r2.provider}`);
    check('askVisionMulti Groq 4 gambar', groqBody.messages[0].content.filter((c) => c.type === 'image_url').length === 4);
    check('askVisionMulti cuba Gemini dulu', calls[0].includes('generativelanguage'));
  } finally { global.fetch = realFetch; }

  // 13. Caps constants
  check('caps 50MB / 300s', MAX_VIDEO_BYTES === 50 * 1024 * 1024 && MAX_VIDEO_SECONDS === 300);

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} passed`);
  if (passed !== results.length) process.exit(1);
})().catch((e) => { console.error('TEST CRASH:', e); process.exit(1); });
