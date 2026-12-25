// node scripts/reels-to-r2.mjs [--dry]
//
// Une fois, avant le passage du dépôt en privé : recopie chaque Reel de
// src/data/reels.json depuis l'ancienne release GitHub `reels-1` vers le
// bucket R2 (reels/<asset>), puis vérifie que l'adresse publique (REEL_BASE)
// répond 200 avec exactement le même nombre d'octets. Relançable : un Reel
// déjà présent et de même taille n'est pas renvoyé. Au poste, avec la session
// wrangler (npx wrangler login). Sort en 1 si un seul Reel manque à l'appel.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { REEL_BASE } from './lib/social.mjs'
import { r2Put, reelKey } from './lib/r2.mjs'

const OLD = 'https://github.com/cobranian/ArmenianNews/releases/download/reels-1/'
const dry = process.argv.includes('--dry')
const reels = JSON.parse(await readFile(new URL('../src/data/reels.json', import.meta.url), 'utf8'))
const assets = [...new Set(Object.values(reels).flatMap((byLang) => Object.values(byLang).map((r) => r.asset)))].sort()

const size = async (url) => {
  const r = await fetch(url, { method: 'HEAD', redirect: 'follow' })
  return r.ok ? Number(r.headers.get('content-length')) : null
}

const tmp = mkdtempSync(join(tmpdir(), 'reels-r2-'))
let missing = 0
try {
  for (const asset of assets) {
    reelKey(asset)
    const want = await size(OLD + asset)
    if (!want) { console.log(`✗ ${asset} : absent de la release`); missing++; continue }
    if ((await size(REEL_BASE + asset)) === want) { console.log(`· ${asset} : déjà dans R2`); continue }
    if (dry) { console.log(`→ ${asset} (${want} octets) — --dry`); continue }
    const r = await fetch(OLD + asset)
    const file = join(tmp, asset)
    writeFileSync(file, Buffer.from(await r.arrayBuffer()))
    r2Put(reelKey(asset), file)
    const got = await size(REEL_BASE + asset)
    if (got !== want) { console.log(`✗ ${asset} : ${got} octets servis, ${want} attendus`); missing++; continue }
    console.log(`✓ ${asset} (${want} octets)`)
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
console.log(`\n${assets.length} Reel(s), ${missing} en échec.`)
process.exit(missing ? 1 : 0)
