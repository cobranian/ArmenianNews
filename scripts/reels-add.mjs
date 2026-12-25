// npm run reels:add -- [--lang xx] [--slug s] [--dry] [--force]
//
// Envoie les Shorts rendus (video/out/<lang>/<slug>.mp4) dans le bucket R2
// public, sous reels/<lang>-<slug>.mp4 (scripts/lib/r2.mjs), puis les inscrit
// dans src/data/reels.json — le manifeste qui fait foi pour les Reels
// Facebook et Instagram (scripts/lib/reels-add.mjs). LOCAL seulement, jamais
// en CI : les vidéos ne vivent que sur ce poste.
//
// Sans --lang / --slug : toutes les langues, tous les articles qui ont leur
// MP4. L'envoi précède l'écriture : une entrée sans vidéo dans R2
// servirait un 404 aux plateformes. --dry : dit ce qui serait envoyé et
// écrit, sans appeler wrangler ni toucher au fichier. --force : ré-envoie
// chaque MP4 trouvé même si son entrée du manifeste est inchangée (Short
// re-rendu, même musique).
import { access, readdir, writeFile } from 'node:fs/promises'
import { r2Put, reelKey } from './lib/r2.mjs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { ALL_LANGS } from '../sites.config.js'
import { addReels, assetName, readReels, toUpload } from './lib/reels-add.mjs'
import { musicCredit } from '../video/scripts/music.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { values } = parseArgs({
  options: {
    lang: { type: 'string' },
    slug: { type: 'string' },
    out: { type: 'string', default: path.join(root, 'video', 'out') },
    dry: { type: 'boolean', default: false },
    force: { type: 'boolean', default: false },
  },
})
if (values.lang && !ALL_LANGS.includes(values.lang)) throw new Error(`--lang attendu parmi ${ALL_LANGS.join(', ')}`)
const langs = values.lang ? [values.lang] : ALL_LANGS
const exists = (f) => access(f).then(() => true, () => false)

// Un Reel reprend l'article : il faut l'article dans la langue ET sa vidéo.
const cultureDir = path.join(root, 'src/data/culture')
const slugs = values.slug ? [values.slug] : (await readdir(cultureDir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name)
const found = []
for (const slug of slugs)
  for (const lang of langs) {
    const mp4 = path.join(values.out, lang, `${slug}.mp4`)
    if (!(await exists(path.join(cultureDir, slug, `${lang}.md`))) || !(await exists(mp4))) continue
    found.push({ slug, lang, mp4, asset: assetName(lang, slug), music: musicCredit(slug) })
  }
if (!found.length) throw new Error(`aucun Short trouvé (${values.out}/<lang>/<slug>.mp4, avec son article)`)

const file = path.join(root, 'src/data/reels.json')
const { reels, added } = addReels(await readReels(file), found)
const todo = toUpload(found, added, values.force)
for (const f of todo) console.log(`  ↑ ${path.relative(root, f.mp4)} → R2 ${reelKey(f.asset)}\n    ${f.music}`)
if (values.dry) {
  console.log(`${todo.length} Reel(s) à envoyer et inscrire — --dry : rien envoyé, rien écrit`)
  if (todo.length) console.log(JSON.stringify(reels, null, 2))
  process.exit(0)
}

if (todo.length) {
  for (const f of todo) {
    r2Put(reelKey(f.asset), f.mp4)
    console.log(`  ✓ ${f.asset}`)
  }
  await writeFile(file, JSON.stringify(reels, null, 2) + '\n')
}
console.log(`${todo.length} Reel(s) envoyé(s) et inscrit(s) dans src/data/reels.json${todo.length ? ' — à pousser (PR)' : ''}`)
