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

/** Durée mesurée d'une vidéo d'actualité en « m:ss », ou null (les Shorts n'ont pas de durée fiable). */
export function formatDuration(s) {
  if (!Number.isFinite(s) || s <= 0) return null
  const r = Math.round(s)
  return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`
}

/**
 * Verrou « une fois par passage » : le lecteur peut annoncer deux fois le
 * début ou la fin d'une même vidéo (onStateChange et infoDelivery de YouTube),
 * mais revenir sur une vidéo déjà finie ouvre un NOUVEAU passage, qui doit
 * encore mesurer et enchaîner (revue finale du plan 3, #1).
 */
export function visitGate() {
  let fired = new Set()
  return {
    enter() {
      fired = new Set()
    },
    once(kind) {
      if (fired.has(kind)) return false
      fired.add(kind)
      return true
    },
  }
}

/**
 * iPhone ou iPad (un iPad récent se dit « Macintosh », mais il est tactile).
 * Safari iOS refuse de lancer AVEC son une vidéo YouTube intégrée sans un
 * toucher dans le lecteur : le Short y démarre muet (décision du 3 déc.).
 */
export function appleTouch(nav) {
  const ua = String(nav?.userAgent ?? '')
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav?.maxTouchPoints ?? 0) > 1)
}
