// Décisions du glissement de la visionneuse (Lightbox.jsx), sans React :
// module plat pour que Node le teste (test/swipe.test.mjs) et pour qu'aucun
// export non-composant n'aille dans un .jsx (lint react-refresh — CLAUDE.md).
// Spec : docs/superpowers/specs/2026-12-06-glissement-visionneuse-design.md

export const SWIPE_LOCK_PX = 10 // en deçà, ce n'est pas encore un geste
export const SWIPE_PX = 50 // au-delà, le geste change d'image…
export const SWIPE_VELOCITY = 0.4 // … ou s'il est plus rapide (px/ms)

// L'axe du geste, décidé une fois pour toutes : null tant que le doigt n'a
// pas assez bougé, puis 'x' seulement s'il est NETTEMENT horizontal — à
// égalité on laisse la fiche défiler.
export function axisLock(dx, dy) {
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  if (ax <= SWIPE_LOCK_PX && ay <= SWIPE_LOCK_PX) return null
  return ax > ay ? 'x' : 'y'
}

// 1 = image suivante (doigt vers la gauche), -1 = précédente, 0 = rien.
export function swipeStep(dx, ms) {
  const ax = Math.abs(dx)
  const fast = ms > 0 && ax / ms > SWIPE_VELOCITY
  if (ax <= SWIPE_PX && !fast) return 0
  return dx < 0 ? 1 : -1
}

// Glisser vers le HAUT ferme la visionneuse (demande du 7 déc. 2026).
// Plus exigeant que le changement d'image : fermer perd la place du lecteur.
export const CLOSE_PX = 80 // au-delà, le geste ferme…
export const CLOSE_FLICK_PX = 30 // … ou, s'il est rapide, dès ce déplacement

// true = fermer. Seul un doigt qui MONTE ferme ; vers le bas, rien.
export function closeStep(dy, ms) {
  if (dy >= 0) return false
  const ay = -dy
  const fast = ms > 0 && ay / ms > SWIPE_VELOCITY
  return ay > CLOSE_PX || (fast && ay > CLOSE_FLICK_PX)
}

export function dragOpacity(dx, width) {
  return 1 - 0.5 * Math.min(Math.abs(dx) / width, 1)
}
