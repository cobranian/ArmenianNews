import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

// Node ne sait pas importer du JSX : on lit les composants comme du texte,
// comme test/img-lazy.test.mjs. Une page sans lien interne ne circule pas.
// Depuis le 4 déc. 2026 (demande de Nareg), la brève est une rubrique
// d'Actualités : « Résumé » dans la barre des rubriques, React comme statique.
// Le pied de page et l'accueil de/it ne la lient plus ; la 404 si.
test('la barre des rubriques lie la brève, juste après « À la une »', async () => {
  const src = await readFile(new URL('../src/components/RubricBar.jsx', import.meta.url), 'utf-8')
  assert.match(src, /\['une', newsPath\(lang\)[^\n]*\n\s*\['resume', briefPath\(lang\), BRIEF_STRINGS\[lang\]\.rubric\]/)
})
test('le pied de page ne lie plus la brève', async () => {
  const src = await readFile(new URL('../src/components/Footer.jsx', import.meta.url), 'utf-8')
  assert.doesNotMatch(src, /briefPath/)
})

test('chaque font-family .brief est suivie de son font-size-adjust', async () => {
  const css = await readFile(new URL('../src/styles/global.css', import.meta.url), 'utf-8')
  const block = css.slice(css.indexOf('/* === Brève quotidienne'))
  assert.ok(block.length > 100, 'bloc de la brève présent')
  const lines = block.split('\n')
  lines.forEach((l, i) => {
    const m = l.match(/font-family: var\(--font-(display|body|mono)\)/)
    if (!m) return
    const fsa = { display: 'display', body: 'body', mono: 'util' }[m[1]]
    assert.match(lines[i + 1], new RegExp(`font-size-adjust: var\\(--fsa-${fsa}\\)`), `ligne ${i}`)
  })
})
