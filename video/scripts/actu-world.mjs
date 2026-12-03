// Fond du monde de « L'actualité en vidéo » (gabarit « situer ») : les pays de Natural Earth 50m,
// projetés une fois pour toutes dans src/actu/world.json — équirectangulaire corrigée de cos 40° (même
// projection que map.json), 10 px par degré, clé = ADM0_A3.
//   node video/scripts/actu-world.mjs
// À lancer une fois (puis committer world.json), JAMAIS au rendu.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson'
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'actu', 'world.json')

export const K = Math.cos((40 * Math.PI) / 180)
export const S = 10
export const px = (lo, la) => [(lo + 180) * S * K, (90 - la) * S]

// Un point n'est gardé qu'à 1,5 px du précédent ; un anneau de moins de 3 points tombe.
export function ringPath(ring) {
  const pts = ring.map(([a, b]) => px(a, b))
  const kept = [pts[0]]
  for (const p of pts.slice(1)) {
    const q = kept[kept.length - 1]
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 1.5) kept.push(p)
  }
  if (kept.length < 3) return ''
  return 'M' + kept.map((p) => p.map((v) => v.toFixed(1)).join(',')).join('L') + 'Z'
}
// Contour extérieur seulement (anneau 0) : un trou ne se dessine pas sur ce fond.
export const geomPath = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((p) => ringPath(p[0])).join('')

async function geojson() {
  const dir = join(tmpdir(), 'actu-map')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'ne_50m_admin_0_countries.geojson')
  if (!existsSync(file)) {
    const r = await fetch(NE)
    if (!r.ok) throw new Error(`ne_50m_admin_0_countries : HTTP ${r.status}`)
    writeFileSync(file, Buffer.from(await r.arrayBuffer()))
  }
  return JSON.parse(readFileSync(file, 'utf8'))
}

async function main() {
  const g = await geojson()
  const out = { K, S, W: 360 * S * K, H: 180 * S, countries: {} }
  for (const f of g.features) out.countries[f.properties.ADM0_A3] = geomPath(f.geometry)
  if (!out.countries.ARM) throw new Error('Arménie absente de Natural Earth')
  mkdirSync(dirname(OUT), { recursive: true })
  writeFileSync(OUT, JSON.stringify(out))
  console.log(`world.json : ${Object.keys(out.countries).length} pays, ${(JSON.stringify(out).length / 1024).toFixed(0)} ko`)
  // Écarts ADM0_A3 ≠ ISO 3166 alpha-3 (P298 de Wikidata) : à reporter dans ISO_TO_ADM de Locator.tsx.
  const gaps = g.features.filter((f) => f.properties.ISO_A3_EH && f.properties.ISO_A3_EH !== '-99' && f.properties.ISO_A3_EH !== f.properties.ADM0_A3)
  console.log('écarts :', gaps.map((f) => `${f.properties.ISO_A3_EH}→${f.properties.ADM0_A3}`).join(' '))
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main()
