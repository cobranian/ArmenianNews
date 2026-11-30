// « L'actualité en vidéo » : deux sources publiques sans compte.
//  - NASA Worldview : image satellite du jour d'un lieu, seulement si le fait parle de ce qui se voit du ciel ;
//  - Banque mondiale : la série annuelle de l'Arménie qui met le chiffre du jour en contexte.
// Rien n'est dit de ces données : la narration ne cite que les faits de la fiche. Elles se montrent, avec leur source.
import { getJson } from './culture-sources.mjs'

// ───────────── NASA ─────────────
const FROM_SKY = /neige|enneig|incendie|feux? de forêt|inondation|crue|sécheresse|tempête|orage|brouillard|canicule|lac sevan|niveau du lac|pollution de l'air|fumée/i
const LAYERS = ['VIIRS_NOAA20_CorrectedReflectance_TrueColor', 'MODIS_Terra_CorrectedReflectance_TrueColor']
const HALF_LAT = 0.9
const dayBefore = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) - n * 864e5).toISOString().slice(0, 10)

export function snapshotUrl({ lat, lon }, day, layer) {
  const halfLon = (HALF_LAT * 1.35) / Math.cos((lat * Math.PI) / 180)
  const box = [lat - HALF_LAT, lon - halfLon, lat + HALF_LAT, lon + halfLon].map((x) => x.toFixed(3)).join(',')
  return `https://wvs.earthdata.nasa.gov/api/v1/snapshot?${new URLSearchParams({ REQUEST: 'GetSnapshot', TIME: day, BBOX: box, CRS: 'EPSG:4326', LAYERS: layer, FORMAT: 'image/jpeg', WIDTH: '1215', HEIGHT: '900' })}`
}
/** Candidates satellite : la veille puis l'avant-veille, un lieu ponctuel nommé par un fait qui parle du ciel ou du sol. */
export function satelliteCandidates({ facts = [], places = [], date }) {
  const said = facts.map((f) => f.text).filter((t) => FROM_SKY.test(t)).join(' ')
  if (!said) return []
  return places
    .filter((p) => !p.isCountry && Number.isFinite(p.lat) && Number.isFinite(p.lon) && said.includes(p.name))
    .slice(0, 2)
    .flatMap((p) => [1, 2].flatMap((n) => LAYERS.map((layer) => {
      const day = dayBefore(date, n)
      return { title: `NASA:${p.name}:${day}:${layer}`, shown: `Image satellite de ${p.name}, ${day}`, name: p.name, people: [], thumbUrl: snapshotUrl(p, day, layer), commonsUrl: 'https://worldview.earthdata.nasa.gov/', width: 1215, height: 900, year: Number(day.slice(0, 4)), desc: 'vue satellite en couleurs naturelles', author: `NASA Worldview, ${day}`, license: 'Public domain', source: 'NASA' }
    })))
}

// ───────────── Banque mondiale ─────────────
export const INDICATORS = [
  { id: 'NY.GDP.MKTP.KD.ZG', re: /\bPIB\b|produit intérieur brut|croissance économique|activité économique/i, label: 'Croissance du PIB, en %' },
  { id: 'FP.CPI.TOTL.ZG', re: /inflation|prix à la consommation/i, label: 'Inflation, en %' },
  { id: 'SL.UEM.TOTL.ZS', re: /chômage/i, label: 'Chômage, en % des actifs' },
  { id: 'SP.POP.TOTL', re: /population (de|arménienne)|habitants de l'Arménie|démograph/i, label: 'Population', scale: 1e6, unit: ' M' },
]
// Un autre pays dans le fait : la série de l'Arménie n'aurait rien à y faire.
const FOREIGN = /France|français|Espagn|Allemag|États-Unis|américain|Russie|russe|Géorgie|Turquie|Iran|Europe|Chine|Azerbaïdjan|Royaume-Uni|britannique|Italie/i
export function indicatorFor(text) {
  return FOREIGN.test(text) || !/Arménie|arménien|dram/i.test(text) ? null : (INDICATORS.find((i) => i.re.test(text)) ?? null)
}
/** Série du plus ancien au plus récent, ≥ 6 points et pas plus vieille que 2 ans ; sinon null. */
export function readSeries(json, ind, year) {
  const pts = (json?.[1] ?? [])
    .filter((x) => Number.isFinite(x?.value) && /^\d{4}$/.test(x.date))
    .map((x) => ({ year: Number(x.date), value: Math.round((x.value / (ind.scale ?? 1)) * 10) / 10 }))
    .sort((a, b) => a.year - b.year)
    .slice(-10)
  if (pts.length < 6 || pts.at(-1).year < year - 2) return null
  return { kind: 'line', label: `${ind.label} — Arménie`, unit: ind.unit ?? '', points: pts, source: 'Banque mondiale (CC BY 4.0)' }
}
/** → { [scène]: graphique } : une série au plus par vidéo, sur une scène sans photo ni graphique. */
export async function contextChart({ scenes, facts, charts, hero, date, topicText = '', fetchImpl = fetch }) {
  for (const [i, sc] of scenes.entries()) {
    if (sc.template !== 'keyNumber' || charts[i] || hero[i]) continue
    const said = (sc.factIds ?? []).map((id) => facts.find((f) => f.id === id)?.text ?? '').join(' ')
    const ind = indicatorFor(`${said} ${/Arménie|arménien/i.test(topicText) ? 'Arménie' : ''}`)
    if (!ind) continue
    const s = readSeries(await getJson(`https://api.worldbank.org/v2/country/ARM/indicator/${ind.id}?format=json&per_page=20`, fetchImpl), ind, Number(date.slice(0, 4)))
    if (s) return { [i]: s }
  }
  return {}
}
