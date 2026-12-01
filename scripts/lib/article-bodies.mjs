// Le texte des articles que les flux WordPress donnent DÉJÀ (`content.rendered`,
// avec _embed=1), gardé en mémoire le temps d'un scrape — jamais écrit sur disque.
// Les pages d'armradio et du California Courier répondent 403 à la CI (Cloudflare) :
// relire la page coûtait 130 articles sans résumé (1er déc. 2026).
const bodies = new Map()

export function rememberBody(url, post) {
  const html = post?.content?.rendered
  if (url && typeof html === 'string' && html.trim()) bodies.set(url, html)
}
export const hasBody = (url) => bodies.has(url)
export const bodyOf = (url) => (bodies.has(url) ? `<article>${bodies.get(url)}</article>` : null)
