// test/prerender-local.test.mjs
//
// Le prérendu et le contrôle d'hydratation n'attendent AUCUN serveur extérieur :
// ils attendent le silence du réseau (networkidle0), et une image servie à 5 Ko/s
// par wsrv.nl (1er déc. 2026) faisait échouer les 105 pages.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { localOnly } from '../scripts/lib/local-only.mjs'

const lire = (f) => readFileSync(new URL(f, import.meta.url), 'utf8')
test('localOnly : seules les requêtes du serveur local (et data:/blob:) passent', async () => {
  let on
  await localOnly({ setRequestInterception: async () => {}, on: (_e, f) => (on = f) }, 'http://127.0.0.1:4174')
  const got = (url) => { let r; on({ url: () => url, continue: () => (r = 'passe'), abort: () => (r = 'coupée') }); return r }
  assert.equal(got('http://127.0.0.1:4174/assets/a.js'), 'passe')
  assert.equal(got('data:image/png;base64,x'), 'passe')
  assert.equal(got('https://wsrv.nl/?url=x'), 'coupée')
  assert.equal(got('http://127.0.0.1:41745/'), 'coupée')
})
for (const s of ['prerender', 'hydration-check'])
  test(s + ' : branché avant la navigation', () => {
    const t = lire('../scripts/' + s + '.mjs')
    assert.ok(t.indexOf('await localOnly(tab, origin)') > 0 && t.indexOf('await localOnly(tab, origin)') < t.indexOf('tab.goto('))
  })
