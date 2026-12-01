// test/radio-handoff.test.mjs
//
// Le relais de la radio entre armenieinfo.ch et armenianews.org
// (src/radio/handoff.js) : deux domaines, donc un nouveau document et un lecteur
// neuf. Ce qu'on garde : la station ne part que si elle joue, seulement vers
// l'autre vitrine et dans le même onglet ; elle n'est acceptée que venant de
// l'autre vitrine (un lien partagé ne lance jamais la radio).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decorate, readHandoff, startHandoff } from '../src/radio/handoff.js'

const SIB = ['https://armenieinfo.ch', 'https://armenianews.org']
const here = 'https://armenieinfo.ch/radio/'
const on = { playing: true, loading: false, blocked: false, stationId: 'public' }

test('decorate : la station suit vers l’autre vitrine, avec les paramètres et l’ancre du lien', () => {
  assert.equal(decorate('https://armenianews.org/hy/?_gl=1#agenda', here, SIB, on), 'https://armenianews.org/hy/?_gl=1&radio=public#agenda')
  assert.equal(decorate('https://armenianews.org/', here, SIB, { ...on, playing: false, blocked: true }), 'https://armenianews.org/?radio=public')
})
test('decorate : radio arrêtée → le paramètre laissé par un clic précédent est retiré', () => {
  assert.equal(decorate('https://armenianews.org/?radio=public', here, SIB, { ...on, playing: false }), 'https://armenianews.org/')
})
test('decorate : ni le même site, ni un site tiers', () => {
  assert.equal(decorate('https://armenieinfo.ch/de/', here, SIB, on), null)
  assert.equal(decorate('https://armenpress.am/', here, SIB, on), null)
  assert.equal(decorate('mailto:a@b.c', here, SIB, on), null)
})
test('readHandoff : accepté seulement depuis l’autre vitrine ; l’adresse est toujours nettoyée', () => {
  const url = 'https://armenianews.org/hy/?_gl=1&radio=public#agenda'
  const ok = readHandoff(url, 'https://armenieinfo.ch/', SIB)
  assert.deepEqual(ok, { id: 'public', clean: 'https://armenianews.org/hy/?_gl=1#agenda' })
  assert.equal(readHandoff(url, 'https://facebook.com/', SIB).id, null)
  assert.equal(readHandoff(url, '', SIB).id, null)
  assert.equal(readHandoff('https://armenianews.org/?radio=inconnue', 'https://armenieinfo.ch/', SIB).id, null)
  assert.equal(readHandoff('https://armenianews.org/', 'https://armenieinfo.ch/', SIB), null)
})

function target() {
  const h = {}
  return {
    h,
    addEventListener: (t, f) => (h[t] ??= new Set()).add(f),
    removeEventListener: (t, f) => h[t]?.delete(f),
    emit: (t, e) => [...(h[t] ?? [])].forEach((f) => f(e)),
  }
}
function setup(url = 'https://armenianews.org/?radio=public') {
  const doc = Object.assign(target(), { referrer: 'https://armenieinfo.ch/' })
  const calls = []
  let state = { playing: false, loading: false, blocked: false, stationId: 'public' }
  const subs = new Set()
  const engine = {
    getState: () => state,
    subscribe: (f) => (subs.add(f), () => subs.delete(f)),
    resumeFrom: (id) => calls.push(id ?? 'retry'),
    dropResume: () => calls.push('drop'),
  }
  const set = (p) => { state = { ...state, ...p }; subs.forEach((f) => f()) }
  let timer
  const win = { location: { href: url }, history: { state: null, replaceState: (_s, _t, u) => calls.push(u) }, setTimeout: (f) => (timer = f) }
  startHandoff({ engine, doc, win, siblings: SIB })
  const touch = (inRadio = false) => ({ target: { closest: () => (inRadio ? {} : null) } })
  return { doc, calls, set, touch, expire: () => timer() }
}
test('arrivée : adresse nettoyée, lecture tentée ; refusée → reprise au premier geste, hors des boutons radio', () => {
  const x = setup()
  assert.deepEqual(x.calls.splice(0), ['https://armenianews.org/', 'public'])
  x.doc.emit('touchend', x.touch())
  assert.deepEqual(x.calls, []) // rien n'est refusé : aucun geste à attendre
  x.set({ blocked: true })
  x.doc.emit('touchend', x.touch(true)) // ▶ fait déjà son travail
  assert.deepEqual(x.calls, [])
  x.doc.emit('touchend', x.touch())
  assert.deepEqual(x.calls.splice(0), ['retry'])
  x.set({ blocked: false, playing: true })
  x.doc.emit('click', x.touch())
  x.set({ playing: false }) // l'auditeur met en pause : plus aucun geste ne relance
  x.doc.emit('click', x.touch())
  assert.deepEqual(x.calls, [])
})
test('au bout du délai, on n’attend plus de geste', () => {
  const x = setup()
  x.set({ blocked: true })
  x.calls.length = 0
  x.expire()
  assert.deepEqual(x.calls.splice(0), ['drop'])
  x.doc.emit('click', x.touch())
  assert.deepEqual(x.calls, [])
})
test('au départ : le lien cliqué emporte la station, sauf nouvel onglet', () => {
  const x = setup('https://armenianews.org/')
  x.set({ playing: true })
  const link = (extra = {}) => ({ href: 'https://armenieinfo.ch/de/', target: '', ...extra })
  const go = (a, ev = {}) => { x.doc.emit('click', { button: 0, target: { closest: (s) => (s === 'a[href]' ? a : null) }, ...ev }); return a.href }
  assert.equal(go(link()), 'https://armenieinfo.ch/de/?radio=public')
  assert.equal(go(link({ target: '_blank' })), 'https://armenieinfo.ch/de/')
  assert.equal(go(link(), { ctrlKey: true }), 'https://armenieinfo.ch/de/')
})
test('le singleton expose ce que le relais appelle', async () => {
  const { engine } = await import('../src/radio/engine.js')
  for (const k of ['getState', 'subscribe', 'resumeFrom', 'dropResume']) assert.equal(typeof engine[k], 'function', k)
})
