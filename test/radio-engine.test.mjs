// test/radio-engine.test.mjs
//
// Le moteur radio unique (src/radio/engine.js), sans DOM réel ni réseau : ses
// dépendances navigateur sont injectées (createEngine({ doc, win,
// mediaSession, AudioContext, fetch, ua, timers })). Ce qu'on garde :
//   - UN seul jeu de deux <audio>, créé au premier appel, jamais refait ;
//   - sur iPhone, chaque station passe par l'élément nu et aucun graphe Web
//     Audio n'est construit (l'écran verrouillé suspend le graphe) ;
//   - les gestionnaires Media Session posés au chargement, ±10 s à null
//     (sinon iOS masque ⏮ ⏭) ;
//   - duck/unduck : la vidéo ne coupe que ce qui jouait, et ne relance que ce
//     qu'elle a coupé ;
//   - ⏭ saute les stations hors antenne (stepStation) ;
//   - le bouton de l'en-tête suit l'état (aria-pressed, .is-playing).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createEngine, INITIAL_STATE, isAppleMobile } from '../src/radio/engine.js'
import { STATIONS } from '../src/radio/stations.js'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'

function fakeTarget() {
  const handlers = {}
  return {
    handlers,
    addEventListener: (type, fn) => (handlers[type] ??= []).push(fn),
    removeEventListener: (type, fn) => (handlers[type] = (handlers[type] ?? []).filter((f) => f !== fn)),
    emit(type, ev = {}) {
      for (const fn of handlers[type] ?? []) fn({ target: this, ...ev })
    },
  }
}

// Un faux <audio> : `play()` réussit et émet `playing`, `pause()` émet `pause`.
function fakeAudio() {
  const el = Object.assign(fakeTarget(), {
    src: '',
    error: null,
    paused: true,
    ended: false,
    readyState: 0,
    volume: 1,
    crossOrigin: null,
    preload: '',
    plays: 0,
    play() {
      el.plays++
      el.paused = false
      el.readyState = 4
      el.emit('playing')
      return Promise.resolve()
    },
    pause() {
      if (el.paused) return
      el.paused = true
      el.emit('pause')
    },
  })
  return el
}

function fakeButton() {
  const attrs = {}
  const classes = new Set()
  return {
    attrs,
    classes,
    setAttribute: (k, v) => (attrs[k] = v),
    classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) },
    closest() {
      return this
    },
  }
}

function fakeDoc() {
  const created = []
  const appended = []
  const buttons = []
  const doc = Object.assign(fakeTarget(), {
    created,
    appended,
    buttons,
    body: { appendChild: (el) => appended.push(el) },
    createElement(tag) {
      assert.equal(tag, 'audio')
      const el = fakeAudio()
      created.push(el)
      return el
    },
    getElementById: (id) => (id === 'radio-bar-audio' ? { appendChild: (el) => appended.push(el) } : null),
    querySelectorAll: (sel) => (sel === '[data-radio-toggle]' ? buttons : []),
  })
  return doc
}

function fakeMediaSession() {
  const calls = []
  return {
    calls,
    handlers: {},
    metadata: null,
    playbackState: 'none',
    setActionHandler(a, h) {
      calls.push(a)
      this.handlers[a] = h
    },
  }
}

// Des minuteries qui ne partent jamais seules : rien ne survit au test.
const timers = {
  setTimeout: () => 0,
  clearTimeout: () => {},
  setInterval: () => 0,
  clearInterval: () => {},
}

function make({ ua = DESKTOP, online } = {}) {
  const doc = fakeDoc()
  const win = fakeTarget()
  const ms = fakeMediaSession()
  let contexts = 0
  class AC {
    constructor() {
      contexts++
      this.state = 'running'
      this.destination = {}
    }
    createMediaElementSource() {
      return { connect() {} }
    }
    createAnalyser() {
      return { connect() {}, frequencyBinCount: 64 }
    }
  }
  const fetch = () => new Promise(() => {}) // le titre en cours ne revient jamais
  const engine = createEngine({
    ...(online ? { online } : {}), doc, win, mediaSession: ms, AudioContext: AC, fetch, ua, timers })
  return { engine, doc, win, ms, contexts: () => contexts }
}

const settle = () => new Promise((r) => setImmediate(r))

test('état initial : celui du prérendu, rien de créé avant le premier appel', () => {
  const { engine, doc } = make()
  assert.equal(engine.getState(), INITIAL_STATE)
  assert.equal(doc.created.length, 0)
})

test('deux éléments audio, créés une seule fois, rangés dans #radio-bar-audio', async () => {
  const { engine, doc } = make()
  await engine.play()
  engine.pause()
  engine.pick('arevik')
  await engine.play()
  engine.pause()
  engine.pick('vov')
  await engine.play()
  engine.pause()
  engine.pick('jazz')
  assert.equal(doc.created.length, 2)
  assert.equal(doc.appended.length, 2)
  const [cors, plain] = doc.created
  assert.equal(cors.crossOrigin, 'anonymous')
  assert.equal(plain.crossOrigin, null)
  assert.equal(cors.preload, 'none')
  assert.equal(plain.preload, 'none')
})

test('ordinateur : une station CORS passe par l’analyseur, une `plain` par l’élément nu', async () => {
  const { engine, doc, contexts } = make()
  await engine.play()
  const [cors, plain] = doc.created
  assert.equal(cors.plays, 1)
  assert.equal(contexts(), 1)
  assert.ok(engine.analyser())
  engine.pick('vov') // plain: true
  await settle()
  assert.equal(plain.src, STATIONS.find((s) => s.id === 'vov').stream)
  assert.equal(plain.plays, 1)
  assert.equal(engine.analyser(), null, 'pas de spectre pour un flux sans CORS')
  assert.equal(contexts(), 1, 'le graphe n’est construit qu’une fois')
})

test('iPhone : chaque station passe par l’élément nu, aucun AudioContext', async () => {
  assert.ok(isAppleMobile({ ua: IPHONE }))
  assert.ok(isAppleMobile({ ua: DESKTOP, platform: 'MacIntel', maxTouchPoints: 5 }), 'iPad en mode bureau')
  assert.ok(!isAppleMobile({ ua: DESKTOP }))
  const { engine, doc, contexts } = make({ ua: IPHONE })
  await engine.play()
  // Les hors antenne sont sautées par ⏭ : seules les jouables comptent.
  const jouables = STATIONS.filter((s) => !s.offAir)
  for (const s of jouables.slice(1)) {
    engine.next()
    await settle()
    assert.equal(engine.getState().stationId, s.id)
  }
  const [cors, plain] = doc.created
  assert.equal(cors.plays, 0, 'l’élément CORS ne joue jamais sur iPhone')
  assert.equal(plain.plays, jouables.length)
  assert.equal(contexts(), 0)
  assert.equal(engine.analyser(), null)
})

test('Media Session : gestionnaires posés au chargement, ±10 s à null, ⏭ / ⏮ branchés', async () => {
  const { engine, ms } = make()
  for (const a of ['play', 'pause', 'stop', 'previoustrack', 'nexttrack', 'seekbackward', 'seekforward', 'seekto']) {
    assert.equal(ms.calls.filter((c) => c === a).length, 1, `${a} posé une fois au chargement`)
  }
  assert.equal(ms.handlers.seekbackward, null)
  assert.equal(ms.handlers.seekforward, null)
  assert.equal(ms.handlers.seekto, null)
  const handlers = { ...ms.handlers }
  ms.handlers.nexttrack()
  await settle()
  assert.equal(engine.getState().stationId, 'im')
  assert.equal(engine.getState().playing, true, '⏭ de l’écran verrouillé lance la lecture')
  assert.equal(ms.playbackState, 'playing')
  // Rejouée au démarrage (iOS réévalue les commandes), la pose garde les MÊMES
  // gestionnaires et laisse ±10 s à null.
  for (const [a, h] of Object.entries(handlers)) assert.equal(ms.handlers[a], h, a)
  ms.handlers.previoustrack()
  await settle()
  assert.equal(engine.getState().stationId, 'public')
  ms.handlers.pause()
  assert.equal(engine.getState().playing, false)
  assert.equal(ms.playbackState, 'paused')
})

test('duck puis unduck reprend la lecture ; à l’arrêt, unduck ne lance rien', async () => {
  const { engine, win, doc } = make()
  await engine.play()
  win.emit('radio:duck', { detail: 'video' })
  assert.equal(engine.getState().playing, false)
  win.emit('radio:unduck', { detail: 'video' })
  await settle()
  assert.equal(engine.getState().playing, true)

  const b = make()
  b.win.emit('radio:duck', { detail: 'video' })
  b.win.emit('radio:unduck', { detail: 'video' })
  await settle()
  assert.equal(b.engine.getState().playing, false)
  assert.equal(b.doc.created.length, 0, 'rien n’a même été créé')

  // L'auditeur reprend la main pendant la vidéo : unduck ne relance rien.
  engine.duck('video')
  engine.play()
  await settle()
  engine.pause()
  engine.unduck('video')
  await settle()
  assert.equal(engine.getState().playing, false)
  assert.equal(doc.created.length, 2)
})

test('le tambour qui s’immobilise (settle) n’est pas un geste : la vidéo garde son droit', async () => {
  const { engine, doc } = make()
  // Avant tout geste : la station change, aucun <audio> n'est créé.
  engine.settle('arevik')
  assert.equal(engine.getState().stationId, 'arevik')
  assert.equal(doc.created.length, 0)
  engine.settle('public')
  await engine.play()
  engine.duck('video')
  assert.equal(engine.getState().playing, false)
  // La roue se pose sur la station courante (ou une autre) pendant la vidéo.
  engine.settle('public')
  engine.settle('arevik')
  engine.unduck('video')
  await settle()
  assert.equal(engine.getState().playing, true, 'unduck relance : settle n’a pas vidé le duck')
  assert.equal(engine.getState().stationId, 'arevik')
  // Une puce cliquée, elle, est un geste : elle vide le duck.
  engine.duck('video')
  engine.pick('culture')
  engine.unduck('video')
  await settle()
  assert.equal(engine.getState().playing, false)
})

test('next saute les stations hors antenne (stepStation)', async () => {
  const off = STATIONS.find((s) => s.id === 'im')
  off.offAir = true
  try {
    const { engine } = make()
    engine.next()
    await settle()
    assert.equal(engine.getState().stationId, 'arevik')
    engine.prev()
    await settle()
    assert.equal(engine.getState().stationId, 'public')
    // Une puce hors antenne ne se sélectionne pas non plus.
    engine.pick('im')
    assert.equal(engine.getState().stationId, 'public')
  } finally {
    delete off.offAir
  }
})

test('un flux en erreur fait passer à la station suivante', async () => {
  const { engine, doc } = make()
  await engine.play()
  const [cors] = doc.created
  cors.error = { code: 4 }
  cors.emit('error')
  await settle()
  assert.equal(engine.getState().stationId, 'im')
  assert.equal(engine.getState().loading || engine.getState().playing, true)
})

test('le bouton de l’en-tête : un clic délégué bascule, l’état se reflète sur chaque bouton', async () => {
  const { engine, doc } = make()
  const a = fakeButton()
  const b = fakeButton()
  doc.buttons.push(a, b)
  doc.emit('click', { target: a, preventDefault() {} })
  await settle()
  assert.equal(engine.getState().playing, true)
  for (const x of [a, b]) {
    assert.equal(x.attrs['aria-pressed'], 'true')
    assert.ok(x.classes.has('is-playing'))
  }
  doc.emit('click', { target: b, preventDefault() {} })
  assert.equal(engine.getState().playing, false)
  for (const x of [a, b]) {
    assert.equal(x.attrs['aria-pressed'], 'false')
    assert.ok(!x.classes.has('is-playing'))
  }
  // Un clic ailleurs ne fait rien.
  doc.emit('click', { target: { closest: () => null } })
  assert.equal(engine.getState().playing, false)
})

test('le bouton de l’en-tête : reflété à la création du moteur et après chaque navigation sans rechargement', async () => {
  // Un bouton déjà dans la page quand le moteur naît.
  const doc = fakeDoc()
  const win = fakeTarget()
  const first = fakeButton()
  doc.buttons.push(first)
  const engine = createEngine({ doc, win, mediaSession: fakeMediaSession(), fetch: () => new Promise(() => {}), ua: DESKTOP, timers })
  assert.equal(first.attrs['aria-pressed'], 'false')
  await engine.play()
  assert.equal(first.attrs['aria-pressed'], 'true')
  // La navigation remplace l'en-tête : le bouton neuf n'a pas vu le
  // changement d'état — `softnav` le rattrape.
  doc.buttons.length = 0
  const fresh = fakeButton()
  doc.buttons.push(fresh)
  assert.equal(fresh.attrs['aria-pressed'], undefined)
  win.emit('softnav')
  assert.equal(fresh.attrs['aria-pressed'], 'true')
  assert.ok(fresh.classes.has('is-playing'))
  assert.equal(doc.created.length, 2, 'aucun <audio> de plus')
})

test('getState est stable tant que rien ne change (useSyncExternalStore)', async () => {
  const { engine } = make()
  const calls = []
  const off = engine.subscribe(() => calls.push(engine.getState()))
  assert.equal(engine.getState(), engine.getState())
  await engine.play()
  assert.ok(calls.length >= 1)
  const last = engine.getState()
  engine.setVolume(last.volume)
  assert.equal(engine.getState(), last)
  off()
})

test('duck pendant l’attente du réseau : le retour en ligne ne lance pas la radio par-dessus la vidéo', async () => {
  let net = true
  const { engine, win, doc } = make({ online: () => net })
  await engine.play()
  net = false
  const el = doc.created.find((e) => e.plays)
  el.paused = true
  el.error = { code: 2 }
  el.emit('error')
  await settle()
  assert.equal(engine.getState().playing, false)
  engine.duck('video')
  net = true
  win.emit('online')
  await settle()
  assert.equal(engine.getState().playing, false, 'pas pendant la vidéo')
  engine.unduck('video')
  await settle()
  assert.equal(engine.getState().playing, true, 'rendue à la fermeture')
})

// --- Relais entre les deux vitrines (src/radio/handoff.js) ------------------
const refuse = (el) => { el.play = () => { el.plays++; return Promise.reject(Object.assign(new Error(), { name: 'NotAllowedError' })) } }
function refusing(id = 'public') {
  const x = make()
  x.engine.resumeFrom(id)
  for (const el of x.doc.created) el.pause()
  return x
}
test('resumeFrom : la station reprend, sans graphe audio (suspendu sans geste, il couperait le son)', async () => {
  const x = make()
  x.engine.resumeFrom('public')
  await settle()
  assert.equal(x.engine.getState().playing, true)
  assert.equal(x.contexts(), 0)
})
test('resumeFrom refusé : « blocked », ni erreur ni saut de station ; un geste relance', async () => {
  const x = refusing()
  await settle()
  const el = x.doc.created.find((e) => e.plays)
  const ok = el.play
  refuse(el)
  x.engine.resumeFrom('public')
  await settle()
  let st = x.engine.getState()
  assert.deepEqual([st.blocked, st.error, st.loading, st.playing, st.stationId], [true, false, false, false, 'public'])
  x.engine.resumeFrom() // un défilement : encore refusé
  await settle()
  assert.equal(x.engine.getState().blocked, true)
  el.play = ok
  x.engine.resumeFrom()
  await settle()
  st = x.engine.getState()
  assert.deepEqual([st.blocked, st.playing], [false, true])
})
test('blocked : tombe sur ▶, sur une autre station et sur dropResume', async () => {
  for (const act of [(e) => e.play(), (e) => e.next(), (e) => e.dropResume()]) {
    const x = refusing()
    const el = x.doc.created.find((e) => e.plays)
    const ok = el.play
    refuse(el)
    x.engine.resumeFrom('public')
    await settle()
    assert.equal(x.engine.getState().blocked, true)
    el.play = ok
    act(x.engine)
    await settle()
    assert.equal(x.engine.getState().blocked, false)
  }
})
