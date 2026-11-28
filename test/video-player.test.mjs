// test/video-player.test.mjs
//
// « La culture en vidéo » et son lecteur plein écran (spec 2026-11-28, § 2.3
// et § 6). Les parties pures, sans DOM ni réseau :
//   - la durée ISO d'un Short (`PT44S`) devient des secondes, pour la pastille ;
//   - le module virtuel ne garde que les vidéos d'articles PUBLIÉS dans la
//     langue, de la plus récente à la plus ancienne ;
//   - le pont YouTube (src/ytBridge.js) n'écoute que youtube-nocookie : un
//     message d'une autre origine ne fait rien, l'état 0 (« terminée ») est
//     remonté ;
//   - la radio reçoit `radio:duck` puis `radio:unduck` EXACTEMENT une fois
//     chacun par ouverture, que la fermeture vienne de la croix, d'Échap ou
//     du bouton Retour (popstate) — src/videoSession.js.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { durationSeconds, videosFor } from '../scripts/lib/culture-videos.mjs'
import { listen, playerSrc, YT_ORIGIN } from '../src/ytBridge.js'
import { createVideoSession } from '../src/videoSession.js'

test('durationSeconds : PT44S → 44, PT1M5S → 65, mal formé → null', () => {
  assert.equal(durationSeconds('PT44S'), 44)
  assert.equal(durationSeconds('PT1M5S'), 65)
  assert.equal(durationSeconds('PT2M0S'), 120)
  assert.equal(durationSeconds('44s'), null)
  assert.equal(durationSeconds(undefined), null)
})

const V = (youtube, uploadDate, extra = {}) => ({
  youtube,
  title: `T ${youtube}`,
  description: 'd',
  uploadDate,
  duration: 'PT44S',
  ...extra,
})
const art = (slug, langs, image = true) => ({
  slug,
  date: '2026-10-01',
  image: image ? { file: 'x' } : null,
  langs: Object.fromEntries(langs.map((l) => [l, { title: `A ${slug}` }])),
})

test('videosFor : langue de la page seulement, article publié, plus récente en tête', () => {
  const videos = {
    a: { fr: V('aaaaaaaaaaa', '2026-10-29'), de: V('aaaaaaaaaab', '2026-11-02') },
    b: { fr: V('bbbbbbbbbbb', '2026-11-20', { duration: 'PT1M5S' }) },
    // Vidéo française d'un article dont le français n'est pas publié : écartée.
    c: { fr: V('ccccccccccc', '2026-11-25') },
    // Vidéo sans article du tout : écartée.
    orphan: { fr: V('ddddddddddd', '2026-11-26') },
  }
  const articles = [art('a', ['fr', 'de']), art('b', ['fr'], false), art('c', ['en'])]
  assert.deepEqual(videosFor(videos, articles, 'fr'), [
    { slug: 'b', youtube: 'bbbbbbbbbbb', title: 'T bbbbbbbbbbb', uploadDate: '2026-11-20', seconds: 65, image: false },
    { slug: 'a', youtube: 'aaaaaaaaaaa', title: 'T aaaaaaaaaaa', uploadDate: '2026-10-29', seconds: 44, image: true },
  ])
  assert.deepEqual(
    videosFor(videos, articles, 'de').map((v) => v.youtube),
    ['aaaaaaaaaab'],
  )
  // Article publié en allemand pour `b` ? non : aucune vidéo allemande.
  assert.deepEqual(videosFor(videos, articles, 'it'), [])
  assert.deepEqual(videosFor({}, articles, 'fr'), [])
})

test('videosFor : à date égale, l’ordre est stable (slug)', () => {
  const videos = { z: { fr: V('zzzzzzzzzzz', '2026-11-01') }, m: { fr: V('mmmmmmmmmmm', '2026-11-01') } }
  const got = videosFor(videos, [art('z', ['fr']), art('m', ['fr'])], 'fr')
  assert.deepEqual(got.map((v) => v.slug), ['m', 'z'])
})

test('playerSrc : youtube-nocookie, lecture d’office, API JS, origine encodée', () => {
  assert.equal(
    playerSrc('qixjDSmLxfE', 'https://armenieinfo.ch'),
    'https://www.youtube-nocookie.com/embed/qixjDSmLxfE?autoplay=1&playsinline=1&enablejsapi=1&rel=0&origin=https%3A%2F%2Farmenieinfo.ch',
  )
  assert.equal(YT_ORIGIN, 'https://www.youtube-nocookie.com')
})

// Un faux environnement : une fenêtre qui distribue des messages, une iframe
// qui enregistre ce qu'on lui poste, des minuteries manuelles.
function fakeEnv() {
  const handlers = new Set()
  const timers = new Map()
  let next = 1
  return {
    handlers,
    timers,
    addEventListener: (type, fn) => type === 'message' && handlers.add(fn),
    removeEventListener: (type, fn) => type === 'message' && handlers.delete(fn),
    setInterval: (fn) => (timers.set(next, fn), next++),
    clearInterval: (id) => timers.delete(id),
    emit: (ev) => [...handlers].forEach((fn) => fn(ev)),
  }
}
function fakeIframe() {
  const posted = []
  const listeners = {}
  const contentWindow = { postMessage: (msg, origin) => posted.push({ msg, origin }) }
  return {
    posted,
    contentWindow,
    addEventListener: (type, fn) => (listeners[type] = fn),
    removeEventListener: (type) => delete listeners[type],
    load: () => listeners.load?.(),
  }
}

test('ytBridge : se signale à l’iframe avec {"event":"listening"}, vers youtube-nocookie seulement', () => {
  const env = fakeEnv()
  const f = fakeIframe()
  listen(f, () => {}, env)
  f.load()
  assert.ok(f.posted.length >= 1)
  for (const p of f.posted) {
    assert.equal(p.origin, YT_ORIGIN)
    assert.equal(JSON.parse(p.msg).event, 'listening')
  }
})

test('ytBridge : un message d’une origine étrangère est ignoré ; l’état 0 appelle onState(0)', () => {
  const env = fakeEnv()
  const f = fakeIframe()
  const states = []
  const stop = listen(f, (s) => states.push(s), env)
  const end = JSON.stringify({ event: 'onStateChange', info: 0 })
  env.emit({ origin: 'https://evil.example', source: f.contentWindow, data: end })
  env.emit({ origin: 'https://www.youtube.com', source: f.contentWindow, data: end })
  assert.deepEqual(states, [])
  env.emit({ origin: YT_ORIGIN, source: f.contentWindow, data: end })
  assert.deepEqual(states, [0])
  // infoDelivery porte l'état dans info.playerState.
  env.emit({ origin: YT_ORIGIN, source: f.contentWindow, data: JSON.stringify({ event: 'infoDelivery', info: { playerState: 1 } }) })
  assert.deepEqual(states, [0, 1])
  // Un infoDelivery sans état (temps courant, volume…) ne remonte rien.
  env.emit({ origin: YT_ORIGIN, source: f.contentWindow, data: JSON.stringify({ event: 'infoDelivery', info: { currentTime: 3 } }) })
  // Une autre iframe de la même origine non plus.
  env.emit({ origin: YT_ORIGIN, source: {}, data: end })
  // Du texte qui n'est pas du JSON non plus.
  env.emit({ origin: YT_ORIGIN, source: f.contentWindow, data: 'pas du json' })
  assert.deepEqual(states, [0, 1])
  stop()
  env.emit({ origin: YT_ORIGIN, source: f.contentWindow, data: end })
  assert.deepEqual(states, [0, 1])
  assert.equal(env.handlers.size, 0)
  assert.equal(env.timers.size, 0)
})

test('ytBridge : relance « listening » jusqu’à la première réponse, puis se tait', () => {
  const env = fakeEnv()
  const f = fakeIframe()
  listen(f, () => {}, env)
  f.load()
  const tick = () => [...env.timers.values()].forEach((fn) => fn())
  tick()
  const avant = f.posted.length
  assert.ok(avant >= 2)
  env.emit({ origin: YT_ORIGIN, source: f.contentWindow, data: JSON.stringify({ event: 'initialDelivery', info: {} }) })
  tick()
  assert.equal(f.posted.length, avant)
  assert.equal(env.timers.size, 0)
})

function fakeSession() {
  const events = []
  const pushed = []
  let backs = 0
  const closes = []
  const s = createVideoSession({
    dispatch: (type) => events.push(type),
    history: { pushState: (st) => pushed.push(st), back: () => backs++ },
    onClose: () => closes.push(true),
  })
  return { s, events, pushed, closes, backs: () => backs }
}

test('videoSession : ouverture → radio:duck et une entrée d’historique, une seule fois', () => {
  const { s, events, pushed } = fakeSession()
  s.open()
  // StrictMode rejoue l'effet de montage : rien ne doit être doublé.
  s.open()
  assert.deepEqual(events, ['radio:duck'])
  assert.deepEqual(pushed, [{ video: true }])
})

test('videoSession : la croix ou Échap → radio:unduck une fois, et retour dans l’historique', () => {
  const { s, events, closes, backs } = fakeSession()
  s.open()
  s.close()
  s.close()
  // Le popstate que provoque notre propre history.back() arrive après coup.
  s.popstate()
  assert.deepEqual(events, ['radio:duck', 'radio:unduck'])
  assert.equal(backs(), 1)
  assert.equal(closes.length, 1)
})

test('videoSession : le bouton Retour (popstate) ferme → radio:unduck une fois, sans second retour', () => {
  const { s, events, closes, backs } = fakeSession()
  s.open()
  s.popstate()
  s.close()
  s.popstate()
  assert.deepEqual(events, ['radio:duck', 'radio:unduck'])
  assert.equal(backs(), 0)
  assert.equal(closes.length, 1)
})

test('videoSession : fermer sans avoir ouvert ne fait rien', () => {
  const { s, events, closes, backs } = fakeSession()
  s.close()
  s.popstate()
  assert.deepEqual(events, [])
  assert.equal(backs(), 0)
  assert.equal(closes.length, 0)
})

test('câblage : le module virtuel, l’accueil, le portail et la CSP', () => {
  const vite = readFileSync(new URL('../vite.config.js', import.meta.url), 'utf8')
  assert.match(vite, /virtual:culture-videos/)
  assert.match(vite, /videosFor\(/)
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(app, /from 'virtual:culture-videos'/)
  assert.match(app, /<VideoStrip /)
  const player = readFileSync(new URL('../src/components/VideoPlayer.jsx', import.meta.url), 'utf8')
  assert.match(player, /createPortal\(/)
  assert.match(player, /role="dialog"/)
  assert.match(player, /aria-modal="true"/)
  assert.match(player, /referrerPolicy="strict-origin-when-cross-origin"/)
  assert.match(player, /allow="autoplay; encrypted-media; picture-in-picture; fullscreen"/)
  // Pas de script tiers : script-src ne l'ouvre pas.
  assert.doesNotMatch(player + readFileSync(new URL('../src/ytBridge.js', import.meta.url), 'utf8'), /youtube\.com\/iframe_api|createElement\(['"]script/)
})
