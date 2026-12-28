// La barre musicale du site (20 déc. 2026) : elle reprend, sur les pages
// d'Arménie Info, la file que le visiteur écoutait dans la page Musique, à la
// seconde où il l'a laissée (src/music/musicNow.js), et continue d'une page à
// l'autre — son lecteur vit dans #radio-bar, que la navigation sans
// rechargement ne touche jamais (src/softnav.js).
//
// Le lecteur est le mini-lecteur de la page Musique, /musique-app/barre.html
// (armenianmusicapp : maquette/src/barre.jsx), affiché dans un cadre du MÊME
// site : il joue le service choisi par le visiteur (YouTube, Spotify,
// SoundCloud, Apple Music, Deezer) avec les replis de la page Musique, sans que
// la CSP des pages d'actualités s'ouvre à ces services — elle n'autorise que ce
// cadre (`frame-src 'self'`), et seule barre.html accepte d'être encadrée. Il
// reste VISIBLE : YouTube interdit un lecteur caché. On lui parle par
// postMessage, origine vérifiée dans les deux sens :
//   → { type: 'mbar-cmd', cmd: 'toggle' | 'pause' | 'next' | 'prev' }
//   ← { type: 'mbar-state', i, pos, playing }
// C'est lui qui tient `music-now` à jour pendant la lecture.
//
// Après un rechargement de page, le navigateur peut refuser le démarrage avec
// le son (aucun geste du visiteur sur cette page) : `blocked` le signale, et
// un appui sur ▶ dans le lecteur suffit ensuite.
import { engine } from '../radio/engine.js'
import { readNow, writeNow, consented, withReprise, readReprise, queueFrom, allow, keepService, fromSister, onTestHost, loadArtistFile } from './musicNow.js'
import { SITES } from '../../sites.config.js'

// Les deux vitrines en ligne, et leurs canaux d'essai quand le site est bâti
// pour eux (VITE_HOST_CH, VITE_HOST_ORG : les mêmes variables que la Musique).
const clean = (h) => (h ? String(h).replace(/\/$/, '') : '')
const PROD = { ch: clean(SITES.ch.host), org: clean(SITES.org.host) }
const TEST = { ch: clean(import.meta.env?.VITE_HOST_CH), org: clean(import.meta.env?.VITE_HOST_ORG) }
const SISTERS = [...Object.values(PROD), ...Object.values(TEST)].filter(Boolean)

const PLAYER = '/musique-app/barre.html'
const BLOCKED_MS = 6000
const LANG = /^[a-z]{2}$/

export function createMusicBar({ win = window, doc = document, host = null, radio = null } = {}) {
  let state = { active: false, songs: [], i: 0, name: '', playing: false, blocked: false }
  let pos = 0
  let iframe = null
  let blockedTimer = null
  let radioOff = null
  const subs = new Set()

  const set = (patch) => {
    state = { ...state, ...patch }
    for (const f of subs) f(state)
  }
  const song = () => state.songs[state.i] ?? null
  const send = (cmd) => {
    try {
      iframe?.contentWindow?.postMessage({ type: 'mbar-cmd', cmd }, win.location.origin)
    } catch {
      // Cadre détruit : rien à commander.
    }
  }
  const watchBlocked = () => {
    win.clearTimeout(blockedTimer)
    blockedTimer = win.setTimeout(() => {
      if (state.active && !state.playing) set({ blocked: true })
    }, BLOCKED_MS)
  }

  function onMessage(e) {
    if (!iframe || e.origin !== win.location.origin || e.source !== iframe.contentWindow) return
    const m = e.data
    if (!m || m.type !== 'mbar-state') return
    if (typeof m.pos === 'number' && m.pos >= 0) pos = m.pos
    // Spotify et SoundCloud sont des bandeaux : sur téléphone leur boîte est
    // large et basse (global.css), 80 px pour l'un, 100 px pour l'autre
    iframe.parentNode?.classList.toggle('mbar-player--strip', m.shape === 'strip')
    iframe.parentNode?.classList.toggle('mbar-player--band', m.shape === 'band')
    // « Appuyez sur ▶ dans le lecteur » : une ligne de 24 px au-dessus du bandeau
    iframe.parentNode?.classList.toggle('mbar-player--hint', m.hint === true)
    const patch = {}
    if (Number.isInteger(m.i) && m.i !== state.i && state.songs[m.i]) patch.i = m.i
    const playing = m.playing === true
    if (playing !== state.playing) patch.playing = playing
    if (playing) {
      win.clearTimeout(blockedTimer)
      if (state.blocked) patch.blocked = false
      if (!state.playing) radio?.pause() // un seul son à la fois
    }
    if (Object.keys(patch).length) set(patch)
  }

  function load() {
    if (iframe) return
    const box = doc.createElement('div')
    box.id = 'music-bar-player'
    box.className = 'mbar-player'
    iframe = doc.createElement('iframe')
    iframe.title = 'Musique'
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture'
    const lang = doc.documentElement.lang?.slice(0, 2) ?? ''
    iframe.src = `${PLAYER}?l=${LANG.test(lang) ? lang : 'fr'}`
    box.appendChild(iframe)
    ;(host ?? doc.getElementById('radio-bar'))?.appendChild(box)
    win.addEventListener('message', onMessage)
    watchBlocked()
  }

  function close() {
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
      for (const k of ['reprise', 't', 'id', 's']) q.delete(k)
      const rest = q.toString()
      win.history.replaceState(win.history.state, '', win.location.pathname + (rest ? `?${rest}` : '') + win.location.hash)
      const sister = fromSister(doc.referrer, win.location.origin, SISTERS)
      if (sister) keepService(rep.service)
      if (!consented() && sister) allow()
      if (!consented()) return false
      // paquet en clair, scellé ou sous enveloppe : loadArtistFile lit les trois
      loadArtistFile(rep.slug, { lire: (url, options) => win.fetch(url, options) })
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
    if (!now || !now.songs[now.i]) return false
    pos = now.pos || 0
    set({ active: true, songs: now.songs, i: now.i, name: now.name ?? '', playing: false, blocked: false })
    // la radio lancée par le visiteur fait taire la musique
    radioOff = radio?.subscribe(() => {
      if (radio.getState().playing && state.playing) send('pause')
    }) ?? null
    if (now.playing === false) set({ blocked: true }) // rien ne joue : la barre attend un appui sur ▶
    else load()
    return true
  }

  function toggle() {
    if (!state.active) return
    if (!iframe) return load() // file reprise en pause : le lecteur démarre à la seconde notée
    send('toggle')
    if (!state.playing) watchBlocked()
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
    next: () => (iframe ? send('next') : undefined),
    prev: () => (iframe ? send('prev') : undefined),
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
