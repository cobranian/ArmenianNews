// L'URL d'image d'un média WordPress (`wp:featuredmedia` ou /wp/v2/media) pour
// une carte : medium_large (768 px), sinon large, sinon l'ORIGINAL — jamais
// `medium` (300 px) quand mieux existe. WordPress ne crée medium_large que pour
// un original de plus de 768 px ; sans elle l'original est petit, et la
// miniature qu'on prenait à sa place rendait la carte floue.
// Garde : un original de plus de MAX_WIDTH px (source qui aurait désactivé ses
// tailles intermédiaires) n'est pas servi tel quel — on prend la plus grande
// taille générée sous la limite (test/wp-image.test.mjs).
// Rend l'URL brute : l'appelant garde son safeUrl(clean(…)).
const MAX_WIDTH = 1600

export function wpImageUrl(media) {
  if (!media) return null
  const sizes = media.media_details?.sizes || {}
  const mid = (sizes.medium_large || sizes.large)?.source_url
  if (mid) return mid
  const width = media.media_details?.width
  if (!(width > MAX_WIDTH)) return media.source_url || null
  const best = Object.values(sizes)
    .filter((s) => s?.source_url && s.width <= MAX_WIDTH)
    .sort((a, b) => b.width - a.width)[0]
  return best?.source_url || media.source_url || null
}
