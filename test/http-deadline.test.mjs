// Invariant gardé : avec `deadline`, fetchText et fetchTextNode coupent la
// socket d'un hôte qui distille ses octets (le délai d'inactivité ne se
// déclenche jamais) et ne retentent pas. Une socket restée ouverte garderait
// Node en vie : le scrape, qui finit sans process.exit, pendrait. Sans
// `deadline`, rien ne change pour les autres appelants. Serveur local seulement.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { fetchText, fetchTextNode, defaultDeadline, DEFAULT_DEADLINE_MS, MAX_BODY_BYTES } from '../scripts/lib/http.mjs'

let server
let port
const hits = {}

before(async () => {
  server = http.createServer((req, res) => {
    hits[req.url] = (hits[req.url] || 0) + 1
    if (req.url.startsWith('/moved')) {
      res.writeHead(301, { Location: 'http://example.test/news/12345/slug.html' })
      return res.end()
    }
    if (req.url.startsWith('/big')) {
      // 4 Ko en morceaux, sans Content-Length : seul le compte des octets voit le dépassement.
      res.writeHead(200, { 'Content-Type': 'text/plain' })
      for (let i = 0; i < 8; i++) res.write('z'.repeat(512))
      return res.end()
    }
    if (req.url.startsWith('/bom')) {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
      return res.end(Buffer.from([0xef, 0xbb, 0xbf, 0xc3, 0xa9]))
    }
    res.writeHead(200, { 'Content-Type': 'text/plain' })
    if (req.url.startsWith('/trickle')) {
      // Un octet toutes les 50 ms, sans fin.
      const iv = setInterval(() => res.write('x'), 50)
      res.on('close', () => clearInterval(iv))
    } else {
      // Cinq octets en 250 ms, puis fin.
      let n = 0
      const iv = setInterval(() => {
        res.write('y')
        if (++n === 5) {
          clearInterval(iv)
          res.end()
        }
      }, 50)
      res.on('close', () => clearInterval(iv))
    }
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  port = server.address().port
})

after(async () => {
  server.closeAllConnections()
  await new Promise((r) => server.close(r))
})

const local = (opts, cb) => http.request({ ...opts, host: '127.0.0.1', port }, cb)

test('fetchTextNode : deadline coupe un hôte qui distille, sans nouvel essai', async () => {
  const t0 = Date.now()
  await assert.rejects(fetchTextNode('x', '/trickle-node', { deadline: 300, request: local }), /deadline/)
  assert.ok(Date.now() - t0 < 1500, `${Date.now() - t0} ms`)
  assert.equal(hits['/trickle-node'], 1, 'aucun essai après une échéance')
})

test('fetchTextNode : réponse à temps sous deadline, une seule requête', async () => {
  assert.equal(await fetchTextNode('x', '/ok-node', { deadline: 2000, request: local }), 'yyyyy')
  assert.equal(hits['/ok-node'], 1)
})

test('fetchTextNode sans deadline : comportement inchangé', async () => {
  assert.equal(await fetchTextNode('x', '/ok-node-plain', { request: local }), 'yyyyy')
})

test('fetchText : deadline couvre la lecture du corps, sans nouvel essai', async () => {
  const t0 = Date.now()
  await assert.rejects(fetchText(`http://127.0.0.1:${port}/trickle-text`, { deadline: 300, retries: 2 }), /deadline/)
  assert.ok(Date.now() - t0 < 1500, `${Date.now() - t0} ms`)
  assert.equal(hits['/trickle-text'], 1, 'aucun essai après une échéance')
})

test('fetchText sans deadline : comportement inchangé', async () => {
  assert.equal(await fetchText(`http://127.0.0.1:${port}/ok-text`), 'yyyyy')
})

test('une redirection rend status et location, sans nouvel essai', async () => {
  const e1 = await fetchText(`http://127.0.0.1:${port}/moved-text`, { redirect: 'manual', retries: 2 }).catch((e) => e)
  assert.equal(e1.status, 301)
  assert.equal(e1.location, 'http://example.test/news/12345/slug.html')
  assert.equal(hits['/moved-text'], 1)
  const e2 = await fetchTextNode('x', '/moved-node', { request: local, retries: 2 }).catch((e) => e)
  assert.equal(e2.status, 301)
  assert.equal(e2.location, 'http://example.test/news/12345/slug.html')
})

// Revue de sécurité du 5 déc. 2026 (F6/F20) : sans `deadline`, une échéance
// existe quand même — jamais plus courte que les essais que `timeout` autorise
// déjà — et le corps est plafonné. Un hôte qui sert un corps sans fin ne fait
// plus enfler la mémoire du runner.
test('échéance par défaut : jamais absente, jamais plus courte que les essais', () => {
  assert.equal(defaultDeadline(2, 20000), DEFAULT_DEADLINE_MS)
  assert.ok(defaultDeadline(2, 45000) >= 3 * 45000, 'le sitemap du Courrier garde ses trois essais')
  assert.ok(MAX_BODY_BYTES >= 10 * 1024 * 1024, 'une réponse _embed de 2,4 Mo passe largement')
})

test('fetchTextNode : un corps trop gros est coupé, sans nouvel essai', async () => {
  await assert.rejects(fetchTextNode('x', '/big-node', { maxBytes: 1000, request: local }), /body over 1000/)
  assert.equal(hits['/big-node'], 1)
})

test('fetchText : un corps trop gros est coupé, sans nouvel essai', async () => {
  await assert.rejects(fetchText(`http://127.0.0.1:${port}/big-text`, { maxBytes: 1000, retries: 2 }), /body over 1000/)
  assert.equal(hits['/big-text'], 1)
})

test('fetchText : un corps sous le plafond passe, BOM retiré comme avant', async () => {
  assert.equal(await fetchText(`http://127.0.0.1:${port}/bom-text`, { maxBytes: 1000 }), 'é')
})
