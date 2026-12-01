import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  ALL_LANGS,
  ALL_VIEWS,
  VIEWS,
  SITES,
  NEWS_SLUGS,
  NEWS_RUBRICS,
  urlFor,
  pathFor,
  newsUrl,
  viewFromPath,
  reactPages,
} from '../sites.config.js'
import { RUBRICS } from '../src/rubrics.js'
import { VIEW_SEO, NEWS_RUBRIC_SEO } from '../src/seo.js'
import { headFor } from '../scripts/lib/site-meta.mjs'
import { agendaGuardChecks } from '../scripts/lib/agenda-guard.mjs'
import { notFoundHtml } from '../scripts/lib/not-found.mjs'
import { sitemapFor } from '../scripts/lib/sitemap.mjs'
import { BLOC_LANGS } from './helpers/i18n-blocks.mjs'

// La vue « news » (Actualités) et ses neuf pages de rubrique. Une vue de plus
// touche sept endroits (voir test/about.test.mjs) ; les sous-pages de rubrique
// en ajoutent un huitième, qu'aucun contrôle ne voit en silence : chaque
// boucle qui parcourt `ALL_VIEWS` (dérivation, prérendu, check, sitemap,
// hydratation) doit AUSSI parcourir les 9 rubriques, sinon une sous-page
// existerait sans head, sans prérendu ou sans entrée de sitemap.

const lire = (p) => readFileSync(new URL(p, import.meta.url), 'utf-8')

test('news est une vue : slugs latins, traduits là où le mot change', () => {
  assert.ok(ALL_VIEWS.includes('news'))
  assert.deepEqual(VIEWS.news.slugs, {
    fr: 'actualites/',
    de: 'nachrichten/',
    it: 'notizie/',
    en: 'news/',
    es: 'noticias/',
    hy: 'news/',
    ru: 'news/',
  })
  assert.equal(VIEWS.news.slugs, NEWS_SLUGS)
  assert.equal(urlFor('fr', 'news'), 'https://armenieinfo.ch/actualites/')
  assert.equal(urlFor('hy', 'news'), 'https://armenianews.org/hy/news/')
  assert.equal(viewFromPath('ch', '/actualites/'), 'news')
  assert.equal(viewFromPath('ch', '/de/nachrichten'), 'news')
})

test('viewFromPath : une sous-page de rubrique est la vue news', () => {
  assert.equal(viewFromPath('org', '/hy/news/politics/'), 'news')
  assert.equal(viewFromPath('ch', '/actualites/economie/'), 'news')
  assert.equal(viewFromPath('org', '/es/noticias/deportes'), 'news')
  // « wirtschaft » a la forme d'un id d'article (10 lettres) : la rubrique gagne.
  assert.equal(viewFromPath('ch', '/de/nachrichten/wirtschaft/'), 'news')
  // Un segment inconnu n'est pas une rubrique.
  assert.equal(viewFromPath('ch', '/actualites/nimporte/quoi/'), 'home')
})

test('NEWS_RUBRICS suit RUBRICS, et reactPages couvre vues + rubriques', () => {
  assert.deepEqual(NEWS_RUBRICS, RUBRICS)
  for (const site of Object.values(SITES)) {
    const pages = reactPages(site.id)
    assert.equal(pages.length, site.pages.length * (ALL_VIEWS.length + RUBRICS.length))
    assert.equal(new Set(pages.map((p) => p.path)).size, pages.length, `${site.id} : chemins uniques`)
    for (const p of pages) {
      assert.match(p.path, /\/$/)
      assert.equal(viewFromPath(site.id, p.path), p.view, p.path)
    }
  }
})

test('VIEW_SEO.news et NEWS_RUBRIC_SEO : sept langues, neuf rubriques, ≤ 160 caractères', () => {
  const nombres = /\b(un|deux|trois|neuf|dix|one|two|three|nine|ten|eins|zwei|drei|neun|zehn|uno|due|tre|nove|dieci|dos|tres|nueve|diez)\b/i
  for (const l of BLOC_LANGS) {
    const v = VIEW_SEO.news[l]
    assert.ok(v?.title && v?.description, `news ${l}`)
    assert.ok(v.description.length <= 160, `news ${l} : description trop longue`)
    for (const r of RUBRICS) {
      const s = NEWS_RUBRIC_SEO[l]?.[r]
      assert.ok(s?.title && s?.description, `${l}/${r}`)
      assert.ok(s.description.length <= 160, `${l}/${r} : description trop longue (${s.description.length})`)
      assert.ok(s.title.length <= 45, `${l}/${r} : titre trop long pour tenir avec la marque`)
    }
    assert.equal(new Set(RUBRICS.map((r) => NEWS_RUBRIC_SEO[l][r].description)).size, RUBRICS.length, `${l} : descriptions distinctes`)
    assert.deepEqual(Object.keys(NEWS_RUBRIC_SEO[l]).sort(), [...RUBRICS].sort(), `${l} : clés`)
  }
  for (const l of ['fr', 'en', 'de', 'it', 'es']) {
    assert.doesNotMatch(VIEW_SEO.news[l].description, nombres, l)
    for (const r of RUBRICS) assert.doesNotMatch(NEWS_RUBRIC_SEO[l][r].description, nombres, `${l}/${r}`)
  }
})

test('le <head> d’une sous-page de rubrique : canonical, 7 hreflang de la rubrique, x-default anglais', () => {
  for (const site of Object.values(SITES)) {
    for (const page of site.pages) {
      for (const rubric of RUBRICS) {
        const head = headFor({ siteId: site.id, lang: page.lang, view: 'news', rubric })
        assert.ok(head.includes(`rel="canonical" href="${newsUrl(page.lang, rubric)}"`), `${page.lang}/${rubric}`)
        for (const l of ALL_LANGS) assert.ok(head.includes(`hreflang="${l}" href="${newsUrl(l, rubric)}"`), `${l}/${rubric}`)
        assert.ok(head.includes(`hreflang="x-default" href="${newsUrl('en', rubric)}"`))
        assert.equal((head.match(/rel="alternate" hreflang=/g) || []).length, ALL_LANGS.length + 1)
        assert.ok(head.includes(`<title>${NEWS_RUBRIC_SEO[page.lang][rubric].title} · ${site.brand}</title>`))
        assert.ok(!head.includes('name="robots"'), 'une sous-page de rubrique reste indexable')
      }
      const top = headFor({ siteId: site.id, lang: page.lang, view: 'news' })
      assert.ok(top.includes(`rel="canonical" href="${urlFor(page.lang, 'news')}"`))
    }
  }
  assert.throws(() => headFor({ siteId: 'ch', lang: 'fr', view: 'radio', rubric: 'politique' }))
})

test('la garde de l’agenda classe news comme une vue sans Event', () => {
  const ok = (checks) => checks.every(([, v]) => v)
  assert.ok(ok(agendaGuardChecks('news', '<html></html>', { agendaAttendu: true, agendaAVenir: true })))
  assert.ok(!ok(agendaGuardChecks('news', '{"@type":"Event"}', { agendaAttendu: true, agendaAVenir: true })))
})

test('les chaînes de la vue existent dans chaque langue', () => {
  const i18n = lire('../src/i18n.jsx')
  for (const key of ['news.une', 'news.latest', 'news.more', 'news.rubrics', 'news.empty.rubric', 'news.backToUne']) {
    const n = (i18n.match(new RegExp(`'${key.replace(/\./g, '\\.')}':`, 'g')) || []).length
    assert.equal(n, BLOC_LANGS.length, `${key} : ${n} déclaration(s)`)
  }
})

test('App route la vue, le pied de page et la 404 la lient', () => {
  assert.match(lire('../src/App.jsx'), /view === 'news' \? \(\s*<NewsPage \/>/)
  assert.match(lire('../src/components/Footer.jsx'), /pathFor\(lang, 'news'\)/)
  assert.match(lire('../scripts/lib/not-found.mjs'), /pathFor\(p\.lang, 'news'\)/)
  for (const site of Object.values(SITES)) {
    const html = notFoundHtml(site.id)
    for (const page of site.pages) {
      assert.ok(html.includes(`href="${pathFor(page.lang, 'news')}"`), `404 ${site.id} → news ${page.lang}`)
    }
  }
})

test('NewsPage pose data-rubric et lit la rubrique dans l’URL', () => {
  const src = lire('../src/components/NewsPage.jsx')
  assert.match(src, /newsRubricFromPath\(SITE_ID, /)
  assert.match(src, /data-rubric=\{rubric \?\? 'une'\}/)
  // Les cartes mènent à la page résumé interne, pas à la source.
  assert.match(lire('../src/components/UneGrid.jsx'), /articlePath\(lang, a\.id\)/)
  // La suite de la une réutilise la carte de la une (même cadre, même lien).
  assert.match(src, /<NewsMore articles=\{rest\} \/>/)
  assert.match(lire('../src/components/NewsMore.jsx'), /<UneCard /)
  // Plus de carrousels par source (29 nov. 2026) : barre, une, suite.
  assert.doesNotMatch(src, /NewsBrowser|<Carousel\b|ArticleCard/)
  // de/it : la mention « Articles en français » sous le titre de la une.
  assert.match(src, /contentLang\(lang\) !== lang \? t\('news\.originalLang'\)/)
  assert.match(src, /<UneGrid articles=\{une\} heading=\{heading\} as="h1" stamp=\{note\} \/>/)
  // Une seule règle d'image pour les cartes de l'accueil et de la vue.
  assert.match(lire('../src/components/UneGrid.jsx'), /cardImage\(/)
})

test('le sitemap liste 7 × (1 + 9) entrées news par vitrine… réparties par vitrine, 8 alternates chacune', () => {
  let total = 0
  for (const site of Object.values(SITES)) {
    const xml = sitemapFor(site.id, '2026-11-28T10:00:00.000Z')
    const blocs = xml.split('<url>').slice(1)
    const news = blocs.filter((b) =>
      site.pages.some((p) => [null, ...RUBRICS].some((r) => b.includes(`<loc>${newsUrl(p.lang, r)}</loc>`))),
    )
    assert.equal(news.length, site.pages.length * (1 + RUBRICS.length), site.id)
    for (const b of news) assert.equal((b.match(/xhtml:link/g) || []).length, ALL_LANGS.length + 1)
    // Les alternates d'une rubrique citent la même rubrique.
    const pol = news.find((b) => b.includes(`<loc>${newsUrl(site.pages[0].lang, 'politique')}</loc>`))
    for (const l of ALL_LANGS) assert.ok(pol.includes(`hreflang="${l}" href="${newsUrl(l, 'politique')}"`), `${site.id} ${l}`)
    total += news.length
  }
  assert.equal(total, ALL_LANGS.length * (1 + RUBRICS.length))
})
