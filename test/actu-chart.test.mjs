// Garde : les graphiques ne viennent que des faits de la fiche (jamais une donnée ni une courbe inventée).
import test from 'node:test'
import assert from 'node:assert/strict'
import { chartFor } from '../scripts/lib/actu-chart.mjs'

const facts = [
  { id: 'f1', text: 'Le taux de participation aux élections en Espagne a atteint 78 %.' },
  { id: 'f2', text: 'Les actions de Lumibird ont grimpé de 18,1% après une annonce.' },
  { id: 'f3', text: 'Le titre de Vertex a chuté de 5,2% après une décision.' },
  { id: 'f4', text: 'La chambre du parlement espagnol compte 350 sièges.' },
  { id: 'f5', text: 'Le Parti populaire obtient 134 sièges et le parti socialiste 116 sièges.' },
  { id: 'f6', text: 'Les dépenses courantes augmentent de 17,5% et celles en capital baissent de 23,8%.' },
  { id: 'f7', text: 'Le service a délivré 39 documents.' },
]
const key = (value, id) => chartFor({ template: 'keyNumber', value, factIds: [id] }, facts)

test('part, hausse, baisse, sièges', () => {
  assert.deepEqual(key('78 %', 'f1'), { kind: 'ring', value: 78 })
  assert.deepEqual(key('18,1 %', 'f2'), { kind: 'trend', dir: 'up' })
  assert.deepEqual(key('5.2 %', 'f3'), { kind: 'trend', dir: 'down' })
  assert.deepEqual(key('350', 'f4'), { kind: 'seats', total: 350, parts: [350] })
  assert.deepEqual(chartFor({ template: 'compare', values: ['134', '116'], factIds: ['f5'] }, facts), { kind: 'seats', total: 350, parts: [134, 116] })
})
test('dans le doute : aucun graphique', () => {
  assert.equal(key('17,5 %', 'f6'), null) // hausse et baisse dans la même phrase
  assert.equal(key('39', 'f7'), null)
  assert.equal(key('78 %', 'f7'), null) // valeur absente du fait cité
  assert.equal(chartFor({ template: 'compare', values: ['134', '116'], factIds: ['f5'] }, facts.filter((f) => f.id !== 'f4')), null) // pas de total, pas d'hémicycle
  assert.equal(chartFor({ template: 'quote', factIds: ['f1'] }, facts), null)
})
