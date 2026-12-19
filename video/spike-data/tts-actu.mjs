// Essai : une seule requête Gemini TTS pour tout le journal (style présentateur).
import fs from 'node:fs'
import { URL_TTS, PRIMARY, FALLBACK, extractAudio } from '../scripts/tts.mjs'
for (const l of fs.readFileSync('C:/Users/nareg/Documents/Claude code/ArmenianNews/.env', 'utf8').split(/\r?\n/)) { const m = l.match(/^GEMINI_API_KEY=(.*)$/); if (m) process.env.GEMINI_API_KEY = m[1].trim().replace(/^["']|["']$/g, '') }
const [, , src, out, voice = 'Kore'] = process.argv
const text = fs.readFileSync(src, 'utf8').replace(/\s*\n\s*/g, ' ').trim()
const STYLE = process.env.STYLE || 'professional French TV news anchor, confident and warm, crisp diction, brisk lively pace, slight emphasis on numbers'
for (const model of (process.env.MODELS ? process.env.MODELS.split(',') : [PRIMARY, FALLBACK])) {
  const res = await fetch(URL_TTS, { method: 'POST', headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: STYLE }] }] }], response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice }] } }) })
  const body = await res.text()
  if (!res.ok) { console.error(model, res.status, body.slice(0, 200)); continue }
  const wav = extractAudio(JSON.parse(body)); if (!wav) { console.error(model, 'sans audio'); continue }
  fs.writeFileSync(out, wav); console.log('ok', model, out, wav.length); process.exit(0)
}
process.exit(1)
