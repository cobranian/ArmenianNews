/**
 * La navigation sans rechargement tient-elle, radio en lecture ? (après
 * `npm run build` puis `npm run prerender`)
 *
 * src/softnav.js échange le contenu de la page sans toucher à #radio-bar : la
 * radio doit traverser tout le site, vues React et pages statiques confondues.
 * Rien d'autre que l'oreille ne le dit — un repli sur la navigation classique
 * donne une page juste et une radio coupée, et pour seule trace un
 * avertissement console. Ni les tests, ni `npm run check` ne le voient.
 *
 * Pour chaque vitrine, en 1280 px puis en 390 px (pointer: coarse) :
 *   1. accueil, ▶ dans la barre radio ;
 *   2. clic sur une carte de la une → page résumé (statique) ;
 *   3. clic sur la rubrique Politique → page de rubrique (React) ;
 *   4. clic sur Culture dans la barre → index Culture (statique) ;
 *   5. clic sur un article Culture (statique) ;
 *   5 bis. « Vidéos » dans la barre → page Vidéos (îlot) : une vidéo ouverte
 *      coupe la radio, Échap la rend ; index Culture puis Retour, l’îlot
 *      remonté une fois, la vidéo s’ouvre encore ;
 *   6. Retour jusqu’à l’accueil.
 * À chaque étape : le MÊME <audio> (marqué par dataset.id), en lecture, son
 * currentTime croissant, rangé dans #radio-bar-audio (hors de la racine React
 * de la barre), le bouton « Radio en direct » de l'en-tête NEUF en
 * aria-pressed="true" (l'en-tête est remplacé à chaque échange), le même
 * document (performance.timeOrigin), le titre et <html lang> de la page sur disque, aucune erreur console, aucun
 * « [softnav] navigation classique » ; au Retour, la position de défilement
 * rendue à ±5 px.
 * Puis : changement de langue sur la même vitrine (la radio continue) ; en
 * 390 px, le menu ☰ fermé ne prend pas le focus clavier ; en 1280 px, un
 * chargement qui ne répond jamais finit en navigation classique après le
 * délai. Enfin un FAUX DÉPLOIEMENT : une copie de dist/<site> dans un dossier
 * temporaire, où une page porte une autre feuille CSS — le clic vers elle doit
 * recharger (nouveau document) ; et un FAUX INSTANTANÉ : la même page n'y
 * change que de morceau App (ce que fait un déploiement horaire des données)
 * — le clic doit rester une navigation douce, radio en lecture, l'App montée
 * depuis le morceau neuf.
 *
 * Aucun réseau : les flux radio sont remplacés par un WAV muet servi par le
 * script (interception Puppeteer des requêtes média), et toute requête hors du
 * serveur local est coupée (GA, beacon, titre en cours ; images distantes : SVG vide).
 *
 *   npm run softnav-check
 */
import { existsSync, readFileSync, cpSync, rmSync, mkdtempSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'
import puppeteer from 'puppeteer-core'
import { findChrome } from './lib/chrome.mjs'
import { SITES, newsPath, culturePath, cultureVideosPath, pathFor, langPath, primaryLang, CULTURE_RESERVED_SLUG_SET, NEWS_RUBRIC_SLUGS } from '../sites.config.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const executablePath = findChrome()
if (!executablePath) {
  console.error('Aucun Chrome/Edge trouvé. Posez PUPPETEER_EXECUTABLE_PATH.')
  process.exit(1)
}
for (const site of Object.values(SITES)) {
  if (!existsSync(path.join(root, 'dist', site.id, 'index.html'))) {
    console.error(`dist/${site.id}/index.html absent — npm run build puis npm run prerender.`)
    process.exit(1)
  }
}

// La langue vers laquelle on bascule, sur la même vitrine.
const SWITCH = { ch: 'de', org: 'es' }

const WIDTHS = [
  { name: '1280', viewport: { width: 1280, height: 900 } },
  { name: '390', viewport: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
]

// 120 s de silence, 8 kHz mono 8 bits : le faux flux radio.
function silentWav(seconds = 120, rate = 8000) {
  const n = seconds * rate
  const b = Buffer.alloc(44 + n, 128)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + n, 4)
  b.write('WAVE', 8)
  b.write('fmt ', 12)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate, 28)
  b.writeUInt16LE(1, 32)
  b.writeUInt16LE(8, 34)
  b.write('data', 36)
  b.writeUInt32LE(n, 40)
  return b
}
const WAV = silentWav()

const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')

// Le titre et la langue d'une page, lus dans le fichier servi.
function expected(dir, pathname) {
  const html = readFileSync(path.join(dir, decodeURIComponent(pathname), 'index.html'), 'utf8')
  return {
    title: decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '').trim(),
    lang: html.match(/<html[^>]*\blang="([^"]+)"/)?.[1] ?? null,
  }
}

let failures = 0
let checks = 0
const ok = (cond, label) => {
  checks++
  if (cond) console.log(`  ✓ ${label}`)
  else {
    failures++
    console.error(`  ✗ ${label}`)
  }
  return cond
}

const browser = await puppeteer.launch({
  executablePath,
  headless: 'new',
  // HardwareMediaKeyHandling coupé : sous Windows, ce Chrome s'inscrivait
  // aux commandes média du système, qui lui envoyaient par moments une
  // action « pause » (mesuré : pause() appelée par le gestionnaire
  // mediaSession du moteur, à un instant quelconque du parcours) — une radio
  // coupée par la machine, pas par la navigation.
  args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-features=HardwareMediaKeyHandling'],
})

async function serve(outDir, port) {
  const server = await preview({ root, preview: { port, host: '127.0.0.1', strictPort: true }, build: { outDir } })
  return { origin: server.resolvedUrls.local[0].replace(/\/$/, ''), close: () => new Promise((r) => server.httpServer.close(r)) }
}

// Un onglet neuf, ses requêtes hors du serveur local coupées, les flux radio
// remplacés par le WAV. `state.hang` : un chemin dont le chargement en
// arrière-plan ne répond jamais.
async function openTab(origin, viewport) {
  const ctx = await browser.createBrowserContext()
  const tab = await ctx.newPage()
  await tab.setViewport(viewport)
  const state = { errors: [], softnavWarnings: [], hang: null, docs: 0 }
  tab.on('pageerror', (e) => state.errors.push(`pageerror: ${e.message}`))
  tab.on('console', (m) => {
    const text = m.text()
    if (/\[softnav\]/.test(text)) state.softnavWarnings.push(text)
    else if (m.type() === 'error' && !/Failed to load resource/.test(text)) state.errors.push(text)
    else if (/\[hydratation\]|\[app\]/.test(text)) state.errors.push(text)
  })
  // Qui a mis la radio en pause ? La pile de chaque pause(), et les
  // événements des <audio>, pour le diagnostic d'un échec.
  await tab.evaluateOnNewDocument(() => {
    window.__radioLog = []
    const pause = HTMLMediaElement.prototype.pause
    HTMLMediaElement.prototype.pause = function (...a) {
      if (this.dataset?.id === 'softnav-probe') window.__radioLog.push(`pause() ${new Error().stack.split(String.fromCharCode(10)).slice(2, 7).join(' < ')}`)
      return pause.apply(this, a)
    }
    for (const ev of ['pause', 'ended', 'error', 'emptied', 'stalled', 'abort']) {
      document.addEventListener(ev, (e) => {
        if (e.target?.dataset?.id === 'softnav-probe') window.__radioLog.push(`${ev} @${e.target.currentTime.toFixed(1)} ${e.target.error?.message ?? ''}`)
      }, true)
    }
  })
  await tab.setRequestInterception(true)
  tab.on('request', (req) => {
    const u = req.url()
    if (req.resourceType() === 'document' && u.startsWith(origin)) state.docs++
    if (state.hang && req.resourceType() === 'fetch' && u.startsWith(origin) && new URL(u).pathname === state.hang) return // jamais de réponse
    if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return req.continue()
    if (req.resourceType() === 'media') {
      return req.respond({ status: 200, contentType: 'audio/wav', headers: { 'Access-Control-Allow-Origin': '*' }, body: WAV })
    }
    // Une image distante coupée retire sa figure (src/figureError.js) et raccourcit
    // la page : le défilement rendu au Retour n'y serait plus atteignable.
    if (req.resourceType() === 'image') return req.respond({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"/>' })
    return req.abort()
  })
  return { ctx, tab, state }
}

const snapshot = (tab) =>
  tab.evaluate(() => {
    const a = [...document.querySelectorAll('#radio-bar-audio audio')].find((x) => x.dataset.id === 'softnav-probe')
    const toggles = document.querySelectorAll('[data-radio-toggle]')
    return {
      origin: performance.timeOrigin,
      found: !!a && a.isConnected && a.parentElement.id === 'radio-bar-audio',
      toggles: toggles.length,
      pressed: [...toggles].filter((b) => b.getAttribute('aria-pressed') === 'true').length,
      paused: a ? a.paused : null,
      t: a ? a.currentTime : null,
      bars: document.querySelectorAll('#radio-bar').length,
      title: document.title,
      lang: document.documentElement.lang,
      path: location.pathname,
      y: Math.round(scrollY),
    }
  })

// Attend que la page visée soit en place (URL, titre, langue), puis un temps
// de lecture pour que currentTime avance.
async function arrive(tab, dir, pathname) {
  const exp = expected(dir, pathname)
  try {
    await tab.waitForFunction(
      (p, t, l) => location.pathname === p && document.title === t && document.documentElement.lang === l,
      { timeout: 15000 },
      pathname,
      exp.title,
      exp.lang,
    )
  } catch {
    // Le contrôle qui suit dira ce qui ne va pas.
  }
  await new Promise((r) => setTimeout(r, 900))
  return exp
}

// Une étape où la radio doit avoir traversé : même document, même <audio>,
// toujours en lecture, plus loin qu'avant.
async function stepOk(tab, state, label, exp, before) {
  const s = await snapshot(tab)
  const warn = state.softnavWarnings.splice(0)
  const errs = state.errors.splice(0)
  const log = await tab.evaluate(() => (window.__radioLog ?? []).splice(0))
  if (s.paused || !s.found) for (const l of log) console.error(`      ${l}`)
  ok(
    s.origin === before.origin && s.found && !s.paused && s.t > before.t && s.bars === 1 && s.toggles >= 1 && s.pressed === s.toggles && s.title === exp.title && s.lang === exp.lang && !warn.length && !errs.length,
    `${label} — radio ${s.found ? (s.paused ? 'EN PAUSE' : 'en lecture') : 'PERDUE'} (t ${before.t?.toFixed(1)} → ${s.t?.toFixed(1)})` +
      `, bouton de l'en-tête ${s.pressed}/${s.toggles} en aria-pressed="true"` +
      `${s.origin === before.origin ? '' : ', DOCUMENT RECHARGÉ'}` +
      `${s.title === exp.title ? '' : `, titre « ${s.title} » ≠ « ${exp.title} »`}` +
      `${s.lang === exp.lang ? '' : `, lang ${s.lang} ≠ ${exp.lang}`}` +
      `${warn.length ? `, ${warn.join(' | ')}` : ''}${errs.length ? `, erreurs : ${errs.slice(0, 3).join(' | ')}` : ''}`,
  )
  return s
}

const clickHref = (tab, href) =>
  tab.evaluate((h) => {
    const a = document.querySelector(`a[href="${h}"]`)
    if (!a) return false
    a.click()
    return true
  }, href)

// Défile à une position franche avant de quitter la page (pour éprouver le
// Retour), et la rend telle qu'elle est réellement.
async function scrollAway(tab) {
  await tab.evaluate(() => {
    const max = document.documentElement.scrollHeight - innerHeight
    scrollTo({ top: Math.max(0, Math.min(640, max - 10)), behavior: 'instant' })
  })
  await new Promise((r) => setTimeout(r, 250))
  return tab.evaluate(() => Math.round(scrollY))
}

// Une vidéo de la page Vidéos, radio en lecture : l'îlot est monté UNE fois,
// un clic sur la première carte ouvre le lecteur SANS quitter la page (le
// lien de la carte vise l'article), la radio se coupe (radio:duck), Échap
// ferme, la radio reprend d'elle-même (radio:unduck), le focus revient à la
// carte. Le lecteur YouTube, lui, ne charge rien (requêtes coupées).
async function videoRound(tab, state, label) {
  const probe = () =>
    tab.evaluate(() => {
      const a = [...document.querySelectorAll('#radio-bar-audio audio')].find((x) => x.dataset.id === 'softnav-probe')
      return {
        hosts: document.querySelectorAll('[data-video-grid] [data-video-host]').length,
        vp: document.querySelectorAll('.vp').length,
        paused: a ? a.paused : null,
        path: location.pathname,
        focus: document.activeElement?.getAttribute('data-video-index') ?? null,
      }
    })
  const p0 = await probe()
  ok(p0.hosts === 1, `${label} : îlot monté une fois (${p0.hosts})`)
  const clicked = await tab.evaluate(() => {
    const c = document.querySelector('[data-video-grid] [data-video-index="0"]')
    c?.click()
    return !!c
  })
  await tab.waitForSelector('.vp', { timeout: 5000 }).catch(() => {})
  await new Promise((r) => setTimeout(r, 700))
  const p1 = await probe()
  ok(clicked && p1.vp === 1 && p1.paused === true && p1.path === p0.path, `${label} : lecteur ouvert sur place, radio coupée (${JSON.stringify(p1)})`)
  await tab.keyboard.press('Escape')
  const resumed = await tab
    .waitForFunction(() => {
      const a = [...document.querySelectorAll('#radio-bar-audio audio')].find((x) => x.dataset.id === 'softnav-probe')
      return !document.querySelector('.vp') && a && !a.paused
    }, { timeout: 8000 })
    .then(() => true, () => false)
  await new Promise((r) => setTimeout(r, 900))
  const p2 = await probe()
  ok(resumed && p2.path === p0.path && p2.focus === '0', `${label} : Échap ferme, la radio reprend, focus sur la carte (${JSON.stringify(p2)})`)
  state.softnavWarnings.splice(0)
}

// La barre de rubriques (src/rubricBarScroll.js) : sur téléphone, l'entrée
// courante doit être DANS le champ du conteneur après la navigation ; sur
// ordinateur, la barre ne défile pas (scrollLeft 0). La page, elle, ne bouge
// pas à cause de la barre : stepOk contrôle déjà le défilement vertical.
async function barShowsCurrent(tab, width, label) {
  const m = await tab.evaluate(() => {
    const list = document.querySelector('.rubricbar__list')
    const cur = list?.querySelector('[aria-current]')
    if (!list || !cur) return null
    const l = list.getBoundingClientRect()
    const c = cur.getBoundingClientRect()
    return { inside: c.left >= l.left - 1 && c.right <= l.right + 1, scrollLeft: Math.round(list.scrollLeft), text: cur.textContent.trim() }
  })
  if (!m) return ok(false, `${label} : barre de rubriques ou entrée courante introuvable`)
  return width.name === '390'
    ? ok(m.inside, `${label} : « ${m.text} » visible dans la barre (scrollLeft ${m.scrollLeft})`)
    : ok(m.inside && m.scrollLeft === 0, `${label} : barre à plat, « ${m.text} » visible`)
}

// Les cartes des pistes de l'accueil (réseaux, agenda) : une règle CSS de
// largeur perdue ne casse rien de visible pour un test — les tuiles
// s'écrasent à quelques pixels, sans erreur. Mesuré en offsetWidth (ni
// transformation ni défilement n'y entrent), à chaque largeur. Le mur social
// ne se monte qu'à l'approche de l'écran (SocialSection.jsx) : on y descend,
// on attend ses cartes, on mesure, puis on remonte en haut.
const CARD_MIN = 200
async function homeCardsWide(tab, width) {
  await tab.evaluate(() => {
    document.documentElement.style.scrollBehavior = 'auto'
    document.getElementById('reseaux')?.scrollIntoView()
  })
  await tab.waitForSelector('.shelf__track > .ig-card', { timeout: 15000 }).catch(() => {})
  const m = await tab.evaluate(() =>
    Object.fromEntries(
      ['.ig-card', '.fb-card', '.agenda-card'].map((sel) => {
        const w = [...document.querySelectorAll(`.shelf__track > ${sel}`)].map((el) => el.offsetWidth)
        return [sel, { n: w.length, min: w.length ? Math.min(...w) : null }]
      }),
    ),
  )
  await tab.evaluate(() => {
    scrollTo(0, 0)
    document.documentElement.style.scrollBehavior = ''
  })
  for (const [sel, { n, min }] of Object.entries(m)) {
    ok(n > 0 && min >= CARD_MIN, `accueil ${width.name} px : ${n} ${sel}, la plus étroite ${min} px (≥ ${CARD_MIN})`)
  }
}

async function scenario(site, origin, dir, width) {
  const lang = primaryLang(site.id)
  const { ctx, tab, state } = await openTab(origin, width.viewport)
  try {
    const home = langPath(site.id, lang)
    await tab.goto(origin + home, { waitUntil: 'networkidle0' })
    await tab.waitForSelector('.rbar__play', { timeout: 10000 })
    await homeCardsWide(tab, width)
    await tab.click('.rbar__play')
    const playing = await tab
      .waitForFunction(
        () => {
          const a = [...document.querySelectorAll('#radio-bar-audio audio')].find((x) => !x.paused && x.currentTime > 0.3)
          if (a) a.dataset.id = 'softnav-probe'
          return !!a
        },
        { timeout: 15000 },
      )
      .then(() => true, () => false)
    if (!ok(playing, `accueil ${home} — ▶ lance la radio (faux flux)`)) return
    let before = await snapshot(tab)
    state.errors.splice(0)
    const trail = [] // [chemin, y quitté]

    // 2. Une carte de la une → page résumé.
    const news = newsPath(lang)
    const rubricSlugs = Object.values(NEWS_RUBRIC_SLUGS[lang])
    const summary = await tab.evaluate(
      (np, subs) =>
        [...document.querySelectorAll('.une a[href]')]
          .map((x) => x.getAttribute('href'))
          .find((h) => h.startsWith(np) && /^[0-9a-z]{6,16}\/$/.test(h.slice(np.length)) && !subs.includes(h.slice(np.length))) ?? null,
      news,
      rubricSlugs,
    )
    if (!ok(!!summary, `carte de la une vers une page résumé (${summary})`)) return
    trail.push([home, await scrollAway(tab)])
    await clickHref(tab, summary)
    let exp = await arrive(tab, dir, summary)
    before = await stepOk(tab, state, `une → résumé ${summary}`, exp, before)
    ok(await tab.evaluate(() => !!document.querySelector('[data-article]') && !document.getElementById('root')), 'page résumé : statique (data-article, sans #root)')

    // 3. Rubrique Politique (vue React).
    const rub = newsPath(lang, 'politique')
    trail.push([summary, await scrollAway(tab)])
    ok(await clickHref(tab, rub), `lien vers ${rub} sur la page résumé`)
    exp = await arrive(tab, dir, rub)
    before = await stepOk(tab, state, `résumé → rubrique ${rub}`, exp, before)
    ok(await tab.evaluate(() => !!document.querySelector('#root [data-view="news"]')), 'page de rubrique : vue React montée')
    await barShowsCurrent(tab, width, `rubrique ${rub}`)

    // 4. Culture dans la barre → index Culture (statique).
    const cult = culturePath(lang)
    trail.push([rub, await scrollAway(tab)])
    ok(await clickHref(tab, cult), `lien Culture (${cult}) dans la barre`)
    exp = await arrive(tab, dir, cult)
    before = await stepOk(tab, state, `rubrique → index Culture ${cult}`, exp, before)

    // 5. Un article Culture (statique).
    const article = await tab.evaluate(
      (cp, rubrics) =>
        [...document.querySelectorAll('main a[href]')]
          .map((a) => a.getAttribute('href'))
          .find((h) => h.startsWith(cp) && /^[a-z0-9-]+\/$/.test(h.slice(cp.length)) && !rubrics.includes(h.slice(cp.length, -1))) ?? null,
      cult,
      [...CULTURE_RESERVED_SLUG_SET],
    )
    if (ok(!!article, `article Culture trouvé (${article})`)) {
      trail.push([cult, await scrollAway(tab)])
      await clickHref(tab, article)
      exp = await arrive(tab, dir, article)
      before = await stepOk(tab, state, `index → article Culture ${article}`, exp, before)
      ok(await tab.evaluate(() => !!document.querySelector('nav.rubricbar')), 'article Culture : sa barre de rubriques')
    }

    // 5 bis. « Vidéos » dans la barre Culture → page Vidéos (statique, îlot
    // React monté par l'entrée). Une vidéo ouverte coupe la radio, Échap la
    // rend ; puis l'index, et Retour : l'îlot remonté, une seule fois, et le
    // lecteur s'ouvre encore.
    const vids = cultureVideosPath(lang)
    const here = await tab.evaluate(() => location.pathname)
    trail.push([here, await scrollAway(tab)])
    if (ok(await clickHref(tab, vids), `lien Vidéos (${vids}) dans la barre Culture`)) {
      exp = await arrive(tab, dir, vids)
      before = await stepOk(tab, state, `${here} → page Vidéos ${vids}`, exp, before)
      await barShowsCurrent(tab, width, 'page Vidéos')
      await videoRound(tab, state, 'page Vidéos')
      before = await stepOk(tab, state, 'page Vidéos, après le lecteur', exp, before)
      trail.push([vids, await scrollAway(tab)])
      await clickHref(tab, cult)
      exp = await arrive(tab, dir, cult)
      before = await stepOk(tab, state, `page Vidéos → index Culture ${cult}`, exp, before)
      const [, y] = trail.pop()
      await tab.goBack()
      exp = await arrive(tab, dir, vids)
      before = await stepOk(tab, state, `Retour → ${vids}`, exp, before)
      ok(Math.abs(before.y - y) <= 5, `Retour → ${vids} : défilement ${y} → ${before.y}`)
      await videoRound(tab, state, 'page Vidéos après Retour')
      before = await stepOk(tab, state, 'page Vidéos après Retour, après le lecteur', exp, before)
    }

    // 6. Retour jusqu'à l'accueil, position rendue.
    while (trail.length) {
      const [p, y] = trail.pop()
      await tab.goBack()
      exp = await arrive(tab, dir, p)
      before = await stepOk(tab, state, `Retour → ${p}`, exp, before)
      ok(Math.abs(before.y - y) <= 5, `Retour → ${p} : défilement ${y} → ${before.y}`)
    }

    // Le menu ☰ fermé, au clavier (téléphone seulement).
    if (width.name === '390') {
      const inMenu = []
      await tab.evaluate(() => {
        document.activeElement?.blur()
        scrollTo(0, 0)
      })
      for (let i = 0; i < 30; i++) {
        await tab.keyboard.press('Tab')
        inMenu.push(await tab.evaluate(() => !!document.activeElement?.closest('.nav__links')))
      }
      ok(!inMenu.some(Boolean), `menu ☰ fermé : aucun de ses liens ne prend le focus (${inMenu.filter(Boolean).length})`)
      await tab.click('.nav__toggle')
      await new Promise((r) => setTimeout(r, 450))
      const open = await tab.evaluate(() =>
        [...document.querySelectorAll('.nav__links a, .nav__links button')].every((e) => getComputedStyle(e).visibility === 'visible' && e.getBoundingClientRect().height > 0),
      )
      ok(open, 'menu ☰ ouvert : liens et thème visibles')
      await tab.click('.nav__toggle')
      await new Promise((r) => setTimeout(r, 450))
    }

    // Changement de langue, même vitrine. Les liens de langue sont absolus
    // (https://armenieinfo.ch/de/) : en préversion ils sont d'une autre
    // origine, on les ramène au serveur local comme ils le sont en production.
    const to = SWITCH[site.id]
    const toPath = langPath(site.id, to)
    const barText = () => tab.evaluate(() => document.querySelector('.rbar__toggle')?.textContent?.trim() ?? null)
    const bar0 = await barText()
    const switched = await tab.evaluate((l) => {
      const a = document.querySelector(`a[hreflang="${l}"]`)
      if (!a) return false
      a.setAttribute('href', new URL(a.href).pathname)
      a.click()
      return true
    }, to)
    ok(switched, `lien de langue ${lang} → ${to}`)
    exp = await arrive(tab, dir, toPath)
    before = await stepOk(tab, state, `langue ${lang} → ${to} (${toPath})`, exp, before)
    const bar1 = await barText()
    ok(!!bar1 && bar1 !== bar0, `barre radio passée en ${to} (« ${bar0} » → « ${bar1} »)`)
    ok(state.docs === 1, `un seul document chargé pendant tout le parcours (${state.docs})`)

    // Un chargement qui ne répond jamais (bureau seulement : 8 s d'attente).
    if (width.name === '1280') {
      const hang = pathFor(to, 'about')
      state.hang = hang
      const t0 = Date.now()
      await tab.evaluate((h) => {
        const a = document.createElement('a')
        a.href = h
        a.textContent = 'x'
        document.querySelector('main').append(a)
        a.click()
      }, hang)
      const reloaded = await tab
        .waitForFunction((h, o) => location.pathname === h && performance.timeOrigin !== o && !!document.querySelector('[data-view="about"]'), { timeout: 25000 }, hang, before.origin)
        .then(() => true, () => false)
      const waited = Date.now() - t0
      const warn = state.softnavWarnings.splice(0)
      ok(reloaded && waited >= 7000 && warn.some((w) => /délai dépassé/.test(w)), `chargement pendu → navigation classique après ${waited} ms (${warn.join(' | ')})`)
      state.errors.splice(0)
    }
  } finally {
    await ctx.close().catch(() => {})
  }
}

// Le faux déploiement : une copie de dist/<site> où la page de rubrique
// Politique porte une autre feuille CSS, comme si le site avait été republié
// entre l'ouverture de « À la une » et le clic.
async function fakeDeploy(site, width) {
  const lang = primaryLang(site.id)
  const tmp = mkdtempSync(path.join(os.tmpdir(), `softnav-${site.id}-`))
  const dir = path.join(tmp, site.id)
  cpSync(path.join(root, 'dist', site.id), dir, { recursive: true })
  const rub = newsPath(lang, 'politique')
  const file = path.join(dir, rub, 'index.html')
  const html = readFileSync(file, 'utf8')
  const css = html.match(/href="(\/assets\/index-[^"]+\.css)"/)?.[1]
  const served = await serve(dir, 4179)
  try {
    if (!ok(!!css, `faux déploiement : feuille CSS trouvée dans ${rub}`)) return
    const next = css.replace(/\.css$/, '-deploy.css')
    cpSync(path.join(dir, css), path.join(dir, next))
    writeFileSync(file, html.replaceAll(css, next))
    const { ctx, tab, state } = await openTab(served.origin, width.viewport)
    try {
      // Départ de « À la une » (vue React, comme l'accueil) : depuis le 28 nov.
      // 2026 l'accueil n'a plus de barre des rubriques, donc plus de lien vers
      // une rubrique ; la barre de la vue Actualités en porte un.
      await tab.goto(served.origin + newsPath(lang), { waitUntil: 'networkidle0' })
      const o = await tab.evaluate(() => performance.timeOrigin)
      ok(await clickHref(tab, rub), `faux déploiement : lien vers ${rub} sur « À la une »`)
      const reloaded = await tab
        .waitForFunction((p, o0) => location.pathname === p && performance.timeOrigin !== o0 && !!document.querySelector('[data-view="news"]'), { timeout: 15000 }, rub, o)
        .then(() => true, () => false)
      const nav = await tab.evaluate(() => performance.getEntriesByType('navigation')[0]?.name ?? null)
      const warn = state.softnavWarnings.splice(0)
      ok(
        reloaded && nav?.endsWith(rub) && warn.some((w) => /autre version/.test(w)) && state.docs === 2,
        `faux déploiement : le clic recharge (${state.docs} documents, navigation ${nav}, ${warn.join(' | ')})`,
      )
    } finally {
      await ctx.close().catch(() => {})
    }
  } finally {
    await served.close()
    rmSync(tmp, { recursive: true, force: true })
  }
}

// Le faux INSTANTANÉ : le déploiement horaire ne change que les données, donc
// que le morceau App (il porte news.json) — la page de rubrique d'une copie de
// dist/<site> annonce un morceau App renommé. Le clic doit rester une
// navigation douce (un seul document, radio en lecture), et monter l'App
// depuis le morceau de la page REÇUE, sur les mêmes morceaux partagés.
async function fakeSnapshot(site, width) {
  const lang = primaryLang(site.id)
  const tmp = mkdtempSync(path.join(os.tmpdir(), `softnav-snap-${site.id}-`))
  const dir = path.join(tmp, site.id)
  cpSync(path.join(root, 'dist', site.id), dir, { recursive: true })
  const rub = newsPath(lang, 'politique')
  const file = path.join(dir, rub, 'index.html')
  const html = readFileSync(file, 'utf8')
  const app = html.match(/<link[^>]+href="(\/assets\/mountApp-[^"]+\.js)"[^>]*data-app/)?.[1]
  const served = await serve(dir, 4180)
  try {
    if (!ok(!!app, `faux instantané : morceau App (data-app) trouvé dans ${rub}`)) return
    const next = app.replace(/\.js$/, '-snap.js')
    cpSync(path.join(dir, app), path.join(dir, next))
    writeFileSync(file, html.replaceAll(app, next))
    const { ctx, tab, state } = await openTab(served.origin, width.viewport)
    try {
      // Départ de « À la une » (vue React, comme l'accueil) : depuis le 28 nov.
      // 2026 l'accueil n'a plus de barre des rubriques, donc plus de lien vers
      // une rubrique ; la barre de la vue Actualités en porte un.
      await tab.goto(served.origin + newsPath(lang), { waitUntil: 'networkidle0' })
      await tab.waitForSelector('.rbar__play', { timeout: 10000 })
      await tab.click('.rbar__play')
      const playing = await tab
        .waitForFunction(() => [...document.querySelectorAll('#radio-bar-audio audio')].some((x) => !x.paused && x.currentTime > 0.3), { timeout: 15000 })
        .then(() => true, () => false)
      const o = await tab.evaluate(() => performance.timeOrigin)
      ok(playing && (await clickHref(tab, rub)), `faux instantané : radio en lecture, lien vers ${rub}`)
      const mounted = await tab
        .waitForFunction((p) => location.pathname === p && !!document.querySelector('#root [data-view="news"]'), { timeout: 15000 }, rub)
        .then(() => true, () => false)
      await new Promise((r) => setTimeout(r, 600))
      const s = await tab.evaluate(
        (n) => ({
          origin: performance.timeOrigin,
          loaded: performance.getEntriesByType('resource').some((e) => e.name.endsWith(n)),
          playing: [...document.querySelectorAll('#radio-bar-audio audio')].some((x) => !x.paused),
        }),
        next,
      )
      const warn = state.softnavWarnings.splice(0)
      const errs = state.errors.splice(0)
      ok(
        mounted && s.origin === o && state.docs === 1 && s.loaded && s.playing && !warn.length && !errs.length,
        `faux instantané : navigation douce (${state.docs} document${state.docs > 1 ? 's' : ''}, morceau ${s.loaded ? 'neuf chargé' : 'NEUF NON CHARGÉ'}, radio ${s.playing ? 'en lecture' : 'COUPÉE'}${warn.length ? `, ${warn.join(' | ')}` : ''}${errs.length ? `, erreurs : ${errs.slice(0, 3).join(' | ')}` : ''})`,
      )
    } finally {
      await ctx.close().catch(() => {})
    }
  } finally {
    await served.close()
    rmSync(tmp, { recursive: true, force: true })
  }
}

try {
  for (const site of Object.values(SITES)) {
    const dir = path.join(root, 'dist', site.id)
    const served = await serve(path.join('dist', site.id), 4177)
    try {
      for (const width of WIDTHS) {
        console.log(`\n${site.id} — ${width.name} px`)
        await scenario(site, served.origin, dir, width)
      }
    } finally {
      await served.close()
    }
    console.log(`\n${site.id} — faux déploiement`)
    await fakeDeploy(site, WIDTHS[0])
    console.log(`\n${site.id} — faux instantané des données`)
    await fakeSnapshot(site, WIDTHS[0])
  }
} finally {
  await browser.close()
}

console.log(`\n${checks - failures}/${checks} contrôles verts`)
process.exit(failures ? 1 : 0)
