// Recopie la page Musique dans le site construit (2026-12-16) : `npm run build` puis `npm run musique:copie`.
//
// La page Musique est une application à part, construite dans le dépôt de la musique
// (cobranian/armenian-music-catalogue, `npm run build:integre` dans maquette/) : dist-integre/ch et
// dist-integre/org. Ce script les recopie dans dist/ch et dist/org, et rien d'autre :
//   musique-app/ (programme et données), les dossiers des pages Musique de chaque langue, sitemap-musique*.xml
// Il refuse d'écraser une page du site qui ne serait pas une page Musique (un slug de MUSIC_SLUGS qui
// croiserait une vue, par exemple). Les réécritures et la CSP des pages Musique sont dans firebase.json.
//
// Source : MUSIQUE_DIR, sinon ../armenianmusicapp/maquette/dist-integre à côté du dépôt principal.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MUSIC_SLUGS, SITES, langPath } from '../sites.config.js'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = process.env.MUSIQUE_DIR || path.join(ROOT, '..', 'armenianmusicapp', 'maquette', 'dist-integre')

const fail = (msg) => {
  console.error(`musique:copie : ${msg}`)
  process.exit(1)
}
if (!fs.existsSync(SRC)) fail(`paquet introuvable : ${SRC} (construire avec npm run build:integre dans le dépôt de la musique, ou poser MUSIQUE_DIR)`)

const DIRS = { ch: 'ch', org: 'org' } // dossiers de dist/ et de dist-integre/ par vitrine
let files = 0
for (const site of Object.values(SITES)) {
  const id = site.id // 'ch' ou 'org'
  const from = path.join(SRC, DIRS[id])
  const to = path.join(ROOT, 'dist', DIRS[id])
  if (!fs.existsSync(to)) fail(`${to} absent : lancer npm run build d'abord`)
  if (!fs.existsSync(path.join(from, 'musique-app', 'index.html'))) fail(`${from}/musique-app/index.html absent`)
  // ce qu'on a le droit d'écrire : musique-app/, la page Musique de chaque langue de cette vitrine, les plans
  const allowed = new Set(['musique-app', ...site.pages.map(({ lang }) =>
    (langPath(site.id, lang) + MUSIC_SLUGS[lang]).replace(/^\/|\/$/g, ''))])
  for (const rel of allowed) {
    const dest = path.join(to, rel)
    if (fs.existsSync(dest) && rel !== 'musique-app' && !fs.existsSync(path.join(dest, '.musique'))) {
      fail(`${dest} existe déjà dans le site : refus d'écraser une page qui n'est pas une page Musique`)
    }
  }
  for (const entry of fs.readdirSync(from, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const rel = path.relative(from, path.join(entry.parentPath, entry.name)).split(path.sep).join('/')
    const okPlan = /^sitemap-musique(-\d+)?\.xml$/.test(rel)
    const okDir = [...allowed].some((d) => rel.startsWith(d + '/'))
    if (!okPlan && !okDir) fail(`fichier inattendu dans le paquet : ${id}/${rel}`)
    const dest = path.join(to, rel)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.copyFileSync(path.join(entry.parentPath, entry.name), dest)
    files++
  }
  // marque des dossiers Musique : une seconde copie a le droit de les remplacer
  for (const rel of allowed) if (fs.existsSync(path.join(to, rel))) fs.writeFileSync(path.join(to, rel, '.musique'), '')
}
console.log(`musique:copie : ${files} fichiers recopiés depuis ${SRC}`)
