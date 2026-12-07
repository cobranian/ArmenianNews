// Les décisions du glissement de la visionneuse (src/swipe.js) : quand un
// geste devient horizontal, quand il change d'image, et de combien l'image
// pâlit sous le doigt. Lightbox.jsx ne fait qu'appeler ces fonctions : si
// elles sont justes, un défilement vertical ne change jamais d'image et un
// petit frôlement ne fait rien.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SWIPE_LOCK_PX,
  SWIPE_PX,
  SWIPE_VELOCITY,
  CLOSE_PX,
  CLOSE_FLICK_PX,
  axisLock,
  swipeStep,
  closeStep,
  dragOpacity,
} from '../src/swipe.js'

test('closeStep : seul un doigt qui monte ferme, au-delà de 80 px ou d’un coup rapide', () => {
  assert.equal(CLOSE_PX, 80)
  assert.equal(CLOSE_FLICK_PX, 30)
  assert.equal(closeStep(-100, 1000), true)
  assert.equal(closeStep(-60, 1000), false)
  // Vers le bas : jamais, même loin ou vite.
  assert.equal(closeStep(200, 1000), false)
  assert.equal(closeStep(60, 50), false)
  // Coup rapide : 40 px en 50 ms = 0,8 px/ms.
  assert.equal(closeStep(-40, 50), true)
  // Rapide mais trop court : un toucher qui dérape ne ferme pas.
  assert.equal(closeStep(-20, 10), false)
  // Durée nulle : la vitesse est ignorée.
  assert.equal(closeStep(-40, 0), false)
})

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
