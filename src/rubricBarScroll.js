// Les barres de rubriques (.rubricbar — vue Actualités en React, pages résumé
// et pages Culture statiques) défilent à l'horizontale sur téléphone
// (global.css, `.rubricbar__list` sous 760px). Sans aide, une page ouverte sur
// « Opinion » ou « Vidéos » montrait le début de la barre, l'entrée courante
// hors champ. Ce module ramène l'entrée courante au centre du conteneur.
//
// Trois règles :
//   - on règle le `scrollLeft` du CONTENEUR, jamais `scrollIntoView` : celui-ci
//     ferait aussi défiler la page à la verticale (pieges-rendu.md) ;
//   - sans animation, que le lecteur ait demandé `prefers-reduced-motion` ou
//     non : c'est une mise en place au chargement, pas un geste ;
//   - rien quand la barre ne défile pas (ordinateur : elle passe à la ligne).
//
// Dans le BUNDLE D'ENTRÉE, comme src/showMore.js : l'entrée tourne sur toute
// page de la coque, une seule fois. Elle centre au démarrage (le HTML prérendu
// ou statique est déjà là), quand les polices arrivent (elles changent les
// largeurs), une fois l'App montée (page non prérendue), après chaque
// navigation sans rechargement (événement `softnav`, émis APRÈS le montage
// synchrone de l'App, src/softnav.js), et quand la fenêtre change de taille
// ou d'orientation — une seule fois, à la fin du geste (RESIZE_MS). Aucune donnée lue : l'entrée reste
// découplée des instantanés.

// Le `scrollLeft` qui centre l'entrée courante, borné à ce que le conteneur
// permet. `list` : sa position et sa largeur à l'écran ; `cur` : celles de
// l'entrée. Pur, pour être testé sans navigateur.
export function centeredScrollLeft({ scrollLeft, scrollWidth, clientWidth, left, width }, cur) {
  const max = scrollWidth - clientWidth
  if (max <= 0) return null
  const target = scrollLeft + (cur.left - left) - (width - cur.width) / 2
  return Math.max(0, Math.min(max, Math.round(target)))
}

export function centerCurrentRubric(doc = document) {
  for (const list of doc.querySelectorAll('.rubricbar__list')) {
    const cur = list.querySelector('[aria-current="page"], .is-current')
    if (!cur) continue
    const lr = list.getBoundingClientRect()
    const cr = cur.getBoundingClientRect()
    const x = centeredScrollLeft(
      { scrollLeft: list.scrollLeft, scrollWidth: list.scrollWidth, clientWidth: list.clientWidth, left: lr.left, width: lr.width },
      { left: cr.left, width: cr.width },
    )
    if (x == null || x === list.scrollLeft) continue
    // `behavior: 'instant'` l'emporte sur un `scroll-behavior: smooth` qui
    // viendrait un jour se poser sur la barre.
    if (typeof list.scrollTo === 'function') list.scrollTo({ left: x, behavior: 'instant' })
    else list.scrollLeft = x
  }
}

export const RESIZE_MS = 150

let started = false
export function startRubricBarScroll({ app = null, win = window, doc = document } = {}) {
  if (started) return
  started = true
  const run = () => centerCurrentRubric(doc)
  run()
  doc.fonts?.ready?.then(run, () => {})
  app?.then(run, () => {})
  win.addEventListener('softnav', run)
  // Une rotation ou un redimensionnement change la largeur de la barre, donc
  // la position qui centre : on recentre une fois, quand le geste s'arrête.
  let timer = null
  const later = () => {
    clearTimeout(timer)
    timer = setTimeout(run, RESIZE_MS)
  }
  win.addEventListener('resize', later)
  win.addEventListener('orientationchange', later)
}
