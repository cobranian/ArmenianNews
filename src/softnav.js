// La navigation sans rechargement (spec 2026-11-28, § 7) : un clic sur un lien
// interne charge la page visée en arrière-plan et remplace le contenu du
// document, sans jamais toucher à #radio-bar — la barre radio et ses deux
// <audio> (src/radio/engine.js) traversent donc tout le site, vues React et
// pages statiques confondues. Chaque page garde sa vraie URL et son vrai HTML :
// Google, les partages et un rechargement voient exactement ce qu'ils voyaient.
//
// Les règles (quel clic, quelle page, quelle balise du <head>) sont dans
// src/softnavRules.js, testées. Ici, seulement le DOM.
//
// REPLI : au moindre doute, location.assign(url) — la navigation classique.
// Réponse non 200, page sans html[data-softnav] (404, cartes lien*.html,
// /play/), autre version du site (un déploiement entre deux clics), exception.
// Le pire cas est la radio coupée, jamais une page cassée.
//
// LE LECTEUR VIDÉO tient l'historique tant qu'il est ouvert (son entrée, puis
// son history.back() différé : src/videoSession.js). Une entrée poussée ici
// pendant ce temps serait défaite par ce retour : on n'intercepte alors pas le
// clic (videoHistoryBusy), le navigateur fait la navigation classique.
//
// GA4 : aucun page_view envoyé d'ici. La mesure améliorée « changements
// d'historique » de GA4 compte chaque pushState, et lit document.title à ce
// moment-là — d'où le titre posé AVANT pushState. Un envoi manuel compterait
// double. Le beacon Cloudflare suit l'historique grâce à `"spa": true`
// (beaconTag, scripts/lib/site-meta.mjs).
import { assetsOf, eligible, headPatch, sameVersion } from './softnavRules.js'
import { videoHistoryBusy } from './videoSession.js'

const keyOf = (href) => {
  const u = new URL(href, location.href)
  return u.origin + u.pathname + u.search
}

class Fallback extends Error {}

export function startSoftnav({ app = null, mount }) {
  const ASSETS = assetsOf(document.documentElement.outerHTML)
  const cache = new Map() // url (sans ancre) → HTML reçu
  const scrolls = new Map() // clé d'entrée d'historique → scrollY au départ
  let unmount = app // Promise<() => void> | null
  let current = keyOf(location.href)
  let entry = 0
  let seq = 0
  let queue = Promise.resolve()

  const newKey = () => `${Date.now().toString(36)}-${++entry}`
  // Chaque entrée d'historique a sa clé ; `shownKey` est celle de l'entrée
  // affichée, dont on garde la position de défilement en la quittant.
  const keyed = () => {
    const state = history.state ?? {}
    if (!state.key) history.replaceState({ ...state, softnav: true, key: newKey(), y: state.y ?? 0 }, '')
    return history.state.key
  }
  history.scrollRestoration = 'manual'
  let shownKey = keyed()

  async function fetchPage(url) {
    const res = await fetch(url, { credentials: 'same-origin' })
    if (res.status !== 200) throw new Fallback(`statut ${res.status}`)
    if (!/text\/html/.test(res.headers.get('content-type') ?? 'text/html')) throw new Fallback('pas du HTML')
    const html = await res.text()
    // L'URL finale (Firebase redirige /radio vers /radio/, /events/ vers
    // /agenda/ sur le .ch) : c'est elle qu'on inscrira dans l'historique.
    const finalUrl = res.url || url
    cache.set(keyOf(finalUrl), html)
    return { html, finalUrl }
  }

  // L'échange lui-même. `push` : une nouvelle entrée d'historique (clic) ;
  // sinon l'entrée est déjà la courante (popstate). Tout ce qui peut refuser la
  // page le fait AVANT de toucher au document.
  async function swap(url, html, { push, y = null }) {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    if (!doc.documentElement.hasAttribute('data-softnav')) throw new Fallback('page sans data-softnav')
    if (!sameVersion(ASSETS, html)) throw new Fallback('autre version du site')
    const bar = document.getElementById('radio-bar')
    if (!bar || bar.parentNode !== document.body) throw new Fallback('#radio-bar introuvable')

    // 2. L'App démontée, s'il y en a une (son démontage est synchrone).
    if (unmount) {
      const u = await unmount.catch(() => null)
      unmount = null
      u?.()
    }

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
    const hash = new URL(url, location.href).hash
    if (push) history.pushState({ softnav: true, key: newKey(), y: 0 }, '', url)
    current = keyOf(location.href)
    shownKey = history.state?.key

    // 6. L'App, si la page en a une : montée APRÈS pushState, pour que langue,
    // vue et rubrique se lisent dans la nouvelle URL.
    const el = document.getElementById('root')
    if (el) {
      unmount = mount(el)
      await unmount
    }
    // La barre radio change de langue avec la page (LanguageProvider écoute).
    dispatchEvent(new Event('softnav'))

    // 7. Défiler : là où on avait quitté l'entrée (Retour), sinon vers
    // l'ancre, sinon en haut.
    const target = hash && document.getElementById(decodeURIComponent(hash.slice(1)))
    if (y == null && target) target.scrollIntoView()
    else scrollTo(0, y ?? 0)

    // 8. Le focus au début du contenu, pour le clavier et les lecteurs d'écran.
    const h1 = document.querySelector('main h1') || document.querySelector('h1')
    if (h1) {
      if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1')
      h1.focus({ preventScroll: true })
    }
  }

  // Les échanges passent un par un : deux clics rapprochés ne mêlent jamais
  // deux pages ; seul le dernier demandé est servi (`stale()` : un autre a été
  // demandé depuis).
  function run(job) {
    const my = ++seq
    const stale = () => my !== seq
    queue = queue.then(() => (stale() ? null : job(stale))).catch(() => {})
    return queue
  }

  function navigate(url) {
    // 1. La position de l'entrée qu'on quitte, dans son history.state.
    const key = keyed()
    scrolls.set(key, scrollY)
    history.replaceState({ ...history.state, y: scrollY }, '')
    return run(async (stale) => {
      try {
        const { html, finalUrl } = await fetchPage(url)
        if (stale()) return
        const hash = new URL(url, location.href).hash
        await swap(hash && !finalUrl.includes('#') ? finalUrl + hash : finalUrl, html, { push: true })
      } catch {
        location.assign(url)
      }
    })
  }

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented) return
    const a = e.target?.closest?.('a[href]')
    if (!a || typeof a.href !== 'string') return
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
    navigate(a.href)
  })

  // Retour / Avancer : le même échange, depuis le HTML déjà reçu quand on l'a.
  // Une entrée de la MÊME page (une ancre, l'entrée du lecteur vidéo) ne
  // change pas de page : rien à faire ici — src/videoSession.js a son propre
  // écouteur.
  addEventListener('popstate', (e) => {
    const k = keyOf(location.href)
    if (k === current) {
      shownKey = e.state?.key ?? shownKey
      return
    }
    scrolls.set(shownKey, scrollY)
    const state = e.state ?? {}
    shownKey = state.key
    const url = location.href
    run(async (stale) => {
      try {
        const html = cache.get(k) ?? (await fetchPage(url)).html
        if (stale()) return
        await swap(url, html, { push: false, y: scrolls.get(state.key) ?? state.y ?? null })
      } catch {
        location.assign(url)
      }
    })
  })
}
