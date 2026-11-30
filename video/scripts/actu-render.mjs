// Rend les vidéos « L'actualité en vidéo » d'une date, contrôle chaque MP4, écrit la page de visionnage.
//   node scripts/actu-render.mjs --date 2026-11-29 --lang fr
// Entrée : public/actu-data/<date>/<clé>/ (fiche.json, script.<lang>.json, words.<lang>.json, voice.<lang>.mp3).
// Sortie : out/actu/<date>/<clé>-<lang>.mp4 (720×1280) + .jpg (affiche) + index.html.
// Un sujet refusé par le contrôle perd son MP4 et son affiche ; le suivant continue.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bundle } from '@remotion/bundler'
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer'
import { creditsText } from './actu-credits.mjs'
import { normalizeAudio } from './actu-audio.mjs'
import { checkMedia, missingBackdrops, probeMedia, subjectProblems } from './actu-check.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SCALE = 2 / 3 // 1080×1920 → 720×1280 (0,6667 donnerait 1280,064 : Remotion exige des entiers)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined }
const fmtDur = (s) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} s`

/** Carte HTML d'un sujet rendu. URLs relatives (servi par `python -m http.server`). */
export function cardHtml({ key, lang, fiche, seconds }) {
  const sources = [...new Set((fiche.sources ?? []).map((s) => s.source))].join(', ')
  return `<article class="card">
  <video playsinline controls preload="metadata" poster="${esc(key)}-${lang}.jpg" src="${esc(key)}-${lang}.mp4"></video>
  <h2>${esc(fiche.title)}</h2>
  <p class="meta">${esc(fiche.rubric ?? '')} · ${fmtDur(seconds)}</p>
  <p class="src">Sources : ${esc(sources)}</p>
</article>`
}

export function pageHtml(date, lang, cards) {
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>L'actualité en vidéo — ${esc(date)}</title>
<style>
:root{--bg:#100f0d;--ap:#f2a93b;--cr:#f1e8d4}
body{margin:0;padding:16px;background:var(--bg);color:var(--cr);font-family:Georgia,serif}
h1{color:var(--ap);font-size:1.4rem}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:20px}
.card{background:#1a1815;border:1px solid #2c2822;border-radius:8px;padding:12px}
video{width:100%;aspect-ratio:9/16;background:#000;border-radius:4px}
h2{font-size:1.05rem;margin:.6em 0 .2em}.meta{color:var(--ap);margin:0;font-size:.9rem}.src{opacity:.7;font-size:.85rem}
</style></head><body>
<h1>L'actualité en vidéo — ${esc(date)} (${lang})</h1>
<div class="grid">
${cards.join('\n')}
</div></body></html>
`
}

async function main() {
  const date = arg('date'), lang = arg('lang') ?? 'fr'
  if (!date) { console.error('usage : actu-render.mjs --date AAAA-MM-JJ [--lang fr]'); process.exit(2) }
  const base = join(ROOT, 'public', 'actu-data', date)
  if (!existsSync(base)) { console.error(`actu-video : pas de dossier ${base}`); process.exit(1) }
  // Un dossier sans fiche.json (sujet refusé en route) n'est pas un sujet : ignoré sans bruit.
  const voiced = readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
    .filter((k) => ['fiche.json', `words.${lang}.json`, `voice.${lang}.mp3`].every((f) => existsSync(join(base, k, f))))
  const outDir = join(ROOT, 'out', 'actu', date)
  mkdirSync(outDir, { recursive: true })
  let refused = 0
  // Les gardes de contenu repassent sur le disque : un sujet écrit avant une règle (R10…) n'est pas rendu.
  const keys = voiced.filter((key) => {
    const problems = subjectProblems(join(base, key), lang)
    if (!problems.length) return true
    rmSync(join(outDir, `${key}-${lang}.mp4`), { force: true }); rmSync(join(outDir, `${key}-${lang}.jpg`), { force: true })
    refused++
    console.log(`✗ actu-video/${lang} : ${key} — ${problems.join(' ; ')}`)
    return false
  })
  if (!keys.length) { console.log(`actu-video : 0 vidéo(s) rendue(s), ${refused} refusée(s) — aucun sujet sain avec voix en ${lang}`); process.exit(1) }

  const t0 = Date.now()
  const serveUrl = await bundle({ entryPoint: join(ROOT, 'src', 'index.ts'), publicDir: join(ROOT, 'public'), rspack: true })
  const cards = []
  for (const key of keys) {
    const mp4 = join(outDir, `${key}-${lang}.mp4`), jpg = join(outDir, `${key}-${lang}.jpg`)
    try {
      const fiche = JSON.parse(readFileSync(join(base, key, 'fiche.json'), 'utf8'))
      const inputProps = { dir: `actu-data/${date}/${key}`, lang, captions: lang === 'hy' ? 'groupe' : 'mot' }
      // Un fond absent ne refuse pas le sujet : il est rendu sans fonds.
      const gone = missingBackdrops(fiche, join(ROOT, 'public'), join(base, key))
      if (gone.length) {
        inputProps.noBackdrops = true
        console.log(`✗ fond ${key} : ${gone.length} fichier(s) absent(s)`)
      }
      const comp = await selectComposition({ serveUrl, id: 'ActuSujet', inputProps })
      const t1 = Date.now()
      await renderMedia({ composition: comp, serveUrl, codec: 'h264', crf: 28, audioBitrate: '96k', scale: SCALE, outputLocation: mp4, inputProps })
      normalizeAudio(mp4)
      writeFileSync(join(outDir, `${key}-${lang}.credits.txt`), creditsText(fiche))
      await renderStill({ composition: comp, serveUrl, frame: Math.round(1.5 * comp.fps), imageFormat: 'jpeg', scale: SCALE, output: jpg, inputProps })
      const expected = comp.durationInFrames / comp.fps
      const problems = checkMedia(probeMedia(mp4), expected)
      if (problems.length) throw new Error(problems.join(' ; '))
      console.log(`✓ ${key} (${((Date.now() - t1) / 1000).toFixed(0)} s de rendu)`)
      cards.push(cardHtml({ key, lang, fiche, seconds: expected }))
    } catch (e) {
      rmSync(mp4, { force: true }); rmSync(jpg, { force: true })
      refused++
      console.log(`✗ actu-video/${lang} : ${key} — ${String(e.message ?? e).split('\n')[0]}`)
    }
  }
  if (cards.length) writeFileSync(join(outDir, 'index.html'), pageHtml(date, lang, cards))
  console.log(`actu-video : ${cards.length} vidéo(s) rendue(s), ${refused} refusée(s) (${((Date.now() - t0) / 1000).toFixed(0)} s)`)
  process.exit(cards.length ? 0 : 1)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
