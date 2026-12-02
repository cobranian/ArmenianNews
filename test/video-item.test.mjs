// Garde : le lecteur plein écran lit deux sortes de vidéos (plan 3 de « L'actualité en vidéo ») — un Short YouTube
// (Culture) ou un MP4 hébergé sur R2 (actualité), dans une même liste. src/videoItem.js est plat : lu depuis Node.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { itemKey, itemKind, track } from '../src/videoItem.js'

const short = { slug: 'alphabet', youtube: 'qixjDSmLxfE', title: 'Alphabet' }
const mp4 = { id: '2026-12-02/a-fr', src: 'https://pub-x.r2.dev/actu/2026-12-02/a-fr.mp4', poster: 'https://pub-x.r2.dev/actu/2026-12-02/a-fr.jpg', title: 'A', lang: 'fr' }

test('itemKind : youtube, mp4 en https, sinon null', () => {
  assert.equal(itemKind(short), 'youtube')
  assert.equal(itemKind(mp4), 'mp4')
  assert.equal(itemKind({ ...mp4, src: 'http://pub-x.r2.dev/a.mp4' }), null)
  assert.equal(itemKind({ ...mp4, src: 'https://pub-x.r2.dev/a.webm' }), null)
  assert.equal(itemKind({}), null)
  assert.equal(itemKind(null), null)
})

test('itemKey : identifiant YouTube ou id du manifeste', () => {
  assert.equal(itemKey(short), 'qixjDSmLxfE')
  assert.equal(itemKey(mp4), '2026-12-02/a-fr')
})

test('track : événement GA4 si gtag existe, jamais d’exception sinon', () => {
  const calls = []
  globalThis.window = { gtag: (...a) => calls.push(a) }
  track('video_start', mp4)
  assert.deepEqual(calls, [['event', 'video_start', { video_kind: 'mp4', video_id: '2026-12-02/a-fr', lang: 'fr' }]])
  globalThis.window = {}
  assert.doesNotThrow(() => track('video_complete', short))
  globalThis.window = { gtag: () => { throw new Error('bloqué') } }
  assert.doesNotThrow(() => track('video_chain', short))
  delete globalThis.window
  assert.doesNotThrow(() => track('video_start', short))
})

test('VideoPlayer : lit un MP4 en <video playsInline>, clés par itemKey, mesure les lectures', () => {
  const src = readFileSync(new URL('../src/components/VideoPlayer.jsx', import.meta.url), 'utf8')
  assert.match(src, /<video[\s\S]*playsInline/)
  assert.match(src, /onEnded=/)
  assert.doesNotMatch(src, /key=\{(v|x)\.youtube\}/)
  for (const e of ['video_start', 'video_complete', 'video_chain']) assert.match(src, new RegExp(e))
})

// Revue finale #1 : revenir sur une vidéo déjà finie doit encore mesurer ET enchaîner (le verrou est par passage,
// pas par index — régression du lecteur Culture sinon).
test('visitGate : une fois par passage sur une vidéo, de nouveau après y être revenu', async () => {
  const { visitGate } = await import('../src/videoItem.js')
  const g = visitGate()
  g.enter(0)
  assert.equal(g.once('end'), true)
  assert.equal(g.once('end'), false)
  assert.equal(g.once('start'), true)
  g.enter(1)
  g.enter(0)
  assert.equal(g.once('end'), true)
  assert.equal(g.once('start'), true)
})

// Revue finale #2 (iPhone) : UN SEUL <video> pour tous les MP4 (sa permission de son survit à l'enchaînement),
// et play() appelé tout de suite à l'ouverture et à chaque changement (pendant le geste au premier rendu).
test('VideoPlayer : un seul élément <video> (clé fixe) et play() explicite', () => {
  const src = readFileSync(new URL('../src/components/VideoPlayer.jsx', import.meta.url), 'utf8')
  assert.match(src, /<video[^>]*\n?\s*key="mp4"/)
  assert.match(src, /useLayoutEffect\([\s\S]*?\.play\(\)/)
})

// Décision de Nareg (3 déc.) : un Short Culture démarre seul au clic, iPhone compris. Safari iOS refuse la lecture
// AVEC son d'une iframe YouTube sans toucher le lecteur, mais accepte la lecture muette : sur iPhone/iPad, mute=1.
test('appleTouch : iPhone, iPad (y compris « Macintosh » tactile), jamais un ordinateur ni Android', async () => {
  const { appleTouch } = await import('../src/videoItem.js')
  assert.equal(appleTouch({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 }), true)
  assert.equal(appleTouch({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 }), true)
  assert.equal(appleTouch({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 }), false)
  assert.equal(appleTouch({ userAgent: 'Mozilla/5.0 (Linux; Android 14)', maxTouchPoints: 5 }), false)
  assert.equal(appleTouch(undefined), false)
})

test('playerSrc : mute=1 seulement si demandé ; le lecteur le demande sur iPhone', async () => {
  const { playerSrc } = await import('../src/ytBridge.js')
  assert.doesNotMatch(playerSrc('qixjDSmLxfE', 'https://armenieinfo.ch'), /mute=1/)
  assert.match(playerSrc('qixjDSmLxfE', 'https://armenieinfo.ch', { muted: true }), /[?&]mute=1(&|$)/)
  const src = readFileSync(new URL('../src/components/VideoPlayer.jsx', import.meta.url), 'utf8')
  assert.match(src, /playerSrc\(v\.youtube, window\.location\.origin, \{ muted: appleTouch\(navigator\) \}\)/)
})
