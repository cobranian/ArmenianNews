// Garde : NASA Worldview et Banque mondiale (sans compte), seulement quand elles ont un sens. Aucun réseau.
import test from 'node:test'
import assert from 'node:assert/strict'
import { contextChart, indicatorFor, readSeries, satelliteCandidates, INDICATORS } from '../scripts/lib/actu-context.mjs'

const places = [{ name: 'Sevan', lat: 40.55, lon: 44.95 }, { name: 'Iran', lat: 32, lon: 53, isCountry: true }]
test('satellite : seulement si le fait parle du ciel ou du sol, lieu ponctuel, veille d’abord', () => {
  assert.deepEqual(satelliteCandidates({ facts: [{ text: 'Le maire de Sevan a assisté au vote.' }], places, date: '2026-11-30' }), [])
  const c = satelliteCandidates({ facts: [{ text: 'La neige a bloqué les routes de Sevan.' }], places, date: '2026-12-01' })
  assert.equal(c.length, 4)
  assert.match(c[0].thumbUrl, /TIME=2026-11-30/)
  assert.equal(c[0].license, 'Public domain')
  const b = new URL(c[0].thumbUrl).searchParams.get('BBOX').split(',').map(Number)
  assert.ok(b[0] < 40.55 && b[2] > 40.55 && b[1] < 44.95 && b[3] > 44.95)
})
test('indicateur : Arménie seulement, jamais sur un autre pays', () => {
  assert.equal(indicatorFor("En Arménie, l'inflation a ralenti à 3,2 %.").id, 'FP.CPI.TOTL.ZG')
  assert.equal(indicatorFor("L'inflation a ralenti à 3,2 % en France."), null)
  assert.equal(indicatorFor('L’activité économique arménienne progresse, dit la France.'), null)
  assert.equal(indicatorFor('Le maire arménien a inauguré une école.'), null)
})
const rows = (n, last = 2025) => [{}, Array.from({ length: n }, (_, i) => ({ date: String(last - i), value: 5 + i / 10 }))]
test('série : ordre chronologique, assez longue, pas périmée', () => {
  const s = readSeries([{}, [{ date: '2026', value: null }, ...rows(8)[1]]], INDICATORS[0], 2026)
  assert.deepEqual([s.points[0].year, s.points.at(-1).year], [2018, 2025])
  assert.equal(readSeries(rows(4), INDICATORS[0], 2026), null)
  assert.equal(readSeries(rows(8, 2020), INDICATORS[0], 2026), null)
})
test('contextChart : une seule, sur une scène sans photo ni graphique', async () => {
  const f = async () => ({ ok: true, json: async () => rows(8), text: async () => JSON.stringify(rows(8)) })
  const facts = [{ id: 'f1', text: "En Arménie, l'activité économique a progressé de 6,9 %." }]
  const scenes = [{ template: 'keyNumber', factIds: ['f1'] }, { template: 'keyNumber', factIds: ['f1'] }]
  assert.deepEqual(Object.keys(await contextChart({ scenes, facts, charts: [{ kind: 'trend' }, null], hero: [null, null], date: '2026-11-30', fetchImpl: f })), ['1'])
  assert.deepEqual(await contextChart({ scenes, facts, charts: [null, null], hero: [[{}], [{}]], date: '2026-11-30', fetchImpl: f }), {})
})
