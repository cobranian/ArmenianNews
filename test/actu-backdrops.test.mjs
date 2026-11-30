// Garde : un dessin n'illustre une scène que si le modèle l'a choisi pour elle d'après son motif ; jamais par défaut de thème.
import test from 'node:test'
import assert from 'node:assert/strict'
import { wantsBackdrop, pickBackdrops, recordUsage, motifsOf, motifPrompt, parseMotifs, chooseMotifs } from '../scripts/lib/actu-backdrops.mjs'

const f = (theme, n, ab = 'a') => ({ file: `actu-backdrops/${theme}/${theme}-${n}-${ab}.jpg`, theme, id: `${theme}-${n}`, motif: `motif ${theme} ${n}`, validated: '2026-11-29' })
const scenes = (n, template = 'keyNumber') => Array.from({ length: n }, () => ({ template, factIds: ['f1'] }))
const run = (o) => pickBackdrops({ photoCounts: [], usage: {}, taken: new Set(), ...o })

test('wantsBackdrop : quelles scènes', () => {
  for (const t of ['keyNumber', 'tally', 'compare', 'quote']) assert.equal(wantsBackdrop({ template: t }, 2), true, t)
  assert.equal(wantsBackdrop({ template: 'map' }, 0), false)
  assert.equal(wantsBackdrop({ template: 'locator' }, 0), false)
  for (const t of ['photos', 'portrait']) {
    assert.equal(wantsBackdrop({ template: t }, 0), true, t)
    assert.equal(wantsBackdrop({ template: t }, 2), false, t)
  }
})

test('une scène sans motif choisi n’a aucun dessin, même si le thème en a', () => {
  const bank = [f('culture', '05'), f('culture', '06')]
  assert.deepEqual(run({ scenes: scenes(2), bank, choices: { 0: [], 1: ['culture-06'] } }), [null, bank[1].file])
  assert.deepEqual(run({ scenes: scenes(1), bank }), [null])
})

test('l’ordre du modèle prime, quel que soit le thème du fond', () => {
  const bank = [f('culture', '05'), f('sciences', '02')]
  assert.deepEqual(run({ scenes: scenes(1), bank, choices: { 0: ['sciences-02', 'culture-05'] } }), [bank[1].file])
})

test('un motif ne sert qu’une fois par vidéo, variantes a et b comprises', () => {
  const bank = [f('culture', '05', 'a'), f('culture', '05', 'b')]
  assert.deepEqual(run({ scenes: scenes(2), bank, choices: { 0: ['culture-05'], 1: ['culture-05'] } }), [bank[0].file, null])
})

test('un motif déjà montré dans l’édition (une variante prise) cède au choix suivant, et à défaut sert sa variante neuve', () => {
  const bank = [f('culture', '05', 'a'), f('culture', '05', 'b'), f('culture', '06')]
  const taken = new Set([bank[0].file])
  assert.deepEqual(run({ scenes: scenes(1), bank, taken, choices: { 0: ['culture-05', 'culture-06'] } }), [bank[2].file])
  assert.deepEqual(run({ scenes: scenes(1), bank, taken, choices: { 0: ['culture-05'] } }), [bank[1].file])
})

test('tout pris dans l’édition : aucun dessin, pas une redite', () => {
  const bank = [f('culture', '05')]
  assert.deepEqual(run({ scenes: scenes(1), bank, taken: new Set([bank[0].file]), choices: { 0: ['culture-05'] } }), [null])
})

test('entre deux variantes, la moins récemment utilisée', () => {
  const bank = [f('culture', '05', 'a'), f('culture', '05', 'b')]
  assert.deepEqual(run({ scenes: scenes(1), bank, usage: { [bank[0].file]: '2026-11-28' }, choices: { 0: ['culture-05'] } }), [bank[1].file])
})

test('carte, scène avec photo et scène déjà occupée : jamais de dessin', () => {
  const bank = [f('culture', '05')]
  const r = run({ scenes: [{ template: 'map' }, { template: 'photos' }, { template: 'quote' }], photoCounts: [0, 2, 0], skip: new Set([2]), bank, choices: { 0: ['culture-05'], 1: ['culture-05'], 2: ['culture-05'] } })
  assert.deepEqual(r, [null, null, null])
})

test('motifsOf : un motif par id, thème compris', () => {
  assert.deepEqual(motifsOf([f('culture', '05', 'a'), f('culture', '05', 'b'), f('sport', '01')]), [
    { id: 'culture-05', theme: 'culture', motif: 'motif culture 05' },
    { id: 'sport-01', theme: 'sport', motif: 'motif sport 01' },
  ])
})

const fiche = { title: 'La télévision a 70 ans', facts: [{ id: 'f1', text: 'Un studio de 1000 m² a été inauguré.' }], scenes: scenes(2) }
test('motifPrompt : les faits des seules scènes demandées et chaque motif avec son id', () => {
  const t = motifPrompt(fiche, [1], motifsOf([f('culture', '05')])).map((m) => m.content).join('\n')
  assert.match(t, /S1: Un studio de 1000 m²/)
  assert.doesNotMatch(t, /S0:/)
  assert.match(t, /culture-05 : motif culture 05/)
})

test('parseMotifs : ids connus seulement, 3 au plus, réponse illisible = rien', () => {
  const ms = [1, 2, 3, 4].map((i) => ({ id: `c-${i}` }))
  assert.deepEqual(parseMotifs('x {"S0":["c-1","inconnu",7,"c-1","c-2","c-3","c-4"]} y', [0, 1], ms), { 0: ['c-1', 'c-2', 'c-3'], 1: [] })
  assert.deepEqual(parseMotifs('désolé', [0], ms), { 0: [] })
})

test('chooseMotifs : aucun appel sans scène à illustrer ni banque', async () => {
  let calls = 0
  const ask = async () => (calls++, '{"S0":["culture-05"]}')
  const bank = [f('culture', '05')]
  assert.deepEqual(await chooseMotifs({ fiche, scenes: [], bank, ask }), {})
  assert.deepEqual(await chooseMotifs({ fiche, scenes: [0], bank: [], ask }), {})
  assert.equal(calls, 0)
  assert.deepEqual(await chooseMotifs({ fiche, scenes: [0], bank, ask }), { 0: ['culture-05'] })
})

test('recordUsage écrase la date, sans muter', () => {
  const u = { a: '2026-11-01' }
  assert.deepEqual(recordUsage(u, ['a', 'b', null], '2026-11-29'), { a: '2026-11-29', b: '2026-11-29' })
  assert.deepEqual(u, { a: '2026-11-01' })
})
