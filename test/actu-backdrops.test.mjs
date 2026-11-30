// Garde : l'attribution des fonds illustrés (thème, rotation, voisins, jamais de doublon dans une vidéo).
import test from 'node:test'
import assert from 'node:assert/strict'
import { NEIGHBOURS, wantsBackdrop, pickBackdrops, recordUsage } from '../scripts/lib/actu-backdrops.mjs'
import { THEMES } from '../scripts/lib/actu-fiche.mjs'

const f = (theme, id, ab = 'a') => ({ file: `actu-backdrops/${theme}/${id}-${ab}.jpg`, theme, id: String(id), motif: 'm', validated: '2026-11-29' })
const scenes = (n, template = 'keyNumber') => Array.from({ length: n }, () => ({ template }))
const run = (o) => pickBackdrops({ photoCounts: [], usage: {}, taken: new Set(), ...o })

test('NEIGHBOURS couvre les 12 thèmes, avec des thèmes connus seulement', () => {
  assert.deepEqual(Object.keys(NEIGHBOURS).sort(), [...THEMES].sort())
  for (const [t, list] of Object.entries(NEIGHBOURS)) {
    assert.ok(list.length > 0, t)
    assert.ok(!list.includes(t), `${t} ne se cite pas lui-même`)
    for (const n of list) assert.ok(THEMES.includes(n), `${t} → ${n}`)
  }
})

test('wantsBackdrop : quelles scènes', () => {
  for (const t of ['keyNumber', 'tally', 'compare', 'quote']) assert.equal(wantsBackdrop({ template: t }, 2), true, t)
  assert.equal(wantsBackdrop({ template: 'map' }, 0), false)
  assert.equal(wantsBackdrop({ template: 'locator' }, 0), false)
  assert.equal(wantsBackdrop({ template: 'photos' }, 0), true)
  assert.equal(wantsBackdrop({ template: 'photos' }, 2), false)
})

test('thème à 4 fonds, 4 scènes : 4 fonds distincts', () => {
  const bank = [1, 2, 3, 4].map((i) => f('politique', i))
  const r = run({ scenes: scenes(4), theme: 'politique', bank })
  assert.equal(new Set(r).size, 4)
  assert.ok(r.every((x) => x && x.includes('/politique/')))
})

test('thème à 1 fond, 3 scènes : 1 du thème puis 2 du premier voisin, sans doublon', () => {
  const nb = NEIGHBOURS.politique[0]
  const bank = [f('politique', 1), f(nb, 1), f(nb, 2), f(nb, 3)]
  const r = run({ scenes: scenes(3), theme: 'politique', bank })
  assert.equal(r[0], bank[0].file)
  assert.ok(r[1].includes(`/${nb}/`) && r[2].includes(`/${nb}/`))
  assert.equal(new Set(r).size, 3)
})

test('banque de 2 fonds, 3 scènes : la 3e vaut null', () => {
  const r = run({ scenes: scenes(3), theme: 'politique', bank: [f('politique', 1), f('sport', 1)] })
  assert.equal(r[2], null)
  assert.ok(r[0] && r[1])
})

test('map/locator null ; photos : null avec 2 photos, un fond avec 0', () => {
  const bank = [1, 2, 3, 4].map((i) => f('politique', i))
  const r = run({ scenes: [{ template: 'map' }, { template: 'locator' }, { template: 'photos' }, { template: 'photos' }], photoCounts: [0, 0, 2, 0], theme: 'politique', bank })
  assert.deepEqual(r.map(Boolean), [false, false, false, true])
})

test('un fond dans taken est évité si un autre existe', () => {
  const bank = [f('politique', 1), f('politique', 2)]
  const r = run({ scenes: scenes(1), theme: 'politique', bank, taken: new Set([bank[0].file]) })
  assert.equal(r[0], bank[1].file)
})

test('taken seul fond restant : repris plutôt que null', () => {
  const bank = [f('politique', 1)]
  const r = run({ scenes: scenes(1), theme: 'politique', bank, taken: new Set([bank[0].file]) })
  assert.equal(r[0], bank[0].file)
})

test('rotation : jamais utilisé, puis le plus ancien', () => {
  const [A, B, C] = ['1', '2', '3'].map((i) => f('politique', i))
  const r = run({ scenes: scenes(3), theme: 'politique', bank: [A, B, C], usage: { [A.file]: '2026-11-28', [B.file]: '2026-11-01' } })
  assert.deepEqual(r, [C.file, B.file, A.file])
})

test('recordUsage écrase la date, sans muter', () => {
  const u = { a: '2026-11-01' }
  const n = recordUsage(u, ['a', 'b', null], '2026-11-29')
  assert.deepEqual(n, { a: '2026-11-29', b: '2026-11-29' })
  assert.deepEqual(u, { a: '2026-11-01' })
})

test('wantsBackdrop : un portrait sans photo prend un fond, avec photo non', async () => {
  const { wantsBackdrop } = await import('../scripts/lib/actu-backdrops.mjs')
  assert.equal(wantsBackdrop({ template: 'portrait' }, 0), true)
  assert.equal(wantsBackdrop({ template: 'portrait' }, 1), false)
})
