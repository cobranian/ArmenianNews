// L'URL d'image d'un média WordPress (`wp:featuredmedia` ou /wp/v2/media) pour
// une carte : medium_large (768 px), sinon large, sinon l'ORIGINAL — jamais
// `medium` (300 px). WordPress ne crée medium_large que pour un original de
// plus de 768 px ; sans elle l'original est petit, et la miniature qu'on
// prenait à sa place rendait la carte floue (test/wp-image.test.mjs).
// Rend l'URL brute : l'appelant garde son safeUrl(clean(…)).
export function wpImageUrl(media) {
  if (!media) return null
  const sizes = media.media_details?.sizes || {}
  return (sizes.medium_large || sizes.large)?.source_url || media.source_url || null
}
