// Le comparateur de parité Firebase ↔ VPS (scripts/parity.mjs) est le seul
// contrôle qui voit des CODES HTTP et des en-têtes : npm run check compare
// des chaînes, vite preview répond 200 à tout. Ce test garde deux choses :
// la liste d'URL couvre les cas où Firebase a un comportement à lui (dossier
// sans slash, redirections, 404), et la comparaison voit un Location
// différent même à code égal (…/de/:rest littéral répondrait 301 aussi).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parityUrls, compareResponses } from '../scripts/lib/parity.mjs'

const fb = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'))

test('org : chaque vue avec et sans slash final', () => {
  const urls = parityUrls('org')
  assert.ok(urls.includes('/radio/'))
  assert.ok(urls.includes('/radio'))
  assert.ok(urls.includes('/es/eventos'))
})

test('une URL inexistante, robots, sitemap, clé IndexNow, cartes de liens', () => {
  const urls = parityUrls('ch')
  assert.ok(urls.some((u) => u.startsWith('/parite-404-')))
  for (const u of ['/robots.txt', '/sitemap.xml', '/lien.html', '/lien-fr.html', '/71f5b2da313e0e3a62ea331d17612a02.txt', '/og-image-ch.jpg', '/og-image.jpg', '/play/echecs/']) {
    assert.ok(urls.includes(u), u)
  }
})

test('chaque source de redirection de la vitrine est sondée', () => {
  const urls = parityUrls('ch')
  const ch = fb.hosting.find((h) => h.site === 'armenie-info')
  for (const r of ch.redirects) {
    // RE2 de Firebase : (?P<nom>…) s’écrit (?<nom>…) en JS.
    const re = new RegExp(r.regex.replace(/\(\?P</g, "(?<"))
    assert.ok(urls.some((u) => re.test(u)), r.regex)
  }
})

const res = (status, headers = {}) => ({ status, headers })

test('Location différent à code égal = écart', () => {
  const d = compareResponses(res(301, { location: '/de/veranstaltungen/' }), res(301, { location: '/de/:rest' }))
  assert.equal(d.length, 1)
  assert.match(d[0], /location/)
})

test('code différent = écart', () => {
  assert.equal(compareResponses(res(404), res(200)).length, 1)
})

test('en-tête de firebase.json absent ou différent = écart', () => {
  const a = res(200, { 'content-security-policy': "default-src 'self'", 'x-frame-options': 'DENY' })
  assert.equal(compareResponses(a, res(200, { 'content-security-policy': "default-src 'self'" })).length, 1)
  assert.equal(compareResponses(a, res(200, { ...a.headers, 'x-frame-options': 'SAMEORIGIN' })).length, 1)
})

test('en-têtes propres au serveur ou au cache ignorés', () => {
  const a = res(200, { date: 'x', etag: '"a"', age: '3', server: 'Google Frontend', 'alt-svc': 'h3', 'x-cache': 'HIT', 'x-served-by': 'a', 'x-cache-hits': '1', 'x-timer': 't', vary: 'x-fh-requested-host' })
  assert.deepEqual(compareResponses(a, res(200, { server: 'Caddy' })), [])
})
