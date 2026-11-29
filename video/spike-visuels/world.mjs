// ESSAI : fond du monde (Natural Earth 50m), équirectangulaire corrigé de cos 40°, 10 px par degré.
import { writeFileSync } from 'node:fs'
const r = await fetch('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson')
const g = await r.json()
const K = Math.cos(40 * Math.PI / 180), S = 10
const px = (lo, la) => [(lo + 180) * S * K, (90 - la) * S]
const ring = (rg) => { const pts = rg.map(([a, b]) => px(a, b)); const kept = [pts[0]]; for (const p of pts.slice(1)) { const q = kept.at(-1); if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 1.5) kept.push(p) } return kept.length < 3 ? '' : 'M' + kept.map((p) => p.map((v) => v.toFixed(1)).join(',')).join('L') + 'Z' }
const path = (geo) => (geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates).map((p) => ring(p[0])).join('')
const out = { K, S, W: 360 * S * K, H: 180 * S, countries: {} }
for (const f of g.features) out.countries[f.properties.ADM0_A3] = path(f.geometry)
writeFileSync('src/actu/world.json', JSON.stringify(out))
console.log(Object.keys(out.countries).length, (JSON.stringify(out).length / 1024).toFixed(0) + ' ko', out.countries.ESP ? 'ESP ok' : 'ESP ?')
