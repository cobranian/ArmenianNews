// Garde : la carte « situer » ne relie l'Arménie à un lieu que si le fait le dit, et jamais sur une menace ou un conflit.
import test from 'node:test'
import assert from 'node:assert/strict'
import { viewLocators } from '../scripts/lib/actu-locator.mjs'

const places = [{ name: 'Iran', iso3: 'IRN', isCountry: true }, { name: 'États-Unis', iso3: 'USA', isCountry: true }, { name: 'Miami', iso3: 'USA' }, { name: 'Oman', iso3: 'OMN', isCountry: true }]
const view = (text, at = ['Iran']) =>
  viewLocators({ facts: [{ id: 'f1', text }], scenes: [{ template: 'locator', factIds: ['f1'], places: at }] }, places).scenes[0].view

test('une menace sans l’Arménie : ni Erevan ni arc', () => {
  assert.deepEqual(view('Le responsable de la sécurité de l’Iran a menacé de frapper des centres de données dans la région.'), { home: false, arc: false, lit: ['IRN'] })
})
test('un sommet ailleurs, sans l’Arménie : ni Erevan ni arc', () => {
  assert.deepEqual(view('Le sommet du G20 se tiendra à Miami.', ['Miami']), { home: false, arc: false, lit: ['USA'] })
})
test('une visite arménienne : Erevan et arc', () => {
  for (const t of ['Nikol Pachinian se rend en Iran.', 'Une délégation arménienne est attendue en Iran.', "L'Arménie ouvre un consulat en Iran.", 'Un vol relie Erevan à l’Iran.']) assert.deepEqual(view(t), { home: true, arc: true, lit: ['IRN'] }, t)
})
test('l’Arménie nommée dans un fait de conflit : Erevan, jamais d’arc', () => {
  for (const t of ['L’Iran menace l’Arménie de représailles.', 'Des frappes en Iran inquiètent l’Arménie.', 'Un drone venu d’Iran est tombé en Arménie.', 'L’Arménie suit la guerre en Iran.']) assert.deepEqual(view(t), { home: true, arc: false, lit: ['IRN'] }, t)
})
test('les pays nommés par le fait s’éclairent, mots entiers seulement', () => {
  assert.deepEqual(view('Les États-Unis et l’Iran négocient.').lit, ['IRN', 'USA'])
  assert.deepEqual(view('Romane a visité l’Iran.').lit, ['IRN'])
})
test('les autres gabarits sont inchangés, la fiche n’est pas mutée', () => {
  const fiche = { facts: [], scenes: [{ template: 'map', places: [] }, { template: 'locator', places: ['Iran'] }] }
  const out = viewLocators(fiche, places)
  assert.deepEqual(out.scenes[0], { template: 'map', places: [] })
  assert.deepEqual(out.scenes[1].view, { home: false, arc: false, lit: ['IRN'] })
  assert.equal(fiche.scenes[1].view, undefined)
})
