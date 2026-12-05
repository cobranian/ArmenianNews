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

test('les pages Culture ne posent le mode image entière qu’avec son fond, pour un portrait', () => {
  // Sans fond, contain laisserait des bandes vides ; une image paysage garde
  // la coupe. Un portrait, lui, perdait sa tête dans le 16:9 (5 déc. 2026).
  const code = lire('../scripts/lib/culture-pages.mjs')
  const fn = code.slice(code.indexOf('function uneMedia'), code.indexOf('function uneCard'))
  assert.match(fn, /if \(h > w\)/)
  const fit = fn.match(/`<div class="une__media une__media--fit">[^`]*`/)
  assert.ok(fit, 'mode --fit absent pour les portraits')
  assert.match(fit[0], /<img class="une__backdrop"[^>]*aria-hidden="true"/)
  assert.match(fit[0], /<img class="une__photo"/)
  // Ailleurs dans le module, jamais de --fit.
  assert.equal(code.split('une__media--fit').length - 1, 1)
})

test('le fond flouté déborde du cadre d’au moins trois fois son flou, sans zoom', () => {
  // Un scale(1.15) ne débordait que de ~26 px sur un cadre de téléphone : le
  // bord transparent du flou (24 px d'écart type) laissait une frange claire
  // en thème jour (revue du 3 déc. 2026). Un débord fixe tient à toute taille.
  const fonds = regles.filter((r) => /backdrop/.test(r.sel) && /blur\(/.test(r.corps))
  assert.ok(fonds.length >= 2, 'fonds de la une et de l’article attendus')
  for (const r of fonds) {
    const flou = Number(r.corps.match(/blur\((\d+)px\)/)[1])
    const debord = r.corps.match(/inset:\s*-(\d+)px/)
    assert.ok(debord, `inset négatif absent : ${r.sel}`)
    assert.ok(Number(debord[1]) >= 3 * flou, `débord ${debord[1]} px < 3 × ${flou} : ${r.sel}`)
    assert.match(r.corps, /width:\s*calc\(100% \+ (\d+)px\)/, r.sel)
    assert.match(r.corps, /height:\s*calc\(100% \+ (\d+)px\)/, r.sel)
    assert.doesNotMatch(r.corps, /scale\(/, r.sel)
    // La règle globale img { max-width: 100% } ramenait la largeur à 100 % :
    // le fond, décalé de 72 px, laissait une bande claire à droite.
    assert.match(r.corps, /max-width:\s*none/, r.sel)
  }
})

test('le cadre de la photo d’article centre sans étirer', () => {
  // align-items: stretch étirait une <img> en hauteur dans un flex sous
  // d'anciens WebKit.
  const cadre = regles.find((r) => /(^|\s)\.article__frame$/.test(r.sel))
  assert.match(cadre.corps, /align-items:\s*center/)
})
