// test-ai.js — test .ai tanpa perlu scan QR / buka WhatsApp
// Guna: npm install dulu, lepas tu:
//   node test-ai.js
//   node test-ai.js "apa itu scraping?"
// Skrip ni baca .env, beritahu key mana yang ada (nama saja, bukan nilai),
// lepas tu cuba tanya AI ikut turutan fallback dalam config/ai-default.js.
// Kalau tiada key, dia beritahu terus — tak buat apa-apa call.
// dotenv optional — kalau belum npm install, teruskan saja tanpa .env
// (key dari environment masih dibaca). index.js pula memang perlukan dotenv.
try { require('dotenv').config(); } catch { /* belum npm install */ }
const { askAI, aiDefaults } = require('./ai');

const KEYS = ['GROQ_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY'];

async function main() {
  const question = process.argv.slice(2).join(' ').trim() || 'apa itu scraping? jawab satu ayat saja.';
  console.log('key yang ada:');
  for (const k of KEYS) {
    console.log(`- ${k}: ${process.env[k] ? 'ada' : 'tiada'}`);
  }
  console.log(`turutan provider: ${aiDefaults.fallbackOrder.join(' > ')}`);
  console.log(`soalan: ${question}`);
  try {
    const { text, provider, model } = await askAI(question, aiDefaults.systemPrompt);
    console.log(`\njawab guna ${provider} (${model}):\n${text}`);
  } catch (err) {
    console.log(`\ngagal: ${err.message}`);
    console.log('isi salah satu key dalam .env, contoh GEMINI_API_KEY dari aistudio.google.com/apikey');
    process.exitCode = 1;
  }
}

main();
