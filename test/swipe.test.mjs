// Les décisions du glissement de la visionneuse (src/swipe.js) : quand un
// geste devient horizontal, quand il change d'image, et de combien l'image
// pâlit sous le doigt. Lightbox.jsx ne fait qu'appeler ces fonctions : si
// elles sont justes, un défilement vertical ne change jamais d'image et un
// petit frôlement ne fait rien.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SWIPE_LOCK_PX, SWIPE_PX, SWIPE_VELOCITY, axisLock, swipeStep, dragOpacity } from '../src/swipe.js'

test('les seuils de la spec', () => {
  assert.equal(SWIPE_LOCK_PX, 10)
  assert.equal(SWIPE_PX, 50)
  assert.equal(SWIPE_VELOCITY, 0.4)
})

test("axisLock : rien tant que le doigt n'a pas bougé de plus de 10 px", () => {
  assert.equal(axisLock(5, 3), null)
  assert.equal(axisLock(10, -10), null)
  assert.equal(axisLock(12, 3), 'x')
  assert.equal(axisLock(8, 20), 'y')
  // Égalité : vertical — dans le doute, on laisse la fiche défiler.
  assert.equal(axisLock(-15, -15), 'y')
})

test('swipeStep : doigt vers la gauche = suivante, vers la droite = précédente', () => {
  assert.equal(swipeStep(-60, 1000), 1)
  assert.equal(swipeStep(60, 1000), -1)
  assert.equal(swipeStep(-30, 1000), 0)
  // Coup rapide : 30 px en 50 ms = 0,6 px/ms.
  assert.equal(swipeStep(-30, 50), 1)
  assert.equal(swipeStep(30, 50), -1)
  // Durée nulle : la vitesse est ignorée.
  assert.equal(swipeStep(-30, 0), 0)
})

test("dragOpacity : l'image pâlit avec le déplacement, jamais sous 0,5", () => {
  assert.equal(dragOpacity(0, 400), 1)
  assert.equal(dragOpacity(200, 400), 0.75)
  assert.equal(dragOpacity(-800, 400), 0.5)
})
