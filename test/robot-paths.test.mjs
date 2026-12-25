// Invariant : le robot horaire ne peut faire entrer dans main que des fichiers
// de données (dossiers et extensions de la liste blanche). Tout code, workflow
// ou page servable (public/cc/x.html) est refusé ; une suppression sous un
// dossier de données est permise ; un renommage compte ses deux chemins.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkPaths, ROBOT_ALLOW, CULTURE_ALLOW } from '../scripts/lib/robot-paths.mjs'

test('données permises', () => {
  assert.deepEqual(checkPaths([{ status: 'M', path: 'src/data/news.json' }, { status: 'A', path: 'public/cc/a.webp' }, { status: 'A', path: 'public/da/b.JPG' }]), { ok: true, refused: [] })
})
test('code refusé', () => {
  assert.deepEqual(checkPaths([{ status: 'M', path: 'scripts/scrape.mjs' }, { status: 'M', path: '.github/workflows/hourly.yml' }]).refused, ['.github/workflows/hourly.yml', 'scripts/scrape.mjs'])
})
test('public/cc/x.html refusé (servi sous le domaine)', () => {
  assert.equal(checkPaths([{ status: 'A', path: 'public/cc/x.html' }]).ok, false)
})
test('src/data/x.js refusé', () => { assert.equal(checkPaths([{ status: 'A', path: 'src/data/x.js' }]).ok, false) })
test('suppression permise sous un dossier de données', () => { assert.equal(checkPaths([{ status: 'D', path: 'src/data/old.bin' }]).ok, true) })
test('suppression hors dossier de données refusée', () => { assert.equal(checkPaths([{ status: 'D', path: 'scripts/a.mjs' }]).ok, false) })
test('renommage : les deux chemins comptent', () => {
  assert.equal(checkPaths([{ status: 'R', from: 'scripts/a.mjs', path: 'src/data/a.json' }]).ok, false)
  assert.equal(checkPaths([{ status: 'R', from: 'src/data/a.json', path: 'scripts/a.mjs' }]).ok, false)
  assert.equal(checkPaths([{ status: 'R', from: 'src/data/a.bin', path: 'src/data/a.json' }]).ok, true)
})
test('traversée et préfixe trompeur refusés', () => {
  assert.equal(checkPaths([{ status: 'A', path: 'src/data/../../scripts/x.json' }]).ok, false)
  assert.equal(checkPaths([{ status: 'A', path: 'src/database/x.json' }]).ok, false)
  assert.equal(checkPaths([{ status: 'A', path: '/src/data/x.json' }]).ok, false)
})
test('culture : hors de src/data/culture refusé', () => {
  assert.equal(checkPaths([{ status: 'M', path: 'src/data/news.json' }], CULTURE_ALLOW).ok, false)
  assert.equal(checkPaths([{ status: 'A', path: 'src/data/culture/x/fr.md' }], CULTURE_ALLOW).ok, true)
})
test('les tables portent les valeurs convenues', () => {
  assert.deepEqual(ROBOT_ALLOW['src/data/'], ['.json', '.md', '.webp', '.jpg', '.jpeg', '.png'])
  assert.deepEqual(ROBOT_ALLOW['public/cc/'], ['.webp', '.jpg', '.jpeg', '.png', '.gif'])
  assert.deepEqual(ROBOT_ALLOW['public/da/'], ['.webp', '.jpg', '.jpeg', '.png', '.gif'])
})
