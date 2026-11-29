// La vue agenda (/agenda/, /events/…) reprend en tête le carrousel de
// l'accueil (Agenda.jsx), au-dessus de la liste complète par pays. Trois
// choses ne doivent pas suivre le carrousel sur cette page : le lien vers
// /agenda/ (elle se lierait à elle-même), l'ouverture de la visionneuse par
// l'ancre #e-… (ici l'ancre désigne le <li> de la liste), et un second graphe
// `Event` (un seul, celui d'agendaJsonLd — CLAUDE.md, « Le graphe Event de
// l'agenda »). L'accueil, lui, garde son carrousel tel quel.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const lire = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf-8')

test('la vue agenda pose le carrousel avant la liste, sans lien vers soi ni ancre', () => {
  const page = lire('../src/components/AgendaPage.jsx')
  const carousel = page.indexOf('<Agenda more={false} fromHash={false} head={false} />')
  assert.ok(carousel > 0, 'carrousel absent de la vue agenda')
  // Ordre voulu : h1, carrousel aussitôt, puis l'introduction et le compte, puis la liste.
  assert.ok(page.indexOf('<h1 ') < carousel, 'le h1 reste le premier titre de la page')
  assert.ok(carousel < page.indexOf("t('agenda.page.intro')"), 'le carrousel précède l’introduction')
  assert.ok(carousel < page.indexOf("t('agenda.page.count')"), 'le carrousel précède le compte')
  assert.ok(carousel < page.indexOf('{parPays.map('), 'le carrousel doit précéder la liste')
  // La liste garde son titre distinct (h2), les pays et les événements suivent.
  assert.match(page, /<SectionHead title=\{t\('agenda\.more'\)\} \/>/)
  assert.match(page, /<h3 className="section__title">/)
  assert.match(page, /<h4 className="agenda-list__title">/)
  // Un seul graphe Event : celui de la page.
  assert.equal((page.match(/agendaJsonLd\(/g) || []).length, 1)
})

test('le carrousel : lien et ancre activables, aucun JSON-LD', () => {
  const src = lire('../src/components/Agenda.jsx')
  assert.match(src, /export function Agenda\(\{ more = true, fromHash = true, head = true \}\)/)
  // Sans en-tête (vue agenda) : pas de second titre visible sous le h1, mais un
  // h2 masqué garde les h3 des cartes dans le plan.
  assert.match(src, /\{head \? \(\s*<SectionHead[\s\S]*?\) : \(\s*<h2 className="visually-hidden">\{t\('agenda\.title'\)\}<\/h2>/)
  assert.match(src, /\{more && \(\s*<p className="section__more">/)
  assert.match(src, /const m = fromHash && \/\^#\(e-/)
  assert.doesNotMatch(src, /ld\+json|agendaJsonLd/)
  // Un seul id="agenda" : celui de la section du carrousel.
  assert.equal((src.match(/id="agenda"/g) || []).length, 1)
  assert.doesNotMatch(lire('../src/components/AgendaPage.jsx'), /id="agenda"/)
})

test('l’accueil garde son carrousel avec lien et ancre', () => {
  assert.match(lire('../src/App.jsx'), /<Agenda \/>/)
})
