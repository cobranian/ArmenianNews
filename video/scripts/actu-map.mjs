// Fond de carte de « L'actualité en vidéo » : contour de l'Arménie (Natural Earth 10m),
// ses quatre voisins et le lac Sevan, projetés une fois pour toutes dans src/actu/map.json.
//   node video/scripts/actu-map.mjs
// À lancer une fois (puis committer map.json), JAMAIS au rendu. Les lieux d'un sujet ne
// sont pas ici : le gabarit les projette à la volée depuis Place.lat/lon, avec les
// paramètres de projection que ce fichier enregistre (mêmes valeurs que le prototype).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'actu', 'map.json')

// Fenêtre et projection (équirectangulaire corrigée de cos 40°).
export const PROJ = { lon0: 43.25, lon1: 46.85, lat0: 38.7, lat1: 41.45, k: Math.cos((40 * Math.PI) / 180), W: 1000 }
PROJ.H = Math.round((PROJ.W * (PROJ.lat1 - PROJ.lat0)) / ((PROJ.lon1 - PROJ.lon0) * PROJ.k))
export const px = (lon, lat) => [((lon - PROJ.lon0) / (PROJ.lon1 - PROJ.lon0)) * PROJ.W, ((PROJ.lat1 - lat) / (PROJ.lat1 - PROJ.lat0)) * PROJ.H]

// Simplification : un point n'est gardé qu'à `tol` px du précédent ; loin de la fenêtre,
// la tolérance grossit (personne ne voit le détail de la côte égéenne).
const tolAt = ([x, y]) => (x > -300 && x < PROJ.W + 300 && y > -300 && y < PROJ.H + 300 ? 1 : 8)
export function ringPath(ring) {
  const pts = ring.map(([lo, la]) => px(lo, la))
  const kept = [pts[0]]
  for (const p of pts.slice(1)) {
    const q = kept[kept.length - 1]
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= tolAt(p)) kept.push(p)
  }
  if (kept.length < 3) return ''
  return 'M' + kept.map((p) => p.map((v) => v.toFixed(1)).join(',')).join('L') + 'Z'
}
const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
// Seuls les anneaux qui approchent la fenêtre (élargie de 2°) sont gardés : les îles et
// enclaves lointaines des voisins n'alourdissent pas le fichier.
const near = (r) => r.some(([lo, la]) => lo > PROJ.lon0 - 2 && lo < PROJ.lon1 + 2 && la > PROJ.lat0 - 2 && la < PROJ.lat1 + 2)
// Contour extérieur seulement (anneau 0) : un trou ne se dessine pas sur ce fond.
const geomPath = (g) => polys(g).filter((p) => near(p[0])).map((p) => ringPath(p[0])).join('')

async function geojson(name) {
  const dir = join(tmpdir(), 'actu-map')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, name)
  if (!existsSync(file)) {
    const r = await fetch(NE + name)
    if (!r.ok) throw new Error(`${name} : HTTP ${r.status}`)
    writeFileSync(file, Buffer.from(await r.arrayBuffer()))
  }
  return JSON.parse(readFileSync(file, 'utf8'))
}

async function main() {
  const countries = await geojson('ne_10m_admin_0_countries.geojson')
  const lakes = await geojson('ne_10m_lakes.geojson')
  const byIso = (iso) => {
    const f = countries.features.find((x) => x.properties.ADM0_A3 === iso || x.properties.ISO_A3 === iso)
    if (!f) throw new Error(`pays ${iso} absent de Natural Earth`)
    return f.geometry
  }
  const sevan = lakes.features.find((x) => /sevan/i.test(x.properties.name ?? ''))
  if (!sevan) throw new Error('lac Sevan absent de Natural Earth')
  const out = {
    projection: PROJ,
    arm: geomPath(byIso('ARM')),
    neighbours: ['AZE', 'GEO', 'TUR', 'IRN'].map((k) => geomPath(byIso(k))),
    sevan: geomPath(sevan.geometry),
  }
  mkdirSync(dirname(OUT), { recursive: true })
  writeFileSync(OUT, JSON.stringify(out))
  console.log(`map.json : ${PROJ.W} × ${PROJ.H}, ${(JSON.stringify(out).length / 1024).toFixed(0)} ko`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main()
