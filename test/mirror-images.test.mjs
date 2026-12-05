import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isAllowedImageUrl, MIRROR_HOSTS, mirrorImages, mirrorName, pruneMirror } from '../scripts/lib/mirror-images.mjs'

const quiet = { warn() {} }
const encode = async (buf) => Buffer.concat([Buffer.from('webp:'), buf])
const tmp = () => mkdtempSync(join(tmpdir(), 'mirror-'))

test('nom stable, propre a chaque URL', () => {
  assert.equal(mirrorName('https://x/a.png'), mirrorName('https://x/a.png'))
  assert.notEqual(mirrorName('https://x/a.png'), mirrorName('https://x/b.png'))
  assert.match(mirrorName('https://x/a.png'), /^[0-9a-f]{16}\.webp$/)
})

test('recopie, reecrit l URL, ne retelecharge pas un fichier present', async () => {
  const dir = tmp()
  let calls = 0
  const fetchImg = async () => (calls++, Buffer.from('img'))
  const arts = [{ url: 'u1', image: 'https://www.cc/a.png' }, { url: 'u2', image: 'https://www.cc/a.png' }]
  const r = await mirrorImages(arts, { dir, prefix: '/cc/', encode, fetchImg, log: quiet, hosts: ['cc'] })
  assert.equal(calls, 1)
  assert.deepEqual(r, { copied: 1, failed: 0 })
  assert.equal(arts[0].image, `/cc/${mirrorName('https://www.cc/a.png')}`)
  assert.equal(arts[1].image, arts[0].image)
})

// Le defi Cloudflare : l URL distante ne s affiche chez personne, donc null
// (la carte prend son motif), jamais l URL d origine.
test('un echec met image a null, une image deja locale reste', async () => {
  const dir = tmp()
  const fetchImg = async () => { throw new Error('HTTP 403') }
  const arts = [{ image: 'https://www.cc/b.png' }, { image: '/cc/deja.webp' }, { image: null }]
  const r = await mirrorImages(arts, { dir, prefix: '/cc/', encode, fetchImg, log: quiet, hosts: ['cc'] })
  assert.deepEqual(r, { copied: 0, failed: 1 })
  assert.deepEqual(arts.map((a) => a.image), [null, '/cc/deja.webp', null])
})

test('le menage garde les fichiers references, retire les autres', () => {
  const dir = tmp()
  for (const f of ['garde.webp', 'vieux.webp']) writeFileSync(join(dir, f), 'x')
  const n = pruneMirror([{ image: '/cc/garde.webp' }, { image: 'https://ailleurs/z.png' }, {}], { dir, prefix: '/cc/' })
  assert.equal(n, 1)
  assert.deepEqual(readdirSync(dir), ['garde.webp'])
  assert.equal(pruneMirror([], { dir: join(dir, 'absent'), prefix: '/cc/' }), 0)
  assert.ok(existsSync(join(dir, 'garde.webp')))
})

// Revue de sécurité du 5 déc. 2026 (F4) : l'URL d'une vignette vient d'une
// réponse REST tierce. Hors de la liste de SA source, elle n'est jamais
// demandée — ni IP, ni localhost, ni port, ni http.
test('isAllowedImageUrl : la source et son CDN seulement', () => {
  const cc = MIRROR_HOSTS.californiacourier
  for (const u of [
    'https://www.thecaliforniacourier.com/wp-content/uploads/2026/10/a.jpg',
    'https://thecaliforniacourier.com/wp-content/uploads/a.jpg',
    'https://i0.wp.com/www.thecaliforniacourier.com/wp-content/uploads/a.jpg',
  ])
    assert.equal(isAllowedImageUrl(u, cc), true, u)
  for (const u of [
    'http://www.thecaliforniacourier.com/a.jpg',
    'https://www.thecaliforniacourier.com:8443/a.jpg',
    'https://user:pw@www.thecaliforniacourier.com/a.jpg',
    'https://notthecaliforniacourier.com/a.jpg',
    'https://thecaliforniacourier.com.evil.example/a.jpg',
    'https://www.diarioarmenia.org.ar/a.jpg',
    'https://192.168.1.1/a.jpg',
    'https://127.0.0.1/a.jpg',
    'https://0x7f000001/a.jpg',
    'https://2130706433/a.jpg',
    'https://[::1]/a.jpg',
    'https://169.254.169.254/latest/meta-data',
    'https://localhost/a.jpg',
    'pas une url',
  ])
    assert.equal(isAllowedImageUrl(u, cc), false, u)
  assert.equal(isAllowedImageUrl('https://www.diarioarmenia.org.ar/wp-content/uploads/a.jpg', MIRROR_HOSTS.diarioarmenia), true)
})

test('une URL hors liste n est jamais demandee : image a null', async () => {
  const dir = tmp()
  let calls = 0
  const fetchImg = async () => (calls++, Buffer.from('img'))
  const arts = [{ image: 'http://192.168.1.1/cam.jpg' }, { image: 'https://evil.example/a.png' }]
  const r = await mirrorImages(arts, { dir, prefix: '/cc/', encode, fetchImg, log: quiet, hosts: MIRROR_HOSTS.californiacourier })
  assert.equal(calls, 0)
  assert.deepEqual(r, { copied: 0, failed: 2 })
  assert.deepEqual(arts.map((a) => a.image), [null, null])
})

test('sans liste d hotes, mirrorImages refuse de tourner', async () => {
  await assert.rejects(mirrorImages([], { dir: tmp(), prefix: '/cc/', encode, log: quiet }), /hosts requis/)
})

// Le fetch par défaut suit les redirections À LA MAIN : un 302 d'un hôte
// permis vers une adresse interne n'est pas suivi.
test('une redirection vers un hote hors liste n est pas suivie', async () => {
  const real = globalThis.fetch
  const asked = []
  globalThis.fetch = async (url, opts) => {
    asked.push(url)
    assert.equal(opts.redirect, 'manual')
    if (url.includes('thecaliforniacourier.com/moved'))
      return new Response(null, { status: 302, headers: { location: 'http://192.168.1.1/cam.jpg' } })
    if (url.includes('thecaliforniacourier.com/ok'))
      return new Response(null, { status: 301, headers: { location: 'https://www.thecaliforniacourier.com/final.jpg' } })
    return new Response(Buffer.from('img'), { status: 200, headers: { 'content-type': 'image/jpeg' } })
  }
  try {
    const dir = tmp()
    const arts = [
      { image: 'https://www.thecaliforniacourier.com/moved.jpg' },
      { image: 'https://www.thecaliforniacourier.com/ok.jpg' },
    ]
    const r = await mirrorImages(arts, { dir, prefix: '/cc/', encode, log: quiet, hosts: MIRROR_HOSTS.californiacourier })
    assert.deepEqual(r, { copied: 1, failed: 1 })
    assert.equal(arts[0].image, null)
    assert.ok(!asked.some((u) => u.includes('192.168')), 'la cible interne n a jamais ete demandee')
    assert.ok(asked.includes('https://www.thecaliforniacourier.com/final.jpg'), 'un saut permis est suivi')
  } finally {
    globalThis.fetch = real
  }
})
