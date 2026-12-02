// test/card-image.test.mjs
//
// Une image qui échoue AVANT l'hydratation n'émet plus d'`error`
// que React puisse entendre : `imageFailed` la reconnaît au montage.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { imageFailed } from '../src/cardImage.js'

test('imageFailed : finie, sans pixels, avec une adresse — jamais une image en attente', () => {
  assert.equal(imageFailed({ complete: true, naturalWidth: 0, currentSrc: 'x' }), true)
  assert.equal(imageFailed({ complete: false, naturalWidth: 0, currentSrc: 'x' }), false)
  assert.equal(imageFailed({ complete: true, naturalWidth: 9, currentSrc: 'x' }), false)
  assert.equal(imageFailed({ complete: true, naturalWidth: 0, currentSrc: '' }), false)
  assert.equal(imageFailed(null), false)
})
test('imageFailed est branchée sur les cartes à images externes', () => {
  for (const f of ['UneGrid', 'Agenda']) assert.match(readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), 'utf8'), /ref=\{\(el\) => imageFailed\(el\)/, f)
})
test('page résumé : une image en échec emporte sa figure (avant ou après le chargement du script)', async () => {
  const { startFigureError } = await import('../src/figureError.js')
  let gone = 0, onError
  const img = (w) => ({ complete: true, naturalWidth: w, currentSrc: 'x', matches: () => true, closest: () => ({ remove: () => gone++ }) })
  startFigureError({ addEventListener: (_t, f) => (onError = f), querySelectorAll: () => [img(0), img(9)] })
  assert.equal(gone, 1)
  onError({ target: img(0) })
  assert.equal(gone, 2)
  onError({ target: {} })
  assert.equal(gone, 2)
})
