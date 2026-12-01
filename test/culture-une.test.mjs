// L'onglet Culture « façon Actualités » (retouches du 28 nov. 2026, vague 2).
// Invariants gardés ici :
//  - l'index et les pages filtrées : barre des rubriques en tête, puis la grille
//    « une » (mêmes classes que la une des Actualités : une grande carte + cinq),
//    puis la suite dans le même cadre, six visibles et les autres marquées
//    data-more-hidden (masquées SOUS html.js seulement : sans JS, tout se lit),
//    avec le bouton « Afficher plus » quand il reste des cartes ;
//  - la barre gagne une entrée « Vidéos », la dernière, seulement si la langue
//    a au moins une vidéo ;
//  - la page Vidéos : noindex, follow, canonical sur soi, sans hreflang ni
//    JSON-LD, un îlot [data-video-grid] dont les données sont du JSON ÉCHAPPÉ
//    (aucun « < » brut : un titre « </script> » fermerait la balise) ; chaque
//    carte est un lien vers l'article (la vidéo y est intégrée : sans JS, rien
//    n'est perdu) ;
//  - la page Vidéos n'existe que pour une langue qui a des vidéos, et un
//    article ne peut pas porter son slug.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, access } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { cultureIndexHtml, cultureRubricHtml, cultureVideosHtml, cultureArticleHtml, writeCulturePages } from '../scripts/lib/culture-pages.mjs'
import { loadCulture } from '../scripts/lib/culture-load.mjs'
import { cultureLangsBySlug } from '../scripts/lib/culture-links.mjs'
import { validateArticle } from '../scripts/lib/culture-validate.mjs'
import { sitemapFor } from '../scripts/lib/sitemap.mjs'
import { SITES, CULTURE_VIDEOS_SLUGS, CULTURE_RESERVED_SLUG_SET, ALL_LANGS, cultureVideosPath, cultureVideosUrl } from '../sites.config.js'
import { CULTURE_STRINGS } from '../src/cultureStrings.js'
import { writeArticle, texts, meta } from './helpers/culture-fixture.mjs'

const CSS = '/assets/index-abc.css'
const NOW = new Date('2026-11-28T08:00').getTime()
const silent = { warn: () => {} }
const day = (k) => `2026-11-${String(28 - k).padStart(2, '0')}`

// 15 articles, du plus récent (a0) au plus ancien (a14), musique sauf a3.
async function fixture(n = 15) {
  const dir = await mkdtemp(path.join(tmpdir(), 'culture-une-'))
  for (let k = 0; k < n; k++) {
    const slug = `a${k}`
    await writeArticle(dir, slug, { m: meta(slug, { rubrique: k === 3 ? 'patrimoine' : 'musique' }), t: texts({ date: day(k), title: `Titre ${k}` }) })
  }
  return { dir, list: await loadCulture(dir, silent) }
}
const video = (title, uploadDate) => ({ youtube: 'abcdefghijk', title, uploadDate, duration: 'PT44S', description: title })

const cards = (html) => [...html.matchAll(/<article class="une__card[^"]*"( data-more-hidden)?>[\s\S]*?href="\/culture\/([a-z0-9]+)\/"/g)].map((m) => [m[2], Boolean(m[1])])
const barLinks = (html) => {
  const nav = html.match(/<nav class="rubricbar"[\s\S]*?<\/nav>/)?.[0] ?? ''
  return [...nav.matchAll(/<a class="rubricbar__link[^"]*" href="([^"]+)"( aria-current="page")?>/g)].map((m) => [m[1], Boolean(m[2])])
}

test('index : barre, puis la une (grande carte + cinq), puis la suite — six visibles, le reste masqué', async () => {
  const { list } = await fixture()
  const html = cultureIndexHtml({ siteId: 'ch', lang: 'fr', list, bySlug: cultureLangsBySlug(list), cssHref: CSS })
  const main = html.slice(html.indexOf('<main'))
  assert.ok(main.indexOf('class="rubricbar"') < main.indexOf('class="une"'), 'la barre en tête')
  assert.match(main, /<section class="une">[\s\S]*?<h1 class="une__heading">/)
  const got = cards(html)
  assert.deepEqual(got.map(([s]) => s), list.map((a) => a.slug), 'tous, du plus récent au plus ancien')
  assert.equal(got.filter(([, h]) => h).length, 15 - 12, 'au-delà de 6 + 6 : masqués')
  assert.deepEqual(got.slice(0, 12).map(([, h]) => h), Array(12).fill(false))
  assert.equal((html.match(/une__card--lead/g) || []).length, 1, 'une seule grande carte')
  assert.ok(main.indexOf('une__card--lead') < main.indexOf('class="newsmore"'))
  assert.match(html, /<button type="button" class="newsmore__btn" data-more-btn="">Afficher plus de contenus<\/button>/)
  // La rubrique Culture en abricot (.une__rubric), et l'image de l'article.
  assert.match(html, /<span class="une__rubric">Musique<\/span>/)
  assert.ok(html.includes('src="/culture/a0/image.webp"'))
  assert.match(html, /<img loading="eager" src="\/culture\/a0\/image.webp"/, 'la grande carte n’attend pas')
  assert.match(html, /<img loading="lazy" src="\/culture\/a1\/image.webp"/)
  // Ni l'ancienne liste ni sa description.
  assert.ok(!html.includes('class="culture-list"'))
})

test('index : rien à révéler → pas de bouton ; peu d’articles → pas de suite', async () => {
  const { list } = await fixture(12)
  const html = cultureIndexHtml({ siteId: 'ch', lang: 'fr', list, bySlug: cultureLangsBySlug(list), cssHref: CSS })
  assert.ok(!html.includes('data-more-btn'))
  assert.ok(!html.includes('data-more-hidden'))
  const { list: few } = await fixture(4)
  const small = cultureIndexHtml({ siteId: 'ch', lang: 'fr', list: few, bySlug: cultureLangsBySlug(few), cssHref: CSS })
  assert.equal(cards(small).length, 4)
  assert.ok(!small.includes('class="newsmore"'))
})

test('index : titres échappés', async () => {
  const { list } = await fixture(2)
  list[0].langs.fr.title = 'Komitas <script>'
  const html = cultureIndexHtml({ siteId: 'ch', lang: 'fr', list, bySlug: cultureLangsBySlug(list), cssHref: CSS })
  assert.ok(html.includes('Komitas &lt;script&gt;'))
  assert.ok(!html.includes('Komitas <script>'))
})

test('page filtrée : même présentation, ses seuls articles, rubrique en titre, noindex', async () => {
  const { list } = await fixture()
  const html = cultureRubricHtml({ siteId: 'ch', lang: 'fr', rubric: 'musique', list, bySlug: cultureLangsBySlug(list), cssHref: CSS })
  assert.ok(html.includes('<meta name="robots" content="noindex, follow" />'))
  assert.match(html, /<h1 class="une__heading">Musique<\/h1>/)
  const got = cards(html)
  assert.equal(got.length, 14)
  assert.ok(!got.some(([s]) => s === 'a3'))
  assert.equal(got.filter(([, h]) => h).length, 2)
  assert.ok(html.includes('data-more-btn'))
})

test('barre : « Vidéos » en dernier si la langue a une vidéo, jamais sinon', async () => {
  const { list } = await fixture(3)
  const bySlug = cultureLangsBySlug(list)
  const videos = { a1: { fr: video('V1', '2026-11-20') } }
  const withV = cultureIndexHtml({ siteId: 'ch', lang: 'fr', list, bySlug, cssHref: CSS, videos })
  assert.deepEqual(barLinks(withV).at(-1), [cultureVideosPath('fr'), false])
  assert.ok(withV.includes(`>${CULTURE_STRINGS.fr.videos}</a>`))
  const ru = cultureIndexHtml({ siteId: 'org', lang: 'ru', list, bySlug, cssHref: CSS, videos })
  assert.ok(!barLinks(ru).some(([h]) => h.includes('videos')), 'pas de vidéo russe')
  const art = cultureArticleHtml({ siteId: 'ch', lang: 'fr', article: list[0], list, bySlug, cssHref: CSS, now: NOW, videos })
  assert.deepEqual(barLinks(art).at(-1), [cultureVideosPath('fr'), false], 'la barre des articles aussi')
  const rub = cultureRubricHtml({ siteId: 'ch', lang: 'fr', rubric: 'musique', list, bySlug, cssHref: CSS, videos })
  assert.deepEqual(barLinks(rub).at(-1), [cultureVideosPath('fr'), false])
})

test('page Vidéos : noindex, canonical, sans hreflang ni JSON-LD, îlot et JSON échappé', async () => {
  const { list } = await fixture(3)
  const bySlug = cultureLangsBySlug(list)
  const videos = {
    a0: { fr: video('Plus ancienne', '2026-11-01') },
    a2: { fr: video('Neuve </script><b>', '2026-11-25') },
    a1: { en: video('Anglaise', '2026-11-26') },
  }
  const html = cultureVideosHtml({ siteId: 'ch', lang: 'fr', list, bySlug, cssHref: CSS, videos })
  assert.ok(html.includes('<meta name="robots" content="noindex, follow" />'))
  assert.ok(html.includes(`<link rel="canonical" href="${cultureVideosUrl('fr')}" />`))
  assert.ok(!html.includes('<link rel="alternate" hreflang'))
  assert.ok(!html.includes('application/ld+json'))
  assert.deepEqual(barLinks(html).at(-1), [cultureVideosPath('fr'), true], 'Vidéos courante')
  assert.match(html, /<h1 class="une__heading">Vidéos<\/h1>/)
  // Les cartes : la plus récente d'abord, un lien vers l'article, l'index de la vidéo.
  const vcards = [...html.matchAll(/<a class="vcard" href="([^"]+)" data-video-index="(\d+)">/g)].map((m) => [m[1], m[2]])
  assert.deepEqual(vcards, [['/culture/a2/', '0'], ['/culture/a0/', '1']])
  assert.ok(html.includes('Neuve &lt;/script&gt;&lt;b&gt;'), 'titre de carte échappé')
  // Les données : JSON lisible, sans « < » brut.
  const raw = html.match(/<script type="application\/json" data-video-data="">([\s\S]*?)<\/script>/)?.[1]
  assert.ok(raw, 'données présentes')
  assert.ok(!raw.includes('<'), 'aucun < brut')
  const data = JSON.parse(raw)
  assert.deepEqual(data.map((v) => [v.slug, v.youtube, v.title]), [['a2', 'abcdefghijk', 'Neuve </script><b>'], ['a0', 'abcdefghijk', 'Plus ancienne']])
  assert.ok(html.includes('data-video-grid'))
})

test('writeCulturePages : la page Vidéos seulement pour une langue qui a des vidéos ; hors sitemap', async () => {
  const { dir, list } = await fixture(3)
  const dist = await mkdtemp(path.join(tmpdir(), 'dist-'))
  const videos = { a1: { en: video('V', '2026-11-20') } }
  await writeCulturePages(SITES.org, dist, list, CSS, dir, NOW, videos)
  const has = (rel) => access(path.join(dist, rel, 'index.html')).then(() => true, () => false)
  assert.ok(await has('culture/videos'))
  assert.ok(!(await has('ru/culture/videos')), 'aucune vidéo russe')
  const xml = sitemapFor('org', '2026-11-28T10:00:00Z', {}, list, new Map(), videos)
  assert.ok(!xml.includes('/videos/'))
})

test('slugs Vidéos : slash final, réservés aux articles', () => {
  for (const l of ALL_LANGS) assert.match(CULTURE_VIDEOS_SLUGS[l], /^[a-z]+\/$/, l)
  assert.equal(CULTURE_VIDEOS_SLUGS.it, 'video/')
  assert.equal(cultureVideosPath('de'), '/de/kultur/videos/')
  assert.equal(cultureVideosPath('it'), '/it/cultura/video/')
  for (const slug of ['videos', 'video']) {
    assert.ok(CULTURE_RESERVED_SLUG_SET.has(slug))
    const r = validateArticle({ slug, meta: meta(slug), texts: texts(), images: { webp: true, jpg: true } })
    assert.ok(r.errors.some((e) => /Vidéos/.test(e)), slug)
    assert.deepEqual(r.langs, {})
  }
})
