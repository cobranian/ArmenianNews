// Les données d'un îlot vidéo (src/videoIsland.js) : le JSON que la page
// Vidéos de Culture sérialise dans <script type="application/json"
// data-video-data> (scripts/lib/culture-pages.mjs, jsonForScript). Lu, puis
// réduit à ce que VideoPlayer.jsx consomme ; une entrée mal formée est
// ÉCARTÉE et le reste garde son ordre — mais les cartes portent leur index
// dans la liste écrite, donc un seul écart décalerait toutes les suivantes :
// une liste où une entrée manque est refusée en bloc (aucune vidéo, le clic
// retombe sur le lien de la carte, vers l'article).
//
// Module plat, sans DOM : test/video-island.test.mjs l'importe depuis Node.
const ID = /^[\w-]{11}$/

export function parseVideoData(text) {
  let raw
  try {
    raw = JSON.parse(text ?? '')
  } catch {
    return []
  }
  if (!Array.isArray(raw)) return []
  const out = raw.map((v) =>
    v && ID.test(v.youtube ?? '') && typeof v.title === 'string' && typeof v.slug === 'string'
      ? { slug: v.slug, youtube: v.youtube, title: v.title }
      : null,
  )
  return out.includes(null) ? [] : out
}

// L'index de vidéo d'une carte cliquée (son data-video-index), ou null s'il ne
// désigne aucune vidéo de la liste.
export function videoIndexOf(value, videos) {
  if (!/^\d+$/.test(value ?? '')) return null
  const i = Number(value)
  return i < videos.length ? i : null
}
