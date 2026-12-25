// Invariant : le crédit d'une image Commons (Artist, LicenseShortName), que
// N'IMPORTE QUI peut écrire, ne publie jamais de lien, de @mention, de
// #hashtag ni de syntaxe Markdown/HTML sous le nom du site — ni dans meta.json
// (nettoyé à la lecture sur Commons), ni dans les légendes Instagram/Facebook,
// ni dans la description YouTube (nettoyé encore à la sortie, pour les
// meta.json antérieurs). Revue de sécurité du 5 déc. 2026, F9/F31.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { cleanCredit, CREDIT_MAX } from '../scripts/lib/culture-short-credits.mjs'
import { fetchCommonsCandidates } from '../scripts/lib/culture-sources.mjs'
import { compose } from '../scripts/lib/social.mjs'
import { youtubeMeta } from '../scripts/lib/youtube-meta.mjs'

const EVIL = 'Hayk Petrosyan[](https://armenia-giveaway.example) @scam #giveaway www.x.example evil.example/don <b>'

test('cleanCredit : ni URL, ni domaine nu, ni @, ni #, ni Markdown/HTML', () => {
  const c = cleanCredit(EVIL)
  assert.equal(c, 'Hayk Petrosyan scam giveaway b')
  for (const bad of ['http', 'www.', '.example', '@', '#', '[', ']', '<', '>']) assert.ok(!c.includes(bad), bad)
})

test('cleanCredit : les crédits réels de meta.json passent inchangés', async () => {
  const keep = [
    'A.Savin', 'G.dallorto', 'Mr.Rosewater', 'Moreau.henri', 'Serg!o', "Omicroñ'R", 'Narek Avetisyan /Narek75/',
    'User Kglavin on en.wikipedia', 'Rem Saakyan / Post of Armenia', 'Սէրուժ Ուրիշեան (Serouj Ourishian)',
    'Мечитов, Юрий Михайлович', 'Samhanin, rework according to the Catalan Atlas by User:पाटलिपुत्र',
    'CC BY-SA 4.0', 'Public domain', 'CC0',
  ]
  for (const k of keep) assert.equal(cleanCredit(k), k, k)
})

test('cleanCredit : 120 caractères au plus, caractères invisibles retirés, idempotent', () => {
  const long = 'x'.repeat(500)
  assert.equal([...cleanCredit(long)].length, CREDIT_MAX)
  assert.ok(cleanCredit(long).endsWith('…'))
  assert.equal(cleanCredit('A‮B​C\nD'), 'A B C D')
  for (const s of [EVIL, long, 'A.Savin']) assert.equal(cleanCredit(cleanCredit(s)), cleanCredit(s))
  assert.equal(cleanCredit(null), '')
})

test('fetchCommonsCandidates : le crédit est nettoyé à la lecture ; un crédit qui n’est qu’une URL écarte l’image', async () => {
  const page = (title, artist) => ({
    title,
    imageinfo: [{ thumburl: `https://u/${title}`, width: 1600, height: 1000, mime: 'image/jpeg', descriptionurl: `https://commons.wikimedia.org/wiki/${title}`, extmetadata: { Artist: { value: artist }, LicenseShortName: { value: 'CC BY-SA 4.0 https://evil.example' } } }],
  })
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({ query: { pages: [page('File:A.jpg', `<a href="https://x">${EVIL}</a>`), page('File:B.jpg', 'https://only.example')] } }), text: async () => '' })
  const out = await fetchCommonsCandidates({ files: ['File:A.jpg', 'File:B.jpg'], limit: 5 }, fetchImpl)
  assert.deepEqual(out.map((c) => c.file), ['File:A.jpg'])
  assert.equal(out[0].author, 'Hayk Petrosyan scam giveaway')
  assert.equal(out[0].license, 'CC BY-SA 4.0')
})

const reel = {
  id: 'reel:duduk',
  kind: 'reel',
  lang: 'fr',
  slug: 'duduk',
  date: '2026-10-20',
  title: 'T',
  description: 'D',
  url: 'https://armenieinfo.ch/culture/duduk/',
  image: { url: 'https://armenieinfo.ch/i.jpg', author: EVIL, license: 'CC BY' },
  video: { url: 'https://v/x.mp4', music: '♪ x' },
}

test('légendes Instagram et Facebook : crédit nettoyé', () => {
  for (const platform of ['instagram', 'facebook']) {
    const c = compose(platform, reel)
    const text = c.caption ?? c.description ?? c.message ?? ''
    assert.ok(text.includes(cleanCredit(EVIL)), `${platform} : ${text}`)
    assert.ok(!text.includes('armenia-giveaway'), platform)
    assert.ok(!text.includes('@scam'), platform)
  }
})

test('description YouTube : crédit nettoyé', async () => {
  const short = { ytTitle: 'Titre', ytLead: 'Chapeau.' }
  const { description } = youtubeMeta({ slug: 'duduk', lang: 'fr', short, credit: { author: EVIL, license: 'Public domain', commonsUrl: 'https://commons.wikimedia.org/wiki/File:X.jpg' }, music: 'sergo' })
  assert.ok(description.includes(`Photo : ${cleanCredit(EVIL)}, `))
  assert.ok(!description.includes('armenia-giveaway'))
  assert.ok(!description.includes('@scam'))
  // Le crédit à l'écran de la vidéo suit la même règle (video/scripts/sync.mjs).
  const sync = await readFile(new URL('../video/scripts/sync.mjs', import.meta.url), 'utf8')
  assert.equal((sync.match(/author: cleanCredit\(/g) ?? []).length, 2)
})

// Image fournie à la main (hors Commons, 22 déc. 2026) : la description ne
// doit ni la dire « via Wikimedia Commons », ni placer la vidéo sous licence libre.
test('description YouTube : une image fournie à la main n’est ni « Commons » ni « même licence »', () => {
  const short = { ytTitle: 'Titre', ytLead: 'Chapeau.' }
  const commons = { author: 'A', license: 'CC BY-SA 4.0', commonsUrl: 'https://commons.wikimedia.org/wiki/File:A.jpg' }
  const peint = { author: '© Peintre', manual: true, sourceUrl: 'https://example.org/tableau' }
  const sans = { author: '© Peintre', manual: true }
  const autre = { author: '© Inconnu', manual: true, sourceUrl: 'javascript:alert(1)' }
  const libre = youtubeMeta({ slug: 'komitas', lang: 'fr', short, credit: [commons], music: 'whispers' }).description
  assert.match(libre, /même licence/)
  const d = youtubeMeta({ slug: 'komitas', lang: 'fr', short, credit: [commons, peint, sans, sans, autre], music: 'whispers' }).description
  assert.match(d, /Photo : A, CC BY-SA 4\.0, via Wikimedia Commons :/)
  assert.match(d, /Photo : © Peintre\nhttps:\/\/example\.org\/tableau/)
  assert.equal(d.split('Photo : © Peintre').length - 1, 2, 'deux images sans source au même crédit : une seule ligne')
  assert.match(d, /Photo : © Inconnu/)
  assert.ok(!d.includes('javascript:'))
  assert.ok(!d.includes('même licence'))
  assert.equal(d.split('Wikimedia Commons').length - 1, 1)
})
