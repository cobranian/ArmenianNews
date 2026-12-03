// Garde : Mapillary (vues de rue, CC BY-SA 4.0) — lieux ponctuels nommés par un fait, vues récentes, jeton jamais dans une URL ni un message.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mapillaryCandidates, readMapillary } from '../scripts/lib/actu-mapillary.mjs'

const img = (id, o = {}) => ({ id, captured_at: Date.UTC(2025, 5, 1), is_pano: false, thumb_2048_url: `https://scontent.xx.fbcdn.net/${id}.jpg`, creator: { username: 'alice' }, sequence: `s${id}`, width: 4000, height: 3000, ...o })
const place = { name: 'Sevan', lat: 40.555, lon: 44.953 }
const facts = [{ text: 'Dans la commune de Sevan, le parti a obtenu 5,87 %.' }]
const run = (o = {}) => mapillaryCandidates({ facts, places: [place], date: '2026-11-30', token: 'SECRET', fetchImpl: async () => ({ ok: true, json: async () => ({ data: [img('1')] }) }), ...o })

test('une vue devient une candidate créditée, datée et libre', () => {
  const [c] = readMapillary({ data: [img('7')] }, place, 2026)
  assert.equal(c.title, 'Mapillary:7')
  assert.equal(c.year, 2025)
  assert.equal(c.author, 'alice')
  assert.equal(c.license, 'CC BY-SA 4.0')
  assert.equal(c.source, 'Mapillary')
  assert.equal(c.name, 'Sevan')
  assert.deepEqual(c.people, [])
  assert.equal(c.commonsUrl, 'https://www.mapillary.com/app/?pKey=7')
})
test('écartées : panoramiques, trop anciennes, trop petites, sans auteur, sans vignette, hors du domaine d’images', () => {
  const bad = [img('1', { is_pano: true }), img('2', { captured_at: Date.UTC(2019, 1, 1) }), img('3', { width: 800, height: 600 }), img('4', { creator: null }), img('5', { thumb_2048_url: null }), img('6', { thumb_2048_url: 'https://evil.example/x.jpg' }), img('8', { width: 1000, height: 2000 })]
  assert.deepEqual(readMapillary({ data: bad }, place, 2026), [])
  assert.deepEqual(readMapillary({}, place, 2026), [])
})
test('les plus récentes d’abord, 2 au plus par séquence, 6 au plus par lieu', () => {
  const same = Array.from({ length: 5 }, (_, i) => img(`a${i}`, { sequence: 'x' }))
  assert.equal(readMapillary({ data: same }, place, 2026).length, 2)
  const many = Array.from({ length: 9 }, (_, i) => img(`b${i}`, { captured_at: Date.UTC(2024, i, 1) }))
  const got = readMapillary({ data: many }, place, 2026)
  assert.equal(got.length, 6)
  assert.equal(got[0].title, 'Mapillary:b8')
})
test('le jeton va dans l’en-tête, jamais dans l’URL', async () => {
  let seen
  await run({ fetchImpl: async (u, o) => ((seen = [String(u), o.headers.Authorization]), { ok: true, json: async () => ({ data: [] }) }) })
  assert.doesNotMatch(seen[0], /SECRET/)
  assert.match(seen[0], /^https:\/\/graph\.mapillary\.com\/images\?/)
  assert.equal(seen[1], 'OAuth SECRET')
})
test('aucun appel sans jeton, pour un pays, ou pour un lieu qu’aucun fait ne nomme', async () => {
  let n = 0
  const fetchImpl = async () => (n++, { ok: true, json: async () => ({ data: [img('1')] }) })
  assert.deepEqual(await run({ token: '', fetchImpl }), [])
  assert.deepEqual(await run({ places: [{ ...place, isCountry: true }], fetchImpl }), [])
  assert.deepEqual(await run({ places: [{ ...place, name: 'Gumri' }], fetchImpl }), [])
  assert.deepEqual(await run({ places: [{ ...place, name: 'Seva' }], fetchImpl }), [])
  assert.equal(n, 0)
  assert.equal((await run({ fetchImpl })).length, 1)
})
test('une panne rend une liste vide, sans lever', async () => {
  assert.deepEqual(await run({ fetchImpl: async () => { throw new Error('réseau') } }), [])
  assert.deepEqual(await run({ fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({}) }) }), [])
})

test('gatherHero : le dernier recours n’est demandé que si aucune autre photo n’existe', async () => {
  const { gatherHero } = await import('../scripts/lib/actu-hero.mjs')
  let asked = 0
  const go = (extra) => gatherHero({ fiche: { title: 'T', facts: [{ id: 'f1', text: 'x' }], scenes: [{ template: 'quote', factIds: ['f1'] }] }, entities: [], wants: [true], date: '2026-11-30', ask: async () => '{}', download: async () => Buffer.from(''), shrink: async () => null, extra, lastResort: async () => (asked++, []), sleep: async () => {} })
  await go([{ title: 'NASA:1', people: [], desc: '', year: 2026 }])
  assert.equal(asked, 0)
  await go([])
  assert.equal(asked, 1)
})
