// Garde : numbersIn() extrait des formes canoniques stables (entier sans séparateur,
// décimale à point), base des contrôles anti-hallucination de l'actualité en vidéo —
// chaque nombre montré doit exister dans la fiche, chaque nombre de la fiche dans un résumé source.
// Un nombre ambigu (« 1,973 », « 12,000 ») rend LES DEUX lectures : on préfère un faux accord à un faux rejet.
import test from 'node:test'
import assert from 'node:assert/strict'
import { numbersIn } from '../scripts/lib/actu-numbers.mjs'
const s = (t) => [...numbersIn(t)].sort()
test('milliers : espace, insécable, fine, apostrophe', () => {
  assert.deepEqual(s('233 494 et 49 000 et 12 000 et 3’500'), ['12000', '233494', '3500', '49000'])
  assert.deepEqual(s('1\u00a0234 et 5\u202f678 et 9\u2009012'), ['1234', '5678', '9012'])
  assert.deepEqual(s('1.234.567'), ['1234567'])
})
test('décimale française et anglaise', () => {
  assert.ok(numbersIn('1,973 milliard').has('1.973'))
  assert.ok(numbersIn('12,000 voters').has('12000'))
  assert.ok(numbersIn('1.500 euros').has('1500'))
  assert.deepEqual(s('1.5 million'), ['1.5'])
  assert.deepEqual(s('3,14'), ['3.14'])
})
test('heures et suffixes collés', () => {
  assert.deepEqual(s('de 8 h à 20h, ժամը 8-ից մինչև 20-ը'), ['20', '8'])
})
test('aucun nombre', () => assert.equal(numbersIn('Mais pas pour le Parlement.').size, 0))
test('unbackedNumbers : nombres sans appui, tels qu\'écrits', async () => {
  const { unbackedNumbers } = await import('../scripts/lib/actu-numbers.mjs')
  assert.deepEqual(unbackedNumbers('233 495 électeurs, 317 bureaux', new Set(['233494', '317'])), ['233 495'])
  assert.deepEqual(unbackedNumbers('12 et 3', new Set(['12', '3'])), [])
  assert.deepEqual(unbackedNumbers('aucun nombre', new Set()), [])
})
test('unbackedNumbers : une lecture suffit pour un nombre ambigu, chaque nombre compte', async () => {
  const { unbackedNumbers } = await import('../scripts/lib/actu-numbers.mjs')
  assert.deepEqual(unbackedNumbers('1,973', new Set(['1973'])), [])
  assert.deepEqual(unbackedNumbers('1,973', new Set(['1.973'])), [])
  assert.deepEqual(unbackedNumbers('1,973 et 8', new Set(['1973'])), ['8'])
})
