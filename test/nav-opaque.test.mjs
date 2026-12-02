// Safari iOS 26 peint la zone sous sa barre d'adresse de la couleur d'un menu collant
// OPAQUE ; un menu translucide ou flouté y laisse voir les articles qui défilent.
// Mesuré sur iPhone le 3 déc. 2026 (page d'essai locale, barres de Safari dépliées) :
// menu opaque = zone unie, comme rts.ch et bbc.com ; menu à 80 % + flou = texte visible.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8')
const rules = (sel) => css.split(`\n${sel} {`).slice(1).map((s) => s.slice(0, s.indexOf('}')))

test('le menu collant est opaque, sans flou', () => {
  const [nav] = rules('.nav')
  assert.ok(nav, 'règle .nav absente')
  assert.match(nav, /background: var\(--basalt\);/)
  assert.doesNotMatch(nav, /backdrop-filter/)
})

test('aucun thème ne lui rend un fond translucide', () => {
  for (const r of [...rules(".nav"), ...rules("[data-theme='light'] .nav")]) assert.doesNotMatch(r, /rgba\(/)
})
