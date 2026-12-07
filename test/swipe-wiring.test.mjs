// Le glissement de la visionneuse (Lightbox.jsx) tient à des fils dont aucun
// ne casse un build s'il manque :
// - `touch-action: pan-y` sur la scène (sans lui, le navigateur prend le geste
//   horizontal pour lui — retour arrière, défilement — et la scène ne bouge pas) ;
// - le clic avalé après un geste (sans lui, un glissement qui finit sur
//   l'image ouvre le zoom, ou part sur le lien « Voir la publication ») ;
// - le style VIDÉ au repos (un `translateX(0)` resté posé fait de la scène le
//   bloc conteneur du bouton de fermeture fixe sur ordinateur : il se déplace) ;
// - `draggable={false}` sur l'image (sans lui, la souris tire une copie de
//   l'image au lieu de glisser) ;
// - le mouvement réduit respecté.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const lightbox = read('src/components/Lightbox.jsx')
const css = read('src/styles/global.css')

test('la Lightbox prend ses décisions dans src/swipe.js', () => {
  assert.match(lightbox, /import \{[^}]*axisLock[^}]*\} from '\.\.\/swipe\.js'/)
  assert.match(lightbox, /swipeStep\(/)
  assert.match(lightbox, /dragOpacity\(/)
})

test('la scène écoute le geste et avale le clic qui le suit', () => {
  const stage = lightbox.match(/<div\s+className="lb__stage"[\s\S]*?>/)
  assert.ok(stage, 'scène introuvable')
  assert.match(stage[0], /onPointerDown=/)
  assert.match(stage[0], /onClickCapture=/)
})

test('au repos, le style de la scène est vidé, pas remis à zéro', () => {
  assert.match(lightbox, /\.transform = ''/)
  assert.doesNotMatch(lightbox, /translateX\(0(px)?\)/)
})

test("l'image ne se tire pas à la souris", () => {
  assert.match(lightbox, /<img className="lb__img"[^>]*draggable=\{false\}/)
})

test('le mouvement réduit est respecté', () => {
  assert.match(lightbox, /prefers-reduced-motion: reduce/)
})

// Relecture du 7 déc. 2026.
test('un bouton de souris relâché hors de la scène termine le geste', () => {
  const move = lightbox.match(/const onPointerMove = [\s\S]*?\n {2}\}\n/)
  assert.ok(move, 'onPointerMove introuvable')
  assert.match(move[0], /e\.buttons/)
})

test("le clic avalé ne survit pas au geste (sinon il mange l'Entrée suivante)", () => {
  const end = lightbox.match(/const onPointerEnd = [\s\S]*?\n {2}\}\n/)
  assert.ok(end, 'onPointerEnd introuvable')
  assert.match(end[0], /after\(\d+, \(\) => \{?\s*swallow\.current = false/)
})

test("un toucher pendant l'animation est avalé (pas de zoom qui clignote)", () => {
  const down = lightbox.match(/const onPointerDown = [\s\S]*?\n {2}\}\n/)
  assert.ok(down, 'onPointerDown introuvable')
  assert.match(down[0], /busy\.current\) \{?\s*swallow\.current = true/)
})

test("l'image entrante ne montre jamais l'ancienne (un <img> neuf par item)", () => {
  assert.match(lightbox, /<img className="lb__img" key=\{cur\}/)
})

// Défauts mineurs de la relecture, corrigés le 7 déc. 2026.
test("les flèches et ‹ › n'agissent pas pendant l'animation (pas d'image sautée)", () => {
  assert.match(lightbox, /const nav = useCallback\(\s*\(d\) => \{\s*if \(!busy\.current\) go\(d\)/)
  assert.match(lightbox, /e\.key === 'ArrowLeft'\) \{\s*e\.preventDefault\(\)\s*nav\(-1\)/)
  assert.match(lightbox, /e\.key === 'ArrowRight'\) \{\s*e\.preventDefault\(\)\s*nav\(1\)/)
  assert.match(lightbox, /onClick=\{\(\) => nav\(-1\)\}/)
  assert.match(lightbox, /onClick=\{\(\) => nav\(1\)\}/)
})

test('la croix de fermeture ne suit pas le geste (elle reste fixe sur ordinateur)', () => {
  assert.match(lightbox, /:not\(\.lb__close\)/)
})

test("l'image change AVANT l'entrée (flushSync), pas après", () => {
  assert.match(lightbox, /import \{ createPortal, flushSync \} from 'react-dom'/)
  assert.match(lightbox, /flushSync\(\(\) => go\(step\)\)/)
})

test('à la souris, le geste ne sélectionne pas de texte et ne tire pas de lien', () => {
  assert.match(lightbox, /removeAllRanges\(\)/)
  assert.match(lightbox, /<a className="lb__out"[^>]*draggable=\{false\}/)
  assert.match(css, /\.lb__stage--drag \{[^}]*user-select: none/)
})

test('le pincement reste possible sur la visionneuse', () => {
  const rule = css.match(/\n\.lb__stage \{[^}]*\}/)
  assert.match(rule[0], /touch-action: pinch-zoom/)
})

// Glisser vers le haut ferme (7 déc. 2026). Avec `pan-y` sur la scène, le
// navigateur prendrait le geste vertical et enverrait pointercancel : la
// fermeture ne partirait jamais, sans erreur. Le résumé, lui, doit défiler.
test('le vertical est à la visionneuse, sauf dans le résumé qui défile', () => {
  const stage = css.match(/\n\.lb__stage \{[^}]*\}/)[0]
  assert.doesNotMatch(stage.replace(/\/\*[\s\S]*?\*\//g, ''), /pan-y/)
  assert.match(css, /\n\.lb__sum \{\s*touch-action: pan-y pinch-zoom;/)
  assert.match(lightbox, /closest\?\.\('\.lb__sum'\)/)
  assert.match(lightbox, /closeStep\(d\.dy, e\.timeStamp - d\.t\)/)
  // La croix ne bouge pas : c'est le calque entier qui pâlit.
  assert.match(lightbox, /setVeil\('0', OUT_MS\)/)
})
