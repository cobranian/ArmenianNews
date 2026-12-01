import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

// Node ne sait pas importer du JSX : on lit les composants comme du texte,
// comme test/img-lazy.test.mjs. Une page sans lien interne ne circule pas.
// La barre de navigation ne lie plus la brève depuis le nouvel accueil
// (28 nov. 2026 : Actualités, Culture, Agenda, Radio, Jeux) ; ses liens
// entrants sont le pied de page, la 404, et le bloc de tête de l'accueil
// de/it (BriefLead).
for (const f of ['components/Footer.jsx', 'components/BriefLead.jsx']) {
  test(`${f} lie la brève`, async () => {
    const src = await readFile(new URL(`../src/${f}`, import.meta.url), 'utf-8')
    assert.match(src, /briefPath\(lang/)
  })
}
test('le pied de page nomme la brève par son titre', async () => {
  const src = await readFile(new URL('../src/components/Footer.jsx', import.meta.url), 'utf-8')
  assert.match(src, /BRIEF_STRINGS\[lang\]/)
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
