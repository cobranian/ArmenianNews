// proxy/asbarez-worker.js ne relaie, pour l'édition anglaise, que les deux
// routes WordPress que lit le scraper (categories, posts), et ses réponses ne
// portent plus d'en-tête CORS : seul le scraper l'appelle, depuis Node.
// L'édition arménienne (/archives/…) ne change pas. Aucun réseau.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import worker from '../proxy/asbarez-worker.js'

async function withFetch(impl, fn) {
  const real = globalThis.fetch
  globalThis.fetch = impl
  try {
    return await fn()
  } finally {
    globalThis.fetch = real
  }
}

// Comme asbUrl() de scripts/sources/asbarez.mjs.
function relais(ed, path) {
  const u = new URL('https://asbarez-proxy.example/')
  u.searchParams.set('ed', ed)
  u.searchParams.set('path', path)
  return u.toString()
}

test('anglais : categories et posts relayés, comme avant', async () => {
  for (const path of [
    '/wp-json/wp/v2/categories?slug=top-stories&_fields=id,name',
    '/wp-json/wp/v2/posts?categories=7&per_page=10&_embed=1',
  ]) {
    const appels = []
    const res = await withFetch(
      async (url) => {
        appels.push(String(url))
        return new Response('[]', { status: 200 })
      },
      () => worker.fetch(new Request(relais('en', path))),
    )
    assert.equal(res.status, 200, path)
    assert.equal(appels[0], 'https://asbarez.com' + path)
    assert.equal(res.headers.get('access-control-allow-origin'), null)
  }
})

test('anglais : toute autre route WordPress est refusée sans appel à l origine', async () => {
  for (const path of ['/wp-json/wp/v2/users', '/wp-json/wp/v2/search?search=x', '/wp-json/wp/v2/comments', '/wp-json/wp/v2/posts/', '/wp-json/wp/v2/%70osts']) {
    const res = await withFetch(
      async () => assert.fail('aucun appel à l origine : ' + path),
      () => worker.fetch(new Request(relais('en', path))),
    )
    assert.equal(res.status, 400, path)
  }
})

test('arménien : flux de rubrique et page d article relayés, comme avant', async () => {
  for (const path of ['/archives/category/' + encodeURIComponent('գաղութներ') + '/feed/', '/archives/513736']) {
    const res = await withFetch(
      async () => new Response('<rss/>', { status: 200 }),
      () => worker.fetch(new Request(relais('hy', path))),
    )
    assert.equal(res.status, 200, path)
  }
})
