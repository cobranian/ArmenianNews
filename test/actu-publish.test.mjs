// Garde : la publication manuelle des vidéos d'actualité (scripts/actu-publish.mjs, plan 3 tâche 2). planPublish est
// pur : les lectures de fichiers sont injectées. Tout ou rien : un fichier manquant n'envoie aucune vidéo.
import test from 'node:test'
import assert from 'node:assert/strict'
import { planPublish } from '../scripts/actu-publish.mjs'

const NOW = '2026-12-02T12:00:00.000Z'
const BASE = 'https://pub-ba8640b1997b4284bc49adf922c5b398.r2.dev'
const fiche = key => ({ key, rubric: 'armenie', title: `Titre ${key}`, sources: [{ id: 'a1', url: 'https://armenpress.am/1', source: 'armenpress' }] })
const fs = (missing = []) => ({
  exists: p => !missing.some(m => p.split(/[\\/]/).join('/').endsWith(m)),
  readJson: p => (p.endsWith('fiche.json') ? fiche(p.split(/[\\/]/).at(-2)) : { scenes: [{ title: 'Titre ru' }] }),
  durationOf: () => 49.6,
})
const opts = (over = {}) => ({ date: '2026-12-02', lang: 'fr', keys: ['a', 'b', 'c'], outDir: '/out', dataDir: '/data', base: BASE, nowIso: NOW, ...fs(), ...over })

test('3 clés complètes → 3 entrées, 6 envois, adresses R2', () => {
  const r = planPublish(opts())
  assert.deepEqual(r.problems, [])
  assert.equal(r.entries.length, 3)
  assert.equal(r.uploads.length, 6)
  const a = r.entries[0]
  assert.deepEqual(a, {
    id: '2026-12-02/a-fr',
    lang: 'fr',
    date: NOW,
    rubrique: 'armenie',
    title: 'Titre a',
    duration: 50,
    src: `${BASE}/actu/2026-12-02/a-fr.mp4`,
    poster: `${BASE}/actu/2026-12-02/a-fr.jpg`,
    sources: [{ source: 'armenpress', url: 'https://armenpress.am/1' }],
  })
  assert.deepEqual(r.uploads.slice(0, 2).map(u => [u.key, u.contentType]), [['actu/2026-12-02/a-fr.mp4', 'video/mp4'], ['actu/2026-12-02/a-fr.jpg', 'image/jpeg']])
})

test('une vidéo absente → aucun envoi (tout ou rien)', () => {
  const r = planPublish(opts(fs(['b-fr.mp4'])))
  assert.ok(r.problems.some(p => /b-fr\.mp4/.test(p)))
  assert.deepEqual(r.entries, [])
  assert.deepEqual(r.uploads, [])
})

test('affiche ou fiche absente → refus', () => {
  assert.ok(planPublish(opts(fs(['c-fr.jpg']))).problems.length)
  assert.ok(planPublish(opts(fs(['b/fiche.json']))).problems.length)
})

test('1 à 5 clés seulement ; adresse https obligatoire', () => {
  assert.ok(planPublish(opts({ keys: [] })).problems.some(p => /1 à 5/.test(p)))
  assert.ok(planPublish(opts({ keys: ['a', 'b', 'c', 'd', 'e', 'f'] })).problems.some(p => /1 à 5/.test(p)))
  assert.ok(planPublish(opts({ base: 'http://pub-ba8640b1997b4284bc49adf922c5b398.r2.dev' })).problems.some(p => /https/.test(p)))
  assert.ok(planPublish(opts({ base: undefined })).problems.some(p => /ACTU_VIDEO_BASE/.test(p)))
})

test('hors français, le titre vient de la 1re scène du script de la langue', () => {
  assert.equal(planPublish(opts({ lang: 'ru' })).entries[0].title, 'Titre ru')
})

// Revue finale #4 : une vidéo corrigée garde la même clé R2 ; « immutable » la ferait servir 7 jours périmée.
test('envois : jamais « immutable », cache court', () => {
  for (const u of planPublish(opts()).uploads) {
    assert.doesNotMatch(u.cacheControl, /immutable/)
    assert.match(u.cacheControl, /max-age=3600\b/)
  }
})

test('ACTU_VIDEO_BASE : seul l’hôte déclaré dans la CSP est accepté', async () => {
  const { ACTU_VIDEO_HOST } = await import('../scripts/lib/actu-videos.mjs')
  assert.deepEqual(planPublish(opts({ base: ACTU_VIDEO_HOST })).problems, [])
  assert.ok(planPublish(opts({ base: 'https://pub-autre.r2.dev' })).problems.some(p => /CSP/.test(p)))
})
