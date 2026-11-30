// Garde : images d'illustration Pixabay — jamais une image d'IA, jamais une personne cherchée, cache de 24 h, clé jamais divulguée.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readPixabay, parseQueries, queriesPrompt, stockVisionMessages, searchPixabay, gatherStock } from '../scripts/lib/actu-stock.mjs'

const hit = (id, o = {}) => ({ id, pageURL: `https://pixabay.com/photos/x-${id}/`, type: 'photo', tags: 'ballot box, vote', largeImageURL: `https://pixabay.com/get/${id}_1280.jpg`, imageWidth: 4000, imageHeight: 2667, user: 'bob', isAiGenerated: false, isLowQuality: false, isGRated: true, ...o })

test('une photo devient une candidate créditée « Pixabay »', () => {
  const [c] = readPixabay({ hits: [hit(5)] })
  assert.deepEqual([c.title, c.author, c.source, c.license, c.commonsUrl, c.year], ['Pixabay:5', 'bob', 'Pixabay', 'licence Pixabay', 'https://pixabay.com/photos/x-5/', 0])
})
test('écartées : IA signalée ou étiquetée, 3D et dessins, basse qualité, format, adresse étrangère, sans auteur', () => {
  const bad = [hit(1, { isAiGenerated: true }), hit(2, { tags: 'studio, ai generated' }), hit(3, { tags: 'vote, 3d, cinema4d' }), hit(4, { type: 'illustration' }), hit(6, { isLowQuality: true }), hit(7, { imageWidth: 900, imageHeight: 600 }), hit(8, { imageWidth: 2000, imageHeight: 3000 }), hit(9, { largeImageURL: 'https://evil.example/a.jpg' }), hit(10, { user: '' }), hit(11, { isGRated: false }), hit(12, { tags: 'vote, vector, clip art' })]
  assert.deepEqual(readPixabay({ hits: bad }), [])
  assert.deepEqual(readPixabay({}), [])
  assert.equal(readPixabay({ hits: [hit(13, { tags: 'train, rain, fair' })] }).length, 1)
})
test('parseQueries : une requête courte en anglais par scène, sinon rien', () => {
  assert.deepEqual(parseQueries('{"S0":"Ballot box","S1":"","S2":5,"S3":"a b c d e f g","S4":"élection <x>"}', [0, 1, 2, 3, 4]), { 0: 'ballot box' })
  assert.deepEqual(parseQueries('désolé', [0]), {})
})
const fiche = { title: 'Scrutin', facts: [{ id: 'f1', text: 'Le vote a eu lieu.' }], scenes: [{ template: 'quote', factIds: ['f1'] }, { template: 'quote', factIds: ['f1'] }] }
test('queriesPrompt : faits des seules scènes voulues, ni personne ni événement', () => {
  const t = queriesPrompt(fiche, [1]).map((m) => m.content).join('\n')
  assert.match(t, /S1: Le vote a eu lieu/)
  assert.doesNotMatch(t, /S0:/)
  assert.match(t, /personne/)
  assert.match(t, /précis/) // « un bâtiment moderne » passait pour le nouveau siège de la télévision
})
test('stockVisionMessages : mêmes notes, consigne d’illustration', () => {
  const m = stockVisionMessages('T', [{ caption: 'c', said: 's', small: Buffer.from('x') }])
  assert.match(m[0].content, /illustration/)
  assert.match(m[1].content[2].image_url.url, /^data:image\/jpeg;base64,/)
})
test('searchPixabay : réponse en cache 24 h, la clé n’y est pas ; une panne rend vide', async () => {
  let n = 0
  const cache = {}
  const fetchImpl = async () => (n++, { ok: true, json: async () => ({ hits: [hit(1)] }) })
  const go = (now) => searchPixabay('vote', { key: 'SECRET', cache, now, fetchImpl })
  assert.equal((await go(0)).length, 1)
  assert.equal((await go(23 * 3600e3)).length, 1)
  assert.equal(n, 1)
  await go(25 * 3600e3)
  assert.equal(n, 2)
  assert.doesNotMatch(JSON.stringify(cache), /SECRET/)
  assert.deepEqual(await searchPixabay('x', { key: 'SECRET', cache: {}, now: 0, fetchImpl: async () => { throw new Error('SECRET') } }), [])
})
const deps = (o = {}) => ({
  fiche, wants: [true, true], date: '2026-11-30', key: 'K', cache: {}, taken: new Set(),
  ask: async (m) => (typeof m[1].content === 'string' ? '{"S0":"ballot box","S1":"polling place"}' : '{"V0":{"note":9,"x":50,"y":40},"V1":{"note":8,"x":50,"y":40}}'),
  download: async () => Buffer.alloc(8), shrink: async () => Buffer.from('s'), firstIndex: 3,
  fetchImpl: async (u) => ({ ok: true, json: async () => ({ hits: /polling/.test(u) ? [hit(1), hit(2)] : [hit(1)] }) }), ...o,
})
test('gatherStock : une photo par scène, jamais la même, fichiers numérotés à la suite', async () => {
  const { hero, files } = await gatherStock(deps())
  assert.deepEqual(hero.map((h) => h?.[0].title), ['Pixabay:1', 'Pixabay:2'])
  assert.deepEqual(files.map((f) => f[0]), ['hero/3.jpg', 'hero/4.jpg'])
  assert.equal(hero[0].length, 1)
  assert.equal(hero[0][0].illustration, true)
})
test('gatherStock : mal notée, déjà montrée, sans clé ou sans scène : aucune photo', async () => {
  assert.deepEqual((await gatherStock(deps({ ask: async (m) => (typeof m[1].content === 'string' ? '{"S0":"ballot box"}' : '{"V0":{"note":4}}') }))).hero, [null, null])
  assert.deepEqual((await gatherStock(deps({ taken: new Set(['Pixabay:1', 'Pixabay:2']) }))).hero, [null, null])
  assert.deepEqual((await gatherStock(deps({ key: '' }))).hero, [null, null])
  assert.deepEqual((await gatherStock(deps({ wants: [false, false] }))).hero, [null, null])
})
