// Safari iOS 26 ne prolonge sous ses barres (barre d'état, barre d'adresse) la couleur
// du menu et de la barre radio que s'il les voit au bord de l'écran. Un calque FIXE
// plein écran par-dessus tout — la texture de grain `body::before`, à 4 % — les lui
// masquait : les articles restaient visibles sous les barres, menu opaque ou non.
// Mesuré sur iPhone le 3 déc. 2026 : calque retiré = zone des boutons de Safari unie.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8')

test('aucun calque fixe ne recouvre body', () => {
  for (const sel of ['body::before', 'body::after', 'html::before', 'html::after']) {
    assert.ok(!css.includes('\n' + sel + ' {') && !css.includes("[data-theme='light'] " + sel + ' {'), sel + ' présent')
  }
})
