import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { ALL_LANGS, ALL_VIEWS, NEWS_RUBRICS, urlFor, pageUrl } from '../sites.config.js'

// Changer de langue garde la page : /radio/ → /hy/radio/, /agenda/ → /events/,
// /actualites/politique/ → /news/politics/. Les pages statiques (brève,
// Culture) le font par langHrefsFor ; le sélecteur React doit faire de même.
// Revenir à LANG_URL renverrait chaque lecteur à l'accueil, sans qu'aucun
// build ni contrôle ne tombe.
// Node ne sait pas importer du JSX : on lit Nav.jsx comme du texte.
test('le sélecteur de langue de Nav.jsx vise la même vue, et la même rubrique', async () => {
  const src = await readFile(new URL('../src/components/Nav.jsx', import.meta.url), 'utf-8')
  assert.match(src, /href=\{pageUrl\(l\.code, view, rubric\)\}/)
  assert.match(src, /const rubric = view === 'news' \? newsRubricFromPath\(SITE_ID, window\.location\.pathname\) : null/)
  assert.doesNotMatch(src, /LANG_URL/)
})

// La condition qui rend ce lien sûr : chaque vue, et chaque rubrique de la vue
// news, existe dans chaque langue. Une page réservée à certaines langues
// demanderait un repli, comme langHrefsFor.
test('chaque vue et chaque rubrique existent dans chaque langue', () => {
  for (const view of ALL_VIEWS) for (const l of ALL_LANGS) assert.ok(urlFor(l, view), `${view}/${l}`)
  for (const r of NEWS_RUBRICS) for (const l of ALL_LANGS) assert.ok(pageUrl(l, 'news', r), `news/${r}/${l}`)
})
