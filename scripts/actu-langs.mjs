#!/usr/bin/env node
// « L'actualité en vidéo » : les vidéos VALIDÉES en français, dans les six autres langues, sans intervention
// (décision de Nareg, 3 déc. 2026). Lancé tout seul par `actu:publish --lang fr --only …` ; à la main pour reprendre :
//
//   npm run actu:langs -- --date 2026-12-02 --only clé1,clé2 [--langs en,ru] [--dry]
//
// Par langue : traduire le texte fr validé (scripts/lib/actu-translate.mjs) → voix (une requête TTS par sujet, quota
// partagé avec les Shorts) → rendu → publication sur R2. Une étape déjà faite n'est pas refaite (script ou voix
// présents) : relancer reprend là où ça s'est arrêté. Un sujet refusé dans une langue n'arrête ni les autres sujets
// ni les autres langues ; chaque refus s'écrit « ✗ actu-video/<lang> : <clé> — <raison> ».
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { TRANSLATE_LANGS, planLangs, translateScript } from './lib/actu-translate.mjs'
import { chatResilient } from './lib/culture-llm.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
try {
  process.loadEnvFile(path.join(root, '.env'))
} catch {
  // pas de .env : l'environnement suffit
}

const args = process.argv.slice(2)
const opt = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d)
const list = s => String(s ?? '').split(',').map(x => x.trim()).filter(Boolean)
const date = opt('date')
const keys = list(opt('only'))
const langs = opt('langs') ? list(opt('langs')) : TRANSLATE_LANGS
const dry = args.includes('--dry')
if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || !keys.length) {
  console.error('usage : actu-langs.mjs --date AAAA-MM-JJ --only clé1,clé2 [--langs en,ru] [--dry]')
  process.exit(2)
}
const unknown = langs.filter(l => !TRANSLATE_LANGS.includes(l))
if (unknown.length) {
  console.error(`langue(s) inconnue(s) : ${unknown.join(', ')} (attendu : ${TRANSLATE_LANGS.join(', ')})`)
  process.exit(2)
}

const dataDir = path.join(root, 'video/public/actu-data', date)
const outDir = path.join(root, 'video/out/actu', date)
const readJson = f => JSON.parse(readFileSync(f, 'utf8'))
// Le repli (modèles :free) reste collé pour UNE langue seulement : le 3 déc., un repli pris en de/it a traduit
// en/es/hy/ru, et hy/ru sont sortis en alphabets mêlés. Chaque langue retente donc Gemini d'abord.
let sticky = {}
const fellBackOnce = new Set()
const ask = async (messages, temperature = 0.2) => {
  const r = await chatResilient({ messages, temperature, sticky })
  if (r.fellBack && !fellBackOnce.has(sticky)) {
    fellBackOnce.add(sticky)
    console.log(`  (repli sur ${r.model} : ${String(r.primaryError?.message ?? r.primaryError ?? '').split('\n')[0].slice(0, 120)})`)
  }
  return r.text
}
const refuse = (lang, key, why) => console.log(`✗ actu-video/${lang} : ${key} — ${why}`)
// npx/npm sont des .cmd sous Windows : un shell, donc des arguments entre guillemets (chemins avec espaces).
const run = (cmd, argv) => {
  const shown = [cmd, ...argv].map(a => (/[\s"]/.test(a) ? `"${a}"` : a)).join(' ')
  console.log(`${dry ? '[dry] ' : ''}${shown}`)
  if (dry) return true
  return spawnSync(shown, { shell: true, stdio: 'inherit', cwd: root }).status === 0
}

const valid = keys.filter(k => {
  const ok = existsSync(path.join(dataDir, k, 'fiche.json')) && existsSync(path.join(dataDir, k, 'script.fr.json'))
  if (!ok) refuse('*', k, 'pas de fiche.json ou de script.fr.json validé')
  return ok
})
const plan = planLangs({ keys: valid, langs, exists: f => existsSync(path.join(dataDir, f)) })
const report = {}

for (const lang of langs) {
  sticky = {}
  // 1. traduire
  for (const key of plan[lang].translate) {
    const dir = path.join(dataDir, key)
    const fiche = readJson(path.join(dir, 'fiche.json'))
    try {
      const r = await translateScript({ fiche, places: fiche.places ?? [], frScript: readJson(path.join(dir, 'script.fr.json')), lang, ask })
      if (r.problems.length) refuse(lang, key, r.problems.slice(0, 4).join(' ; '))
      else if (dry) console.log(`[dry] ${key}/script.${lang}.json : ${r.script.scenes[0].title}`)
      else writeFileSync(path.join(dir, `script.${lang}.json`), JSON.stringify(r.script, null, 2) + '\n')
    } catch (e) {
      refuse(lang, key, String(e?.message ?? e).split('\n')[0].slice(0, 200))
    }
  }
  if (dry) continue
  // 2. voix, pour chaque sujet traduit qui n'en a pas
  const translated = valid.filter(k => existsSync(path.join(dataDir, k, `script.${lang}.json`)))
  for (const key of translated.filter(k => plan[lang].voice.includes(k))) {
    if (!run('node', ['video/scripts/actu-voice.mjs', path.join(dataDir, key), lang])) refuse(lang, key, 'voix en échec')
  }
  // 3. rendu (actu-render rend tous les sujets du jour qui ont une voix dans cette langue : ici, les validés)
  const voiced = translated.filter(k => existsSync(path.join(dataDir, k, `voice.${lang}.mp3`)))
  if (!voiced.length) {
    report[lang] = 0
    continue
  }
  run('npm', ['--prefix', 'video', 'run', 'actu', '--', '--date', date, '--lang', lang])
  // 4. publication des vidéos rendues et contrôlées (un MP4 refusé par le contrôle est effacé par actu-render)
  const rendered = voiced.filter(k => existsSync(path.join(outDir, `${k}-${lang}.mp4`)))
  for (const k of voiced.filter(k => !rendered.includes(k))) refuse(lang, k, 'rendu refusé ou en échec')
  report[lang] = rendered.length && run('node', ['scripts/actu-publish.mjs', '--date', date, '--lang', lang, '--only', rendered.join(','), '--no-translate']) ? rendered.length : 0
}

if (dry) process.exit(0)
const total = Object.values(report).reduce((a, b) => a + b, 0)
console.log(`actu-langs : ${langs.map(l => `${l} ${report[l] ?? 0}/${valid.length}`).join(', ')} — pousser src/data/actu-videos.json`)
process.exit(total ? 0 : 1)
