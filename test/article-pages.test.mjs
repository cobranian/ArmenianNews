import { test } from 'node:test'
import assert from 'node:assert/strict'
import { articleId } from '../src/articleId.js'
import { articlePath, articleUrl, newsUrl, ALL_LANGS } from '../sites.config.js'
import { ARTICLE_STRINGS } from '../src/articleStrings.js'
import { articleHtml, articlePagesFor } from '../scripts/lib/article-pages.mjs'

// Les pages résumé : un résumé n'existe que dans SA langue, la page est
// noindex sans hreflang, et elle est identique d'une heure à l'autre — le
// déploiement horaire ne doit réécrire que ce qui a changé. Fixtures écrites à
// la main, aucun réseau.

const NOW = Date.parse('2026-11-28T12:00:00Z')
const H = 3600 * 1000
const D = 24 * H
const iso = (msAgo) => new Date(NOW - msAgo).toISOString()

const U = (n, ed = 'fr') => `https://armenpress.am/${ed}/article/${n}`
const art = (n, ago, extra = {}) => ({
  title: `Titre ${n}`,
  url: U(n, extra.ed),
  date: iso(ago),
  image: `https://armenpress.am/storage/${n}.webp`,
})
const news = {
  armenpress: {
    fr: [{ categoryKey: 'armenia', articles: [art(10, 1 * H), art(11, 2 * H), art(12, 3 * H), art(13, 4 * H), art(14, 5 * H)] }],
    en: [{ categoryKey: 'armenia', articles: [{ ...art(20, 1 * H, { ed: 'en' }), title: 'English headline' }] }],
  },
}
const FR_TEXT = 'Le résumé français très particulier du dix.'
const archive = {
  [U(10)]: { url: U(10), lang: 'fr', source: 'armenpress', title: 'Titre 10', resumes: { fr: FR_TEXT, de: 'Die deutsche Zusammenfassung.' } },
  [U(11)]: { url: U(11), lang: 'fr', source: 'armenpress', title: 'Titre 11', resumes: { fr: 'Texte onze.' } },
  [U(20, 'en')]: { url: U(20, 'en'), lang: 'en', source: 'armenpress', title: 'English headline', resumes: { en: 'English summary.', it: 'Riassunto italiano.' } },
}

const pages = (lang, over = {}) =>
  articlePagesFor(lang === 'de' || lang === 'fr' || lang === 'it' ? 'ch' : 'org', lang, { news, archive, now: NOW, cssHref: '/assets/a.css', ...over })
const page = (lang, url, over) => pages(lang, over).find((p) => p.id === articleId(url))

test('un article fr avec resumes.fr montre le résumé et la mention', () => {
  const p = page('fr', U(10))
  assert.ok(p, 'page absente')
  assert.equal(p.path, articlePath('fr', articleId(U(10))))
  assert.ok(p.html.includes(FR_TEXT))
  assert.ok(p.html.includes(ARTICLE_STRINGS.fr.aiNote))
  assert.match(p.html, /<main class="container article" data-article="[0-9a-z]{10}">/)
  assert.ok(p.html.includes('rel="noopener"'))
})

test('/de/ du même article sans resumes.de : ni texte français ni mention, mais titre, image, bouton', () => {
  const p = page('de', U(11))
  assert.ok(p)
  assert.ok(!p.html.includes('Texte onze.'))
  assert.ok(!p.html.includes(ARTICLE_STRINGS.de.aiNote))
  assert.ok(!p.html.includes('article__summary'))
  assert.ok(p.html.includes('Titre 11'))
  assert.ok(p.html.includes('<img '))
  assert.ok(p.html.includes(U(11)))
  assert.ok(p.html.includes(ARTICLE_STRINGS.de.originalFr))
  // La mention de la langue originale est À CÔTÉ du bouton qui y mène, pas
  // sous la ligne de métadonnées.
  assert.match(
    p.html,
    new RegExp(`<p class="article__read"><a class="article__cta" [^>]*>[^<]*</a><span class="article__origin">${ARTICLE_STRINGS.de.originalFr}</span></p>`),
  )
  assert.ok(p.html.indexOf('article__origin') > p.html.indexOf('article__meta'))
  assert.ok(!/<p class="article__origin">/.test(p.html))
  // avec resumes.de : le résumé allemand, jamais le français
  const q = page('de', U(10))
  assert.ok(q.html.includes('Die deutsche Zusammenfassung.'))
  assert.ok(!q.html.includes(FR_TEXT))
  assert.ok(q.html.includes(ARTICLE_STRINGS.de.aiNote))
})

test('un article Armenpress en, sur /it/, porte originalEn et le résumé it', () => {
  const p = page('it', U(20, 'en'))
  assert.ok(p)
  assert.ok(p.html.includes(ARTICLE_STRINGS.it.originalEn))
  assert.ok(p.html.indexOf('article__cta') < p.html.indexOf(ARTICLE_STRINGS.it.originalEn), 'après le bouton')
  assert.ok(p.html.includes('Riassunto italiano.'))
  assert.ok(!p.html.includes('English summary.'))
  assert.ok(p.html.includes('<h1 class="article__title" lang="en">'))
})

test('noindex, follow ; canonical sur soi ; aucun hreflang ni JSON-LD', () => {
  const p = page('fr', U(10))
  assert.ok(p.html.includes('<meta name="robots" content="noindex, follow" />'))
  assert.ok(p.html.includes(`<link rel="canonical" href="${articleUrl('fr', articleId(U(10)))}" />`))
  assert.ok(!/hreflang="[^"]*" href=/.test(p.html.replace(/<div class="lang"[\s\S]*?<\/div>/, '')))
  assert.ok(!p.html.includes('application/ld+json'))
  assert.ok(p.html.includes('<html lang="fr">'))
})

test('la barre de langue : le même article en fr, de, it ; la liste des actualités ailleurs', () => {
  const p = page('fr', U(10))
  for (const l of ALL_LANGS) {
    const href = ['fr', 'de', 'it'].includes(l) ? `${newsUrl(l)}${p.id}/` : newsUrl(l)
    assert.ok(p.html.includes(`href="${href}" hreflang="${l}"`), l)
  }
})

test('la barre de rubriques marque la rubrique courante', () => {
  const p = page('fr', U(10))
  assert.match(p.html, /class="rubricbar__link is-current" href="[^"]+" aria-current="true">Arménie</)
  assert.equal((p.html.match(/aria-current="page"/g) || []).length, 1) // la langue seule
})

test('« À lire aussi » : au plus 3 articles précédents de la même rubrique', () => {
  const p = page('fr', U(10))
  const block = p.html.match(/<section class="article__more">[\s\S]*?<\/section>/)?.[0]
  assert.ok(block)
  const ids = [...block.matchAll(/href="[^"]*\/([0-9a-z]{10})\/"/g)].map((m) => m[1])
  assert.deepEqual(ids, [11, 12, 13].map((n) => articleId(U(n))))
  // le plus ancien n'a rien avant lui : pas de section
  const last = page('fr', U(14))
  assert.ok(!last.html.includes('article__more'))
  // jamais un article plus récent
  const mid = page('fr', U(12))
  assert.ok(!mid.html.includes(articleId(U(10))))
  assert.ok(!mid.html.includes(articleId(U(11))))
})

test('sortie identique à une heure d’écart (now ne sert qu’à la coupure)', () => {
  const a = pages('fr', { now: NOW })
  const b = pages('fr', { now: NOW + H })
  assert.deepEqual(a, b)
})

test('une entrée d’archive de plus de 30 jours ne produit pas de page', () => {
  const oldUrl = U(99)
  const arch = {
    ...archive,
    [oldUrl]: { url: oldUrl, lang: 'fr', source: 'armenpress', title: 'Vieux', date: iso(31 * D), resumes: { fr: 'x' } },
    [U(98)]: { url: U(98), lang: 'fr', source: 'armenpress', title: 'Récent hors fil', date: iso(10 * D), rubric: 'politique', resumes: { fr: 'y' } },
  }
  assert.equal(page('fr', oldUrl, { archive: arch }), undefined)
  const kept = page('fr', U(98), { archive: arch })
  assert.ok(kept, 'une entrée de 10 jours garde sa page')
  // même langue de contenu seulement : une entrée anglaise n'a pas de page fr
  assert.equal(page('fr', U(20, 'en')), undefined)
})

test('les chaînes sont échappées', () => {
  const evil = { armenpress: { fr: [{ categoryKey: 'armenia', articles: [{ title: '<script>alert(1)</script>', url: U(7), date: iso(H), image: null }] }] } }
  const p = articlePagesFor('ch', 'fr', { news: evil, archive: {}, now: NOW })[0]
  assert.ok(p.html.includes('&lt;script&gt;'))
  assert.ok(!p.html.includes('<script>alert'))
})

test('une adresse d’article qui n’est pas http(s) ne devient jamais un lien', () => {
  const a = { id: 'x', url: 'javascript:alert(1)', title: 'T', image: null, date: null, rubric: 'armenie', source: 'courrier', lang: 'fr' }
  const html = articleHtml({ siteId: 'ch', lang: 'fr', article: a, list: [a], cssHref: '/x.css' })
  assert.doesNotMatch(html, /javascript:/)
  assert.ok(articleHtml({ siteId: 'ch', lang: 'fr', article: { ...a, url: 'https://courrier.am/x' }, list: [a], cssHref: '/x.css' }).includes('href="https://courrier.am/x"'))
})

test('l’image d’en-tête est entière sur un fond flouté décoratif', () => {
  // Un portrait était forcé à l'horizontale (cover + max-height) et coupé du
  // front au nez (3 déc. 2026). Le fond flouté a la même URL : une requête.
  const p = page('fr', U(10))
  const m = p.html.match(
    /<figure class="article__figure"><div class="article__frame"><img class="article__backdrop" src="([^"]+)" alt="" aria-hidden="true"[^>]*><img class="article__photo" src="([^"]+)"[^>]*><\/div><figcaption /,
  )
  assert.ok(m, 'figure attendue : cadre, fond décoratif, photo, légende')
  assert.equal(m[1], m[2])
  assert.ok(m[1].includes(encodeURIComponent('https://armenpress.am/storage/10.webp')))
})
