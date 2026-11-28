// La navigation sans rechargement (spec 2026-11-28, § 7) : un clic sur un lien
// interne remplace le contenu sans détruire la barre radio ni son <audio>.
//
// L'invariant gardé ici : on ne fait une navigation douce QUE quand elle est
// sûre — même origine, une page (chemin à slash final), pas /play/, un clic
// simple, même version du site (CSS et JS identiques), et une page cible qui
// porte la coque (html[data-softnav], #radio-bar, le script module). Tout le
// reste retombe sur la navigation classique : le pire cas est la radio coupée,
// jamais une page cassée.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eligible, assetsOf, sameVersion, headPatch } from '../src/softnavRules.js'
import { pageShell } from '../scripts/lib/static-shell.mjs'
import { notFoundHtml } from '../scripts/lib/not-found.mjs'
import { beaconTag } from '../scripts/lib/site-meta.mjs'
import { jsHrefFrom, cssHrefFrom } from '../scripts/lib/brief-pages.mjs'
import { createShared, createVideoSession, routePopstate, videoHistoryBusy } from '../src/videoSession.js'

const O = 'https://armenianews.org'
const click = (over = {}) => ({ href: `${O}/hy/news/`, base: `${O}/hy/`, target: '', download: false, button: 0, mods: false, ...over })

test('eligible : un lien de page du même site, clic simple', () => {
  assert.equal(eligible(click()), true)
  // Slash final, même avec une requête.
  assert.equal(eligible(click({ href: `${O}/hy/news/?x` })), true)
  // Vers la page courante (sans ancre) : une page comme une autre.
  assert.equal(eligible(click({ href: `${O}/hy/`, base: `${O}/hy/` })), true)
})

test('eligible : tout le reste retombe sur la navigation classique', () => {
  assert.equal(eligible(click({ href: 'https://armenieinfo.ch/de/' })), false, 'autre origine')
  assert.equal(eligible(click({ href: `${O}/hy/news?x` })), false, '?x sans slash final')
  assert.equal(eligible(click({ href: `${O}/feed.xml` })), false, 'fichier')
  assert.equal(eligible(click({ href: `${O}/lien.html` })), false, 'carte de liens')
  assert.equal(eligible(click({ href: `${O}/play/x/` })), false, '/play/')
  assert.equal(eligible(click({ href: `${O}/play/` })), false, '/play/ lui-même')
  assert.equal(eligible(click({ target: '_blank' })), false, 'target=_blank')
  assert.equal(eligible(click({ download: true })), false, 'download')
  assert.equal(eligible(click({ mods: true })), false, 'Ctrl-clic')
  assert.equal(eligible(click({ button: 1 })), false, 'clic du milieu')
  assert.equal(eligible(click({ href: `${O}/hy/#top` })), false, '#top sur la même page')
  assert.equal(eligible(click({ sameDoc: true })), false, 'même document déclaré')
  assert.equal(eligible(click({ href: 'mailto:a@b.c' })), false, 'mailto')
  assert.equal(eligible(click({ href: 'not a url' })), false, 'URL illisible')
  // Une ancre vers une AUTRE page reste une page.
  assert.equal(eligible(click({ href: `${O}/hy/news/#politics` })), true)
  assert.equal(eligible(click({ target: '_self' })), true, '_self ne change rien')
})

const page = (css, js) =>
  `<!doctype html><html lang="fr" data-softnav><head><link rel="stylesheet" crossorigin href="/assets/index-${css}.css"><script type="module" crossorigin src="/assets/index-${js}.js"></script></head><body></body></html>`

test('assetsOf : la feuille et le script module de Vite', () => {
  assert.deepEqual(assetsOf(page('aaa', 'bbb')), { css: '/assets/index-aaa.css', js: '/assets/index-bbb.js' })
  assert.deepEqual(assetsOf('<html><body></body></html>'), { css: null, js: null })
  // Les deux lecteurs du build lisent la même chose.
  assert.equal(cssHrefFrom(page('aaa', 'bbb')), '/assets/index-aaa.css')
  assert.equal(jsHrefFrom(page('aaa', 'bbb')), '/assets/index-bbb.js')
  assert.throws(() => jsHrefFrom('<html></html>'), /script/)
})

test('softnav : versions différentes ⇒ rechargement', () => {
  assert.equal(sameVersion(page('a', 'b'), page('a', 'b')), true)
  assert.equal(sameVersion(page('a', 'b'), page('z', 'b')), false, 'CSS différente')
  assert.equal(sameVersion(page('a', 'b'), page('a', 'z')), false, 'JS différent')
  assert.equal(sameVersion(assetsOf(page('a', 'b')), page('a', 'b')), true, 'objets ou HTML')
  // Une page sans script module n'est pas « la même version » : elle ne
  // relancerait pas la coque.
  assert.equal(sameVersion(page('a', 'b'), '<html><head><link rel="stylesheet" href="/assets/index-a.css"></head></html>'), false)
})

const head = (canon, alts, extra = '') => `<!doctype html><html lang="${alts}"><head>
<meta charset="UTF-8" />
<meta name="theme-color" content="#100f0d" />
<title>Titre ${canon} &amp; co</title>
<meta name="description" content="desc" />
<link rel="canonical" href="${O}/${canon}" />
<link rel="alternate" hreflang="en" href="${O}/${canon}" />
<link rel="alternate" hreflang="${alts}" href="${O}/${alts}/${canon}" />
<meta property="og:title" content="t" />
<meta name="twitter:card" content="summary_large_image" />
<script type="application/ld+json">{"@type":"WebPage"}</script>
${extra}
</head><body><h1>x</h1></body></html>`

test('headPatch : canonical et alternates remplacés, theme-color gardé', () => {
  const p = headPatch(head('radio/', 'hy'), head('events/', 'ru'))
  assert.equal(p.title, 'Titre events/ & co')
  assert.equal(p.lang, 'ru')
  assert.ok(p.replace.includes('link[rel="canonical"]'))
  assert.ok(p.replace.includes('link[rel="alternate"]'))
  assert.ok(p.replace.includes('title'))
  assert.ok(!p.replace.some((s) => /theme-color|charset/.test(s)), JSON.stringify(p.replace))
  // Ce qui n'a pas changé n'est pas touché.
  assert.ok(!p.replace.includes('meta[name="description"]'))
  assert.ok(!p.replace.includes('script[type="application/ld+json"]'))
})

test('headPatch : robots, og:, twitter: et JSON-LD suivent la page visée', () => {
  const from = head('a/', 'hy')
  const to = head('a/', 'hy', '<meta name="robots" content="noindex, follow" />')
    .replace('content="t"', 'content="u"')
    .replace('summary_large_image', 'summary')
    .replace('WebPage', 'Article')
  const p = headPatch(from, to)
  for (const sel of ['meta[name="robots"]', 'meta[property^="og:"]', 'meta[name^="twitter:"]', 'script[type="application/ld+json"]']) {
    assert.ok(p.replace.includes(sel), sel)
  }
  // Une balise qui DISPARAÎT est aussi à remplacer (par rien).
  assert.ok(headPatch(to, from).replace.includes('meta[name="robots"]'))
})

const shell = () =>
  pageShell({
    siteId: 'ch',
    lang: 'fr',
    head: '<title>x</title>',
    cssHref: '/assets/index-aaa.css',
    jsHref: '/assets/index-bbb.js',
    body: '<main><h1>x</h1></main>',
  })

test('pageShell : la coque de la navigation douce', () => {
  const html = shell()
  assert.match(html, /<html lang="fr" data-softnav>/)
  assert.equal(html.match(/id="radio-bar"/g)?.length, 1)
  assert.ok(html.includes('<script type="module" crossorigin src="/assets/index-bbb.js"></script>'))
  assert.deepEqual(assetsOf(html), { css: '/assets/index-aaa.css', js: '/assets/index-bbb.js' })
  // Les deux scripts délégués sur document, sur TOUTES les pages : ils doivent
  // déjà être là quand une page qui s'en sert arrive par échange de contenu.
  assert.ok(html.includes('<script src="/share.js" defer></script>'))
  assert.ok(html.includes('<script src="/culture-keys.js" defer></script>'))
  assert.equal(html.match(/\/share\.js/g).length, 1, 'une seule fois')
  // #radio-bar après le contenu, avant les scripts.
  assert.ok(html.indexOf('</main>') < html.indexOf('id="radio-bar"'))
  assert.ok(html.indexOf('id="radio-bar"') < html.indexOf('/share.js'))
})

test('pageShell : aria-current sur la section courante de la barre', () => {
  const base = { siteId: 'ch', lang: 'fr', head: '', cssHref: '/a.css', jsHref: '/a.js', body: '' }
  const culture = pageShell({ ...base, current: 'culture', currentPage: true })
  assert.equal(culture.match(/aria-current=/g)?.length, 1, 'Culture seulement')
  assert.match(culture, /href="\/culture\/" aria-current="page"/)
  const article = pageShell({ ...base, current: 'news' })
  assert.match(article, /href="\/actualites\/" aria-current="true"/)
  const brief = pageShell(base)
  assert.ok(!/<nav class="brief-nav__links">[^]*aria-current[^]*<\/nav>/.test(brief), 'la brève ne marque rien')
})

test('notFoundHtml : pas de navigation douce vers la 404', () => {
  for (const id of ['ch', 'org']) {
    const html = notFoundHtml(id)
    assert.ok(!html.includes('data-softnav'), id)
    assert.ok(!html.includes('id="radio-bar"'), id)
  }
})

test('beaconTag : Cloudflare suit les changements d’historique', () => {
  assert.match(beaconTag('ch'), /data-cf-beacon='\{"token": "[0-9a-f]{32}", "spa": true\}'/)
  assert.equal(JSON.parse(beaconTag('org').match(/data-cf-beacon='([^']+)'/)[1]).spa, true)
})

// L'ordre qui compte (Task 7) : le lecteur vidéo pose une entrée d'historique
// et la retire par un history.back() DIFFÉRÉ. Une navigation douce qui
// pousserait son entrée pendant ce temps se ferait annuler par ce retour.
// Règle : tant qu'un lecteur est ouvert, ou que son retour n'est pas arrivé,
// pas de navigation douce — le lien suit la navigation classique.
test('softnav : jamais pendant que le lecteur vidéo tient l’historique', () => {
  const shared = createShared()
  const entries = [{}]
  const history = {
    pushState: (s) => entries.push(s),
    back: () => entries.pop(),
    state: () => entries.at(-1),
  }
  const s = createVideoSession({ dispatch: () => {}, history, shared, defer: (fn) => fn() })
  assert.equal(videoHistoryBusy(shared), false)
  s.open()
  assert.equal(videoHistoryBusy(shared), true, 'lecteur ouvert')
  s.close()
  assert.equal(videoHistoryBusy(shared), true, 'retour pas encore arrivé')
  routePopstate(shared)
  assert.equal(videoHistoryBusy(shared), false, 'retour arrivé')
  // Le bouton Retour qui ferme le lecteur : libre aussitôt.
  const t = createVideoSession({ dispatch: () => {}, history, shared, defer: (fn) => fn() })
  t.open()
  routePopstate(shared)
  assert.equal(videoHistoryBusy(shared), false)
})
