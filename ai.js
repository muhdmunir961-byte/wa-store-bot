// ai.js — AI FULL CONTROL untuk bot WA sedia ada
// Default dari config/ai-default.js: Groq utama -> Gemini -> OpenRouter
// Tak perlu install package baru — guna fetch bawaan Node 18+.
//
// Cara guna dalam index.js:
//   const { askAI, runAgent } = require('./ai');
//   .ai <soalan>  -> runAgent(soalan, { scrapeTarget, saveData }, { isOwner })
//   AI boleh jawab terus, ATAU panggil tool scarp sendiri, ATAU panggil tool save
//   untuk terus masukkan data ke sistem (data/products.json, dll).

const aiDefaults = require('./config/ai-default');

const PROVIDERS = aiDefaults.fallbackOrder.map((name) => {
  const p = aiDefaults.providers[name];
  return {
    name,
    key: process.env[p.apiKeyEnv],
    baseUrl: p.baseUrl,
    model: p.model,
    fallbackModel: p.fallbackModel || null,
  };
});

// Memory ringkas per chat — AI ingat konteks, jadi lebih pandai
const chatMemory = new Map();
function getHistory(userId) {
  if (!userId) return [];
  return chatMemory.get(userId) || [];
}
function saveHistory(userId, userText, aiText) {
  if (!userId) return;
  const hist = getHistory(userId);
  hist.push({ role: 'user', content: userText });
  hist.push({ role: 'assistant', content: aiText });
  chatMemory.set(userId, hist.slice(-aiDefaults.memoryMessages));
}

async function callProvider(provider, messages) {
  const res = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${provider.key}`,
      'Content-Type': 'application/json',
      ...(provider.name === 'openrouter'
        ? {
            'HTTP-Referer': 'https://wa-scraper-bot.local',
            'X-Title': 'WA Scraper Bot',
          }
        : {}),
    },
    body: JSON.stringify({
      model: provider.model,
      messages,
      temperature: aiDefaults.temperature,
      max_tokens: aiDefaults.maxTokens,
    }),
    signal: AbortSignal.timeout(aiDefaults.timeoutMs),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${provider.name} ${res.status}: ${body.slice(0, 200)}`);
  }
  const json = await res.json();
  const text = json.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error(`${provider.name}: jawapan kosong`);
  return text;
}

// Chat biasa dengan fallback provider + fallback model (Groq 20b -> 8b)
async function askAI(prompt, systemPrompt) {
  const messages = [];
  if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
  messages.push({ role: 'user', content: prompt });

  const errors = [];
  for (const provider of PROVIDERS) {
    if (!provider.key) continue;
    try {
      const text = await callProvider(provider, messages);
      return { text, provider: provider.name, model: provider.model };
    } catch (err) {
      errors.push(err.message);
      // Cuba model fallback dalam provider yang sama, contoh Groq 20b -> 8b
      if (provider.fallbackModel) {
        try {
          const text = await callProvider(
            { ...provider, model: provider.fallbackModel },
            messages
          );
          return {
            text,
            provider: provider.name,
            model: provider.fallbackModel,
          };
        } catch (err2) {
          errors.push(err2.message);
        }
      }
    }
  }
  if (!PROVIDERS.some((p) => p.key)) {
    throw new Error(
      'Tiada API key. Isi salah satu dalam .env: GROQ_API_KEY, GEMINI_API_KEY, atau OPENROUTER_API_KEY'
    );
  }
  throw new Error('Semua provider gagal: ' + errors.join(' | '));
}

function parseAction(text) {
  // AI sepatutnya balas JSON saja, tapi kadang ada teks extra — cari {...} pertama
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

// FULL CONTROL agent
// tools: { scrapeTarget: async (url, target) => ({ text }), saveData: (collection, data) => ({ ok, id, total }) }
// opts: { isOwner: boolean, userId: string, extraContext: string }
// extraContext: bahasa jawapan + memory grup/per-user (dari data/ai-memory.json)
// + follow-up reply-to-AI — supaya AI ingat walau proses restart.
async function runAgent(userText, tools, opts = {}) {
  const isOwner = !!opts.isOwner;
  const userId = opts.userId || 'default';
  const canControl =
    aiDefaults.controlMode === 'all' || isOwner;

  const history = getHistory(userId)
    .map((m) => `${m.role}: ${m.content}`)
    .join('\n');
  const messages = [
    { role: 'system', content: aiDefaults.systemPrompt },
    ...(history ? [{ role: 'user', content: `Konteks sebelum ini:\n${history}` }] : []),
    ...(opts.extraContext ? [{ role: 'user', content: opts.extraContext }] : []),
    { role: 'user', content: userText },
  ];

  for (let step = 0; step < aiDefaults.maxSteps; step++) {
    const { text } = await askAI(
      messages.map((m) => m.content).join('\n'),
      aiDefaults.systemPrompt
    );
    // Nota: askAI di atas guna prompt gabungan untuk kekal simple dengan fallback.
    // Untuk loop, kita guna mesej terakhir sebagai konteks.
    const action = parseAction(text);

    if (!action || action.action === 'reply') {
      const finalText = action?.text || text;
      saveHistory(userId, userText, finalText);
      return { text: finalText, provider: 'agent' };
    }

    if (action.action === 'help') {
      return {
        text: 'Arahan bot: .help, .ping, .scarp <url> <target>, .ai <soalan>, .sites',
        provider: 'agent',
      };
    }

    if (action.action === 'save') {
      if (!canControl) {
        return {
          text: 'Simpan data hanya untuk owner.',
          provider: 'agent',
        };
      }
      if (!tools.saveData) {
        messages.push({
          role: 'user',
          content: 'Tool save tak ada dalam sistem ini. Beritahu user.',
        });
        continue;
      }
      try {
        const saved = tools.saveData(
          action.collection || 'data',
          action.data || {}
        );
        const finalText = `dah simpan ke sistem: ${saved.collection} (id: ${saved.id}, total: ${saved.total} rekod)`;
        saveHistory(userId, userText, finalText);
        return { text: finalText, provider: 'agent' };
      } catch (err) {
        messages.push({
          role: 'user',
          content: `Simpan gagal: ${err.message}. Beritahu user.`,
        });
        continue;
      }
    }

    if (action.action === 'scarp') {
      if (!canControl) {
        return {
          text: 'Full control hanya untuk owner. Minta owner jalankan, atau taip .scarp sendiri.',
          provider: 'agent',
        };
      }
      if (!action.url || !/^https?:\/\//i.test(action.url)) {
        messages.push({
          role: 'user',
          content: 'URL tak sah. Minta user bagi URL penuh bermula https://',
        });
        continue;
      }
      try {
        const result = await tools.scrapeTarget(
          action.url,
          action.target || 'semua',
          {},
          {}
        );
        messages.push({
          role: 'user',
          content: `Hasil scrape dari ${action.url} (target: ${action.target || 'semua'}):\n${result.text}\n\nSekarang jawab user ikut data ini, dalam Bahasa Melayu/Indonesia, ringkas. Jangan ulang JSON.`,
        });
        // Loop sekali lagi supaya AI jawab ikut data scrape
        continue;
      } catch (err) {
        messages.push({
          role: 'user',
          content: `Scrape gagal: ${err.message}. Beritahu user dengan jujur.`,
        });
        continue;
      }
    }

    // Action tak dikenali — anggap sebagai jawapan biasa
    return { text, provider: 'agent' };
  }

  return { text: 'Saya dah cuba beberapa langkah tapi tak dapat siapkan. Cuba bagi URL / soalan yang lebih spesifik.', provider: 'agent' };
}

module.exports = { askAI, runAgent, PROVIDERS, aiDefaults };
