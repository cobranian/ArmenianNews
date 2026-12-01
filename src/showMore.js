// « Afficher plus » des pages statiques (index et rubriques Culture,
// scripts/lib/culture-pages.mjs) : le pendant, sans React, de NewsMore.jsx.
// Toutes les cartes sont dans le HTML ; celles au-delà des six premières
// portent data-more-hidden, que global.css ne masque que sous html.js — sans
// JavaScript, tout se lit, et le bouton (inutile) est masqué.
//
// Dans le BUNDLE D'ENTRÉE plutôt qu'en script délégué de la coque
// (/share.js, /culture-keys.js) : l'entrée est déjà chargée sur toute page de
// la coque et ne se réexécute jamais à une navigation sans rechargement, ce
// qu'il faut à un écouteur posé une fois sur document — pas de fichier de plus
// dans public/, ni de balise à tenir en double dans index.html et dans
// pageShell. Ce module ne lit aucune donnée : l'entrée reste découplée des
// instantanés (scripts/lib/entry-graph.mjs).
//
// Un clic révèle les neuf suivantes ; le focus clavier passe au lien de la
// première révélée, sans défilement (preventScroll) ; plus rien de masqué →
// le bouton disparaît.
export const MORE_STEP = 9

// Le geste sur une section [data-more]. Rend le nombre de cartes encore
// masquées. Séparé de l'écouteur pour être testé sans navigateur.
export function revealMore(section, step = MORE_STEP) {
  const hidden = [...section.querySelectorAll('[data-more-hidden]')]
  const batch = hidden.slice(0, step)
  for (const el of batch) el.removeAttribute('data-more-hidden')
  batch[0]?.querySelector('a')?.focus({ preventScroll: true })
  const left = hidden.length - batch.length
  if (!left) section.querySelector('[data-more-actions]')?.remove()
  return left
}

let started = false
export function startShowMore(doc = document) {
  if (started) return
  started = true
  doc.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('[data-more-btn]')
    const section = btn?.closest('[data-more]')
    if (!section) return
    e.preventDefault()
    revealMore(section)
  })
}
