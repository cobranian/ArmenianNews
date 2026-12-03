#!/usr/bin/env node
// « L'actualité en vidéo » : publier sur R2 les vidéos qu'a CHOISIES Nareg (3 à 5 par édition), ou en retirer une
// (plan 3, tâche 2). L'envoi passe par la session wrangler du poste (aucune clé dans le dépôt) ; le manifeste
// src/data/actu-videos.json n'est réécrit qu'APRÈS des envois réussis, puis la purge (7 jours) efface R2.
//
//   npm run actu:publish -- --date 2026-12-02 --lang fr --only clé1,clé2,clé3 [--dry]
//   npm run actu:publish -- remove 2026-12-02/clé-fr [--dry]
//
// En français, une publication réussie lance d'elle-même les six autres langues (scripts/actu-langs.mjs :
// traduction du texte validé, voix, rendu, publication) ; --no-translate s'en abstient.
//
// L'adresse publique du bucket vient de ACTU_VIDEO_BASE (.env), ex. https://pub-<id>.r2.dev.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ACTU_VIDEO_HOST, addVideos, purgeVideos, removeVideo, videoKey } from './lib/actu-videos.mjs'

export const BUCKET = 'actu-video'
// 10 au plus (5 jusqu'au 3 déc. : ce jour-là, Nareg a validé les 9 vidéos d'une édition).
const MAX_KEYS = 10
const CACHE = 'public, max-age=3600'

/**
 * Ce qu'il faut envoyer et écrire pour publier `keys` ; tout ou rien (`problems` non vide → rien).
 * Lectures injectées : exists(p), readJson(p), durationOf(mp4) en secondes.
 */
export function planPublish({ date, lang, keys, outDir, dataDir, base, nowIso, exists, readJson, durationOf }) {
  const problems = []
  if (!base) problems.push("ACTU_VIDEO_BASE absent de .env (adresse publique r2.dev du bucket, plan 3 tâche 0)")
  else if (!/^https:\/\/[^/]+$/.test(base)) problems.push(`ACTU_VIDEO_BASE doit être une adresse https sans chemin final : « ${base} »`)
  else if (base !== ACTU_VIDEO_HOST) problems.push(`ACTU_VIDEO_BASE « ${base} » n'est pas l'hôte de la CSP (${ACTU_VIDEO_HOST}, scripts/lib/actu-videos.mjs)`)
  if (!Array.isArray(keys) || keys.length < 1 || keys.length > MAX_KEYS) problems.push(`--only : de 1 à ${MAX_KEYS} vidéos (${keys?.length ?? 0})`)
  if (problems.length) return { entries: [], uploads: [], problems }

  const entries = []
  const uploads = []
  for (const key of keys) {
    const id = videoKey(date, key, lang)
    const mp4 = path.join(outDir, `${key}-${lang}.mp4`)
    const jpg = path.join(outDir, `${key}-${lang}.jpg`)
    const ficheFile = path.join(dataDir, key, 'fiche.json')
    const scriptFile = path.join(dataDir, key, `script.${lang}.json`)
    const missing = [mp4, jpg, ficheFile, ...(lang === 'fr' ? [] : [scriptFile])].filter(f => !exists(f))
    if (missing.length) {
      problems.push(`${key} : fichier absent — ${missing.map(f => path.basename(f)).join(', ')}`)
      continue
    }
    const fiche = readJson(ficheFile)
    const title = lang === 'fr' ? fiche.title : readJson(scriptFile)?.scenes?.[0]?.title
    if (!title) problems.push(`${key} : pas de titre en ${lang}`)
    entries.push({
      id,
      lang,
      date: nowIso,
      rubrique: fiche.rubric,
      title,
      duration: Math.round(durationOf(mp4)),
      src: `${base}/actu/${id}.mp4`,
      poster: `${base}/actu/${id}.jpg`,
      sources: (fiche.sources ?? []).map(s => ({ source: s.source, url: s.url })),
    })
    // Cache court, jamais « immutable » : une vidéo corrigée garde la même clé (revue finale du plan 3, #4).
    uploads.push({ file: mp4, key: `actu/${id}.mp4`, contentType: 'video/mp4', cacheControl: CACHE }, { file: jpg, key: `actu/${id}.jpg`, contentType: 'image/jpeg', cacheControl: CACHE })
  }
  return problems.length ? { entries: [], uploads: [], problems } : { entries, uploads, problems }
}

// ───────────────────────── CLI ─────────────────────────
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifestFile = path.join(root, 'src/data/actu-videos.json')

// npx est un .cmd sous Windows : il faut un shell, donc des arguments entre guillemets (chemins avec espaces).
function wrangler(args, dry) {
  const shown = ['npx', 'wrangler', ...args].map(a => (/[\s"]/.test(a) ? `"${a}"` : a)).join(' ')
  console.log(`${dry ? '[dry] ' : ''}${shown}`)
  if (dry) return
  const r = spawnSync(shown, { shell: true, stdio: 'inherit', cwd: root })
  if (r.status !== 0) throw new Error(`wrangler a échoué (${r.status}) : ${shown}`)
}
const put = (u, dry) =>
  wrangler(['r2', 'object', 'put', `${BUCKET}/${u.key}`, '--file', u.file, '--content-type', u.contentType, '--cache-control', u.cacheControl, '--remote'], dry)
const del = (key, dry) => wrangler(['r2', 'object', 'delete', `${BUCKET}/${key}`, '--remote'], dry)
const r2Keys = v => [`actu/${v.id}.mp4`, `actu/${v.id}.jpg`]

function readManifest() {
  return existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : { videos: [] }
}
function writeManifest(m, dry) {
  if (dry) return console.log(`[dry] manifeste : ${m.videos.length} vidéo(s)`)
  writeFileSync(manifestFile, JSON.stringify(m, null, 2) + '\n')
}

async function main(argv) {
  const dry = argv.includes('--dry')
  const opt = name => {
    const i = argv.indexOf(`--${name}`)
    return i >= 0 ? argv[i + 1] : undefined
  }
  if (existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'))

  if (argv[0] === 'remove') {
    const { manifest, removed } = removeVideo(readManifest(), argv[1])
    if (!removed) throw new Error(`vidéo inconnue : ${argv[1]}`)
    writeManifest(manifest, dry)
    for (const k of r2Keys(removed)) del(k, dry)
    return console.log(`✓ retirée : ${removed.id} — pousser src/data/actu-videos.json pour la retirer du site`)
  }

  const date = opt('date')
  const lang = opt('lang') ?? 'fr'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) throw new Error('--date AAAA-MM-JJ obligatoire')
  const { probeMedia } = await import('../video/scripts/actu-check.mjs')
  const plan = planPublish({
    date,
    lang,
    keys: (opt('only') ?? '').split(',').map(s => s.trim()).filter(Boolean),
    outDir: path.join(root, 'video/out/actu', date),
    dataDir: path.join(root, 'video/public/actu-data', date),
    base: process.env.ACTU_VIDEO_BASE?.replace(/\/+$/, ''),
    nowIso: new Date().toISOString(),
    exists: existsSync,
    readJson: f => JSON.parse(readFileSync(f, 'utf8')),
    durationOf: f => probeMedia(f).duration,
  })
  if (plan.problems.length) throw new Error(`rien n'est publié :\n  ${plan.problems.join('\n  ')}`)
  for (const u of plan.uploads) put(u, dry)
  const { manifest, removed } = purgeVideos(addVideos(readManifest(), plan.entries), new Date().toISOString())
  writeManifest(manifest, dry)
  for (const v of removed) for (const k of r2Keys(v)) del(k, dry)
  console.log(`✓ ${plan.entries.length} vidéo(s) publiée(s), ${removed.length} purgée(s) — pousser src/data/actu-videos.json`)

  // Validées en français = à traduire (décision de Nareg, 3 déc. 2026). Un échec ici ne défait pas la publication fr.
  if (lang === 'fr' && !dry && !argv.includes('--no-translate')) {
    const keys = plan.entries.map(e => e.id.slice(date.length + 1, -'-fr'.length))
    const r = spawnSync(process.execPath, [path.join(root, 'scripts/actu-langs.mjs'), '--date', date, '--only', keys.join(',')], { stdio: 'inherit', cwd: root })
    if (r.status !== 0) console.log('✗ actu-publish : autres langues incomplètes — reprendre par npm run actu:langs (mêmes --date et --only)')
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(e => {
    console.error(`✗ actu-publish : ${e.message}`)
    process.exit(1)
  })
}
