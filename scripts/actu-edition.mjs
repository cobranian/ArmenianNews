/**
 * « L'actualité en vidéo » : l'édition du jour, en local.
 *
 *   node scripts/actu-edition.mjs --date 2026-11-29 [--lang fr,en] [--max 10] [--dry]
 *
 * Pour chaque sujet dont au moins un script passe (rien n'est écrit sinon) : video/public/actu-data/<date>/<key>/{fiche.json, script.<lang>.json, photos/<n>.jpg}
 * (ignoré par git). Chaque refus : « ✗ actu-video/<lang> : <key> — <raison> » (lang * = tout le sujet).
 * Clés : GEMINI_API_KEY / OPENROUTER_API_KEY, depuis l'environnement ou le .env de la racine.
 */
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { candidates, clusterPrompt, parseClusters, dedupeClusters, rankTopics, usedToday, withoutUsed } from './lib/actu-topics.mjs'
import { fichePrompt, parseFiche, sceneStructureProblems, themeOf } from './lib/actu-fiche.mjs'
import { chooseMotifs, pickBackdrops, recordUsage, wantsBackdrop } from './lib/actu-backdrops.mjs'
import { resolvePlaceOrCountry, resolvePerson, resolveSubject, photosFor, applyPlaces, placeScenes, scenePhotoCounts } from './lib/actu-enrich.mjs'
import { gatherStock } from './lib/actu-stock.mjs'
import { mapillaryCandidates } from './lib/actu-mapillary.mjs'
import { viewLocators } from './lib/actu-locator.mjs'
import { gatherHero } from './lib/actu-hero.mjs'
import { pickMusic } from './lib/actu-music.mjs'
import { pickArchive, fetchArchive } from './lib/actu-archive.mjs'
import { sheetJpeg, shrinkJpeg, toMp4 } from './lib/actu-ffmpeg.mjs'
import { LANG_NAME, scriptPrompt, parseScript, checkScript } from './lib/actu-script.mjs'
import { polish, styleProblems } from './lib/actu-narration.mjs'
import { chartFor } from './lib/actu-chart.mjs'
import { contextChart, satelliteCandidates } from './lib/actu-context.mjs'
import { withFeedback } from './lib/actu-feedback.mjs'
import { chatResilient } from './lib/culture-llm.mjs'
import { downloadImage } from './lib/culture-sources.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// Un portrait est montré dans une carte de 960 px rendue aux 2/3 : 500 px de large suffisent (Pachinian : 506).
const PORTRAIT_MIN_WIDTH = 500
try {
  process.loadEnvFile(path.join(root, '.env'))
} catch {
  // pas de .env : l'environnement suffit
}

const args = process.argv.slice(2)
const opt = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d)
const date = opt('date', new Date().toISOString().slice(0, 10))
const langs = opt('lang', 'fr').split(',').map(s => s.trim()).filter(Boolean)
const max = Number(opt('max', 10))
const dry = args.includes('--dry')
const fixtureBackdrops = args.includes('--fixture-backdrops')

const RESERVE = 6 // sujets de réserve : un sujet refusé cède sa place au suivant
// Le repli (modèles :free) reste collé pour UN sujet seulement : le 3 déc., un repli pris après le 1er sujet a
// écrit les 13 suivants, tous refusés (citations hors résumé, titres trop longs). Chaque sujet retente Gemini.
let sticky = {}
const fellBackOnce = new Set()
let written = 0
let refused = 0
const refuse = (lang, key, why) => {
  refused++
  console.log(`✗ actu-video/${lang} : ${key} — ${why}`)
}
const ask = async (messages, temperature = 0.2) => {
  const r = await chatResilient({ messages, temperature, sticky })
  if (r.fellBack && !fellBackOnce.has(sticky)) {
    fellBackOnce.add(sticky)
    console.log(`  (repli sur ${r.model} : ${String(r.primaryError?.message ?? r.primaryError ?? '').split('\n')[0].slice(0, 120)})`)
  }
  return r.text
}
const errMsg = e => String(e?.message ?? e).split('\n')[0].slice(0, 200)

const day = JSON.parse(await readFile(path.join(root, 'src/data/article-resumes', `${date}.json`), 'utf-8'))
const outDay = path.join(root, 'video/public/actu-data', date)

// Libellés déjà traités ce jour-là.
const done = []
const entries = []
try {
  for (const d of await readdir(outDay)) {
    try {
      const fiche = JSON.parse(await readFile(path.join(outDay, d, 'fiche.json'), 'utf-8'))
      entries.push({ key: d, fiche })
      done.push(fiche.label)
    } catch {
      // dossier sans fiche
    }
  }
} catch {
  // rien encore
}
const used = usedToday(entries)

// Fonds illustrés : la banque validée (ou, à défaut et sur demande, celle des fixtures), l'usage par fichier.
async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf-8'))
  } catch {
    return fallback
  }
}
let bank = await readJson(path.join(root, 'video/src/actu/backdrops.json'), [])
if (!Array.isArray(bank) || !bank.length) {
  bank = fixtureBackdrops ? await readJson(path.join(root, 'video/public/actu-fixtures/backdrops.json'), []) : []
}
if (!bank.length) console.log('✗ fond : banque vide — aucun fond illustré dans cette édition')
const usageFile = path.join(root, 'video/public/actu-data/backdrops-usage.json')
let usage = await readJson(usageFile, {})
// Fonds déjà pris : les fiches écrites pour la date, puis ceux de cette exécution.
const taken = new Set(entries.flatMap(e => (e.fiche.backdrops ?? []).filter(Boolean)))

const all = candidates(day)
const cands = withoutUsed(all, used.urls)
console.log(`actu-video : ${cands.length} candidat(s) le ${date} (${all.length - cands.length} déjà utilisé(s)), ${done.length} sujet(s) déjà traité(s)`)
let clusters
try {
  clusters = parseClusters(await ask(clusterPrompt(cands, done.filter(Boolean))), cands)
} catch (e) {
  console.log(`✗ actu-video/* : regroupement — ${errMsg(e)}`)
  process.exit(1)
}
const topics = []
for (const t of rankTopics(dedupeClusters(clusters), cands, { max: max + RESERVE, perRubric: 3 + 1 })) {
  if (used.keys.has(t.key)) refuse('*', t.key, "déjà traité aujourd'hui")
  else topics.push(t)
}
console.log(`actu-video : ${Math.min(max, topics.length)} sujet(s) voulu(s), ${Math.max(0, topics.length - max)} en réserve`)
for (const t of topics) {
  const nSrc = new Set(t.articles.map(a => a.source)).size
  console.log(`  - ${t.key} [${t.rubric}${t.armenie ? '' : ', monde'}] ${t.label} (${t.articles.length} articles, ${nSrc} sources)`)
}
if (dry) process.exit(0)

// La musique tourne entre les sujets et d'un jour à l'autre (même règle que les fonds).
const tracksOf = async f => JSON.parse(await readFile(path.join(root, f), 'utf-8')).TRACKS
const tracks = { ...(await tracksOf('video/src/shorts/music.json')), ...(await tracksOf('video/src/actu/music.json')) }
const musicFile = path.join(root, 'video/public/actu-data/music-usage.json')
const heroTaken = new Set(entries.flatMap(e => e?.fiche?.hero ?? []).flatMap(h => h ?? []).map(h => h.title).filter(Boolean))
// Réponses Pixabay gardées 24 h (leurs conditions) : sans la clé.
const stockFile = path.join(root, 'video/public/actu-data/pixabay-cache.json')
const stockCache = await readJson(stockFile, {})
const musicTaken = entries.map(e => e?.fiche?.music?.key).filter(Boolean)
let musicUsage = {}
try {
  musicUsage = JSON.parse(await readFile(musicFile, 'utf-8'))
} catch {
  // premier passage
}

let kept = 0
for (const topic of topics) {
  if (kept >= max) break
  sticky = {}
  try {
    if (await doTopic(topic)) kept++
  } catch (e) {
    refuse('*', topic.key, errMsg(e))
  }
}

async function doTopic(topic) {
  // 1. fiche (trois essais ; un refus est renvoyé au modèle avec ses raisons)
  let fiche = null
  let problems = []
  for (let essai = 0; essai < 3 && !fiche; essai++) {
    ;({ fiche, problems } = parseFiche(await ask(withFeedback(fichePrompt(topic), problems)), topic))
  }
  if (!fiche) return refuse('*', topic.key, `fiche refusée : ${problems.slice(0, 4).join(' ; ')}`)

  // 2. lieux
  const places = []
  for (const p of fiche.places) {
    try {
      const r = await resolvePlaceOrCountry(p, fetch)
      if (r) places.push(r)
      else console.log(`  (lieu non résolu : ${p.name})`)
    } catch (e) {
      console.log(`  (lieu ${p.name} : ${errMsg(e)})`)
    }
  }
  const applied = applyPlaces(fiche, places)
  fiche = applied.fiche
  const bad = [...applied.problems, ...sceneStructureProblems(fiche.scenes)]
  if (bad.length) return refuse('*', topic.key, `fiche sans lieux valides : ${[...new Set(bad)].join(' ; ')}`)

  // 3. photos des lieux des scènes « photos »
  const photoPlaces = [...new Set(fiche.scenes.filter(s => s.template === 'photos').flatMap(s => s.places ?? []))]
    .map(n => places.find(p => p.name === n))
    .filter(Boolean)
  // Images gardées en mémoire : rien n'est écrit sur disque tant qu'aucun script n'est passé.
  const dir = path.join(outDay, topic.key)
  const photos = []
  const buffers = []
  let found = []
  try {
    found = await photosFor(photoPlaces, fetch, { max: 4 })
  } catch (e) {
    console.log(`  (photos ${topic.key} : ${errMsg(e)})`)
  }
  // 3 (suite). personnes et choses de la fiche, vérifiées sur Wikidata : portraits, puis images d'archive.
  const entities = []
  const people = new Set()
  const wanted = new Set(fiche.scenes.filter(s => s.template === 'portrait').map(s => s.person))
  const names = [...new Set([...(fiche.people ?? []).map(p => p.name), ...wanted])].slice(0, 6)
  for (const [name, resolve, mention] of [...names.map(n => [n, resolvePerson]), ...(fiche.subjects ?? []).map(s => [s.name, resolveSubject, s.mention])]) {
    try {
      const e = await resolve({ name }, fetch)
      if (e) entities.push(mention ? { ...e, mention } : e)
      if (e && resolve === resolvePerson) people.add(name)
      else console.log(`  (non résolu sur Wikidata : ${name})`)
    } catch (e) {
      console.log(`  (${name} : ${errMsg(e)})`)
    }
  }
  // portraits : la photo Commons de chaque personne d'une scène « portrait » (rangée sous son nom).
  for (const who of wanted) {
    const person = entities.find(e => e.name === who)
    if (!person?.image) continue
    try {
      found.push(...(await photosFor([person], fetch, { max: 1, minWidth: PORTRAIT_MIN_WIDTH })))
    } catch (e) {
      console.log(`  (portrait ${who} : ${errMsg(e)})`)
    }
  }
  for (const ph of found) {
    try {
      buffers.push(await downloadImage(ph.thumbUrl, fetch))
      photos.push({ ...ph, src: `photos/${buffers.length}.jpg` })
    } catch (e) {
      console.log(`  (photo ${ph.place} : ${errMsg(e)})`)
    }
  }
  // Une scène « photos » sans photo reste : le gabarit affiche alors le nom du lieu en grand.

  // 3 bis. « situer » : une carte dont un lieu sort du fond d'Arménie (Quito, Chicago…) devient un locator ; à défaut,
  // la 1re scène photos restée sans photo. Après les photos (on sait lesquelles manquent), avant les fonds (un locator n'en prend pas).
  const photoCounts = scenePhotoCounts({ ...fiche, photos }) // la règle du rendu (Photos.tsx), pas « une photo existe »
  fiche = viewLocators(placeScenes(fiche, places, photoCounts), places)

  // 3 ter. fonds illustrés : étape distincte, après les photos (et après toute étape qui change les scènes)
  const theme = themeOf(fiche)
  // De vraies photos d'abord (Commons, nettes, en haut de la scène), une vidéo d'archive nommée par la scène ensuite,
  // le dessin de la banque seulement à défaut.
  const wants = fiche.scenes.map((s, i) => wantsBackdrop(s, photoCounts[i] ?? 0))
  let hero = fiche.scenes.map(() => null)
  let heroFiles = []
  try {
    const known = [
      ...entities.map(e => ({ name: e.name, qid: e.qid, human: people.has(e.name) })),
      ...places.map(p => ({ name: p.name, qid: p.qid, isCountry: p.isCountry, en: p.labels?.en, armenia: p.iso3 === 'ARM' })),
    ]
    ;({ hero, files: heroFiles } = await gatherHero({ fiche, entities: known, wants, date, ask: m => ask(m, 0), download: downloadImage, shrink: shrinkJpeg, extra: satelliteCandidates({ facts: fiche.facts, places, date }), lastResort: () => mapillaryCandidates({ facts: fiche.facts, places, date, token: process.env.MAPILLARY_TOKEN?.trim() }), taken: heroTaken }))
  } catch (e) {
    console.log(`  (photos d'archive ${topic.key} : ${errMsg(e)})`)
  }
  const charts = fiche.scenes.map(s => chartFor(s, fiche.facts))
  try {
    const ctx = await contextChart({ scenes: fiche.scenes, facts: fiche.facts, charts, hero, date, topicText: fiche.title })
    for (const [i, c] of Object.entries(ctx)) charts[i] = c
  } catch (e) {
    console.log(`  (série ${topic.key} : ${errMsg(e)})`)
  }
  const pool = entities.filter(e => e.video && !people.has(e.name))
  const archive = []
  const archiveFiles = []
  for (const pick of pickArchive({ scenes: fiche.scenes, facts: fiche.facts, entities: pool, wants: wants.map((w, i) => w && !hero[i]), shown: new Set(photos.map(p => p.place)) })) {
    let got = null
    if (pick) {
      try {
        got = await fetchArchive(pick, { download: downloadImage, toMp4 })
      } catch (e) {
        console.log(`  (archive ${pick.name} : ${errMsg(e)})`)
      }
    }
    if (got) {
      const src = `archive/${archiveFiles.length + 1}.${got.ext}`
      archiveFiles.push([src, got.buffer])
      archive.push({ kind: got.kind, src, name: pick.name, author: got.author, license: got.license, commonsUrl: got.commonsUrl, ...(got.durationSec ? { durationSec: got.durationSec } : {}) })
    } else archive.push(null)
  }
  // Ni archive ni graphique : une photo d'illustration (annoncée comme telle), sauf sous le nom d'une personne.
  try {
    const free = wants.map((w, i) => w && !hero[i] && !charts[i] && !archive[i] && fiche.scenes[i].template !== 'portrait')
    const stock = await gatherStock({ fiche, wants: free, key: process.env.PIXABAY_API_KEY?.trim(), cache: stockCache, taken: heroTaken, ask: m => ask(m, 0), download: downloadImage, shrink: shrinkJpeg, toMp4, sheet: sheetJpeg, firstIndex: heroFiles.length + 1 })
    hero = hero.map((h, i) => h ?? stock.hero[i])
    heroFiles = [...heroFiles, ...stock.files]
    await mkdir(path.dirname(stockFile), { recursive: true })
    await writeFile(stockFile, JSON.stringify(stockCache) + '\n')
  } catch {
    console.log(`  (images d'illustration ${topic.key} : en panne)`)
  }
  const skip = new Set(archive.flatMap((a, i) => (a || hero[i] ? [i] : [])))
  // Un graphique tient déjà le haut de la scène. Sans réponse du modèle : aucun dessin, jamais un dessin au hasard.
  charts.forEach((c, i) => c && skip.add(i))
  let choices = {}
  try {
    choices = await chooseMotifs({ fiche, scenes: wants.flatMap((w, i) => (w && !skip.has(i) ? [i] : [])), bank, ask: m => ask(m, 0) })
  } catch (e) {
    console.log(`  (dessins ${topic.key} : ${errMsg(e)})`)
  }
  const backdrops = pickBackdrops({ scenes: fiche.scenes, photoCounts, choices, bank, usage, taken, skip })

  // 4. scripts
  const scripts = {}
  for (const lang of langs) {
    try {
      let script = null
      let probs = []
      for (let essai = 0; essai < 3; essai++) {
        script = parseScript(await ask(withFeedback(scriptPrompt(fiche, places, lang), probs), 0.4), fiche, lang)
        probs = script ? [...checkScript(script, fiche, places, lang), ...styleProblems(script, lang)] : ['réponse illisible']
        if (!probs.length) break
      }
      // Le style seul ne refuse pas un sujet : les faits, si.
      if (script) probs = checkScript(script, fiche, places, lang)
      // Relecture à l'oreille, puis chaque phrase confrontée aux faits : un texte infidèle est refusé.
      if (!probs.length) {
        const r = await polish({ fiche, script, lang, langName: LANG_NAME[lang] ?? lang, ask, parse: t => parseScript(t, fiche, lang), check: x => checkScript(x, fiche, places, lang), withFeedback })
        script = r.script
        probs = r.problems
      }
      if (probs.length) refuse(lang, topic.key, probs.slice(0, 4).join(' ; '))
      else scripts[lang] = script
    } catch (e) {
      refuse(lang, topic.key, errMsg(e))
    }
  }
  if (!Object.keys(scripts).length) return // rien d'écrit : tout est déjà refusé

  const music = pickMusic({ theme, tracks, usage: musicUsage, taken: musicTaken })
  await mkdir(dir, { recursive: true })
  if (buffers.length) await mkdir(path.join(dir, 'photos'), { recursive: true })
  for (const [i, buf] of buffers.entries()) await writeFile(path.join(dir, 'photos', `${i + 1}.jpg`), buf)
  if (heroFiles.length) await mkdir(path.join(dir, 'hero'), { recursive: true })
  for (const [src, buf] of heroFiles) await writeFile(path.join(dir, src), buf)
  if (archiveFiles.length) await mkdir(path.join(dir, 'archive'), { recursive: true })
  for (const [src, buf] of archiveFiles) await writeFile(path.join(dir, src), buf)
  await writeFile(
    path.join(dir, 'fiche.json'),
    JSON.stringify({ ...fiche, label: topic.label, date, theme, places, photos, hero, charts, archive, backdrops, ...(music ? { music } : {}) }, null, 2) + '\n',
  )
  for (const f of backdrops) if (f) taken.add(f)
  if (music) {
    musicTaken.push(music.key)
    musicUsage[music.key] = date
    await writeFile(musicFile, JSON.stringify(musicUsage, null, 2) + '\n')
  }
  usage = recordUsage(usage, backdrops, date)
  await writeFile(usageFile, JSON.stringify(usage, null, 2) + '\n')
  for (const [lang, s] of Object.entries(scripts)) {
    await writeFile(path.join(dir, `script.${lang}.json`), JSON.stringify(s, null, 2) + '\n')
    written++
  }
  console.log(`✓ actu-video : ${topic.key} (${Object.keys(scripts).join(', ')}, ${photos.length} photo(s), ${archive.filter(a => a?.kind === 'video').length} vidéo(s) et ${hero.filter(Boolean).length} scène(s) en photo d'archive, ${backdrops.filter(Boolean).length} dessin(s))`)
  return true
}

console.log(`actu-video : ${written} sujet(s) × langue(s) écrit(s), ${refused} refusé(s)`)
process.exit(written ? 0 : 1)
