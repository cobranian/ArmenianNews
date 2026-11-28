import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BLOC_LANGS } from './helpers/i18n-blocks.mjs'

// Maillage interne (audit SEO du 21 août 2026). L'accueil portait 264 liens
// sortants pour DEUX liens vers ses propres pages piliers, la nav n'était faite
// que d'ancres, et /radio/ ne liait jamais /agenda/ (ni l'inverse). Ces tests
// lisent les composants COMME DU TEXTE (Node ne sait pas importer du JSX) et
// gardent les trois endroits qui relient désormais les pages entre elles.

const lire = (p) => readFileSync(new URL(p, import.meta.url), 'utf-8')
const i18n = lire('../src/i18n.jsx')

test('le pied de page lie les trois pages du site, dans la langue de la page', () => {
  const src = lire('../src/components/Footer.jsx')
  assert.match(src, /pathFor\(lang, 'home'\)/)
  assert.match(src, /pathFor\(lang, 'news'\)/)
  assert.match(src, /pathFor\(lang, 'radio'\)/)
  assert.match(src, /pathFor\(lang, 'agenda'\)/)
  assert.match(src, /className="footer__pages"/)
  // Les ancres portent le <title> des vues, pas un libellé maison.
  assert.match(src, /VIEW_SEO\.radio\[lang\]\.title/)
  assert.match(src, /VIEW_SEO\.agenda\[lang\]\.title/)
  assert.match(src, /VIEW_SEO\.news\[lang\]\.title/)
})

// Depuis le nouvel accueil (28 nov. 2026), plus aucune ancre, même sur
// l'accueil : la section Radio n'y est plus, et Actualités a sa page.
test('la nav mène aux pages piliers et non aux ancres, sur toutes les pages', () => {
  const src = lire('../src/navLinks.js')
  assert.match(src, /pathFor\(lang, 'news'\)/)
  assert.match(src, /pathFor\(lang, 'radio'\)/)
  assert.match(src, /pathFor\(lang, 'agenda'\)/)
  assert.doesNotMatch(src, /'#/)
  assert.match(lire('../src/components/Nav.jsx'), /navLinks\(lang\)/)
})

test('radio ⇄ agenda : chaque page pilier lie l’autre', () => {
  const radio = lire('../src/components/RadioPage.jsx')
  const agenda = lire('../src/components/AgendaPage.jsx')
  assert.match(radio, /pathFor\(lang, 'agenda'\)/)
  assert.match(radio, /VIEW_SEO\.agenda\[lang\]\.title/)
  assert.match(agenda, /pathFor\(lang, 'radio'\)/)
  assert.match(agenda, /VIEW_SEO\.radio\[lang\]\.title/)
})

test('les trois chaînes du maillage existent dans chaque langue', () => {
  // `t()` retombe sur le français en silence : une clé oubliée dans un bloc
  // afficherait « Pages du site » sur la page russe.
  for (const key of ['footer.pages', 'footer.home', 'viewpage.also']) {
    const n = (i18n.match(new RegExp(`'${key.replace('.', '\\.')}': '`, 'g')) || []).length
    assert.equal(n, BLOC_LANGS.length, `${key} : ${n} déclaration(s), attendu ${BLOC_LANGS.length}`)
  }
})

test('les cartes d’actualité n’annoncent pas trois fois le même lien', () => {
  const src = lire('../src/components/NewsBrowser.jsx')
  // Le lien-image est retiré de l'arbre d'accessibilité et du parcours
  // clavier ; le lien de la source porte la cible en aria-label, qui
  // COMMENCE par le texte visible (le nom de la source) : un nom accessible
  // qui ne contient pas ce qu'on lit déroute la commande vocale (WCAG 2.5.3).
  assert.match(src, /className=\{`card__media[\s\S]{0,200}aria-hidden="true"[\s\S]{0,40}tabIndex=\{-1\}/)
  assert.match(src, /className="card__more"[\s\S]{0,200}aria-label=\{item\.title \? `\$\{sourceName\} — \$\{item\.title\}`/)
  assert.match(src, /\{sourceName\}\s*<\/a>/)
})

test('les cartes de l’agenda de l’accueil sont des h3 sous le h2 de section', () => {
  assert.match(lire('../src/components/Agenda.jsx'), /<h3 className="agenda-card__title">/)
  assert.doesNotMatch(lire('../src/components/Agenda.jsx'), /<h4/)
})
