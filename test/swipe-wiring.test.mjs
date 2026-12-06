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

test('la scène laisse le défilement vertical au navigateur, et lui seul', () => {
  const rule = css.match(/\n\.lb__stage \{[^}]*\}/)
  assert.ok(rule, '.lb__stage introuvable')
  assert.match(rule[0], /touch-action: pan-y/)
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
