// Garde : la banque de fonds — 12 thèmes, 181 motifs, parts exactes, ids uniques ;
// la logique pure (travaux restants, plafond de dépense, fonds gardés) ne dépend d'aucun réseau.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { STYLE, PRICE_USD, CAP_USD, CANDIDATES, candidateName, plannedJobs, affordable, keptFiles } from '../scripts/backdrops-lib.mjs'

const motifs = JSON.parse(readFileSync(new URL('../backdrops/motifs.json', import.meta.url), 'utf8'))
const THEMES = ['politique', 'diplomatie', 'securite', 'societe', 'economie', 'culture', 'sport', 'sante', 'meteo', 'sciences', 'elections', 'diaspora']
const PARTS = { politique: 20, diplomatie: 20, securite: 20, societe: 20, economie: 15, culture: 15, sport: 15, sante: 12, meteo: 12, sciences: 12, elections: 10, diaspora: 10 }

test('motifs.json : les 12 thèmes, dans l\'ordre, avec les parts exactes', () => {
  assert.deepEqual(Object.keys(motifs), THEMES)
  for (const t of THEMES) assert.equal(motifs[t].length, PARTS[t], t)
  assert.equal(Object.values(motifs).flat().length, 181)
})
test('motifs.json : ids <theme>-NN uniques, motifs jamais en double', () => {
  const all = Object.entries(motifs).flatMap(([t, l]) => l.map((m, i) => ({ t, i, ...m })))
  assert.equal(new Set(all.map((m) => m.id)).size, all.length)
  for (const m of all) assert.equal(m.id, `${m.t}-${String(m.i + 1).padStart(2, '0')}`)
  assert.equal(new Set(all.map((m) => m.motif.toLowerCase())).size, all.length)
  for (const m of all) assert.ok(m.motif.endsWith('.') && m.motif.length > 25, m.id)
})
test('motifs.json : les 4 premiers motifs « politique » sont ceux de l\'essai', () => {
  assert.deepEqual(motifs.politique.slice(0, 4).map((m) => m.motif), [
    'A semicircular parliament hemicycle seen from above, rows of empty seats forming arcs.',
    'A ballot box with a hand dropping a folded paper ballot, simple geometric shapes.',
    'A classical government building with columns at dusk, a few lit windows.',
    'A long negotiation table with microphones and empty chairs, seen in perspective.',
  ])
})
test('constantes : prix, plafond, deux candidats, style sans drapeau ni texte', () => {
  assert.equal(PRICE_USD, 0.135); assert.equal(CAP_USD, 60); assert.equal(CANDIDATES, 2)
  assert.match(STYLE, /no flags/); assert.match(STYLE, /Clearly an ILLUSTRATION/)
})
test('candidateName : a puis b', () => {
  assert.equal(candidateName('politique-01', 0), 'politique-01-a.jpeg')
  assert.equal(candidateName('politique-01', 1), 'politique-01-b.jpeg')
})
test('plannedJobs : sans les candidats déjà présents', () => {
  const m = { politique: [{ id: 'politique-01', motif: 'x' }, { id: 'politique-02', motif: 'y' }] }
  const jobs = plannedJobs(m, new Set(['politique-01-a.jpeg']))
  assert.equal(jobs.length, 3)
  assert.ok(!jobs.some((j) => j.name === 'politique-01-a.jpeg'))
  assert.deepEqual(jobs[0], { theme: 'politique', id: 'politique-01', motif: 'x', name: 'politique-01-b.jpeg' })
})
test('plannedJobs : toute la banque = 362 images', () => assert.equal(plannedJobs(motifs, new Set()).length, 362))
test('affordable : entier, plafonné, jamais négatif', () => {
  assert.equal(affordable(0), 444)
  assert.equal(affordable(59.9), 0)
  assert.equal(affordable(45), 111)
  assert.equal(affordable(60), 0)
  assert.equal(affordable(75), 0)
})
test('keptFiles : seuls les « true », avec leur thème', () => {
  const k = keptFiles({ 'politique-01-a.jpeg': true, 'politique-01-b.jpeg': false })
  assert.deepEqual(k, [{ theme: 'politique', id: 'politique-01', name: 'politique-01-a.jpeg' }])
})

import { buildManifest, publishedPath } from '../scripts/backdrops-lib.mjs'
import { fetchBackdrops } from '../scripts/backdrops-fetch.mjs'

test('buildManifest : date du jour pour une entrée neuve, date d\'origine sinon', () => {
  const kept = [{ theme: 'politique', id: 'politique-01', name: 'politique-01-a.jpeg' }, { theme: 'politique', id: 'politique-02', name: 'politique-02-b.jpeg' }]
  const old = [{ file: 'actu-backdrops/politique/politique-01-a.jpg', validated: '2026-11-01' }]
  const m = buildManifest(kept, motifs, old, '2026-11-30')
  assert.equal(publishedPath(kept[0]), 'actu-backdrops/politique/politique-01-a.jpg')
  assert.deepEqual(m.map((e) => e.validated), ['2026-11-01', '2026-11-30'])
  assert.equal(m[0].motif, motifs.politique[0].motif)
})
test('fetchBackdrops : saute le présent, un échec ne coupe pas la suite', async () => {
  const wrote = [], logs = []
  const manifest = [{ file: 'actu-backdrops/a/a-01-a.jpg' }, { file: 'actu-backdrops/a/a-02-a.jpg' }, { file: 'actu-backdrops/a/a-03-a.jpg' }]
  const urls = []
  const fetchFn = async (u) => { urls.push(u); return u.endsWith('a-02-a.jpg') ? { ok: false, status: 404 } : { ok: true, arrayBuffer: async () => new ArrayBuffer(2) } }
  const n = await fetchBackdrops(manifest, { fetchFn, exists: (p) => p.includes('a-01'), write: (p) => wrote.push(p), log: (l) => logs.push(l) })
  assert.equal(n, 1)
  assert.deepEqual(wrote, ['actu-backdrops/a/a-03-a.jpg'])
  assert.match(logs[0], /^✗ fond a-02-a\.jpg/)
  assert.ok(urls[0].startsWith('https://github.com/cobranian/ArmenianNews/releases/download/actu-fonds-1/'))
})

test('motifs.json : aucune scène répétée entre thèmes (unicité globale, casse ignorée)', () => {
  const all = Object.values(motifs).flat().map((m) => m.motif.toLowerCase())
  assert.equal(new Set(all).size, all.length)
  assert.equal(all.filter((m) => /ballot box/.test(m)).length, 1)
  assert.ok(all.every((m) => !/\ba goalkeeper gloves\b/.test(m)))
})

test('buildManifest : garde une entrée dont le candidat a disparu si son fichier publié existe et que le choix n\'est pas false', () => {
  const e = (id) => ({ file: `actu-backdrops/politique/${id}-a.jpg`, theme: 'politique', id, motif: 'm', validated: '2026-11-01' })
  const old = [e('politique-01'), e('politique-02'), e('politique-03'), e('politique-04')]
  const kept = [{ theme: 'politique', id: 'politique-01', name: 'politique-01-a.jpeg' }]
  const choices = { 'politique-01-a.jpeg': true, 'politique-03-a.jpeg': false }
  // 02 : sur disque ; 03 : rejeté depuis ; 04 : fichier publié absent
  const published = (f) => !f.includes('politique-04')
  const m = buildManifest(kept, motifs, old, '2026-11-30', { choices, published })
  assert.deepEqual(m.map((x) => x.id), ['politique-01', 'politique-02'])
  assert.equal(m[1].validated, '2026-11-01')
})

test('limite de dépense : seul HTTP 429 arrête le lot, code de sortie 3', async () => {
  const { isSpendLimit, SPEND_LIMIT_LINE, SPEND_LIMIT_EXIT } = await import('../scripts/backdrops-lib.mjs')
  assert.equal(isSpendLimit('HTTP 429 {"error":{}}'), true)
  assert.equal(isSpendLimit('HTTP 500 x'), false)
  assert.equal(isSpendLimit("pas d'image"), false)
  assert.equal(isSpendLimit(undefined), false)
  assert.equal(SPEND_LIMIT_EXIT, 3)
  assert.equal(SPEND_LIMIT_LINE, '✗ limite de dépense Google (429) : arrêt — reprendre plus tard')
})
