// Les barres de rubriques défilantes (src/rubricBarScroll.js) : sur téléphone,
// l'entrée courante est ramenée au centre du CONTENEUR (son scrollLeft), sans
// animation et sans faire défiler la page — et rien ne bouge quand la barre ne
// défile pas. Branché dans l'entrée : au démarrage et à chaque `softnav`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { centeredScrollLeft, centerCurrentRubric } from '../src/rubricBarScroll.js'

const lire = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf-8')

test('centre l’entrée courante, borné au défilement possible', () => {
  const list = { scrollLeft: 0, scrollWidth: 1000, clientWidth: 360, left: 16, width: 360 }
  // Une entrée de 80 px à 700 px du bord du conteneur : centrée → 700 - 140.
  assert.equal(centeredScrollLeft(list, { left: 16 + 700, width: 80 }), 560)
  // La dernière : borné à scrollWidth - clientWidth.
  assert.equal(centeredScrollLeft(list, { left: 16 + 950, width: 50 }), 640)
  // La première : jamais négatif.
  assert.equal(centeredScrollLeft(list, { left: 16, width: 80 }), 0)
  // Déjà défilée de 200 : la position à l'écran s'ajoute à l'acquis.
  assert.equal(centeredScrollLeft({ ...list, scrollLeft: 200 }, { left: 16 + 300, width: 80 }), 360)
  // Une barre qui ne défile pas (ordinateur) : rien.
  assert.equal(centeredScrollLeft({ ...list, scrollWidth: 360 }, { left: 100, width: 80 }), null)
})

function fakeList({ curLeft, curWidth = 80, scrollWidth = 1000, clientWidth = 360, mark = 'aria' }) {
  const calls = []
  const cur = { getBoundingClientRect: () => ({ left: curLeft, width: curWidth }) }
  const list = {
    scrollLeft: 0,
    scrollWidth,
    clientWidth,
    getBoundingClientRect: () => ({ left: 0, width: clientWidth }),
    querySelector: (sel) => (sel.includes(mark === 'aria' ? '[aria-current="page"]' : '.is-current') ? cur : null),
    scrollTo: (o) => calls.push(o),
  }
  return { list, calls }
}

test('règle le scrollLeft de la liste, sans animation, sans scrollIntoView', () => {
  const a = fakeList({ curLeft: 700 })
  const b = fakeList({ curLeft: 100, scrollWidth: 360 }) // ne défile pas
  const doc = { querySelectorAll: (sel) => (sel === '.rubricbar__list' ? [a.list, b.list] : []) }
  centerCurrentRubric(doc)
  assert.deepEqual(a.calls, [{ left: 560, behavior: 'instant' }])
  assert.deepEqual(b.calls, [])
  const src = lire('../src/rubricBarScroll.js')
  assert.doesNotMatch(src.replace(/\/\/.*$/gm, ''), /scrollIntoView|behavior: 'smooth'/)
})

test('redimensionnement et rotation : un seul recentrage, après le geste', async () => {
  const mod = await import('../src/rubricBarScroll.js?resize')
  const handlers = {}
  const win = { addEventListener: (type, fn) => (handlers[type] ||= []).push(fn) }
  const a = fakeList({ curLeft: 700 })
  const doc = { querySelectorAll: (sel) => (sel === '.rubricbar__list' ? [a.list] : []) }
  mod.startRubricBarScroll({ win, doc })
  assert.equal(a.calls.length, 1, 'centré au démarrage')
  for (let i = 0; i < 5; i++) handlers.resize[0]()
  handlers.orientationchange[0]()
  assert.equal(a.calls.length, 1, 'rien pendant le geste')
  await new Promise((r) => setTimeout(r, mod.RESIZE_MS + 30))
  assert.equal(a.calls.length, 2, 'un seul recentrage après le geste')
  assert.deepEqual(a.calls[1], { left: 560, behavior: 'instant' })
})

test('branché dans l’entrée : démarrage, polices, App montée, softnav', () => {
  const src = lire('../src/rubricBarScroll.js')
  assert.match(src, /addEventListener\('softnav', run\)/)
  assert.match(src, /fonts\?\.ready\?\.then\(run/)
  assert.match(src, /app\?\.then\(run/)
  assert.match(lire('../src/main.jsx'), /startRubricBarScroll\(\{ app \}\)/)
})
