// Récupère les fonds du manifeste absents du disque, depuis la release actu-fonds-1.
//   node video/scripts/backdrops-fetch.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const BASE = 'https://github.com/cobranian/ArmenianNews/releases/download/actu-fonds-1/'

const diskWrite = (p, buf) => {
  const f = join(ROOT, 'public', p)
  mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, buf)
}

/** `fetchFn`, `exists` et `write` sont injectables ; un échec ne coupe pas la suite. Rend le nombre téléchargé. */
export async function fetchBackdrops(manifest, { fetchFn = fetch, exists = (p) => existsSync(join(ROOT, 'public', p)), write = diskWrite, log = console.log } = {}) {
  let n = 0
  for (const { file } of manifest) {
    if (exists(file)) continue
    const base = basename(file)
    try {
      const res = await fetchFn(BASE + base)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      write(file, Buffer.from(await res.arrayBuffer()))
      n++
    } catch (e) { log(`✗ fond ${base} (${e.message})`) }
  }
  return n
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const f = join(ROOT, 'src', 'actu', 'backdrops.json')
  const manifest = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : []
  console.log(`${await fetchBackdrops(manifest)} fond(s) téléchargé(s).`)
}
