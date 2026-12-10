// Invariant : un navigateur piloté (`navigator.webdriver === true`) n'est mesuré
// ni par GA4 (ga-init.js pose `ga-disable-<ID>` et n'appelle pas `config`) ni
// par Cloudflare (cf-init.js n'insère pas le beacon) — et un lecteur ordinaire,
// lui, l'est toujours. Les robots headless exécutent le JavaScript : sans ce
// filtre ils comptent comme des visites (vague « Chine, direct, 0 s », fin 2026).
// `?mesure=non|oui` doit rester enregistré même dans un navigateur piloté.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const GA = readFileSync(new URL('../public/ga-init.js', import.meta.url), 'utf8')
const CF = readFileSync(new URL('../public/cf-init.js', import.meta.url), 'utf8')

function bac({ webdriver, search = '' }) {
  const store = new Map()
  const ajoutes = []
  const attrs = { 'data-ga-id': 'G-TEST', 'data-cf-beacon': '{"token":"t"}' }
  const ctx = {
    navigator: { webdriver },
    location: { search },
    URLSearchParams,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    console: { info() {}, warn() {} },
    document: {
      currentScript: { getAttribute: (k) => attrs[k] ?? null },
      createElement: () => ({ setAttribute() {} }),
      body: { appendChild: (el) => ajoutes.push(el) },
    },
  }
  ctx.window = ctx
  vm.createContext(ctx)
  return { ctx, store, ajoutes }
}

const configs = (ctx) => ctx.dataLayer.filter((a) => a[0] === 'config')

test('GA4 : un lecteur ordinaire est mesuré', () => {
  const { ctx } = bac({ webdriver: false })
  vm.runInContext(GA, ctx)
  assert.equal(configs(ctx).length, 1)
  assert.notEqual(ctx['ga-disable-G-TEST'], true)
})

test('GA4 : un navigateur piloté ne l’est pas', () => {
  const { ctx } = bac({ webdriver: true })
  vm.runInContext(GA, ctx)
  assert.equal(configs(ctx).length, 0)
  assert.equal(ctx['ga-disable-G-TEST'], true)
})

test('Cloudflare : beacon pour un lecteur, aucun pour un navigateur piloté', () => {
  const lecteur = bac({ webdriver: false })
  vm.runInContext(CF, lecteur.ctx)
  assert.equal(lecteur.ajoutes.length, 1)

  const robot = bac({ webdriver: true })
  vm.runInContext(CF, robot.ctx)
  assert.equal(robot.ajoutes.length, 0)
})

test('?mesure=non reste enregistré même dans un navigateur piloté', () => {
  for (const script of [GA, CF]) {
    const { ctx, store } = bac({ webdriver: true, search: '?mesure=non' })
    vm.runInContext(script, ctx)
    assert.equal(store.get('sans-mesure'), '1')
  }
})

test('les deux scripts cohabitent sur la même page (portée globale partagée)', () => {
  const { ctx, ajoutes } = bac({ webdriver: false })
  vm.runInContext(GA, ctx)
  vm.runInContext(CF, ctx)
  assert.equal(configs(ctx).length, 1)
  assert.equal(ajoutes.length, 1)
})
