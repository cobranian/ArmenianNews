// Les quatre cases Culture de l'accueil ne répètent pas la bande vidéo
// (retouches du 28 nov. 2026, vague 2) : la bande, triée par uploadDate
// décroissant, montre cinq cartes de front sur ordinateur ; les cases prennent
// les quatre articles les plus récents DONT LE SLUG N'EST PAS parmi ces cinq.
// Moins de quatre restants → on complète avec les suivants : jamais de case
// vide. Fonction pure, calculée au build comme au client : aucun écart
// d'hydratation possible.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pickCultureCases } from '../src/cultureCases.js'

const art = (slug, date) => ({ slug, date, title: slug })
const vid = (slug) => ({ slug, youtube: `y-${slug}` })
const slugs = (xs) => xs.map((x) => x.slug)

test('les cinq premières vidéos sont sautées, les quatre plus récents restants retenus', () => {
  const articles = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map((s, k) => art(s, `2026-11-${String(20 - k).padStart(2, '0')}`))
  const videos = ['a', 'b', 'c', 'd', 'e', 'f'].map(vid)
  // f a une vidéo, mais en 6e position : invisible sur ordinateur, gardé.
  assert.deepEqual(slugs(pickCultureCases(articles, videos)), ['f', 'g', 'h', 'i'])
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
