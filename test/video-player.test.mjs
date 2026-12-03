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
//     du bouton Retour (popstate) — src/videoSession.js ;
//   - un lecteur démonté encore ouvert rend la radio et son entrée
//     d'historique, sans que le double montage de StrictMode ne ferme rien ;
//   - le popstate de notre propre history.back() ne referme pas un lecteur
//     rouvert entre-temps ;
//   - Alt/Ctrl/⌘ + flèche reste au navigateur (Précédent / Suivant).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { durationSeconds, videosFor } from '../scripts/lib/culture-videos.mjs'
import { listen, playerSrc, YT_ORIGIN } from '../src/ytBridge.js'
import { createShared, createVideoSession, routePopstate, videoKeyAction } from '../src/videoSession.js'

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

// `stack` imite l'historique : pushState empile, back dépile (le popstate,
// lui, n'arrive que quand le test appelle routePopstate — comme en vrai, plus
// tard). `deferred` retient les rappels différés de release().
function fakeSession({ shared = createShared(), stack = [null], deferred = [] } = {}) {
  const events = []
  const pushed = []
  let backs = 0
  const closes = []
  const s = createVideoSession({
    dispatch: (type) => events.push(type),
    history: {
      pushState: (st) => (pushed.push(st), stack.push(st)),
      back: () => (backs++, stack.pop()),
      state: () => stack[stack.length - 1],
    },
    onClose: () => closes.push(true),
    shared,
    defer: (fn) => deferred.push(fn),
  })
  const flush = () => deferred.splice(0).forEach((fn) => fn())
  return { s, events, pushed, closes, backs: () => backs, flush, stack, shared }
}

test('videoSession : ouverture → radio:duck et une entrée d’historique, une seule fois', () => {
  const { s, events, pushed } = fakeSession()
  s.open()
  // StrictMode rejoue l'effet de montage : rien ne doit être doublé.
  s.open()
  assert.deepEqual(events, ['radio:duck'])
  assert.equal(pushed.length, 1)
  assert.ok(pushed[0].video, 'entrée marquée comme celle du lecteur')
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

test('videoSession : démonté encore ouvert → radio:unduck une fois, entrée d’historique retirée', () => {
  const { s, events, closes, backs, flush, stack } = fakeSession()
  s.open()
  s.release()
  flush()
  assert.deepEqual(events, ['radio:duck', 'radio:unduck'])
  assert.equal(backs(), 1)
  assert.deepEqual(stack, [null])
  assert.equal(closes.length, 0, 'la page a déjà changé : pas d’onClose')
  s.release()
  flush()
  s.close()
  s.popstate()
  assert.deepEqual(events, ['radio:duck', 'radio:unduck'])
})

test('videoSession : StrictMode (open → release → open) ne ferme pas une session vivante', () => {
  const { s, events, backs, flush } = fakeSession()
  s.open()
  s.release()
  s.open()
  flush()
  assert.deepEqual(events, ['radio:duck'])
  assert.equal(backs(), 0)
  // Le vrai démontage, ensuite, ferme bien.
  s.release()
  flush()
  assert.deepEqual(events, ['radio:duck', 'radio:unduck'])
})

test('videoSession : démonté après la croix, rien de plus ; entrée qui n’est plus la courante, laissée', () => {
  const a = fakeSession()
  a.s.open()
  a.s.close()
  a.s.release()
  a.flush()
  assert.deepEqual(a.events, ['radio:duck', 'radio:unduck'])
  assert.equal(a.backs(), 1)

  // La page a poussé sa propre entrée par-dessus : on ne la retire pas.
  const b = fakeSession()
  b.s.open()
  b.stack.push({ page: 2 })
  b.s.release()
  b.flush()
  assert.deepEqual(b.events, ['radio:duck', 'radio:unduck'])
  assert.equal(b.backs(), 0)
})

test('videoSession : le popstate de notre propre retour ne referme pas un lecteur rouvert', () => {
  const shared = createShared()
  const stack = [null]
  const one = fakeSession({ shared, stack })
  one.s.open()
  one.s.close() // history.back() : son popstate arrivera plus tard
  const two = fakeSession({ shared, stack })
  two.s.open()
  routePopstate(shared) // le popstate tardif du retour de `one`
  assert.deepEqual(two.events, ['radio:duck'], 'le second lecteur reste ouvert')
  assert.equal(two.closes.length, 0)
  routePopstate(shared) // un vrai Retour, ensuite
  assert.deepEqual(two.events, ['radio:duck', 'radio:unduck'])
  assert.equal(two.closes.length, 1)
  // Plus personne d'ouvert : un Retour de plus ne fait rien.
  routePopstate(shared)
  assert.deepEqual(one.events, ['radio:duck', 'radio:unduck'])
})

test('videoKeyAction : Alt, Ctrl ou ⌘ + flèche reste au navigateur', () => {
  assert.equal(videoKeyAction({ key: 'ArrowRight' }), 'next')
  assert.equal(videoKeyAction({ key: 'ArrowDown' }), 'next')
  assert.equal(videoKeyAction({ key: 'ArrowLeft' }), 'prev')
  assert.equal(videoKeyAction({ key: 'ArrowUp' }), 'prev')
  for (const mod of ['altKey', 'ctrlKey', 'metaKey']) {
    assert.equal(videoKeyAction({ key: 'ArrowLeft', [mod]: true }), null, mod)
    assert.equal(videoKeyAction({ key: 'ArrowRight', [mod]: true }), null, mod)
  }
  assert.equal(videoKeyAction({ key: 'Escape' }), 'close')
  assert.equal(videoKeyAction({ key: 'Tab', shiftKey: true }), 'tab')
  assert.equal(videoKeyAction({ key: 'a' }), null)
})

test('ytBridge : annonce « listening » dès le branchement, sans attendre load', () => {
  const env = fakeEnv()
  const f = fakeIframe()
  listen(f, () => {}, env)
  assert.equal(f.posted.length, 1)
  assert.equal(JSON.parse(f.posted[0].msg).event, 'listening')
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

// Plein écran (3 déc. 2026) : le calque entier quand le navigateur sait le faire, la vidéo native sur iPhone
// (MP4 seulement), aucun bouton sinon ; un second appui sort.
test('fullscreenMode : calque, vidéo native, sortie, ou rien', async () => {
  const { fullscreenMode, toggleFullscreen } = await import('../src/videoSession.js')
  const dialog = { requestFullscreen: () => Promise.resolve() }
  const iosVideo = { webkitEnterFullscreen() {} }
  assert.equal(fullscreenMode({ doc: {}, dialog, video: null }), 'element')
  assert.equal(fullscreenMode({ doc: {}, dialog: {}, video: iosVideo }), 'video', 'iPhone : la vidéo native')
  assert.equal(fullscreenMode({ doc: {}, dialog: {}, video: null }), null, 'iPhone + Short YouTube : pas de bouton')
  assert.equal(fullscreenMode({ doc: { fullscreenElement: dialog }, dialog, video: null }), 'exit')
  let calls = 0
  await toggleFullscreen({ doc: {}, dialog: { requestFullscreen: () => { calls++; return Promise.reject(new Error('geste')) } } })
  assert.equal(calls, 1, 'un refus du navigateur reste sans suite')
  let exited = false
  await toggleFullscreen({ doc: { fullscreenElement: {}, exitFullscreen: () => { exited = true; return Promise.resolve() } }, dialog })
  assert.ok(exited)
})

test('lecteur : bouton plein écran branché, libellés dans les sept langues', () => {
  const src = readFileSync(new URL('../src/components/VideoPlayer.jsx', import.meta.url), 'utf8')
  assert.match(src, /toggleFullscreen/)
  assert.match(src, /fullscreenchange/)
  const i18n = readFileSync(new URL('../src/i18n.jsx', import.meta.url), 'utf8')
  assert.equal(i18n.match(/'video\.fullscreen':/g)?.length, 7)
  assert.equal(i18n.match(/'video\.fullscreenExit':/g)?.length, 7)
})
