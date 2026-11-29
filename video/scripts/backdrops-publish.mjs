// Publie les fonds gardés : recompression 720 px vers public/actu-backdrops/, réécriture du
// manifeste src/actu/backdrops.json, et IMPRESSION (jamais exécution) de la commande d'envoi.
//   node video/scripts/backdrops-publish.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { keptFiles, buildManifest, publishedPath } from './backdrops-lib.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DIR = join(ROOT, 'backdrops')
const MANIFEST = join(ROOT, 'src', 'actu', 'backdrops.json')
const motifs = JSON.parse(readFileSync(join(DIR, 'motifs.json'), 'utf8'))
const choices = existsSync(join(DIR, 'choices.json')) ? JSON.parse(readFileSync(join(DIR, 'choices.json'), 'utf8')) : {}
const out = []
for (const k of keptFiles(choices)) {
  const src = join(DIR, 'candidates', k.theme, k.name)
  const dest = join(ROOT, 'public', publishedPath(k))
  if (!existsSync(src)) { console.log(`✗ fond ${k.name} : candidat absent`); continue }
  mkdirSync(dirname(dest), { recursive: true })
  try {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-vf', 'scale=720:-2', '-q:v', '4', dest])
    out.push(k)
  } catch { console.log(`✗ fond ${k.name} : ffmpeg a échoué`) }
}
const old = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : []
mkdirSync(dirname(MANIFEST), { recursive: true })
writeFileSync(MANIFEST, JSON.stringify(buildManifest(out, motifs, old, new Date().toISOString().slice(0, 10), { choices, published: (f) => existsSync(join(ROOT, 'public', f)) }), null, 1) + '\n')
console.log(`${out.length} fond(s) publié(s) dans public/actu-backdrops/, manifeste réécrit.`)
console.log("À lancer par Nareg (non exécuté ici) :")
console.log(`gh release upload actu-fonds-1 ${out.map((k) => `video/public/${publishedPath(k)}`).join(' ')} --clobber`)
