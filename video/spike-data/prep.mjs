// Prépare la carte (tracés SVG projetés) et l'enveloppe de la voix (pour la bouche du présentateur).
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const nb = JSON.parse(fs.readFileSync('neighbours10.json', 'utf8'))
const sevan = JSON.parse(fs.readFileSync('sevan.json', 'utf8'))
const LON0 = 43.25, LON1 = 46.85, LAT0 = 38.7, LAT1 = 41.45
const K = Math.cos((40 * Math.PI) / 180)
const W = 1000, H = Math.round((W * (LAT1 - LAT0)) / ((LON1 - LON0) * K))
const px = (lon, lat) => [((lon - LON0) / (LON1 - LON0)) * W, ((LAT1 - lat) / (LAT1 - LAT0)) * H]
const ring = (r) => 'M' + r.map(([lo, la]) => px(lo, la).map((v) => v.toFixed(1)).join(',')).join('L') + 'Z'
const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
// Garde les anneaux qui touchent la fenêtre (élargie) — les grands voisins restent légers.
const near = (r) => r.some(([lo, la]) => lo > LON0 - 2 && lo < LON1 + 2 && la > LAT0 - 2 && la < LAT1 + 2)
const path = (g) => polys(g).flatMap((p) => p.filter(near).map(ring)).join('')
const towns = {
  noyemberyan: [44.994, 41.172], amasia: [43.787, 40.954], ashotsk: [43.858, 41.038], spitak: [44.267, 40.837],
  aparan: [44.354, 40.596], sevan: [44.954, 40.555], arevut: [43.783, 40.367], metsadzor: [44.050, 40.383],
  ashtarak: [44.400, 40.300], baghramyan: [43.849, 40.191], metsamor: [44.116, 40.143], kapan: [46.415, 39.201],
  yerevan: [44.514, 40.181],
}
const out = { W, H, arm: path(nb.ARM), neighbours: ['AZE', 'GEO', 'TUR', 'IRN'].map((k) => path(nb[k])), sevan: path(sevan), towns: Object.fromEntries(Object.entries(towns).map(([k, [lo, la]]) => [k, px(lo, la).map((v) => +v.toFixed(1))])) }
fs.writeFileSync('../src/actu/map.json', JSON.stringify(out))
console.log('carte', W, 'x', H, (JSON.stringify(out).length / 1024).toFixed(0), 'ko')
// Enveloppe RMS de la voix, 30 valeurs par seconde, normalisée 0..1.
const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', '../public/actu/voice/voice.wav', '-ac', '1', '-ar', '48000', '-f', 's16le', '-'], { maxBuffer: 1 << 28 })
const s = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length / 2), step = 48000 / 30, env = []
for (let i = 0; i < s.length; i += step) { let a = 0; const e = Math.min(s.length, i + step); for (let j = i; j < e; j++) a += s[j] * s[j]; env.push(Math.sqrt(a / (e - i))) }
const sorted = [...env].sort((a, b) => a - b), p95 = sorted[Math.floor(sorted.length * 0.95)]
fs.writeFileSync('../src/actu/envelope.json', JSON.stringify(env.map((v) => +Math.min(1, v / p95).toFixed(3))))
console.log('enveloppe', env.length, 'images')
