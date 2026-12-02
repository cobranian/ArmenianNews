// Une entrée du lecteur plein écran (VideoPlayer.jsx) : un Short YouTube de
// « La culture en vidéo » ({ youtube, title, … }) ou un MP4 de « L'actualité en
// vidéo » hébergé sur R2 ({ id, src, poster, title, lang, … }, plan 3). Les deux
// se suivent dans une même liste : les nouvelles du jour, puis la Culture.
//
// Module plat, sans DOM : test/video-item.test.mjs l'importe depuis Node.

/** 'youtube', 'mp4' (en https), ou null pour une entrée que le lecteur ne sait pas lire. */
export function itemKind(v) {
  if (typeof v?.youtube === 'string' && v.youtube) return 'youtube'
  if (typeof v?.src === 'string' && /^https:\/\/.+\.mp4$/.test(v.src)) return 'mp4'
  return null
}

/** Clé stable d'une entrée (React key, repères). */
export const itemKey = (v) => v?.youtube ?? v?.id

/**
 * Mesure GA4 (spec 2026-11-29, § Sur le site) : video_start, video_complete,
 * video_chain. gtag n'existe que si GA est chargé, sous le consentement déjà
 * en place ; un bloqueur peut le rendre défaillant : jamais d'exception.
 */
export function track(name, v) {
  try {
    globalThis.window?.gtag?.('event', name, { video_kind: itemKind(v), video_id: itemKey(v), lang: v?.lang })
  } catch {
    /* mesure perdue, lecture intacte */
  }
}
