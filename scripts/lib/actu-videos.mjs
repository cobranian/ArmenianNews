// « L'actualité en vidéo » sur le site : le manifeste src/data/actu-videos.json (spec 2026-11-29, § Hébergement et
// manifeste ; plan 3). Une entrée par vidéo publiée sur R2 :
//   { id, lang, date, rubrique, title, duration, src, poster, sources: [{ source, url }] }
// id = « <AAAA-MM-JJ>/<clé>-<lang> » (la clé R2 est « actu/<id>.mp4 » et « actu/<id>.jpg »).
// Purge à 7 jours (manifeste ET R2, par scripts/actu-publish.mjs) ; le site ne montre que les 48 dernières heures,
// mesurées depuis meta.json.generatedAt (jamais l'heure du build). Fonctions pures, aucune E/S.
// Adresse publique du bucket R2 « actu-video » (r2.dev) : la CSP de firebase.json (media-src, deux blocs) la déclare,
// et actu-publish refuse toute autre adresse.
export const ACTU_VIDEO_HOST = 'https://pub-ba8640b1997b4284bc49adf922c5b398.r2.dev'
export const PURGE_DAYS = 7
export const SITE_HOURS = 48

export const videoKey = (date, key, lang) => `${date}/${key}-${lang}`

const list = m => (Array.isArray(m?.videos) ? m.videos : [])
const byDateDesc = (a, b) => Date.parse(b.date) - Date.parse(a.date)

/** Ajoute ou remplace (même id) ; plus récente en tête. */
export function addVideos(manifest, entries) {
  const ids = new Set(entries.map(e => e.id))
  return { ...manifest, videos: [...entries, ...list(manifest).filter(v => !ids.has(v.id))].sort(byDateDesc) }
}

/** Retire les vidéos de plus de `days` jours ; `removed` sert à les effacer de R2. */
export function purgeVideos(manifest, nowIso, days = PURGE_DAYS) {
  const limit = Date.parse(nowIso) - days * 24 * 3600e3
  const old = v => !(Date.parse(v?.date) >= limit)
  return { manifest: { ...manifest, videos: list(manifest).filter(v => !old(v)) }, removed: list(manifest).filter(old) }
}

const https = s => typeof s === 'string' && s.startsWith('https://')
const sound = v =>
  v && typeof v === 'object' && typeof v.id === 'string' && typeof v.lang === 'string' && typeof v.title === 'string' && v.title.trim() &&
  Number.isFinite(Date.parse(v.date)) && Number.isFinite(v.duration) && https(v.src) && https(v.poster) && Array.isArray(v.sources)

/** Les vidéos d'une langue publiées depuis moins de `hours` heures, saines, plus récente en tête. */
export function recentVideos(manifest, lang, nowIso, hours = SITE_HOURS) {
  const now = Date.parse(nowIso)
  return list(manifest)
    .filter(v => sound(v) && v.lang === lang && now - Date.parse(v.date) < hours * 3600e3)
    .sort(byDateDesc)
}

export function removeVideo(manifest, id) {
  const removed = list(manifest).find(v => v?.id === id) ?? null
  return { manifest: removed ? { ...manifest, videos: list(manifest).filter(v => v !== removed) } : manifest, removed }
}

/** Contenu du module virtuel `virtual:actu-videos` : { [lang]: Entry[] } pour les langues de la vitrine qui en ont. */
export function actuVideosModule(manifest, langs, nowIso) {
  return Object.fromEntries(langs.map(l => [l, recentVideos(manifest, l, nowIso)]).filter(([, v]) => v.length))
}
