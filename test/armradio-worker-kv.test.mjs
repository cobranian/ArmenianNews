// Invariant gardé (revue de sécurité du 5 déc. 2026, F5) : le relais public
// proxy/armradio-worker.js ne fait que LIRE le KV ; seul le cron (`scheduled`)
// y écrit. Une écriture dans fetch() stockait une entrée par `path` choisi par
// l'appelant (`…&n=1`, `…&n=2`…) : stockage et écritures facturés sans borne,
// et un quota d'écriture épuisé gelait warm(). Aucun réseau : fetch simulé.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import worker from '../proxy/armradio-worker.js'

function fakeKv(store = new Map()) {
  const puts = []
  return {
    puts,
    store,
    async get(k) {
      return store.get(k) ?? null
    },
    async put(k, v) {
      puts.push(k)
      store.set(k, v)
    },
  }
}

async function withFetch(impl, fn) {
  const real = globalThis.fetch
  globalThis.fetch = impl
  try {
    return await fn()
  } finally {
    globalThis.fetch = real
  }
}

const ctx = { waitUntil() {} }
const ok = (body) => new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })

test('le relais ne crée aucune clé KV, quel que soit le path demandé', async () => {
  const kv = fakeKv()
  const waits = []
  await withFetch(async () => ok('[]'), async () => {
    for (let n = 0; n < 5; n++) {
      const url = `https://relay.example/?lang=en&path=${encodeURIComponent(`/wp-json/wp/v2/posts?per_page=100&_embed=1&n=${n}`)}`
      const res = await worker.fetch(new Request(url), { CACHE: kv }, { waitUntil: (p) => waits.push(p) })
      assert.equal(res.status, 200)
      assert.equal(res.headers.get('x-armradio-source'), 'origin')
    }
  })
  await Promise.all(waits)
  assert.deepEqual(kv.puts, [])
})

test('le relais sert ce que le cron a écrit', async () => {
  const kv = fakeKv(new Map([['hy /wp-json/wp/v2/posts?categories=12&per_page=10&_embed=1', '[{"id":1}]']]))
  const res = await withFetch(
    async () => assert.fail('aucun appel à l origine sur un succès KV'),
    () => worker.fetch(new Request('https://relay.example/?lang=hy&path=/wp-json/wp/v2/posts?categories=12%26per_page=10%26_embed=1'), { CACHE: kv }, ctx),
  )
  assert.equal(res.headers.get('x-armradio-source'), 'kv')
  assert.equal(await res.text(), '[{"id":1}]')
})

test('le cron écrit, lui, les clés fixes du scraper', async () => {
  const kv = fakeKv()
  await withFetch(
    async (url) => ok(String(url).includes('/categories') ? JSON.stringify([{ id: 3, slug: 'politics' }]) : '[]'),
    () => worker.scheduled({}, { CACHE: kv }),
  )
  assert.ok(kv.puts.includes('en /wp-json/wp/v2/categories?per_page=100&_fields=id,slug'))
  assert.ok(kv.puts.includes('en /wp-json/wp/v2/posts?categories=3&per_page=10&_embed=1'))
  assert.ok(kv.puts.every((k) => /^(en|hy|ru) \/wp-json\/wp\/v2\//.test(k)))
})
