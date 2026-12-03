// Les quatre cases Culture de l'accueil ne répètent pas la bande vidéo
// (retouches du 28 nov. 2026, vague 2) : la bande, triée par uploadDate
// décroissant, montre cinq cartes de front sur ordinateur ; les cases prennent
// les quatre articles les plus récents DONT LE SLUG N'EST PAS parmi ces cinq.
// Moins de quatre restants → on complète avec les suivants : jamais de case
// vide. Fonction pure, calculée au build comme au client : aucun écart
// d'hydratation possible.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CULTURE_STRIP, pickCultureCases } from '../src/cultureCases.js'

const art = (slug, date) => ({ slug, date, title: slug })
const vid = (slug) => ({ slug, youtube: `y-${slug}` })
const slugs = (xs) => xs.map((x) => x.slug)

// Décision de Nareg (3 déc.) : la bande garde les 10 dernières vidéos ; les cases prennent automatiquement la suite
// (les quatre articles les plus récents qui ne sont pas dans la bande) — chaque nouvel article décale le tout.
test('la bande garde 10 vidéos ; les cases prennent les quatre articles suivants', () => {
  assert.equal(CULTURE_STRIP, 10)
  const letters = 'abcdefghijklmn'.split('')
  const articles = letters.map((s, k) => art(s, `2026-11-${String(28 - k).padStart(2, '0')}`))
  const videos = letters.slice(0, 11).map(vid)
  // k a une vidéo, mais en 11e position : hors de la bande, donc dans les cases.
  assert.deepEqual(slugs(pickCultureCases(articles, videos)), ['k', 'l', 'm', 'n'])
  // Un nouvel article (et sa vidéo) en tête : tout se décale d'un cran.
  const plus = [art('nouveau', '2026-11-30'), ...articles]
  assert.deepEqual(slugs(pickCultureCases(plus, [vid('nouveau'), ...videos])), ['j', 'k', 'l', 'm'])
})

test('App : la bande Culture montre CULTURE_STRIP vidéos', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.ok(app.includes('<VideoStrip videos={(VIDEOS[lang] ?? []).slice(0, CULTURE_STRIP)} />'))
})

test('ordre : la date de l’article, pas l’ordre reçu', () => {
  const articles = [art('vieux', '2026-01-01'), art('neuf', '2026-11-01'), art('moyen', '2026-06-01')]
  assert.deepEqual(slugs(pickCultureCases(articles, [])), ['neuf', 'moyen', 'vieux'])
})

test('moins de quatre restants : complété par les suivants, jamais de case vide', () => {
  const articles = ['a', 'b', 'c', 'd', 'e', 'f'].map((s, k) => art(s, `2026-11-0${9 - k}`))
  const videos = ['a', 'b', 'c', 'd', 'e'].map(vid)
  const got = pickCultureCases(articles, videos)
  assert.equal(got.length, 4)
  // f est le seul nouveau ; a, b, c (les plus récents des sautés) complètent,
  // l'ensemble rendu dans l'ordre des dates.
  assert.deepEqual(slugs(got), ['a', 'b', 'c', 'f'])
})

test('paramètres n et skip ; listes vides ou absentes', () => {
  const articles = ['a', 'b', 'c'].map((s, k) => art(s, `2026-11-0${9 - k}`))
  assert.deepEqual(slugs(pickCultureCases(articles, [vid('a')], 2, 1)), ['b', 'c'])
  assert.deepEqual(pickCultureCases([], [vid('a')]), [])
  assert.deepEqual(pickCultureCases(undefined, undefined), [])
  assert.equal(pickCultureCases(articles, undefined).length, 3, 'moins de quatre articles en tout : tous')
})

test('à date égale, l’ordre reçu départage (tri stable)', () => {
  const articles = [art('x', '2026-11-01'), art('y', '2026-11-01'), art('z', '2026-11-01')]
  assert.deepEqual(slugs(pickCultureCases(articles, [])), ['x', 'y', 'z'])
})
