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
import { eligible, assetsOf, sameVersion, headPatch, appChunkOf } from '../src/softnavRules.js'
import { pageShell } from '../scripts/lib/static-shell.mjs'
import { notFoundHtml } from '../scripts/lib/not-found.mjs'
import { beaconTag } from '../scripts/lib/site-meta.mjs'
import { jsHrefFrom, cssHrefFrom } from '../scripts/lib/brief-pages.mjs'
import { createShared, createVideoSession, routePopstate, videoHistoryBusy } from '../src/videoSession.js'
import { readFileSync } from 'node:fs'
import { createSoftnav, needsReload, leaveY, takeY, createPageCache, CACHE_MAX, CACHE_TTL_MS, FETCH_TIMEOUT_MS } from '../src/softnav.js'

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

// Le morceau App porte news.json : son nom change à chaque instantané. Il ne
// fait pas la version du site — sinon chaque déploiement horaire ferait
// recharger la première navigation (radio coupée) — et l'App de la page
// reçue se charge depuis SA balise data-app.
const reactPage = (js, app) =>
  page('a', js).replace('</head>', `<link rel="modulepreload" crossorigin href="/assets/i18n-s.js"><link rel="modulepreload" crossorigin href="/assets/mountApp-${app}.js" data-app></head>`)

test("appChunkOf : l'adresse du morceau App, lue dans la page", () => {
  assert.equal(appChunkOf(reactPage('b', 'v1')), '/assets/mountApp-v1.js')
  assert.equal(appChunkOf('<link rel="modulepreload" data-app="" href="/assets/mountApp-x.js">'), '/assets/mountApp-x.js', 'attribut sérialisé par le DOM')
  assert.equal(appChunkOf(page('a', 'b')), null, 'page statique')
  assert.equal(appChunkOf('<link rel="modulepreload" href="/assets/mountApp-x.js">'), null, 'sans data-app')
  assert.equal(appChunkOf('<link rel="stylesheet" data-app href="/assets/x.js">'), null, 'pas un modulepreload')
})

test("softnav : un nouvel instantané des données n'est pas une autre version", () => {
  assert.equal(sameVersion(reactPage('b', 'v1'), reactPage('b', 'v2')), true, 'seul le morceau App diffère')
  assert.equal(sameVersion(reactPage('b', 'v1'), reactPage('z', 'v1')), false, 'la coque a changé')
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
  // La vue React et les <audio> du moteur, chacun son conteneur.
  assert.ok(html.includes('<div id="radio-bar"><div id="radio-bar-ui"></div><div id="radio-bar-audio"></div></div>'))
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

test('pageShell sans script module : ni data-softnav ni #radio-bar', () => {
  const html = pageShell({ siteId: 'ch', lang: 'fr', head: '', cssHref: '/a.css', body: '<main></main>' })
  assert.ok(html.includes('<html lang="fr">'))
  assert.ok(!html.includes('data-softnav'))
  assert.ok(!html.includes('radio-bar'))
  assert.ok(!html.includes('type="module"'))
  // Les scripts délégués restent : sans danger, et la page peut en avoir besoin.
  assert.ok(html.includes('/share.js'))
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

// ---- L'orchestration (createSoftnav), sur un faux navigateur ----------------
//
// Les courses qui laisseraient une page fausse ou figée : Retour puis Avancer
// rapprochés, un chargement qui ne répond jamais, deux clics rapprochés, un
// Retour pendant un chargement. Invariant commun : à la fin, le contenu affiché
// est celui de l'URL — ou bien la navigation classique a pris le relais.
const H = 'https://armenieinfo.ch'
const tick = () => new Promise((r) => setImmediate(r))
const settle = async () => {
  for (let i = 0; i < 10; i++) await tick()
}

function fakeBrowser(start = `${H}/`) {
  const location = { href: start }
  const entries = [{ url: start, state: null }]
  let index = 0
  const history = {
    get state() {
      return entries[index].state
    },
    pushState(state, _t, url) {
      entries.splice(index + 1)
      entries.push({ url: new URL(url, location.href).href, state })
      index++
      location.href = entries[index].url
    },
    replaceState(state, _t, url) {
      entries[index] = { url: url ? new URL(url, location.href).href : entries[index].url, state }
      location.href = entries[index].url
    },
  }
  // Retour / Avancer : l'URL change, puis popstate (que le test transmet).
  const go = (d) => {
    index += d
    location.href = entries[index].url
    return entries[index].state
  }
  const calls = []
  const fetch = (url, { signal }) =>
    new Promise((resolve, reject) => {
      calls.push({
        url,
        signal,
        respond: (html = `<html><head><title>${url}</title></head></html>`, finalUrl = url) =>
          resolve({ status: 200, url: finalUrl, headers: { get: () => 'text/html' }, text: async () => html }),
      })
      signal.addEventListener('abort', () => reject(new Error('AbortError')))
    })
  const timers = new Map()
  let n = 0
  const fakeTimers = {
    setTimeout: (fn) => (timers.set(++n, fn), n),
    clearTimeout: (id) => timers.delete(id),
  }
  const fire = () => [...timers.values()].forEach((fn) => fn())
  const shown = { url: start, swaps: [] }
  const assigned = []
  const titles = []
  const doc = { title: `Titre ${start}` }
  // `gate` : l'attente de swap avant de toucher au document (le démontage de
  // l'App précédente, dans le vrai swap). `honorAlive: false` imite un swap qui
  // ne relirait pas alive() après cette attente.
  // `stall` : 'before' / 'after' — une attente qui ne se résout JAMAIS (le
  // démontage, le montage de l'App), bornée par within() comme dans le vrai.
  const ctl = { gate: null, honorAlive: true, stall: null }
  const never = () => new Promise(() => {})
  const swap = async ({ url, html, alive, commit, within }) => {
    if (ctl.gate) await ctl.gate
    if (ctl.stall === 'before') await within(never())
    if (ctl.honorAlive && alive && !alive()) return
    doc.title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? doc.title
    commit()
    shown.url = url
    shown.swaps.push(url)
    if (ctl.stall === 'after') await within(never())
  }
  return {
    location, history, entries, go, fetch, calls, timers: fakeTimers, fire, shown, assigned, titles, swap, doc, ctl,
    assign: (u) => assigned.push(u),
    setTitle: (x) => {
      titles.push(x)
      doc.title = x
    },
    getTitle: () => doc.title,
  }
}

const softnavOn = (b) =>
  createSoftnav({ fetch: b.fetch, history: b.history, location: b.location, swap: b.swap, assign: b.assign, timers: b.timers, setTitle: b.setTitle, getTitle: b.getTitle, warn: () => {} })

// Une barrière qu'on lève à la main.
const barrier = () => {
  let open
  const p = new Promise((r) => (open = r))
  return { p, open }
}

test('createSoftnav : un clic pousse une entrée ; vers la page affichée, il la remplace', async () => {
  const b = fakeBrowser()
  const nav = softnavOn(b)
  const p = nav.navigate(`${H}/culture/`)
  b.calls[0].respond()
  await p
  assert.equal(b.location.href, `${H}/culture/`)
  assert.equal(b.shown.url, `${H}/culture/`)
  assert.equal(b.entries.length, 2)
  const q = nav.navigate(`${H}/culture/`)
  b.calls[1].respond()
  await q
  assert.equal(b.entries.length, 2, 'replaceState, pas une seconde entrée')
  assert.equal(b.shown.swaps.length, 2)
})

test('createSoftnav : Retour puis Avancer rapprochés, le contenu suit l’URL', async () => {
  const b = fakeBrowser(`${H}/w/`)
  const nav = softnavOn(b)
  const p = nav.navigate(`${H}/x/`)
  b.calls[0].respond()
  await p
  // W est le premier document : jamais reçu par fetch, pas en cache.
  const back = nav.popstate(b.go(-1)) // → W, chargement en cours
  assert.equal(b.calls.length, 2)
  const fwd = nav.popstate(b.go(+1)) // → X avant que W n'arrive
  assert.equal(b.calls[1].signal.aborted, true, 'le chargement de W est abandonné')
  b.calls[1].respond() // trop tard
  await Promise.all([back, fwd])
  await settle()
  assert.equal(b.location.href, `${H}/x/`)
  assert.equal(b.shown.url, `${H}/x/`, 'X affiché sous l’URL X')
  assert.deepEqual(b.assigned, [])

  // Variante : W arrive et s'échange AVANT l'Avancer — l'Avancer remet X.
  const back2 = nav.popstate(b.go(-1))
  b.calls[2].respond()
  await back2
  assert.equal(b.shown.url, `${H}/w/`)
  await nav.popstate(b.go(+1)) // X est en cache
  assert.equal(b.shown.url, `${H}/x/`)
  assert.equal(b.location.href, `${H}/x/`)
})

test('createSoftnav : un chargement qui ne répond jamais finit en navigation classique', async () => {
  const b = fakeBrowser()
  const nav = softnavOn(b)
  const p = nav.navigate(`${H}/culture/`)
  await tick()
  assert.deepEqual(b.assigned, [], 'pas avant le délai')
  b.fire()
  await p
  assert.deepEqual(b.assigned, [`${H}/culture/`])
  assert.equal(b.calls[0].signal.aborted, true)
  assert.equal(b.shown.swaps.length, 0)
  // Rien n'est bloqué : le clic suivant passe.
  const q = nav.navigate(`${H}/radio/`)
  b.calls[1].respond()
  await q
  assert.equal(b.shown.url, `${H}/radio/`)
  assert.ok(FETCH_TIMEOUT_MS >= 3000 && FETCH_TIMEOUT_MS <= 15000)
})

test('createSoftnav : un démontage qui ne finit jamais, avant commit ⇒ navigation classique, rien n’a bougé', async () => {
  const b = fakeBrowser()
  const nav = softnavOn(b)
  b.ctl.stall = 'before'
  const p = nav.navigate(`${H}/culture/`)
  b.calls[0].respond()
  await settle()
  assert.deepEqual(b.assigned, [], 'pas avant le délai')
  b.fire()
  await p
  assert.deepEqual(b.assigned, [`${H}/culture/`])
  assert.equal(b.location.href, `${H}/`, 'historique intact')
  assert.equal(b.shown.swaps.length, 0)
  // La file n'est pas bloquée.
  b.ctl.stall = null
  const q = nav.navigate(`${H}/radio/`)
  b.calls[1].respond()
  await q
  assert.equal(b.shown.url, `${H}/radio/`)
})

test('createSoftnav : un montage qui ne finit jamais, après commit ⇒ la page visée rechargée', async () => {
  const b = fakeBrowser()
  const nav = softnavOn(b)
  b.ctl.stall = 'after'
  const p = nav.navigate(`${H}/culture/`)
  b.calls[0].respond()
  await settle()
  assert.equal(b.location.href, `${H}/culture/`, 'commit fait')
  assert.deepEqual(b.assigned, [])
  b.fire()
  await p
  assert.deepEqual(b.assigned, [`${H}/culture/`])
  // Retour aussi : une attente bornée, puis assign de l'URL de l'entrée.
  const b2 = fakeBrowser(`${H}/w/`)
  const nav2 = softnavOn(b2)
  const r = nav2.navigate(`${H}/x/`)
  b2.calls[0].respond()
  await r
  b2.ctl.stall = 'before'
  const back = nav2.popstate(b2.go(-1))
  b2.calls[1].respond()
  await settle()
  b2.fire()
  await back
  assert.deepEqual(b2.assigned, [`${H}/w/`])
})

test('createSoftnav : un clic plus récent abandonne le précédent', async () => {
  const b = fakeBrowser()
  const nav = softnavOn(b)
  const pa = nav.navigate(`${H}/a/`)
  const pb = nav.navigate(`${H}/b/`)
  assert.equal(b.calls[0].signal.aborted, true)
  b.calls[1].respond()
  b.calls[0].respond() // après coup : ignoré
  await Promise.all([pa, pb])
  await settle()
  assert.deepEqual(b.shown.swaps, [`${H}/b/`])
  assert.equal(b.location.href, `${H}/b/`)
  assert.deepEqual(b.assigned, [])
})

test('createSoftnav : Retour pendant un chargement', async () => {
  const b = fakeBrowser(`${H}/w/`)
  const nav = softnavOn(b)
  const p = nav.navigate(`${H}/x/`)
  b.calls[0].respond()
  await p
  const py = nav.navigate(`${H}/y/`) // en cours…
  const back = nav.popstate(b.go(-1)) // … Retour vers W
  assert.equal(b.calls[1].signal.aborted, true, 'Y abandonné')
  b.calls[2].respond() // W
  b.calls[1].respond() // Y, trop tard
  await Promise.all([py, back])
  await settle()
  assert.equal(b.location.href, `${H}/w/`)
  assert.equal(b.shown.url, `${H}/w/`)
  assert.deepEqual(b.assigned, [])
})

test('createSoftnav : titre posé dès le popstate quand la page est en cache', async () => {
  const b = fakeBrowser(`${H}/w/`)
  const nav = softnavOn(b)
  for (const u of ['x', 'y']) {
    const p = nav.navigate(`${H}/${u}/`)
    b.calls.at(-1).respond(`<html><head><title>Page ${u}</title></head></html>`)
    await p
  }
  const back = nav.popstate(b.go(-1))
  assert.deepEqual(b.titles, ['Page x'], 'synchrone, avant tout échange')
  await back
  assert.equal(b.shown.url, `${H}/x/`)
})

// Le vrai swap attend le démontage de l'App précédente avant de toucher au
// document. Un Avancer arrivé pendant cette attente ramène l'URL sur la page
// affichée : l'échange vers X doit être abandonné, sinon X s'afficherait sous
// l'URL de Y.
test('createSoftnav : Retour puis Avancer pendant l’attente du swap, rien ne s’échange', async () => {
  const b = fakeBrowser(`${H}/w/`)
  const nav = softnavOn(b)
  for (const u of ['x', 'y']) {
    const p = nav.navigate(`${H}/${u}/`)
    b.calls.at(-1).respond(`<html><head><title>Page ${u}</title></head></html>`)
    await p
  }
  assert.equal(b.doc.title, 'Page y')
  const gate = barrier()
  b.ctl.gate = gate.p
  const back = nav.popstate(b.go(-1)) // → X, en cache : swap entre dans son attente
  await settle()
  assert.equal(b.doc.title, 'Page x', 'titre posé d’avance')
  const fwd = nav.popstate(b.go(+1)) // → Y, la page affichée
  gate.open()
  await Promise.all([back, fwd])
  await settle()
  assert.equal(b.location.href, `${H}/y/`)
  assert.deepEqual(b.shown.swaps, [`${H}/x/`, `${H}/y/`], 'aucun échange de plus')
  assert.equal(nav.current, `${H}/y/`)
  assert.equal(b.doc.title, 'Page y', 'le titre de la page affichée est rendu')
})

// Le mode (push ou replace) se décide au moment de l'échange, pas à l'arrivée
// de la page : un échange encore en cours devant dans la file peut changer la
// page affichée entre les deux.
test('createSoftnav : le mode se décide dans la file, sur la page affichée à ce moment', async () => {
  const b = fakeBrowser()
  const nav = softnavOn(b)
  b.ctl.honorAlive = false
  const gate = barrier()
  b.ctl.gate = gate.p
  const pa = nav.navigate(`${H}/x/`)
  b.calls[0].respond()
  await settle() // l'échange vers X attend devant la file
  const pb = nav.navigate(`${H}/x/`)
  b.calls[1].respond()
  await settle() // la page arrive alors que X n'est pas encore affichée
  gate.open()
  await Promise.all([pa, pb])
  await settle()
  assert.equal(b.location.href, `${H}/x/`)
  assert.equal(b.entries.length, 2, 'X une seule fois dans l’historique')
})

// Un Retour vers une page en cache pose son titre d'avance ; s'il est rendu
// caduc avant l'échange, le titre de la page affichée revient.
test('createSoftnav : Retour abandonné, le titre de la page affichée revient', async () => {
  const b = fakeBrowser(`${H}/w/`)
  const nav = softnavOn(b)
  for (const u of ['x', 'y']) {
    const p = nav.navigate(`${H}/${u}/`)
    b.calls.at(-1).respond(`<html><head><title>Page ${u}</title></head></html>`)
    await p
  }
  const back = nav.popstate(b.go(-1)) // titre « Page x » posé tout de suite
  const fwd = nav.popstate(b.go(+1)) // retour à Y avant tout échange
  await Promise.all([back, fwd])
  await settle()
  assert.deepEqual(b.shown.swaps, [`${H}/x/`, `${H}/y/`])
  assert.equal(b.doc.title, 'Page y')
})

test('createSoftnav : redirection vers une autre origine ⇒ navigation classique', async () => {
  const b = fakeBrowser()
  const nav = softnavOn(b)
  const p = nav.navigate(`${H}/x/`)
  b.calls[0].respond('<html></html>', 'https://example.com/x/')
  await p
  assert.deepEqual(b.assigned, [`${H}/x/`])
  assert.equal(b.shown.swaps.length, 0)
})

test('createPageCache : dix pages au plus, cinq minutes au plus', () => {
  let t = 0
  const c = createPageCache({ now: () => t })
  for (let i = 0; i < 12; i++) c.set(`k${i}`, `h${i}`, null)
  assert.equal(c.size, CACHE_MAX)
  assert.equal(c.get('k0'), null, 'le plus ancien est sorti')
  assert.equal(c.get('k11').html, 'h11')
  c.get('k2') // relu : redevient récent
  c.set('k12', 'h12', null)
  assert.ok(c.get('k2'), 'LRU : relu, gardé')
  assert.equal(c.get('k3'), null)
  t = CACHE_TTL_MS + 1
  assert.equal(c.get('k12'), null, 'périmé')
})

// Corrigés avant la mise en ligne (revue du 1er déc. 2026) : muets, vus
// seulement à l'œil ou au réseau lent. Lu comme du texte : le branchement au
// vrai document ne s'exécute pas sous Node.
test('softnav : défilements instantanés, repli qui recharge vraiment, ancre indécodable sans effet', () => {
  const src = readFileSync(new URL('../src/softnav.js', import.meta.url), 'utf-8')
  assert.doesNotMatch(src, /scrollIntoView\(\)|scrollTo\(0,/, 'html { scroll-behavior: smooth } les animerait')
  assert.doesNotMatch(src, /decodeURIComponent/, 'hashId, qui ne lève pas')
  assert.equal(needsReload('https://a.b/#x', 'https://a.b/#x'), true, 'assign vers la même adresse à ancre ne recharge pas')
  assert.equal(needsReload('https://a.b/#x', 'https://a.b/c/'), false)
  assert.equal(needsReload('https://a.b/#x', 'https://a.b/#y'), true)
  assert.equal(needsReload('https://a.b/', 'https://a.b/'), true)
})

test('softnav : Retour sur une page à ancre — l’App et le mur ne rejouent pas l’ancre', () => {
  for (const f of ['App.jsx', 'components/Social.jsx'])
    assert.match(readFileSync(new URL('../src/' + f, import.meta.url), 'utf-8'), /restoringScroll\(\)/, f)
})

test('softnav : la position quittée survit au rechargement, une fois, sans jamais lever', () => {
  const m = new Map()
  const store = { setItem: (k, v) => m.set(k, v), getItem: (k) => m.get(k) ?? null, removeItem: (k) => m.delete(k) }
  leaveY(store, 'a', 900.4)
  assert.equal(takeY(store, 'a'), 900)
  assert.equal(takeY(store, 'a'), null, 'lue une fois')
  leaveY(store, undefined, 5)
  assert.equal(m.size, 0)
  assert.doesNotThrow(() => leaveY(null, 'a', 1))
  assert.equal(takeY(null, 'a'), null)
})
