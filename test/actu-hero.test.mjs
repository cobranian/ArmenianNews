// Garde : les photos d'archive nettes (« L'actualité en vidéo »). Aucun réseau.
import test from 'node:test'
import assert from 'node:assert/strict'
import { choicePrompt, gatherHero, parseChoice, parseTitles, readCandidates } from '../scripts/lib/actu-hero.mjs'

const info = (o = {}, m = {}) => ({ thumburl: 't', descriptionurl: 'd', width: 1600, height: 1000, mime: 'image/jpeg', extmetadata: { DateTimeOriginal: { value: '2026-04-01' }, Artist: { value: '<b>Al</b>' }, LicenseShortName: { value: 'CC BY 4.0' }, ...m }, ...o })
const page = (title, i) => ({ title, imageinfo: [i] })
const reply = (...pages) => ({ query: { pages: Object.fromEntries(pages.map((p, i) => [i, p])) } })

test('readCandidates : libre, créditée, grande, récente ; ni carte, ni agence d’État, ni bandeau', () => {
  const v = (d) => ({ DateTimeOriginal: { value: d } })
  const j = reply(
    page('File:Ok.jpg', info()),
    page('File:Vieille.jpg', info({}, v('7 April 2021'))),
    page('File:Sans date.jpg', info({}, v(''))),
    page('File:Petite.jpg', info({ width: 600, height: 400 })),
    page('File:Bandeau.jpg', info({ width: 4000, height: 1000 })),
    page('File:Location map.jpg', info()),
    page('File:Fair.jpg', info({}, { LicenseShortName: { value: 'Fair use' } })),
    page('File:Tass.jpg', info({}, { Artist: { value: 'TASS' } })),
  )
  assert.deepEqual(readCandidates(j, { minYear: 2025 }).map((c) => c.title), ['File:Ok.jpg'])
  assert.equal(readCandidates(j, { minYear: 2012 }).length, 2) // la vieille photo convient à un bâtiment
})
test('parseTitles et parseChoice ne croient rien', () => {
  assert.deepEqual(parseTitles('```json\n{"titres":["Wall Street",3," "]}\n```'), ['Wall Street'])
  assert.deepEqual(parseTitles('pas de JSON'), [])
  assert.deepEqual(parseChoice('{"S0":[1,1,9,-1,"2",0,2],"S2":[0,2]}', [0, 2], 3), { 0: [1, 0], 2: [2] })
  assert.deepEqual(parseChoice('{', [0], 3), { 0: [] })
})
test('choicePrompt : l’âge limite des visages est dans la consigne', () => {
  const f = { title: 'T', facts: [{ id: 'f1', text: 'Fait' }], scenes: [{ factIds: ['f1'] }] }
  assert.match(choicePrompt(f, [0], [{ year: 2026, title: 'File:A.jpg', desc: '' }], 2025)[0].content, /antérieure à 2025/)
})
test('gatherHero : une personne n’a que des photos récentes, un lieu peut être plus ancien ; crédits gardés', async () => {
  const asked = []
  const fetchImpl = async (url) => {
    const p = new URL(String(url)).searchParams
    let j
    if (p.get('action') === 'wbgetentities') j = { entities: { Q9: { id: 'Q9', labels: { fr: { value: 'Palais' } }, claims: { P31: [] } }, Q8: { id: 'Q8', labels: {}, claims: { P31: [{ mainsnak: { datavalue: { value: { id: 'Q5' } } } }] } } } }
    else j = p.get('gsrsearch').includes('Q1 ') ? reply(page('File:Barbe 2021.jpg', info({}, { DateTimeOriginal: { value: '2021' } })), page('File:Recente.jpg', info())) : reply(page('File:Palais 2016.jpg', info({ width: 1000, height: 1200 }, { DateTimeOriginal: { value: '2016' } })))
    return { ok: true, json: async () => j, text: async () => JSON.stringify(j) }
  }
  const ask = async (m) => { asked.push(m[1].content); return asked.length === 1 ? '{"titres":["Palais"]}' : '{"S0":[0],"S1":[1]}' }
  const fiche = { title: 'T', facts: [], scenes: [{ factIds: [] }, { factIds: [] }, { template: 'map' }] }
  const r = await gatherHero({ fiche, entities: [{ name: 'Nikol', qid: 'Q1', human: true }, { name: 'Pays', qid: 'Q2', isCountry: true }], wants: [true, true, false], date: '2026-11-30', ask, download: async () => Buffer.from('x'), fetchImpl, sleep: async () => {} })
  assert.doesNotMatch(asked[1], /Barbe/)
  assert.equal(r.hero[0][0].year, 2026)
  assert.equal(r.hero[1][0].tall, true)
  assert.equal(r.hero[1][0].author, 'Al')
  assert.equal(r.hero[2], null)
  assert.deepEqual(r.files.map((f) => f[0]), ['hero/1.jpg', 'hero/2.jpg'])
})

test('gatherHero : une scène portrait ne montre jamais le visage de quelqu’un d’autre', async () => {
  const fetchImpl = async (url) => {
    const p = new URL(String(url)).searchParams
    const j = p.get('action') === 'wbgetentities' ? { entities: {} } : reply(page('File:Trump 2026.jpg', info()))
    return { ok: true, json: async () => j, text: async () => JSON.stringify(j) }
  }
  let n = 0
  const run = (person) => {
    n = 0
    return gatherHero({ fiche: { title: 'T', facts: [], scenes: [{ template: 'portrait', person, factIds: [] }] }, entities: [{ name: 'Donald Trump', qid: 'Q22686', human: true }], wants: [true], date: '2026-11-30', ask: async () => (n++ ? '{"S0":[0]}' : '{"titres":[]}'), download: async () => Buffer.from('x'), fetchImpl, sleep: async () => {} })
  }
  assert.deepEqual((await run('J. D. Vance')).hero, [null])
  assert.equal((await run('Donald Trump')).hero[0].length, 1)
})

test('gatherHero : une photo déjà montrée dans l’édition n’est pas resservie ; crédit lisible', async () => {
  const { cleanAuthor } = await import('../scripts/lib/actu-hero.mjs')
  assert.equal(cleanAuthor('This image was produced by me, David Castor (user:dcastor). The pictures I sub'), 'David Castor')
  assert.equal(cleanAuthor('<a>Retired electrician</a>'), 'Retired electrician')
  const fetchImpl = async (url) => {
    const j = new URL(String(url)).searchParams.get('action') === 'wbgetentities' ? { entities: {} } : reply(page('File:Vue.jpg', info()))
    return { ok: true, json: async () => j, text: async () => JSON.stringify(j) }
  }
  const taken = new Set()
  const run = () => {
    let n = 0
    return gatherHero({ fiche: { title: 'T', facts: [], scenes: [{ template: 'quote', factIds: [] }] }, entities: [{ name: 'Erevan', qid: 'Q1953' }], wants: [true], date: '2026-11-30', ask: async () => (n++ ? '{"S0":[0]}' : '{}'), download: async () => Buffer.from('x'), taken, fetchImpl, sleep: async () => {} })
  }
  assert.equal((await run()).hero[0].length, 1)
  assert.deepEqual((await run()).hero, [null])
})
