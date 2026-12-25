// Invariant gardé : la CLI robot-paths-check lit des chemins (un par ligne)
// sur l'entrée standard et sort en 1 en nommant chaque chemin hors de la
// liste blanche ; `--culture` restreint à src/data/culture/. Sans réseau.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const CLI = fileURLToPath(new URL('../scripts/robot-paths-check.mjs', import.meta.url))
const lancer = (args, entree) => spawnSync(process.execPath, [CLI, ...args], { input: entree, encoding: 'utf8' })

test('--culture : une PR sous src/data/culture/ passe', () => {
  const r = lancer(['--culture'], 'src/data/culture/duduk/fr.md\nsrc/data/culture/duduk/meta.json\n')
  assert.equal(r.status, 0, r.stderr)
})

test('--culture : un script ou un fichier de données hors culture est refusé et nommé', () => {
  const r = lancer(['--culture'], 'src/data/culture/duduk/fr.md\nscripts/x.mjs\r\nsrc/data/news.json\n')
  assert.equal(r.status, 1)
  assert.deepEqual(r.stderr.trim().split('\n'), ['scripts/x.mjs', 'src/data/news.json'])
})

test('sans option : la liste du robot (public/cc/x.html refusé)', () => {
  assert.equal(lancer([], 'src/data/news.json\npublic/cc/a.webp\n').status, 0)
  const r = lancer([], 'public/cc/x.html\n')
  assert.equal(r.status, 1)
  assert.equal(r.stderr.trim(), 'public/cc/x.html')
})

test('entrée vide : rien à refuser', () => {
  assert.equal(lancer(['--culture'], '').status, 0)
})

test('option inconnue : refus, jamais un passage par défaut', () => {
  const r = lancer(['--cultur'], 'src/data/culture/a.md\n')
  assert.equal(r.status, 2)
})
