// La barre musicale du site (20 déc. 2026) : elle reprend, sur les pages
// d'Arménie Info, la file que le visiteur écoutait dans la page Musique, à la
// seconde où il l'a laissée (src/music/musicNow.js), et continue d'une page à
// l'autre — son lecteur vit dans #radio-bar, que la navigation sans
// rechargement ne touche jamais (src/softnav.js).
//
// Le lecteur est celui de YouTube (youtube-nocookie), VISIBLE : les conditions
// de YouTube interdisent un lecteur caché ou réduit au son. On lui parle par
// postMessage, comme src/ytBridge.js, sans le script `iframe_api` que la CSP
// refuse. Les chansons sans vidéo YouTube sont sautées ; la page Musique, elle,
// sait jouer les autres services.
//
// Après un rechargement de page, le navigateur peut refuser le démarrage avec
// le son (aucun geste du visiteur sur cette page) : `blocked` le signale, et
// un appui sur ▶ — de la barre ou du lecteur — suffit ensuite pour toute la
// visite.
import { YT_ORIGIN } from '../ytBridge.js'
import { engine } from '../radio/engine.js'
import { readNow, writeNow, ytOf, nextPlayable, consented, withReprise, readReprise, queueFrom, allow, keepService, fromSister, onTestHost } from './musicNow.js'
import { SITES } from '../../sites.config.js'

// Les deux vitrines en ligne, et leurs canaux d'essai quand le site est bâti
// pour eux (VITE_HOST_CH, VITE_HOST_ORG : les mêmes variables que la Musique).
const clean = (h) => (h ? String(h).replace(/\/$/, '') : '')
const PROD = { ch: clean(SITES.ch.host), org: clean(SITES.org.host) }
const TEST = { ch: clean(import.meta.env?.VITE_HOST_CH), org: clean(import.meta.env?.VITE_HOST_ORG) }
const SISTERS = [...Object.values(PROD), ...Object.values(TEST)].filter(Boolean)

const SAVE_MS = 5000
const BLOCKED_MS = 4000

export function createMusicBar({ win = window, doc = document, host = null, radio = null } = {}) {
  let state = { active: false, songs: [], i: 0, name: '', playing: false, blocked: false }
  let pos = 0
  let iframe = null
  let saveTimer = null
  let blockedTimer = null
  let radioOff = null
  const subs = new Set()

  const set = (patch) => {
    state = { ...state, ...patch }
    for (const f of subs) f(state)
  }
  const song = () => state.songs[state.i] ?? null
  const save = () => {
    if (state.active) writeNow({ name: state.name, i: state.i, pos: Math.floor(pos), playing: state.playing, songs: state.songs })
  }
  const send = (func, args = []) => {
    try {
      iframe?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), YT_ORIGIN)
    } catch {
      // Fenêtre détruite : rien à commander.
    }
  }
  const announce = () => {
    try {
      iframe?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), YT_ORIGIN)
    } catch {
      // idem
    }
    // Les erreurs ne sont postées qu'à qui les demande (ce que fait le script
    // officiel) : sans cela, une vidéo refusée laisse la barre muette.
    send('addEventListener', ['onError'])
    send('addEventListener', ['onStateChange'])
  }
  const watchBlocked = () => {
    win.clearTimeout(blockedTimer)
    blockedTimer = win.setTimeout(() => {
      if (state.active && !state.playing) set({ blocked: true })
    }, BLOCKED_MS)
  }

  function onMessage(e) {
    if (!iframe || e.origin !== YT_ORIGIN || e.source !== iframe.contentWindow) return
    let msg = e.data
    if (typeof msg === 'string') {
      try {
        msg = JSON.parse(msg)
      } catch {
        return
      }
    }
    if (!msg || typeof msg !== 'object') return
    const info = msg.info
    // Vidéo retirée, ou lecture hors de YouTube interdite par son propriétaire
    // (erreurs 100, 101, 150) : la suivante.
    if (msg.event === 'onError') return step(1, true)
    if (msg.event === 'infoDelivery' && info && typeof info.currentTime === 'number') pos = info.currentTime
    const st = msg.event === 'onStateChange' && typeof info === 'number' ? info : msg.event === 'infoDelivery' && typeof info?.playerState === 'number' ? info.playerState : null
    if (st == null) return
    if (st === 1) {
      win.clearTimeout(blockedTimer)
      radio?.pause() // un seul son à la fois
      if (!state.playing || state.blocked) set({ playing: true, blocked: false })
    } else if (st === 2) {
      if (state.playing) set({ playing: false })
      save()
    } else if (st === 0) {
      step(1, true)
    }
  }

  function load(start = 0) {
    const id = ytOf(song())
    if (!id) return
    pos = start
    if (!iframe) {
      const box = doc.createElement('div')
      box.id = 'music-bar-player'
      box.className = 'mbar-player'
      iframe = doc.createElement('iframe')
      iframe.title = 'YouTube'
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture'
      iframe.referrerPolicy = 'strict-origin-when-cross-origin'
      iframe.addEventListener('load', () => {
        announce()
        // le lecteur peut ne pas être prêt au `load` : on répète l'annonce
        let n = 0
        const t = win.setInterval(() => {
          announce()
          if (++n >= 10) win.clearInterval(t)
        }, 400)
      })
      iframe.src = `${YT_ORIGIN}/embed/${id}?autoplay=1&playsinline=1&enablejsapi=1&rel=0${start > 5 ? `&start=${Math.floor(start)}` : ''}&origin=${encodeURIComponent(win.location.origin)}`
      box.appendChild(iframe)
      ;(host ?? doc.getElementById('radio-bar'))?.appendChild(box)
      win.addEventListener('message', onMessage)
    } else {
      send('loadVideoById', [{ videoId: id, startSeconds: start > 5 ? Math.floor(start) : 0 }])
    }
    watchBlocked()
  }

  // La chanson suivante (ou précédente) que la barre sait jouer. En bout de
  // file (`auto` : la chanson vient de finir), la barre reste, en pause.
  function step(d, auto = false) {
    const k = nextPlayable(state.songs, state.i + d, d)
    if (k < 0) {
      if (auto) set({ playing: false })
      return
    }
    set({ i: k, playing: false })
    load(0)
    save()
  }

  function close() {
    win.clearInterval(saveTimer)
    win.clearTimeout(blockedTimer)
    win.removeEventListener('message', onMessage)
    radioOff?.()
    radioOff = null
    iframe?.parentNode?.remove()
    iframe = null
    writeNow(null)
    set({ active: false, songs: [], i: 0, playing: false, blocked: false })
  }

  // Au chargement d'une page : la file laissée par la page Musique, si elle
  // est récente. Une file en pause n'est pas relancée d'office.
  function resume() {
    if (state.active) return true
    // Arrivée depuis l'autre vitrine avec la chanson dans l'adresse : on la
    // retire de l'adresse, on reconstitue la file, puis on reprend.
    const rep = readReprise(win.location.search)
    if (rep) {
      const q = new URLSearchParams(win.location.search)
      q.delete('reprise')
      for (const k of ['t', 'id', 's']) q.delete(k)
      const rest = q.toString()
      win.history.replaceState(win.history.state, '', win.location.pathname + (rest ? `?${rest}` : '') + win.location.hash)
      const sister = fromSister(doc.referrer, win.location.origin, SISTERS)
      if (sister) keepService(rep.service)
      if (!consented() && sister) allow()
      if (!consented()) return false
      win
        .fetch(`/musique-app/music/artists/${rep.slug}.json`)
        .then((r) => (r.ok ? r.json() : null))
        .then((a) => {
          const queue = queueFrom(a, rep)
          if (!queue || state.active) return
          writeNow(queue)
          resume()
        })
        .catch(() => {})
      return false
    }
    if (!consented()) return false
    const now = readNow()
    if (!now) return false
    const k = nextPlayable(now.songs, now.i, 1)
    if (k < 0) return false
    set({ active: true, songs: now.songs, i: k, name: now.name ?? '', playing: false, blocked: false })
    // seulement si la chanson joue : un onglet en pause n'écrase pas celui qui joue
    saveTimer = win.setInterval(() => state.playing && save(), SAVE_MS)
    win.addEventListener('pagehide', save)
    // la radio lancée par le visiteur fait taire la musique
    radioOff = radio?.subscribe(() => {
      if (radio.getState().playing && state.playing) send('pauseVideo')
    }) ?? null
    if (now.playing === false) {
      pos = k === now.i ? now.pos || 0 : 0
      set({ blocked: true }) // rien ne joue : la barre attend un appui sur ▶
    } else {
      load(k === now.i ? now.pos || 0 : 0)
    }
    return true
  }

  function toggle() {
    if (!state.active) return
    if (!iframe) return load(pos)
    if (state.playing) send('pauseVideo')
    else {
      send('playVideo')
      watchBlocked()
    }
  }

  return {
    getState: () => state,
    subscribe(f) {
      subs.add(f)
      return () => subs.delete(f)
    },
    resume,
    // Un lien vers l'autre vitrine, avec la chanson en cours dans l'adresse.
    link(url) {
      const to = onTestHost(url, win.location.origin, PROD, TEST)
      return state.active && state.playing ? withReprise(to, song(), pos, win.location.origin, SISTERS) : to
    },
    toggle,
    next: () => step(1),
    prev: () => step(-1),
    close,
    song,
  }
}

// La barre du site, construite au premier appel (jamais au prérendu), branchée
// sur la radio : un seul des deux sonne.
let real = null
const get = () => (real ??= createMusicBar({ radio: engine }))
// Tout lien vers une de nos vitrines, sur n'importe quelle page (le sélecteur
// de langue des pages React comme celui des pages fixes : Culture, articles) :
// la chanson en cours part avec lui vers l'autre vitrine. Posé une fois, en
// phase de capture, donc avant la navigation.
let linked = false
export function followLinks(doc = document) {
  if (linked) return
  linked = true
  doc.addEventListener(
    'click',
    (e) => {
      // Un clic ordinaire seulement : pas un nouvel onglet (deux sons joueraient).
      if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
      const a = e.target?.closest?.('a[href]')
      if (!a || !/^https?:$/.test(a.protocol) || (a.target && a.target !== '_self')) return
      const back = a.href
      const to = get().link(back)
      if (to === back) return
      // L'adresse de reprise ne sert qu'à ce clic : le lien retrouve la sienne.
      a.href = to
      setTimeout(() => {
        a.href = back
      }, 0)
    },
    true,
  )
}
export const musicBar = Object.fromEntries(['getState', 'subscribe', 'resume', 'toggle', 'next', 'prev', 'close', 'song', 'link'].map((k) => [k, (...a) => get()[k](...a)]))
