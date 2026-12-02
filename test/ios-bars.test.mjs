// Safari iOS 26 peint la page SOUS ses propres zones : la barre d'état en haut, la barre
// d'adresse flottante en bas. Sans prolongement, la barre radio et le menu y flottent comme
// deux bandes détachées, les articles défilant dessous (capture iPhone, 2 déc. 2026).
// Chacun prolonge donc son fond hors de l'écran ; sur Android ce prolongement reste invisible.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8')
const rule = (sel) => {
  const i = css.indexOf(`\n${sel} {`)
  assert.ok(i >= 0, `règle ${sel} absente`)
  return css.slice(i, css.indexOf('}', i))
}

test("la barre radio prolonge son fond sous le bas de l'écran", () => {
  const r = rule('.rbar::after')
  assert.match(r, /position: absolute/)
  assert.match(r, /top: 100%/)
  assert.match(r, /background: inherit/)
  assert.match(r, /pointer-events: none/)
})

test("le menu prolonge son fond au-dessus du haut de l'écran", () => {
  const r = rule('.nav::before')
  assert.match(r, /position: absolute/)
  assert.match(r, /bottom: 100%/)
  assert.match(r, /background: inherit/)
  assert.match(r, /pointer-events: none/)
})
