// Garde : scripts/actu-edition.mjs n'est pas exécutable hors réseau ; on vérifie donc statiquement que chaque
// fonction des modules scripts/lib/actu-*.mjs qu'il APPELLE est bien importée (un import retiré sans son appel
// refusait tous les sujets en « X is not defined », sans qu'aucun autre test ne tombe).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const src = readFileSync(new URL('../scripts/actu-edition.mjs', import.meta.url), 'utf8')
const libs = readdirSync(new URL('../scripts/lib/', import.meta.url)).filter((f) => /^actu-.*\.mjs$/.test(f))

test('actu-edition : toute fonction des libs actu appelée est importée', async () => {
  const imported = new Set([...src.matchAll(/import\s*\{([^}]*)\}\s*from/g)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(/\s+as\s+/).pop())))
  const code = src.replace(/^\s*(\/\/.*|import .*)$/gm, '')
  for (const f of libs) {
    const mod = await import(`../scripts/lib/${f}`)
    for (const name of Object.keys(mod)) {
      if (typeof mod[name] !== 'function') continue
      const called = new RegExp('(?<![\\w.])' + name + '\\(').test(code)
      if (called) assert.ok(imported.has(name), `${name} est appelé dans actu-edition.mjs mais n'est pas importé`)
    }
  }
  assert.ok(!/mapsInWindow\(/.test(code), 'mapsInWindow ne doit plus être appelé par l’édition')
  assert.ok(/placeScenes\(/.test(code))
})
