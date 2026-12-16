// Les deux barres de navigation — Nav.jsx (accueil, vues) et la coquille des
// pages statiques (brève, Culture, agenda par pays, résumés) — affichent la
// MÊME liste, dans le MÊME ordre, tirée de src/navLinks.js. Elles avaient
// divergé : sur une page Culture manquaient Actualités, Jeux et Réseaux
// (12 nov. 2026).
//
// Depuis le nouvel accueil (28 nov. 2026) : cinq liens, tous vers une PAGE
// (plus aucune ancre de l'accueil), et un bouton « Radio en direct » dans les
// deux barres, que la radio permanente écoute par délégation.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { navLinks } from '../src/navLinks.js'
import { pageShell } from '../scripts/lib/static-shell.mjs'
import { SITES, ALL_LANGS, pathFor, culturePath, musicPath } from '../sites.config.js'
import { BRIEF_STRINGS } from '../src/briefStrings.js'
import { CULTURE_STRINGS } from '../src/cultureStrings.js'

const attendu = (lang) => [
  [pathFor(lang, 'news'), BRIEF_STRINGS[lang].news],
  [culturePath(lang), CULTURE_STRINGS[lang].nav],
  [pathFor(lang, 'agenda'), BRIEF_STRINGS[lang].agenda],
  [pathFor(lang, 'radio'), BRIEF_STRINGS[lang].radioNav],
  [musicPath(lang), BRIEF_STRINGS[lang].music],
  [pathFor(lang, 'games'), BRIEF_STRINGS[lang].games],
]

test('ordre voulu : Actualités, Culture, Agenda, Radio, Musique, Jeux', () => {
  assert.deepEqual(
    navLinks('fr').map(([, label]) => label),
    ['Actualités', 'Culture', 'Agenda', 'Radio', 'Musique', 'Jeux'],
  )
})

test('le même ordre, vers les mêmes pages, dans les sept langues', () => {
  for (const lang of ALL_LANGS) {
    assert.deepEqual(navLinks(lang).map(([h, l]) => [h, l]), attendu(lang), lang)
  }
})

test('aucune ancre : chaque lien mène à une page', () => {
  for (const lang of ALL_LANGS) for (const [href] of navLinks(lang)) assert.doesNotMatch(href, /#/, `${lang} ${href}`)
})

test('chaque page statique porte la liste entière, dans l’ordre, pour chaque langue', () => {
  for (const site of Object.values(SITES)) {
    for (const { lang } of site.pages) {
      const html = pageShell({ siteId: site.id, lang, head: '', cssHref: '/x.css', body: '' })
      const bloc = html.match(/<nav class="brief-nav__links">([\s\S]*?)<\/nav>/)[1]
      const hrefs = [...bloc.matchAll(/href="([^"]+)"/g)].map((m) => m[1])
      assert.deepEqual(hrefs, navLinks(lang).map(([h]) => h), `${site.id}/${lang}`)
    }
  }
})

test('les pages statiques portent le bouton « Radio en direct »', () => {
  for (const site of Object.values(SITES)) {
    for (const { lang } of site.pages) {
      const html = pageShell({ siteId: site.id, lang, head: '', cssHref: '/x.css', body: '' })
      const btn = html.match(/<button[^>]*data-radio-toggle[^>]*>/)
      assert.ok(btn, `${site.id}/${lang}`)
      assert.match(btn[0], /type="button"/)
      assert.ok(btn[0].includes(`aria-label="${BRIEF_STRINGS[lang].radioLive}"`), `${site.id}/${lang}`)
    }
  }
})

test('Nav.jsx ne garde aucune liste de liens à lui, et porte le bouton radio', () => {
  const src = readFileSync(new URL('../src/components/Nav.jsx', import.meta.url), 'utf-8')
  assert.match(src, /navLinks\(lang\)/)
  assert.doesNotMatch(src, /t\('nav\.(radio|news|agenda|games|social)'\)/)
  assert.match(src, /data-radio-toggle/)
  // Le bouton n'a AUCUN gestionnaire React : la radio permanente l'écoute par
  // délégation sur document, pour qu'il marche aussi sur les pages statiques.
  const btn = src.match(/<button[^>]*?data-radio-toggle[\s\S]*?>/)[0]
  assert.doesNotMatch(btn, /onClick/)
})

test('tous les libellés existent dans chaque langue', () => {
  for (const lang of ALL_LANGS) {
    for (const [, label] of navLinks(lang)) assert.ok(label?.trim(), `${lang} : ${label}`)
    assert.ok(BRIEF_STRINGS[lang].radioLive?.trim(), `${lang} radioLive`)
  }
})
