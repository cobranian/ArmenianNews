// /de/ et /it/ lisent des articles français (et Armenpress anglais) : leurs
// TITRES sont traduits, par lots, dans src/data/article-titles.json. Gardé ici :
// un titre fautif, périmé ou absent retombe sur l'original, marqué dans SA
// langue ; rien ne lève ; le cache est commité par le job horaire. Aucun réseau.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pendingTitles, vetTitle, translateTitles, pruneTitles, withTitles, withArchiveTitles, titleArticles, BATCH, MAX_CALLS, TITLE_FREE_MODEL, titleFreeConfig } from '../scripts/lib/article-titles.mjs'
import { OPENROUTER_BASE_URL, CLAUDE_BASE_URL, CLAUDE_TITLE_MODEL, claudeConfig } from '../scripts/lib/culture-llm.mjs'
import { newsArticles } from '../src/newsFeed.js'
import { pageArticles, articlePagesFor } from '../scripts/lib/article-pages.mjs'
import { articleId } from '../src/articleId.js'

const lire = (p) => readFileSync(new URL(p, import.meta.url), 'utf-8')
const NOW = new Date('2026-12-01T12:00:00Z')
const quiet = { log: () => {}, warn: () => {} }
const A = { url: 'https://courrier.am/a', title: 'Le gouvernement annonce 12 mesures pour les régions', lang: 'fr' }
const B = { url: 'https://courrier.am/b', title: 'Un concert à Erevan', lang: 'fr' }
const DE = 'Die Regierung kündigt 12 Massnahmen für die Regionen an'
const IT = 'Il governo annuncia 12 misure per le regioni'
const CFG = { apiKey: 'k', model: 'm', baseUrl: 'https://x.test/v1/' }
const reply = (o) => async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(o) } }] }), { status: 200 })

test('pendingTitles : nouveaux, titre changé, langue manquante (3 essais)', () => {
  const c = { [A.url]: { src: A.title, de: DE, it: IT }, [B.url]: { src: B.title, de: 'Ein Konzert', n: 1 } }
  assert.deepEqual(pendingTitles([A, B], c).map((x) => x.url), [B.url])
  assert.deepEqual(pendingTitles([B], { [B.url]: { ...c[B.url], n: 3 } }), [])
  assert.deepEqual(pendingTitles([{ ...A, title: 'Autre' }], c).length, 1)
})

test('vetTitle : français resté, lien, balise, chiffre inventé ou perdu, longueur', () => {
  assert.equal(vetTitle(DE, 'de', A.title), true)
  assert.equal(vetTitle(IT, 'it', A.title), true)
  assert.equal(vetTitle(A.title, 'de', A.title), false, 'recopié')
  assert.equal(vetTitle('Die Regierung kündigt 13 Massnahmen an', 'de', A.title), false)
  assert.equal(vetTitle('Die Regierung kündigt Massnahmen an', 'de', A.title), false)
  assert.equal(vetTitle(DE + ' <b>', 'de', A.title), false)
  assert.equal(vetTitle('Siehe www.x.am 12', 'de', A.title), false)
  assert.equal(vetTitle('x '.repeat(200) + '12', 'de', A.title), false)
  assert.equal(vetTitle('Il forum 12 findet diese Woche statt', 'it', A.title), false, 'allemand dans l’italien')
  assert.equal(vetTitle('Die Regierung della 12 Regionen', 'de', A.title), false, 'italien dans l’allemand')
  assert.equal(vetTitle('Die 12 Regionen of the Regierung', 'de', A.title), false, 'anglais resté')
  assert.equal(vetTitle('70.000 Chips', 'de', '70 000 puces'), true, 'séparateur de milliers')
  assert.equal(vetTitle('Simon Abkarian', 'de', 'Simon Abkarian'), true, 'un nom propre se garde')
})

test('translateTitles : un appel par lot et par langue, titres vérifiés un à un', async () => {
  let n = 0
  const f = (u, o) => reply(/into German/.test(o.body) ? { 1: DE.replace('ss', 'ß'), 2: 'Ein Konzert in Jerewan' } : { 1: IT, 2: B.title })()
  const out = await translateTitles({ articles: [A, B], cache: {}, config: CFG, freeConfig: null, claudeConfig: null, log: quiet, fetchImpl: (...a) => (n++, f(...a)) })
  assert.equal(n, 2)
  assert.deepEqual(out[A.url], { src: A.title, de: DE, it: IT, n: 1 })
  assert.deepEqual(out[B.url], { src: B.title, de: 'Ein Konzert in Jerewan', n: 1 })
})

test('translateTitles : 429, réponse illisible, réseau coupé, sans clé — jamais d’exception', async () => {
  const base = { articles: [A], cache: {}, config: CFG, freeConfig: null, claudeConfig: null, log: quiet }
  assert.deepEqual(await translateTitles({ ...base, fetchImpl: async () => new Response('{}', { status: 429 }) }), {})
  assert.deepEqual(await translateTitles({ ...base, fetchImpl: async () => { throw new Error('x') } }), {})
  assert.deepEqual(await translateTitles({ ...base, config: { ...CFG, apiKey: '' }, fetchImpl: async () => assert.fail() }), {})
  const out = await translateTitles({ ...base, fetchImpl: reply('rien') })
  assert.equal(out[A.url].n, 1)
})

test('translateTitles : MAX_CALLS lots par passage', async () => {
  let n = 0
  const many = Array.from({ length: BATCH * (MAX_CALLS + 2) }, (_, i) => ({ ...B, url: `u${i}` }))
  await translateTitles({ articles: many, cache: {}, config: CFG, freeConfig: null, claudeConfig: null, log: quiet, fetchImpl: (...a) => (n++, reply({})(...a)) })
  assert.equal(n, MAX_CALLS)
})

test('pruneTitles ne garde que les articles encore servis', () => {
  assert.deepEqual(Object.keys(pruneTitles({ a: {}, b: {} }, new Set(['b']))), ['b'])
})

const NEWS = { generatedAt: 'x', courrier: [{ sectionKey: 'societe', articles: [{ ...A, date: '2026-12-01T08:00:00Z' }, { ...B, date: '2026-12-01T07:00:00Z' }] }] }
const CACHE = { [A.url]: { src: A.title, de: DE, it: IT }, [B.url]: { src: 'ancien titre', de: 'Alt' } }

test('le fil de : titre traduit, sinon l’original dans sa langue ; fr intact', () => {
  const n = withTitles(NEWS, CACHE)
  const de = newsArticles(n, 'de')
  assert.deepEqual(de.map((x) => [x.title, x.titleLang, x.lang]), [[DE, 'de', 'fr'], [B.title, 'fr', 'fr']])
  assert.deepEqual(newsArticles(n, 'fr').map((x) => x.title), [A.title, B.title])
  assert.equal(NEWS.courrier[0].articles[0].titles, undefined, 'source non mutée')
  assert.deepEqual(titleArticles(NEWS, {}).map((x) => x.url), [A.url, B.url])
})

test('la page résumé : h1 et title traduits, lien d’origine en français ; l’archive aussi', () => {
  const n = withTitles(NEWS, CACHE)
  const p = articlePagesFor('ch', 'it', { news: n, archive: {}, now: NOW.getTime(), log: quiet }).find((x) => x.id === articleId(A.url))
  assert.ok(p.html.includes(`<h1 class="article__title">${IT}</h1>`))
  assert.ok(p.html.includes('Articolo originale in francese'))
  assert.ok(p.html.includes(`href="${A.url}"`))
  const arch = withArchiveTitles({ [A.url]: { url: A.url, lang: 'fr', source: 'courrier', title: A.title, date: '2026-11-20T08:00:00Z', resumes: {} } }, CACHE)
  assert.equal(pageArticles('de', { news: {}, archive: arch, now: NOW.getTime(), log: quiet })[0].title, DE)
})

// Passer de l'allemand à l'italien sur un article doit rester sur l'article.
test('sélecteur de langue d’un article : le même article là où il existe, sinon la liste', () => {
  const p = articlePagesFor('ch', 'de', { news: NEWS, archive: {}, now: NOW.getTime(), log: quiet }).find((x) => x.id === articleId(A.url))
  const id = articleId(A.url)
  assert.ok(p.html.includes(`href="https://armenieinfo.ch/it/notizie/${id}/"`))
  assert.ok(p.html.includes(`href="https://armenieinfo.ch/actualites/${id}/"`))
  assert.ok(p.html.includes('href="https://armenianews.org/news/"'), 'absent en anglais : la liste')
})

test('branchements : cache commité, plugin, build, scrape', () => {
  assert.match(lire('../.github/workflows/hourly.yml').split('\n').find((l) => /git add src\/data\/news\.json/.test(l)), /src\/data\/article-titles\.json(\s|$)/)
  assert.ok(lire('../.github/workflows/hourly.yml').includes('GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}'), 'sans elle, plus un titre traduit, en silence')
  assert.match(lire('../vite.config.js'), /withTitles\(/)
  assert.match(lire('../scripts/build-sites.mjs'), /withTitles\(/)
  assert.match(lire('../scripts/build-sites.mjs'), /withArchiveTitles\(/)
  const s = lire('../scripts/scrape.mjs')
  assert.ok(s.indexOf('translateTitles(') > s.indexOf('summarizeAgenda(') && s.indexOf('translateTitles(') < s.indexOf('summarizeArticles('))
  assert.match(lire('../src/components/UneGrid.jsx'), /a\.titleLang !== lang/)
})

// Banc du 21 déc. 2026 (40 titres) : nemotron-3.5-super-vl:free rend un
// allemand sans mot inventé ni nom réécrit, là où Gemini Flash-Lite écrivait
// « Schachenschen ». Il passe donc d'abord, et Gemini (payant) le relève.
const FREE = { apiKey: 'or', model: TITLE_FREE_MODEL, baseUrl: 'https://or.test/v1/' }
const ok = (o) => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(o) } }] }), { status: 200 })
const answer = (o) => (/into German/.test(o.body) ? { 1: DE } : { 1: IT })

test('titleFreeConfig : OpenRouter et son modèle gratuit, rien sans clé', () => {
  assert.deepEqual(titleFreeConfig({ OPENROUTER_API_KEY: ' or \n' }), { apiKey: 'or', model: TITLE_FREE_MODEL, baseUrl: OPENROUTER_BASE_URL })
  assert.equal(titleFreeConfig({}), null)
})

test('translateTitles : le modèle gratuit d’abord, Gemini n’est pas appelé', async () => {
  const hosts = []
  const fetchImpl = async (u, o) => (hosts.push(new URL(u).host), ok(answer(o)))
  const out = await translateTitles({ articles: [A], cache: {}, config: CFG, freeConfig: FREE, claudeConfig: null, log: quiet, fetchImpl })
  assert.deepEqual(hosts, ['or.test', 'or.test'])
  assert.deepEqual(out[A.url], { src: A.title, de: DE, it: IT, n: 1 })
})

test('translateTitles : gratuit saturé → Gemini pour ce lot ET les suivants du passage', async () => {
  const hosts = []
  const fetchImpl = async (u, o) => {
    hosts.push(new URL(u).host)
    return new URL(u).host === 'or.test' ? new Response('{}', { status: 429 }) : ok(answer(o))
  }
  const out = await translateTitles({ articles: [A], cache: {}, config: CFG, freeConfig: FREE, claudeConfig: null, log: quiet, fetchImpl })
  assert.deepEqual(hosts, ['or.test', 'x.test', 'x.test'])
  assert.deepEqual(out[A.url], { src: A.title, de: DE, it: IT, n: 1 })
})

test('translateTitles : gratuit hors délai → Gemini aussi', async () => {
  const fetchImpl = async (u, o) => {
    if (new URL(u).host === 'or.test') throw Object.assign(new Error('délai'), { name: 'TimeoutError' })
    return ok(answer(o))
  }
  const out = await translateTitles({ articles: [A], cache: {}, config: CFG, freeConfig: FREE, claudeConfig: null, log: quiet, fetchImpl })
  assert.equal(out[A.url].de, DE)
})

test('translateTitles : sans clé Gemini, le gratuit seul traduit ; les deux absents, rien', async () => {
  const none = { ...CFG, apiKey: '' }
  const out = await translateTitles({ articles: [A], cache: {}, config: none, freeConfig: FREE, claudeConfig: null, log: quiet, fetchImpl: async (u, o) => ok(answer(o)) })
  assert.equal(out[A.url].it, IT)
  assert.deepEqual(await translateTitles({ articles: [A], cache: {}, config: none, freeConfig: null, claudeConfig: null, log: quiet, fetchImpl: async () => assert.fail() }), {})
})

// Banc du 21 déc. 2026 : Claude Haiku 5.5 tient les titres de/it au niveau de
// Gemini Flash, et il est payé par le crédit API de l'abonnement Max. Il relève
// donc le modèle gratuit AVANT Gemini. Jamais pour hy/ru : il y mêle les alphabets.
const CLAUDE = { apiKey: 'c', model: CLAUDE_TITLE_MODEL, baseUrl: 'https://cl.test/v1/' }
const hostOf = (u) => new URL(u).host

test('claudeConfig : Haiku sur l’API Claude, rien sans clé', () => {
  assert.deepEqual(claudeConfig({ ANTHROPIC_API_KEY: ' c \n' }), { apiKey: 'c', model: CLAUDE_TITLE_MODEL, baseUrl: CLAUDE_BASE_URL })
  assert.equal(claudeConfig({}), null)
})

test('translateTitles : gratuit saturé → Claude, Gemini n’est pas appelé', async () => {
  const hosts = []
  const fetchImpl = async (u, o) => (hosts.push(hostOf(u)), hostOf(u) === 'or.test' ? new Response('{}', { status: 429 }) : ok(answer(o)))
  const out = await translateTitles({ articles: [A], cache: {}, config: CFG, freeConfig: FREE, claudeConfig: CLAUDE, log: quiet, fetchImpl })
  assert.deepEqual(hosts, ['or.test', 'cl.test', 'cl.test'])
  assert.deepEqual(out[A.url], { src: A.title, de: DE, it: IT, n: 1 })
})

test('translateTitles : clé Claude expirée (401) → Gemini reprend, sans perdre le lot', async () => {
  const hosts = []
  const fetchImpl = async (u, o) => (hosts.push(hostOf(u)), hostOf(u) === 'x.test' ? ok(answer(o)) : new Response('{}', { status: hostOf(u) === 'cl.test' ? 401 : 429 }))
  const warns = []
  const out = await translateTitles({ articles: [A], cache: {}, config: CFG, freeConfig: FREE, claudeConfig: CLAUDE, log: { log: () => {}, warn: (m) => warns.push(m) }, fetchImpl })
  assert.deepEqual(hosts, ['or.test', 'cl.test', 'x.test', 'x.test'])
  assert.deepEqual(out[A.url], { src: A.title, de: DE, it: IT, n: 1 })
  assert.ok(warns.some((w) => w.includes('✗ titre (claude)')), 'le signe au log')
})

test('translateTitles : le compte des lots par fournisseur est au log', async () => {
  const logs = []
  await translateTitles({ articles: [A], cache: {}, config: CFG, freeConfig: null, claudeConfig: CLAUDE, log: { log: (m) => logs.push(m), warn: () => {} }, fetchImpl: async (u, o) => ok(answer(o)) })
  assert.match(logs.at(-1), /0 lots gratuits, 2 claude, 0 gemini/)
})
