// vision.js — .ai baca foto
// Gemini dulu (multimodal, free tier), fallback Groq vision.
// Model vision Gemini: GEMINI_MODEL / GEMINI_VISION_MODEL, default gemini-3.5-flash-lite
// Model vision Groq: meta-llama/llama-4-scout-17b-16e-instruct (free tier)
async function askGeminiVision(imageBuffer, mime, prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Tiada GEMINI_API_KEY');
  const model = process.env.GEMINI_VISION_MODEL || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt || 'Terangkan foto ni dalam Bahasa Melayu, ringkas.' }, { inline_data: { mime_type: mime || 'image/jpeg', data: imageBuffer.toString('base64') } }] }],
        generationConfig: { temperature: 0.6, maxOutputTokens: 1500 },
      }),
      signal: AbortSignal.timeout(30000),
    }
  );
  if (!res.ok) throw new Error(`Gemini vision ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
  if (!text) throw new Error('Gemini vision: jawapan kosong');
  return { text, provider: 'gemini', model };
}

async function askGroqVision(imageBuffer, mime, prompt) {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error('Tiada GROQ_API_KEY');
  const model = process.env.GROQ_VISION_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct';
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: [
        { type: 'text', text: prompt || 'Terangkan foto ni dalam Bahasa Melayu, ringkas.' },
        { type: 'image_url', image_url: { url: `data:${mime || 'image/jpeg'};base64,${imageBuffer.toString('base64')}` } },
      ] }],
      temperature: 0.6,
      max_tokens: 1500,
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`Groq vision ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  const text = json.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('Groq vision: jawapan kosong');
  return { text, provider: 'groq', model };
}

async function askVision(imageBuffer, mime, prompt) {
  const errors = [];
  try { return await askGeminiVision(imageBuffer, mime, prompt); } catch (e) { errors.push(e.message); }
  try { return await askGroqVision(imageBuffer, mime, prompt); } catch (e) { errors.push(e.message); }
  throw new Error('Vision gagal: ' + errors.join(' | ') + ' — isi GEMINI_API_KEY dalam .env');
}

// Vision berbilang gambar sekali gus — untuk video: 4 frame dalam 1 call.
// images = [{ buffer, mime }]. Gemini: banyak inline_data parts; Groq: banyak image_url.
async function askGeminiVisionMulti(images, prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Tiada GEMINI_API_KEY');
  const model = process.env.GEMINI_VISION_MODEL || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const parts = [{ text: prompt || 'Terangkan gambar-gambar ni dalam Bahasa Melayu, ringkas.' }];
  for (const im of images) parts.push({ inline_data: { mime_type: im.mime || 'image/jpeg', data: im.buffer.toString('base64') } });
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { temperature: 0.6, maxOutputTokens: 1500 },
      }),
      signal: AbortSignal.timeout(60000),
    }
  );
  if (!res.ok) throw new Error(`Gemini vision ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
  if (!text) throw new Error('Gemini vision: jawapan kosong');
  return { text, provider: 'gemini', model };
}

async function askGroqVisionMulti(images, prompt) {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error('Tiada GROQ_API_KEY');
  const model = process.env.GROQ_VISION_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct';
  const content = [{ type: 'text', text: prompt || 'Terangkan gambar-gambar ni dalam Bahasa Melayu, ringkas.' }];
  for (const im of images) content.push({ type: 'image_url', image_url: { url: `data:${im.mime || 'image/jpeg'};base64,${im.buffer.toString('base64')}` } });
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content }],
      temperature: 0.6,
      max_tokens: 1500,
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`Groq vision ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  const text = json.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('Groq vision: jawapan kosong');
  return { text, provider: 'groq', model };
}

async function askVisionMulti(images, prompt) {
  if (!images || !images.length) throw new Error('askVisionMulti: tiada gambar');
  const errors = [];
  try { return await askGeminiVisionMulti(images, prompt); } catch (e) { errors.push(e.message); }
  try { return await askGroqVisionMulti(images, prompt); } catch (e) { errors.push(e.message); }
  throw new Error('Vision gagal: ' + errors.join(' | ') + ' — isi GEMINI_API_KEY dalam .env');
}

module.exports = { askVision, askVisionMulti };
