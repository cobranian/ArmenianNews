// « L'actualité en vidéo » : vues de rue Mapillary (CC BY-SA 4.0, visages et plaques floutés par Mapillary).
// Pour les villes que Commons illustre mal. Candidates seulement : le choix éditorial et le contrôle visuel décident.
// Le jeton ne part que dans l'en-tête, vers graph.mapillary.com ; aucun message ne le contient.
const GRAPH = 'https://graph.mapillary.com/images'
const HALF = 0.008 // demi-côté de la zone, en degrés (~900 m)
const MAX_AGE = 6
const PER_PLACE = 6
const PER_SEQUENCE = 2
const MAX_PLACES = 4
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const named = (text, name) => new RegExp(`(?<!\\p{L})${esc(name)}(?!\\p{L})`, 'iu').test(text)
const onCdn = (u) => {
  try {
    const { protocol, hostname } = new URL(u)
    return protocol === 'https:' && (hostname.endsWith('.fbcdn.net') || hostname.endsWith('.mapillary.com'))
  } catch {
    return false
  }
}

export function readMapillary(json, place, year) {
  const perSeq = new Map()
  return (json?.data ?? [])
    .filter((x) => x && !x.is_pano && x.creator?.username && onCdn(x.thumb_2048_url) && x.width >= 1000 && x.width / x.height > 1.15 && x.width / x.height < 2.2 && new Date(x.captured_at).getUTCFullYear() >= year - MAX_AGE)
    .sort((a, b) => b.captured_at - a.captured_at)
    .filter((x) => {
      const n = (perSeq.get(x.sequence) ?? 0) + 1
      perSeq.set(x.sequence, n)
      return n <= PER_SEQUENCE
    })
    .slice(0, PER_PLACE)
    .map((x) => ({
      title: `Mapillary:${x.id}`, shown: `Vue de rue, ${place.name}`, name: place.name, people: [], thumbUrl: x.thumb_2048_url, commonsUrl: `https://www.mapillary.com/app/?pKey=${x.id}`,
      width: x.width, height: x.height, year: new Date(x.captured_at).getUTCFullYear(), desc: 'vue de rue prise depuis la chaussée', author: String(x.creator.username).slice(0, 60), license: 'CC BY-SA 4.0', source: 'Mapillary',
    }))
}

/** Vues de rue des lieux ponctuels qu'un fait nomme. Sans jeton ou en panne : liste vide. */
export async function mapillaryCandidates({ facts = [], places = [], date, token, fetchImpl = fetch }) {
  if (!token) return []
  const said = facts.map((f) => f.text).join(' ')
  const out = []
  for (const p of places.filter((x) => !x.isCountry && Number.isFinite(x.lat) && Number.isFinite(x.lon) && named(said, x.name)).slice(0, MAX_PLACES)) {
    const u = new URL(GRAPH)
    u.search = new URLSearchParams({ bbox: [p.lon - HALF, p.lat - HALF, p.lon + HALF, p.lat + HALF].map((x) => x.toFixed(5)).join(','), limit: '300', fields: 'id,captured_at,is_pano,thumb_2048_url,creator,sequence,width,height' })
    try {
      const r = await fetchImpl(u, { headers: { Authorization: `OAuth ${token}`, 'User-Agent': 'ArmenieInfoBot/1.0' }, signal: AbortSignal.timeout(40000) })
      if (r.ok) out.push(...readMapillary(await r.json(), p, Number(date.slice(0, 4))))
    } catch {
      // Mapillary en panne : les autres sources suffisent
    }
  }
  return out
}
