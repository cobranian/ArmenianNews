import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { articleId } from '../src/articleId.js'
import { newsArticles, pickUne, pickReady, inRubric } from '../src/newsFeed.js'
import { EXTRA_FEEDS } from '../src/newsLangs.js'
import { RUBRICS } from '../src/rubrics.js'
import { listArticles } from '../scripts/lib/article-resumes.mjs'
import {
  NEWS_SLUGS,
  NEWS_RUBRIC_SLUGS,
  ALL_LANGS,
  ALL_VIEWS,
  VIEWS,
  BRIEF_SLUGS,
  CULTURE_SLUGS,
  newsUrl,
  newsPath,
  articleUrl,
  articlePath,
  newsRubricFromPath,
  viewFromPath,
} from '../sites.config.js'

// Garde la couche de données de la nouvelle accueil : ids d'article stables
// (Node = navigateur), « À la une » à une rubrique près, slugs sans collision.

const news = JSON.parse(readFileSync(new URL('../src/data/news.json', import.meta.url), 'utf-8'))

test('articleId : stable, 10 caractères [0-9a-z]', () => {
  const u = 'https://armenpress.am/fr/article/1234567'
  assert.equal(articleId(u), articleId(u))
  assert.match(articleId(u), /^[0-9a-z]{10}$/)
  assert.match(articleId(''), /^[0-9a-z]{10}$/)
})

test('articleId : aucune collision sur les URL réelles', () => {
  const urls = [...new Set(listArticles(news).map((a) => a.url))].slice(0, 2000)
  assert.ok(urls.length > 100, `trop peu d'URL : ${urls.length}`)
  const ids = new Set(urls.map(articleId))
  assert.equal(ids.size, urls.length)
})

const NUM = /armenpress\.am\/(?:fr|en)\/article\/(\d+)/

test('newsArticles de : armenpress en, sauf si le fr du même numéro est là', () => {
  const list = newsArticles(news, 'de')
  const fr = new Set(list.filter((a) => /armenpress\.am\/fr\/article\//.test(a.url)).map((a) => a.url.match(NUM)[1]))
  const en = list.filter((a) => /armenpress\.am\/en\/article\//.test(a.url))
  assert.ok(en.length > 0, 'aucun article anglais dans le fil de')
  for (const a of en) assert.ok(!fr.has(a.url.match(NUM)[1]), a.url)
  assert.ok(en.every((a) => a.source === 'armenpress' && a.lang === 'en'))
})

test('newsArticles fr : aucune édition anglaise', () => {
  const list = newsArticles(news, 'fr')
  assert.ok(list.length > 0)
  assert.ok(!list.some((a) => /armenpress\.am\/en\//.test(a.url)))
})

test('newsArticles : forme, unicité des URL, tri décroissant, non datés en dernier', () => {
  const list = newsArticles(news, 'fr')
  assert.equal(new Set(list.map((a) => a.url)).size, list.length)
  for (const a of list) {
    assert.match(a.id, /^[0-9a-z]{10}$/)
    assert.ok(RUBRICS.includes(a.rubric), a.rubric)
  }
  let undated = false
  let last = Infinity
  for (const a of list) {
    if (!a.date) undated = true
    else {
      assert.ok(!undated, 'article daté après un non daté')
      const t = Date.parse(a.date)
      assert.ok(t <= last)
      last = t
    }
  }
})

test('EXTRA_FEEDS', () => {
  assert.deepEqual(EXTRA_FEEDS, { de: [['armenpress', 'en']], it: [['armenpress', 'en']] })
})

const art = (i, rubric, image = 'x.jpg') => ({
  id: `id${i}`, url: `u${i}`, title: `t${i}`, image, date: `2026-11-${String(10 + i).padStart(2, '0')}`, rubric, source: 's', lang: 'fr',
})

test('pickUne : une rubrique une fois, jamais sans image', () => {
  const list = [
    art(20, 'politique', null),
    ...Array.from({ length: 10 }, (_, i) => art(i + 1, 'politique')),
    art(0, 'sports'),
  ]
  const une = pickUne(list)
  assert.equal(une.length, 2)
  assert.deepEqual(une.map((a) => a.rubric).sort(), ['politique', 'sports'])
  assert.ok(une.every((a) => a.image))
  assert.equal(une.find((a) => a.rubric === 'politique').id, 'id1')
})

test('pickUne : plafonné à n', () => {
  const list = RUBRICS.map((r, i) => art(i, r))
  assert.equal(pickUne(list, 3).length, 3)
  assert.equal(pickUne(list).length, 6)
})

const at = (h, rubric, resumed) => ({ ...art(1, rubric), id: rubric + h, date: new Date(Date.UTC(2026, 10, 28, 20 - h)).toISOString(), resumed })

// Une carte de la une menait à une page sans résumé (35 sur 42, 1er déc. 2026).
test('pickUne : dans une rubrique, l’article résumé passe devant, s’il a moins de 12 h de retard', () => {
  const ids = (l) => pickUne(l).map((a) => a.id)
  assert.deepEqual(ids([at(0, 'sports', false), at(1, 'monde', true), at(3, 'sports', true)]), ['monde1', 'sports3'])
  assert.deepEqual(ids([at(0, 'sports', false), at(14, 'sports', true)]), ['sports0'], 'trop vieux : le plus récent')
  assert.deepEqual(pickUne([at(0, 'sports', false), at(1, 'monde', true)], 1).map((a) => a.id), ['monde1'], 'une rubrique résumée d’abord')
})

test('pickReady : résumés d’abord, puis le reste, dans l’ordre du fil ; sans résumé du tout, les plus récents', () => {
  const l = [at(0, 'sports', false), at(1, 'sports', true), at(2, 'sports', false), at(3, 'sports', true)]
  assert.deepEqual(pickReady(l, 3).map((a) => a.id), ['sports0', 'sports1', 'sports3'])
  assert.deepEqual(pickReady(l.map((a) => ({ ...a, resumed: false })), 2).map((a) => a.id), ['sports0', 'sports1'])
})

test('newsArticles : resumed selon la langue de la page', () => {
  const one = { armenews: [{ key: 'sports', articles: [{ url: 'https://www.armenews.com/a', title: 'A', resumed: ['fr', 'it'] }] }] }
  const r = (l) => newsArticles(one, l).map((a) => a.resumed)
  const all = ['fr', 'de', 'it'].map(r)
  if (all[0].length) assert.deepEqual(all, [[true], [false], [true]])
})

test('inRubric', () => {
  const list = [art(1, 'sports'), art(2, 'monde')]
  assert.deepEqual(inRubric(list, 'monde').map((a) => a.id), ['id2'])
})

test('adresses de la vue news et de ses rubriques', () => {
  assert.equal(newsUrl('de', 'economie'), 'https://armenieinfo.ch/de/nachrichten/wirtschaft/')
  assert.equal(newsUrl('fr'), 'https://armenieinfo.ch/actualites/')
  assert.equal(newsPath('hy', 'politique'), '/hy/news/politics/')
  assert.equal(articleUrl('en', 'abcdefghij'), 'https://armenianews.org/news/abcdefghij/')
  assert.equal(articlePath('it', 'abcdefghij'), '/it/notizie/abcdefghij/')
})

test('newsRubricFromPath', () => {
  assert.equal(newsRubricFromPath('org', '/hy/news/politics/'), 'politique')
  assert.equal(newsRubricFromPath('org', '/hy/news/politics'), 'politique')
  assert.equal(newsRubricFromPath('ch', '/actualites/'), null)
  assert.equal(newsRubricFromPath('ch', '/de/nachrichten/wirtschaft/'), 'economie')
  assert.equal(newsRubricFromPath('ch', '/radio/'), null)
})

test('viewFromPath : une sous-page de rubrique est la vue news', () => {
  assert.equal(viewFromPath('org', '/hy/news/politics/'), 'news')
})

test('slugs : slash final, aucun slug de rubrique ne vaut un id réel', () => {
  const ids = new Set(listArticles(news).map((a) => articleId(a.url)))
  for (const l of ALL_LANGS) {
    assert.match(NEWS_SLUGS[l], /^[a-z]+\/$/)
    for (const r of RUBRICS) {
      const s = NEWS_RUBRIC_SLUGS[l][r]
      assert.match(s, /^[a-z]+\/$/, `${l}/${r}`)
      // « wirtschaft » (de/economie) a exactement 10 lettres, donc la forme d'un
      // id : le slug est imposé par la table, la garde porte sur les ids réels.
      assert.ok(!ids.has(s.replace('/', '')), `${l}/${r} égale l'id d'un article`)
    }
    assert.equal(new Set(RUBRICS.map((r) => NEWS_RUBRIC_SLUGS[l][r])).size, RUBRICS.length)
  }
})

test('slugs : news ne heurte ni une vue, ni la brève, ni Culture', () => {
  for (const l of ALL_LANGS) {
    assert.equal(VIEWS.news.slugs[l], NEWS_SLUGS[l])
    for (const v of ALL_VIEWS.filter((x) => x !== 'news')) assert.notEqual(VIEWS[v].slugs[l], NEWS_SLUGS[l], `${l}/${v}`)
    assert.notEqual(BRIEF_SLUGS[l], NEWS_SLUGS[l])
    assert.notEqual(CULTURE_SLUGS[l], NEWS_SLUGS[l])
  }
})
