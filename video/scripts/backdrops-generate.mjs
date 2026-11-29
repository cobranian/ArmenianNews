// Génère la banque de fonds (Gemini image), 2 candidats par motif, sous un plafond de dépense.
//   node video/scripts/backdrops-generate.mjs [--theme t] [--max n] [--dry]
// Reprenable : un candidat déjà sur disque n'est jamais refait, et spend.json (dépense cumulée)
// est incrémenté après CHAQUE image écrite. Une réponse sans image : `✗ <nom>`, non comptée.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { STYLE, PRICE_USD, CAP_USD, MODEL, plannedJobs, affordable } from './backdrops-lib.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DIR = join(ROOT, 'backdrops')
const SPEND = join(DIR, 'spend.json')
const PARALLEL = 4

function apiKey() {
  for (const l of readFileSync(join(ROOT, '..', '.env'), 'utf8').split(/\r?\n/)) {
    const m = l.match(/^GEMINI_API_KEY=(.*)$/)
    if (m) return m[1].trim().replace(/^["']|["']$/g, '')
  }
  throw new Error('✗ GEMINI_API_KEY absente de .env')
}

/** Une image, ou une erreur (le message ne contient jamais la clé). */
async function generate(key, motif) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: `${motif}\n${STYLE}` }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '9:16' } } }),
  })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) return { error: `HTTP ${res.status} ${JSON.stringify(j).slice(0, 160)}` }
  const p = (j.candidates?.[0]?.content?.parts ?? []).find((x) => x.inlineData)
  return p ? { data: Buffer.from(p.inlineData.data, 'base64') } : { error: "pas d'image" }
}

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined }
const dry = process.argv.includes('--dry')
const only = arg('--theme')
const max = arg('--max') === undefined ? Infinity : Number(arg('--max'))

const motifs = JSON.parse(readFileSync(join(DIR, 'motifs.json'), 'utf8'))
if (only && !motifs[only]) { console.error(`✗ thème inconnu : ${only}`); process.exit(1) }
const subset = only ? { [only]: motifs[only] } : motifs
const existing = new Set()
for (const t of Object.keys(subset)) {
  const d = join(DIR, 'candidates', t)
  if (existsSync(d)) for (const f of readdirSync(d)) existing.add(f)
}
const spend = existsSync(SPEND) ? JSON.parse(readFileSync(SPEND, 'utf8')) : { usd: 0, images: 0 }
const jobs = plannedJobs(subset, existing)
const todo = jobs.slice(0, Math.min(affordable(spend.usd), max))

console.log(`${todo.length} image(s) à générer sur ${jobs.length} manquante(s) ≈ ${(todo.length * PRICE_USD).toFixed(2)} $ (déjà dépensé ${spend.usd.toFixed(2)} $, plafond ${CAP_USD} $)`)
if (dry) process.exit(0)

const key = apiKey()
let next = 0, done = 0
async function worker() {
  while (next < todo.length) {
    const job = todo[next++]
    const r = await generate(key, job.motif).catch((e) => ({ error: e.message }))
    if (r.error) { console.log(`✗ ${job.name} (${r.error})`); continue }
    const dir = join(DIR, 'candidates', job.theme)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, job.name), r.data)
    spend.usd = Math.round((spend.usd + PRICE_USD) * 1e6) / 1e6
    spend.images += 1
    writeFileSync(SPEND, JSON.stringify(spend))
    console.log(`ok ${job.name} (${++done}/${todo.length}, ${spend.usd.toFixed(2)} $)`)
  }
}
await Promise.all(Array.from({ length: PARALLEL }, worker))
