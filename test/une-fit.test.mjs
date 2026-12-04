import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// La carte de tête de la une montre son image ENTIÈRE (contain) sur un fond
// flouté d'elle-même : une affiche d'ArménieInfo.tv perdait la moitié de son
// titre, un portrait son menton (3 déc. 2026). Le `contain` est lié à la classe
// `une__media--fit`, posée avec le fond — JAMAIS à `.une__card--lead` : les
// pages Culture (scripts/lib/culture-pages.mjs) réutilisent `.une__media` en
// tête SANS fond, et y passer en contain laisserait des bandes vides.

const lire = (p) => readFileSync(new URL(p, import.meta.url), 'utf-8')
const src = lire('../src/components/UneGrid.jsx')
const card = src.slice(src.indexOf('export function UneCard'), src.indexOf('export function UneGrid'))
const css = lire('../src/styles/global.css')

/** Chaque règle CSS (sélecteur, corps), à plat — les @media ne gênent pas ici. */
const regles = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), corps: m[2] }))

test('la carte de tête pose une__media--fit, seulement avec une image', () => {
  assert.match(card, /lead && src \? ' une__media--fit'/)
})

test('le fond flouté est une image décorative, rendue seulement pour la tête', () => {
  const imgs = card.match(/<img\b[\s\S]*?\/>/g) || []
  assert.equal(imgs.length, 2)
  const fond = imgs.find((i) => i.includes('une__backdrop'))
  assert.ok(fond, 'img.une__backdrop absente')
  assert.match(fond, /aria-hidden="true"/)
  assert.match(fond, /alt=""/)
  assert.match(fond, /referrerPolicy="no-referrer"/)
  assert.match(card, /\{lead && src && \(\s*<img\s+className="une__backdrop"/)
  assert.match(card, /className="une__photo"/)
})

test('contain vit sous une__media--fit, jamais sous la seule carte de tête', () => {
  const contain = regles.filter((r) => /object-fit:\s*contain/.test(r.corps) && r.sel.includes('une__'))
  assert.ok(contain.length > 0, 'aucune règle contain pour la une')
  for (const r of contain) assert.match(r.sel, /une__media--fit/, `contain hors de --fit : ${r.sel}`)
})

test('les pages Culture ne posent pas le mode image entière', () => {
  assert.ok(!lire('../scripts/lib/culture-pages.mjs').includes('une__media--fit'))
})
