// La navigation sans rechargement (spec 2026-11-28, § 7) : un clic sur un lien
// interne charge la page visée en arrière-plan et remplace le contenu du
// document, sans jamais toucher à #radio-bar — la barre radio et ses deux
// <audio> (src/radio/engine.js) traversent donc tout le site, vues React et
// pages statiques confondues. Chaque page garde sa vraie URL et son vrai HTML :
// Google, les partages et un rechargement voient exactement ce qu'ils voyaient.
//
// Trois étages :
//   - src/softnavRules.js : les règles pures (quel clic, quelle page, quelle
//     balise du <head>) ;
//   - createSoftnav (ici) : l'orchestration — chargements, délai, abandon,
//     file des échanges, Retour / Avancer —, sans DOM, avec fetch, history,
//     location et minuteries injectés : test/softnav.test.mjs la pilote ;
//   - startSoftnav (ici) : le branchement au vrai document, et l'échange DOM.
//
// REPLI : au moindre doute, location.assign(url) — la navigation classique.
// Réponse non 200, autre origine, délai dépassé (FETCH_TIMEOUT_MS), page sans
// html[data-softnav] (404, cartes lien*.html, /play/), autre version du site
// (un déploiement entre deux clics), exception. Le pire cas est la radio
// coupée, jamais une page fausse ou figée.
//
// LE LECTEUR VIDÉO tient l'historique tant qu'il est ouvert (son entrée, puis
// son history.back() différé : src/videoSession.js). Une entrée poussée ici
// pendant ce temps serait défaite par ce retour : on n'intercepte alors pas le
// clic (videoHistoryBusy), le navigateur fait la navigation classique.
//
// GA4 : aucun page_view envoyé d'ici. La mesure améliorée « changements
// d'historique » de GA4 compte chaque pushState, et lit document.title à ce
// moment-là — d'où le titre posé AVANT pushState, et dès le popstate quand la
// page est en cache. Un envoi manuel compterait double. Le beacon Cloudflare
// suit l'historique grâce à `"spa": true` (beaconTag, scripts/lib/site-meta.mjs).
import { appChunkOf, assetsOf, eligible, headPatch, sameVersion } from './softnavRules.js'
import { hashId } from './hashId.js'
import { videoHistoryBusy } from './videoSession.js'

// Au-delà, le réseau est jugé perdu : navigation classique, que le navigateur
// sait mieux attendre (et afficher) que nous.
export const FETCH_TIMEOUT_MS = 8000
// Le cache des pages reçues, pour Retour / Avancer : petit et périssable — le
// fil change toutes les heures, un Retour vers une page vieille de plus de
// CACHE_TTL_MS la recharge.
export const CACHE_MAX = 10
export const CACHE_TTL_MS = 5 * 60 * 1000

export class Fallback extends Error {}

export const keyOf = (href, base) => {
  const u = new URL(href, base)
  return u.origin + u.pathname + u.search
}

export function createPageCache({ max = CACHE_MAX, ttl = CACHE_TTL_MS, now = Date.now } = {}) {
  const pages = new Map() // clé → { html, title, at }, du plus ancien au plus récent
  return {
    get(k) {
      const e = pages.get(k)
      if (!e) return null
      pages.delete(k)
      if (now() - e.at > ttl) return null
      pages.set(k, e)
      return e
    },
    set(k, html, title) {
      pages.delete(k)
      pages.set(k, { html, title, at: now() })
      while (pages.size > max) pages.delete(pages.keys().next().value)
    },
    get size() {
      return pages.size
    },
  }
}

// L'orchestration. `swap({url, html, y, alive, commit, within})` fait l'échange DOM et
// appelle `commit()` à l'instant où l'historique doit changer (titre posé, App
// pas encore montée). `alive()` dit si l'échange est toujours voulu : swap le
// relit APRÈS sa dernière attente (le démontage de l'App précédente) et AVANT
// de toucher au document — un Retour ou un clic arrivé pendant cette attente
// ne doit pas voir son URL recouverte par le contenu d'une autre page.
//
// `within(p)` borne chacune de ses attentes (le démontage de l'App, son
// montage) au même délai que le chargement : sans borne, une promesse qui ne
// se résout jamais bloquerait la file des échanges, donc toute navigation
// suivante. Le délai dépassé lève Fallback : avant commit(), rien n'a bougé ;
// après, l'URL est déjà celle de la page visée — dans les deux cas la
// navigation classique (assign) la recharge entière.
//
// Les CHARGEMENTS sont concurrents : chaque navigation abandonne la précédente
// (AbortController) et porte son délai. Seuls les ÉCHANGES passent un par un,
// et un échange vérifie au moment de s'exécuter qu'il est toujours le dernier
// demandé et que l'URL est toujours la sienne — l'URL et le contenu ne peuvent
// pas diverger, même sur Retour puis Avancer rapprochés.
export function createSoftnav({
  fetch,
  history,
  location,
  swap,
  assign,
  scrollY = () => 0,
  setTitle = () => {},
  getTitle = () => null,
  // Des fonctions, pas les méthodes du navigateur posées dans un objet :
  // `timers.setTimeout(…)` appellerait window.setTimeout avec this = timers
  // (« Illegal invocation »), et chaque clic tomberait en repli.
  timers = { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (id) => clearTimeout(id) },
  now = Date.now,
  timeoutMs = FETCH_TIMEOUT_MS,
  cache = createPageCache({ now }),
  warn = (...a) => console.warn(...a),
}) {
  // La seule trace d'un repli : la page se recharge, rien d'autre ne le dit.
  const fallback = (err) => warn('[softnav] navigation classique :', err?.message ?? err)
  const here = () => location.href
  const origin = () => new URL(here()).origin
  let current = keyOf(here()) // la page AFFICHÉE
  let entry = 0
  const newKey = () => `${now().toString(36)}-${++entry}`
  // Chaque entrée d'historique a sa clé ; `shownKey` est celle de l'entrée
  // affichée, dont on garde la position de défilement en la quittant.
  const keyed = () => {
    const state = history.state ?? {}
    if (!state.key) history.replaceState({ ...state, softnav: true, key: newKey(), y: state.y ?? 0 }, '')
    return history.state.key
  }
  let shownKey = keyed()
  // Le titre de la page AFFICHÉE : un Retour pose le titre de la page en cache
  // avant de savoir s'il l'échangera, et doit le rendre s'il ne le fait pas.
  let shownTitle = getTitle()
  const scrolls = new Map()

  let seq = 0
  let inflight = null
  let queue = Promise.resolve()

  // Une navigation de plus : la précédente est abandonnée.
  function begin() {
    inflight?.abort()
    const ctrl = new AbortController()
    inflight = ctrl
    const my = ++seq
    return { ctrl, stale: () => my !== seq }
  }

  function enqueue(job) {
    const p = queue.then(job)
    queue = p.catch(() => {})
    return p
  }

  async function load(url, signal) {
    const res = await fetch(url, { credentials: 'same-origin', signal })
    if (res.status !== 200) throw new Fallback(`statut ${res.status}`)
    if (!/text\/html/.test(res.headers?.get?.('content-type') ?? 'text/html')) throw new Fallback('pas du HTML')
    // L'URL finale (Firebase redirige /radio vers /radio/, /events/ vers
    // /agenda/ sur le .ch) : c'est elle qu'on inscrira dans l'historique —
    // jamais une autre origine.
    const finalUrl = new URL(res.url || url, here()).href
    if (new URL(finalUrl).origin !== origin()) throw new Fallback('autre origine')
    const html = await res.text()
    const page = { html, finalUrl, title: headPatch('', html).title }
    cache.set(keyOf(finalUrl), html, page.title)
    return page
  }

  // Une attente bornée par le délai de navigation.
  function within(p) {
    let timer
    const timeout = new Promise((_, reject) => {
      timer = timers.setTimeout(() => reject(new Fallback('délai dépassé')), timeoutMs)
    })
    return Promise.race([p, timeout]).finally(() => timers.clearTimeout(timer))
  }

  async function fetchPage(url, ctrl) {
    let timer
    const timeout = new Promise((_, reject) => {
      timer = timers.setTimeout(() => {
        ctrl.abort()
        reject(new Fallback('délai dépassé'))
      }, timeoutMs)
    })
    try {
      return await Promise.race([load(url, ctrl.signal), timeout])
    } finally {
      timers.clearTimeout(timer)
    }
  }

  function commit(mode, url, key) {
    if (mode === 'push') history.pushState({ softnav: true, key: newKey(), y: 0 }, '', url)
    else if (mode === 'replace') history.replaceState({ ...history.state, softnav: true, key: keyed(), y: 0 }, '', url)
    current = keyOf(here())
    shownKey = mode === 'pop' ? key : history.state?.key
    shownTitle = getTitle()
  }

  // Un échange, s'il est toujours voulu au moment de toucher au document.
  // Rend true si l'historique a changé.
  async function swapIf({ url, html, y, alive, commit: doCommit }) {
    let committed = false
    await swap({
      url,
      html,
      y,
      alive,
      within,
      commit: () => {
        committed = true
        doCommit()
      },
    })
    return committed
  }

  // Un clic.
  function navigate(url) {
    // 1. La position de l'entrée qu'on quitte, dans son history.state.
    const leaving = keyed()
    scrolls.set(leaving, scrollY())
    history.replaceState({ ...history.state, y: scrollY() }, '')
    const { ctrl, stale } = begin()
    const hash = new URL(url, here()).hash
    return (async () => {
      try {
        const page = await fetchPage(url, ctrl)
        if (stale()) return
        const target = hash && !page.finalUrl.includes('#') ? page.finalUrl + hash : page.finalUrl
        await enqueue(async () => {
          if (stale()) return
          // Un lien vers la page affichée (sans ancre) la rafraîchit, sans
          // doubler l'entrée d'historique. Décidé ICI, dans la file : un
          // échange qui la précédait a pu changer la page affichée.
          const mode = !hash && keyOf(target) === current ? 'replace' : 'push'
          await swapIf({ url: target, html: page.html, y: null, alive: () => !stale(), commit: () => commit(mode, target) })
        })
      } catch (err) {
        if (stale()) return
        fallback(err)
        assign(url)
      }
    })()
  }

  // Retour / Avancer. Toujours une navigation de plus (elle abandonne celle en
  // cours) ; l'échange, s'il en faut un, se décide au moment de s'exécuter.
  function popstate(state) {
    const href = here()
    const k = keyOf(href)
    const { ctrl, stale } = begin()
    const cached = k === current ? null : cache.get(k)
    let early = null // le titre posé d'avance, s'il l'a été
    if (k !== current) {
      scrolls.set(shownKey, scrollY())
      if (cached?.title != null) setTitle((early = cached.title))
    } else {
      // Une entrée de la même page (une ancre, l'entrée du lecteur vidéo).
      shownKey = state?.key ?? shownKey
    }
    const pending = k !== current && !cached ? fetchPage(href, ctrl) : null
    pending?.catch(() => {})
    const alive = () => !stale() && keyOf(here()) === k
    // Pas d'échange : le titre posé d'avance est rendu à la page affichée —
    // sauf si une navigation plus récente a déjà posé le sien.
    const untitle = () => {
      if (early != null && getTitle() === early && shownTitle != null) setTitle(shownTitle)
    }
    return enqueue(async () => {
      if (!alive() || k === current) return untitle()
      try {
        const page = cached ?? (await (pending ?? fetchPage(href, ctrl)))
        if (!alive()) return untitle()
        const y = scrolls.get(state?.key) ?? state?.y ?? null
        if (!(await swapIf({ url: href, html: page.html, y, alive, commit: () => commit('pop', href, state?.key) }))) untitle()
      } catch (err) {
        if (stale()) return untitle()
        fallback(err)
        assign(href)
      }
    })
  }

  return { navigate, popstate, keyed, get current() { return current } }
}

// `location.assign` vers l'adresse courante ne recharge rien si elle porte une
// ancre (ce n'est qu'un saut) : l'URL et le contenu se contrediraient.
export function needsReload(from, to) {
  const strip = (u) => u.split('#')[0]
  return strip(from) === strip(to)
}

// La position quittée, par clé d'entrée d'historique. En sessionStorage : écrite
// dans history.state au `pagehide`, elle ne survit pas à un rechargement (Chrome,
// mesuré le 1er déc. 2026 : la page revenait toujours en haut). Lue une fois.
const Y_KEY = 'softnav-y'
export function leaveY(store, key, y) {
  if (!key) return
  try {
    store.setItem(`${Y_KEY}:${key}`, String(Math.round(y)))
  } catch {
    // Stockage absent ou bloqué : position perdue.
  }
}
export function takeY(store, key) {
  if (!key) return null
  try {
    const v = store.getItem(`${Y_KEY}:${key}`)
    store.removeItem(`${Y_KEY}:${key}`)
    return v == null ? null : Number(v)
  } catch {
    return null
  }
}
// L'accès même à sessionStorage peut lever (cookies bloqués).
function sessionStore() {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

const jump = (top) => window.scrollTo({ top, left: 0, behavior: 'instant' })

// Le branchement au vrai document. `islands` (facultatif) monte les îlots
// React des pages statiques (src/videoIsland.js) et rend leur démontage :
// appelé au démarrage sur le premier document, puis à chaque échange — démonté
// AVANT de toucher au corps, remonté sur la page reçue APRÈS l'historique.
export function startSoftnav({ app = null, mount, islands = null }) {
  const ASSETS = assetsOf(document.documentElement.outerHTML)
  let unmount = app // Promise<() => void> | null
  let unislands = islands ? islands() : null

  // L'échange DOM. Tout ce qui peut refuser la page le fait AVANT de toucher
  // au document.
  async function swap({ url, html, y, alive = () => true, commit, within = (p) => p }) {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    if (!doc.documentElement.hasAttribute('data-softnav')) throw new Fallback('page sans data-softnav')
    if (!sameVersion(ASSETS, html)) throw new Fallback('autre version du site')
    // #radio-bar est gardé ENTIER : la vue React (#radio-bar-ui) et les
    // <audio> du moteur (#radio-bar-audio) traversent l'échange.
    const bar = document.getElementById('radio-bar')
    if (!bar || bar.parentNode !== document.body) throw new Fallback('#radio-bar introuvable')
    if (!bar.querySelector('#radio-bar-audio')) throw new Fallback('#radio-bar-audio introuvable')

    // 2. L'App démontée, s'il y en a une. Son montage peut être encore en
    // cours : on l'attend, PUIS on vérifie que l'échange est toujours voulu —
    // c'est la dernière attente avant de toucher au document ; tout ce qui
    // suit, jusqu'à commit(), est synchrone. Abandonné ici, rien n'a bougé —
    // y compris si cette attente dépasse le délai (Fallback, puis assign).
    const u = unmount ? await within(unmount.catch(() => null)) : null
    if (!alive()) return
    unmount = null
    u?.()
    // Les îlots aussi (un lecteur vidéo ouvert, en portail sur <body>, rend la
    // radio et son entrée d'historique en se démontant : videoSession.release).
    unislands?.()
    unislands = null

    // 3. Le corps : tout sauf #radio-bar et les <script> (ceux du document
    // restent en marche ; ceux de la page reçue ne seraient pas exécutés). Les
    // attributs de <body> suivent la page (class="brief-body" des pages
    // statiques).
    for (const n of [...document.body.childNodes]) {
      if (n !== bar && n.nodeName !== 'SCRIPT') n.remove()
    }
    const frag = document.createDocumentFragment()
    for (const n of [...doc.body.childNodes]) {
      if (n.nodeName === 'SCRIPT' || (n.nodeType === 1 && n.id === 'radio-bar')) continue
      frag.appendChild(document.adoptNode(n))
    }
    document.body.insertBefore(frag, bar)
    for (const { name } of [...document.body.attributes]) {
      if (!doc.body.hasAttribute(name)) document.body.removeAttribute(name)
    }
    for (const { name, value } of [...doc.body.attributes]) document.body.setAttribute(name, value)

    // 4. Le <head> de la page (titre, description, robots, canonical,
    // alternates, Open Graph, Twitter, JSON-LD) et <html lang>.
    const patch = headPatch(document.head.outerHTML, html)
    if (patch.title != null) document.title = patch.title
    for (const sel of patch.replace) {
      if (sel === 'title') continue
      for (const el of document.head.querySelectorAll(sel)) el.remove()
      for (const el of doc.head.querySelectorAll(sel)) document.head.appendChild(document.importNode(el, true))
    }
    if (patch.lang) document.documentElement.lang = patch.lang

    // 5. L'historique, titre déjà posé (GA4 le lit à cet instant).
    commit()

    // 6. L'App, si la page en a une : montée APRÈS l'historique, pour que
    // langue, vue et rubrique se lisent dans la nouvelle URL. Le morceau App
    // est celui de la page REÇUE (sa balise data-app) : après un instantané
    // des données, le neuf. Un montage qui échoue ou dépasse le délai :
    // l'historique a déjà changé, la navigation classique recharge la page.
    // Un Retour rend une position : l'ancre de l'URL ne doit pas la reprendre.
    document.documentElement.toggleAttribute('data-restore', y != null)
    const el = document.getElementById('root')
    if (el) {
      unmount = mount(el, appChunkOf(html))
      await within(unmount)
    }
    // Les îlots de la page reçue — y compris une page rendue par Retour.
    unislands = islands ? islands() : null
    // La barre radio change de langue avec la page (LanguageProvider écoute).
    dispatchEvent(new Event('softnav'))

    // 7. Défiler : là où on avait quitté l'entrée (Retour), sinon vers
    // l'ancre, sinon en haut.
    // `instant` : html { scroll-behavior: smooth } ferait glisser la page neuve.
    const id = hashId(new URL(url, location.href).hash)
    const target = id && document.getElementById(id)
    if (y == null && target) target.scrollIntoView({ behavior: 'instant' })
    else jump(y ?? 0)

    // 8. Le focus au début du contenu, pour le clavier et les lecteurs d'écran.
    const h1 = document.querySelector('main h1') || document.querySelector('h1')
    if (h1) {
      if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1')
      h1.focus({ preventScroll: true })
    }
  }

  const nav = createSoftnav({
    fetch: (...a) => window.fetch(...a),
    history: window.history,
    location: window.location,
    swap,
    assign: (url) => {
      if (needsReload(location.href, new URL(url, location.href).href)) location.reload()
      else location.assign(url)
    },
    scrollY: () => window.scrollY,
    setTitle: (t) => {
      document.title = t
    },
    getTitle: () => document.title,
  })

  // La restauration du navigateur est coupée (nous défilons nous-mêmes)… y
  // compris au retour d'une navigation classique (/play/, un repli) ou d'un
  // rechargement : la position quittée est donc rangée dans l'entrée au départ
  // (pagehide), et rendue ici au démarrage, une fois l'App montée.
  history.scrollRestoration = 'manual'
  addEventListener('pagehide', () => {
    leaveY(sessionStore(), history.state?.key, window.scrollY)
  })
  const y0 = takeY(sessionStore(), history.state?.key) ?? history.state?.y
  if (y0 > 0) history.replaceState({ ...history.state, y: y0 }, '')
  if (y0 > 0) Promise.resolve(app).then(() => jump(y0), () => jump(y0))

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented) return
    const a = e.target?.closest?.('a[href]')
    if (!a || typeof a.href !== 'string') return
    // Une ancre de la page : le navigateur défile seul, mais plus au Retour
    // (scrollRestoration « manual ») — on garde d'où elle part.
    if (a.hash && keyOf(a.href) === keyOf(location.href) && !videoHistoryBusy())
      history.replaceState({ ...history.state, anchorY: window.scrollY }, '')
    const ok = eligible({
      href: a.href,
      base: location.href,
      target: a.getAttribute('target') ?? '',
      download: a.hasAttribute('download'),
      button: e.button,
      mods: e.ctrlKey || e.metaKey || e.shiftKey || e.altKey,
    })
    if (!ok || videoHistoryBusy()) return
    e.preventDefault()
    nav.navigate(a.href)
  })

  addEventListener('popstate', (e) => {
    // Retour d'une ancre de la même page. Servi une fois : une vidéo ouverte
    // ensuite puis fermée revient sur cette entrée sans faire bouger la page.
    const y = e.state?.anchorY
    if (y != null && keyOf(location.href) === nav.current) {
      jump(y)
      const rest = { ...e.state }
      delete rest.anchorY
      history.replaceState(rest, '')
    }
    nav.popstate(e.state)
  })
}
