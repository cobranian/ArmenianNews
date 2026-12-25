// Les images d'un Short Culture (une par fait) : remplit meta.shortImages et
// télécharge short-<n>.jpg à côté de l'article (scripts/lib/culture-short-images.mjs).
//
//   node scripts/culture-short-images.mjs <slug> [--refresh] [--dry]
//
// Sans liste, elle est rassemblée depuis les articles Wikipédia du sujet ;
// avec, seules les entrées dont `file` a été remplacé à la main sont relues
// (--refresh rassemble à nouveau). --dry affiche sans rien écrire.
//
// Une image FOURNIE À LA MAIN, hors de Commons (culture-short-credits.mjs) :
//
//   node scripts/culture-short-images.mjs <slug> --place 3 --manual <identifiant> \
//     --image <fichier local> --author "© Nom" [--license "…"] [--source https://…] [--caption "…"]
//
// remplace l'image de la place donnée (2 à 7 ; la 1 est la photo de l'article)
// par ce fichier, réduit comme les autres. Rien n'est vérifié : ni les droits,
// ni le crédit. C'est l'éditeur qui en décide, et la PR de l'article le montre.
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { syncShortImages } from './lib/culture-short-images.mjs'
import { makeShortImage } from './lib/culture-image.mjs'
import { MANUAL_ID, shortImageFile } from './lib/culture-short-credits.mjs'
import sharp from 'sharp'

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/data/culture')
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    refresh: { type: 'boolean' },
    dry: { type: 'boolean' },
    manual: { type: 'string' },
    place: { type: 'string' },
    image: { type: 'string' },
    author: { type: 'string' },
    license: { type: 'string' },
    source: { type: 'string' },
    caption: { type: 'string' },
  },
})
const [slug] = positionals
if (!slug) throw new Error('usage : culture-short-images <slug> [--refresh] [--dry]')
const base = path.join(DIR, slug)
const metaPath = path.join(base, 'meta.json')
const meta = JSON.parse(await readFile(metaPath, 'utf-8'))

if (values.manual) {
  const place = Number(values.place)
  if (!MANUAL_ID.test(values.manual)) throw new Error('--manual : 3 à 40 caractères, minuscules, chiffres et tirets')
  if (!values.image || !values.author?.trim()) throw new Error('--manual exige --image <fichier> et --author "<crédit>"')
  if (values.source && !/^https?:\/\/\S+$/.test(values.source)) throw new Error('--source : une adresse http(s)')
  if (!Array.isArray(meta.shortImages)) throw new Error(`${slug} : pas de liste shortImages (lancer d'abord sans --manual)`)
  if (!Number.isInteger(place) || place < 2 || place > meta.shortImages.length + 2) throw new Error(`--place : de 2 à ${meta.shortImages.length + 2}`)
  if (meta.shortImages.some((e, i) => e.manual === values.manual && i !== place - 2)) throw new Error(`identifiant « ${values.manual} » déjà pris par une autre place`)
  const jpg = await makeShortImage(await readFile(values.image))
  const { width, height } = await sharp(jpg).metadata()
  const entry = {
    manual: values.manual,
    file: values.caption?.trim() || path.basename(values.image),
    author: values.author.trim(),
    ...(values.license?.trim() ? { license: values.license.trim() } : {}),
    ...(values.source ? { sourceUrl: values.source } : {}),
    width,
    height,
  }
  if (values.dry) console.log(`--dry : place ${place} ← ${JSON.stringify(entry)}`)
  else {
    await writeFile(path.join(base, shortImageFile(entry)), jpg)
    meta.shortImages[place - 2] = entry
  }
}

const target = values.dry ? await mkdtemp(path.join(os.tmpdir(), 'short-images-')) : base
const { lines, failed } = await syncShortImages(target, meta, { refresh: values.refresh })
console.log([`- image 1 : ${meta.image?.file ?? '(aucune)'} (photo de l'article)`, ...lines].join('\n'))
if (!values.dry) await writeFile(metaPath, `${JSON.stringify(meta, null, 2)}\n`)
else console.log(`--dry : meta.json inchangé, images dans ${target}`)
if (failed) process.exit(1)
