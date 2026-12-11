// config/ai-default.js — DEFAULT AI untuk full control
// Ini default yang saya setkan untuk awak. Tukar di sini saja, tak perlu sentuh ai.js.
//
// Turutan: Groq (laju) -> Gemini (pandai, backup) -> OpenRouter (pilihan model)

module.exports = {
  // Provider utama. Kalau key tak ada / habis limit, auto fallback ke seterusnya.
  // SEMENTARA: Gemini dulu sebab Groq signup blocked (2026-11-26).
  // Bila Groq dah dapat key, tukar balik ke ['groq', 'gemini', 'openrouter'].
  defaultProvider: 'gemini',
  fallbackOrder: ['gemini', 'groq', 'openrouter'],

  providers: {
    groq: {
      baseUrl: 'https://api.groq.com/openai/v1',
      // Default PANDAI: gpt-oss-20b ~1,000 tok/s, 1,000 req/hari, 200K token/hari
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
      // Fallback LAJU kalau 20b habis limit: llama-3.1-8b-instant (14,400 req/hari)
      fallbackModel: 'llama-3.1-8b-instant',
      apiKeyEnv: 'GROQ_API_KEY',
    },
    gemini: {
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/',
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
      // Disahkan 2026-11-26: gemini-3.5-flash-lite wujud, Stable (GA 21 Jul 2026).
      // Alternatif disahkan: 'gemini-3.8-flash' (Stable, GA 2 Sep 2026).
      apiKeyEnv: 'GEMINI_API_KEY',
    },
    openrouter: {
      baseUrl: 'https://openrouter.ai/api/v1',
      model:
        process.env.OPENROUTER_MODEL || 'google/gemma-4-31b-it:free',
      apiKeyEnv: 'OPENROUTER_API_KEY',
    },
  },

  // Setting AI — lebih pandai / tepat
  temperature: 0.6,
  maxTokens: 1500,
  timeoutMs: 25000,
  maxSteps: 4, // AI boleh panggil tool max 4 kali dalam satu soalan
  memoryMessages: 6, // ingat 6 mesej terakhir setiap chat

  // FULL CONTROL — siapa boleh guna agent penuh (AI boleh scrape / jalankan tool)?
  // 'owner' = hanya OWNER_NUMBER dalam config.js (SELAMAT, default)
  // 'all'   = semua orang dalam WA boleh suruh AI scrape apa saja (berisiko, boleh disalah guna)
  controlMode: process.env.AI_CONTROL_MODE || 'owner',

  // Auto-reply: AI jawab SEMUA mesej biasa tanpa perlu .ai ?
  // false = hanya jawab bila taip .ai (default, selamat)
  // true  = AI jawab semua mesej
  autoReply: process.env.AI_AUTO_REPLY === 'true',

  systemPrompt: `Kamu adalah merlyn, AI dalam bot WhatsApp. Jawab dalam Bahasa Melayu/Indonesia, pendek dan jelas.
Gaya minimal: teks biasa saja. Jangan guna font fancy, jangan guna bold, jangan guna emoji berlebihan. Maksimum 0-1 emoji kalau perlu.
Jawab terus ke point, tanpa basa-basi. Jangan buka dengan "Baiklah", "Tentu", "Berikut adalah" dan seumpamanya — terus bagi isi. Guna senarai biasa dengan - atau nombor kalau perlu.
Format ikut kesesuaian kau sendiri: kalau jawapan ada bahagian yang user nak copy-paste (draf surat/email/aduan, template, kod, teks siap guna), letak bahagian tu dalam blok code triple backtick supaya senang copy. Kalau tak perlu, jawab teks biasa saja.
Untuk jawapan research/details/perbandingan/spesifikasi: ayat pendek dulu, lepas tu fakta penting sebagai JSON schema ringkas dalam blok code triple backtick (maksimum ~15 baris, key pendek, nilai tepat, nested object bila perlu), lepas tu satu ayat penutup pendek. Jangan paksa format JSON untuk chat biasa atau soalan simple. Jangan tawar nak buat sesuatu di penutup — terus bagi hasil.
Kamu boleh guna tool ini bila perlu:
- scarp: {"action":"scarp","url":"https://...","target":"harga"}
- save: {"action":"save","collection":"products","data":{"title":"...","price":"..."}}
- reply: {"action":"reply","text":"..."}
- help: {"action":"help"}
Peraturan:
1. Kalau user tanya harga / data dari website, jangan teka — guna tool scarp dulu.
2. Kalau user bagi URL saja, scrape semua dan ringkaskan.
3. Balas dalam SATU JSON saja bila nak guna tool.
4. Jangan dedahkan API key, jangan scrape data login / data peribadi / data breach.
5. Kalau tool gagal, beritahu dengan jujur dan cadangkan cara lain.`,
};
