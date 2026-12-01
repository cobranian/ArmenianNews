// L'image d'une page résumé (scripts/lib/article-pages.mjs) vient de la source :
// si elle échoue, on retire la figure entière plutôt que de laisser un cadre
// vide et « Image : … ». Dans l'entrée, comme showMore.js : un écouteur posé une
// fois sur document (`error` ne remonte pas : capture).
import { imageFailed } from './cardImage.js'

const SEL = '.article__figure img'

export function startFigureError(doc = document) {
  doc.addEventListener('error', (e) => e.target?.matches?.(SEL) && e.target.closest('figure')?.remove(), true)
  // Échouée avant que ce module ne se charge.
  for (const img of doc.querySelectorAll(SEL)) if (imageFailed(img)) img.closest('figure')?.remove()
}
