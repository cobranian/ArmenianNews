// Les étagères par source de la vue Actualités (sourceShelves, src/rubrics.js) :
// sur une rubrique, la part de groupByRubric ; sur « À la une », une étagère par
// source toutes rubriques confondues, triée et plafonnée comme les autres.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sourceShelves } from '../src/rubrics.js'

const map = {
  a: { eco: 'economie', sp: 'sports' },
  b: { eco: 'economie', cu: 'culture' },
}
const art = (url, date) => ({ title: url, url, date })
const src = (id, cats) => ({ id, brand: id.toUpperCase(), cats })
const sources = [
  src('a', [
    { key: 'eco', label: 'Eco A', articles: [art('a1', '2026-10-01'), art('a2', '2026-10-05')] },
    { key: 'sp', label: 'Sport A', articles: [art('a3', '2026-10-03'), art('a1', '2026-10-01')] },
  ]),
  src('b', [
    { key: 'eco', label: 'Eco B', articles: [art('b1', '2026-10-02')] },
    { key: 'cu', label: 'Cult B', articles: [art('b2', '2026-10-06')] },
  ]),
]

test('une rubrique : ses seules étagères, la plus fraîche en tête', () => {
  const out = sourceShelves(sources, 'economie', { map })
  assert.deepEqual(out.map((s) => s.source.id), ['a', 'b'])
  assert.deepEqual(out[0].articles.map((x) => x.url), ['a2', 'a1'])
  assert.deepEqual(sourceShelves(sources, 'sports', { map }).map((s) => s.source.id), ['a'])
  assert.deepEqual(sourceShelves(sources, 'opinion', { map }), [])
})

test('« À la une » : une étagère par source, toutes rubriques, sans doublon', () => {
  const out = sourceShelves(sources, null, { map })
  assert.deepEqual(out.map((s) => s.source.id), ['b', 'a'])
  assert.deepEqual(out[0].articles.map((x) => x.url), ['b2', 'b1'])
  assert.deepEqual(out[1].articles.map((x) => x.url), ['a2', 'a3', 'a1'])
  // Chaque carte garde le libellé de sa rubrique d'origine.
  assert.equal(out[1].articles[1].catLabel, 'Sport A')
})

test('le plafond vaut après la fusion des rubriques', () => {
  const out = sourceShelves(sources, null, { map, cap: 2 })
  assert.deepEqual(out[1].articles.map((x) => x.url), ['a2', 'a3'])
})

test('à égalité, l’ordre des sources reçu (TAB_ORDER) départage', () => {
  const same = [
    src('a', [{ key: 'eco', label: 'A', articles: [art('a1', '2026-10-01')] }]),
    src('b', [{ key: 'cu', label: 'B', articles: [art('b1', '2026-10-01')] }]),
  ]
  assert.deepEqual(sourceShelves(same, null, { map }).map((s) => s.source.id), ['a', 'b'])
})
