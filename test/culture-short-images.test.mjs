// Les images d'un Short Culture : une par fait. Image 1 = la photo de
// l'article ; les 6 autres viennent des articles Wikipédia du sujet et de sa
// catégorie Commons (et des candidates du brouillon que ces pages montrent),
// jamais de la recherche Commons plein texte, qui ramène des homonymes. Ce
// fichier garde le tri (licence, format, doublons, séries) et l'ordre.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SHORT_EXTRA, wikiImageTitles, fetchPageImageFiles, pickShortImages, isStale, shortImageFile, subjectNames, namesSubject, series,
} from '../scripts/lib/culture-short-images.mjs'

const info = (file, extra = {}) => ({
  file,
  thumbUrl: `https://upload.wikimedia.org/${encodeURIComponent(file)}`,
  width: 1600,
  height: 1200,
  mime: 'image/jpeg',
  author: 'A',
  license: 'CC BY-SA 4.0',
  licenseUrl: null,
  commonsUrl: `https://commons.wikimedia.org/wiki/${file.replace(/ /g, '_')}`,
  ...extra,
})

test('pickShortImages : 6 au plus, sans la photo de l’article', () => {
  const infos = Array.from({ length: 10 }, (_, i) => info(`File:P${i}.jpg`))
  const got = pickShortImages({ articleImage: info('File:P0.jpg'), candidates: [], infos })
  assert.equal(SHORT_EXTRA, 6)
  assert.deepEqual(got.map((c) => c.file), ['File:P1.jpg', 'File:P2.jpg', 'File:P3.jpg', 'File:P4.jpg', 'File:P5.jpg', 'File:P6.jpg'])
})

test('pickShortImages : un fichier référencé deux fois ne sort qu’une fois', () => {
  const got = pickShortImages({ articleImage: null, candidates: [], infos: [info('File:Duduk.jpg'), info('File:Duduk.jpg'), info('File:B.jpg')] })
  assert.deepEqual(got.map((c) => c.file), ['File:Duduk.jpg', 'File:B.jpg'])
})

test('pickShortImages : drapeaux, bandeaux et portraits trop étroits écartés', () => {
  const infos = [
    info('File:Flag of Armenia.png'),
    info('File:Coat of arms of Van.jpg'),
    info('File:Bandeau.jpg', { width: 3000, height: 400 }),
    info('File:Etroit.jpg', { width: 800, height: 1700 }),
    info('File:Garden in Sochi3.jpg', { width: 1280, height: 904 }),
  ]
  const got = pickShortImages({ articleImage: null, candidates: [], infos })
  assert.deepEqual(got.map((c) => c.file), ['File:Garden in Sochi3.jpg'])
})

test('pickShortImages : les candidates d’abord, puis Wikipédia dans l’ordre reçu', () => {
  const infos = [info('File:W1.jpg'), info('File:C2.jpg'), info('File:W2.jpg'), info('File:C1.jpg')]
  const got = pickShortImages({ articleImage: info('File:C0.jpg'), candidates: [info('File:C0.jpg'), info('File:C1.jpg'), info('File:C2.jpg')], infos })
  assert.deepEqual(got.map((c) => c.file), ['File:C1.jpg', 'File:C2.jpg', 'File:W1.jpg', 'File:W2.jpg'])
})

test('wikiImageTitles : pages Wikipédia fr/en/hy/ru de meta.sources seulement', () => {
  const sources = [
    { kind: 'wikipedia', lang: 'fr', title: 'Duduk' },
    { kind: 'wikipedia', lang: 'de', title: 'Duduk' },
    { kind: 'unesco', lang: 'en', title: 'Duduk and its music' },
    { kind: 'wikipedia', lang: 'hy', title: 'Դուդուկ' },
  ]
  assert.deepEqual(wikiImageTitles(sources), [{ lang: 'fr', title: 'Duduk' }, { lang: 'hy', title: 'Դուդուկ' }])
})

test('fetchPageImageFiles : ce que la page MONTRE (media-list), sans icônes ni SVG, préfixe local ramené à File:', async () => {
  const calls = []
  const impl = async (url, init) => {
    calls.push({ url: new URL(url), init })
    return {
      ok: true, status: 200,
      json: async () => ({
        items: [
          { title: 'Fichier:Duduk.jpg', type: 'image', showInGallery: true },
          // Momik (PR #302) : l'icône du bandeau « Portail de la sculpture ».
          { title: 'Fichier:Anderson, James (1813-1877), Antinoo ai Musei vaticani, ca. 1860.png', type: 'image', showInGallery: false },
          { title: 'Fichier:Carte.svg', type: 'image', showInGallery: true },
          { title: 'Fichier:Son.ogg', type: 'audio', showInGallery: true },
          { title: 'Fichier:Anche_double.PNG', type: 'image', showInGallery: true },
        ],
      }),
    }
  }
  assert.deepEqual(await fetchPageImageFiles({ lang: 'fr', title: 'Duduk arménien' }, impl), ['File:Duduk.jpg', 'File:Anche double.PNG'])
  assert.equal(calls[0].url.host, 'fr.wikipedia.org')
  assert.equal(calls[0].url.pathname, '/api/rest_v1/page/media-list/Duduk_arm%C3%A9nien')
  assert.ok(!/Chrome/.test(calls[0].init.headers['User-Agent']))
})

test('subjectNames / namesSubject : titres sans précision, accents et casse ignorés', () => {
  const names = subjectNames([
    { kind: 'wikipedia', lang: 'fr', title: 'Momik (sculpteur)' },
    { kind: 'wikipedia', lang: 'hy', title: 'Մոմիկ' },
    { kind: 'peopleofar', lang: 'en', title: 'Animated Film about Momik' },
  ])
  assert.deepEqual(names, ['momik', 'մոմիկ'])
  assert.equal(namesSubject('File:Cross stone by Momik.jpg', names), true)
  assert.equal(namesSubject('File:Մոմիկի թանգարանը.JPG', names), true)
  assert.equal(namesSubject('File:Sargis Pitsak, self portrait, 1338.jpg', names), false)
})

test('series : les prises a/b/c ou numérotées d’un même sujet ne font qu’une', () => {
  assert.equal(series("File:Noravank Momik's khachkar a.jpg"), series("File:Noravank Momik's khachkar.jpg"))
  assert.equal(series('File:Areni Astvatsatsin church (02).jpg'), series('File:Areni Astvatsatsin church (14).jpg'))
  assert.equal(series('File:Ms6782.1.jpg'), series('File:Ms6782.2.jpg'))
  // Un indice collé au mot, ou une année, n'en est pas un.
  assert.notEqual(series('File:Khachkar.jpg'), series('File:Khachka.jpg'))
  assert.notEqual(series('File:P1.jpg'), series('File:P2.jpg'))
  assert.notEqual(series('File:Khachkar 1306.jpg'), series('File:Khachkar 1308.jpg'))
})

test('pickShortImages : une seule prise par série, et aucune de la série de la photo de l’article', () => {
  const infos = ["File:Khachkar de Momik a.jpg", "File:Khachkar de Momik b.jpg", 'File:Colophon.jpg', 'File:Areni (01).jpg', 'File:Areni (02).jpg'].map((f) => info(f))
  const got = pickShortImages({ articleImage: info('File:Khachkar de Momik.jpg'), candidates: [], infos })
  assert.deepEqual(got.map((c) => c.file), ['File:Colophon.jpg', 'File:Areni (01).jpg'])
})

test('isStale : entrée intacte, fichier changé à la main, espaces ↔ _', () => {
  assert.equal(isStale(info('File:A b.jpg')), false)
  assert.equal(isStale({ ...info('File:A b.jpg'), file: 'File:Autre.jpg' }), true)
  assert.equal(isStale({ file: 'File:Seul.jpg' }), true)
  assert.equal(isStale({ file: 'File:Garden in Sochi3.jpg', commonsUrl: 'https://commons.wikimedia.org/wiki/File:Garden_in_Sochi3.jpg' }), false)
  assert.equal(isStale({ file: 'File:Été.jpg', commonsUrl: 'https://commons.wikimedia.org/wiki/File:%C3%89t%C3%A9.jpg' }), false)
  // Le nom suit la page Commons, jamais la place dans la liste.
  assert.match(shortImageFile(info('File:A.jpg')), /^short-[0-9a-f]{10}\.jpg$/)
  assert.equal(shortImageFile(info('File:A.jpg')), shortImageFile(info('File:A.jpg')))
  assert.notEqual(shortImageFile(info('File:A.jpg')), shortImageFile(info('File:B.jpg')))
})

