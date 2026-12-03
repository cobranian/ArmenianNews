// Garde : un lieu de la fiche devient (qid, coordonnées, libellés des 7 langues) sans jamais
// confondre deux homonymes, et une photo Commons sans auteur propre ou en collage est écartée.
// Aucun réseau : fetchImpl rend des réponses enregistrées.
import test from 'node:test'
import assert from 'node:assert/strict'
import { resolvePlace, photosFor, applyPlaces } from '../scripts/lib/actu-enrich.mjs'

const sleep = async () => {}
const json = (o) => ({ ok: true, json: async () => o })
const claim = (v) => [{ mainsnak: { datavalue: { value: v } } }]
const item = (id) => claim({ id })
const coord = { latitude: 40.1, longitude: 44.4 }
const lab = (o) => Object.fromEntries(Object.entries(o).map(([l, v]) => [l, { language: l, value: v }]))

const ENTITIES = {
  Q138684251: { id: 'Q138684251', labels: lab({ fr: 'Baghramyan', en: 'Baghramyan', hy: 'Բաղրամյան' }), descriptions: lab({ en: 'municipality in Armavir Province' }), claims: { P625: claim(coord), P17: item('Q399'), P131: item('Q2') } },
  Q2669970: { id: 'Q2669970', labels: lab({ fr: 'Baghramyan', en: 'Baghramyan' }), descriptions: lab({ en: 'village in Ararat Province' }), claims: { P625: claim(coord), P17: item('Q399'), P131: item('Q3') } },
  Q1: { id: 'Q1', labels: lab({ fr: 'Kapan', en: 'Kapan', ru: 'Капан' }), descriptions: lab({ en: 'town' }), claims: { P625: claim(coord), P17: item('Q399'), P18: claim('Kapan collage.jpg') } },
  Q9: { id: 'Q9', labels: lab({ fr: 'Parisot' }), descriptions: {}, claims: { P17: item('Q142') } },
  Q50: { id: 'Q50', labels: lab({ fr: 'Sevan', en: 'Sevan' }), descriptions: lab({ en: 'city' }), claims: { P625: claim(coord), P17: item('Q399') } },
  Q51: { id: 'Q51', labels: lab({ fr: 'péninsule de Sevan', en: 'Sevan Peninsula' }), descriptions: {}, claims: { P625: claim(coord), P17: item('Q399') } },
  Q2: { id: 'Q2', labels: lab({ en: 'Armavir Province', fr: 'Armavir' }) },
  Q3: { id: 'Q3', labels: lab({ en: 'Ararat Province', fr: 'Ararat' }) },
}
const SEARCH = { Baghramyan: ['Q2669970', 'Q138684251'], Kapan: ['Q1'], Parisot: ['Q9'], Sevan: ['Q51', 'Q50'] }

function fake(log = []) {
  return async (url) => {
    const u = new URL(String(url))
    log.push(u)
    const p = u.searchParams
    if (p.get('action') === 'wbsearchentities') {
      const ids = p.get('language') === 'fr' ? (SEARCH[p.get('search')] ?? []) : []
      return json({ search: ids.map((id) => ({ id })) })
    }
    if (p.get('action') === 'wbgetentities') {
      const ids = p.get('ids').split('|')
      return json({ entities: Object.fromEntries(ids.map((i) => [i, ENTITIES[i]])) })
    }
    return json({ query: { pages: [] } })
  }
}

test('Baghramyan + province Armavir choisit l’entité d’Armavir parmi deux homonymes', async () => {
  const p = await resolvePlace({ name: 'Baghramyan', province: 'Armavir' }, fake(), { sleep })
  assert.equal(p.qid, 'Q138684251')
  assert.equal(p.lat, 40.1)
  assert.equal(p.lon, 44.4)
})

test('province Ararat choisit l’autre', async () => {
  const p = await resolvePlace({ name: 'Baghramyan', province: 'Ararat' }, fake(), { sleep })
  assert.equal(p.qid, 'Q2669970')
})

test('libellés des 7 langues, repli en puis nom de la fiche', async () => {
  const p = await resolvePlace({ name: 'Kapan' }, fake(), { sleep })
  assert.deepEqual(Object.keys(p.labels).sort(), ['de', 'en', 'es', 'fr', 'hy', 'it', 'ru'])
  assert.equal(p.labels.ru, 'Капан')
  assert.equal(p.labels.de, 'Kapan') // repli sur en
  assert.equal(p.image, 'Kapan collage.jpg')
  const q = await resolvePlace({ name: 'Baghramyan', province: 'Ararat' }, fake(), { sleep })
  assert.equal(q.labels.hy, 'Baghramyan') // ni hy ; repli sur en
})

test('nom introuvable, hors Arménie ou sans coordonnées → null', async () => {
  assert.equal(await resolvePlace({ name: 'Introuvable' }, fake(), { sleep }), null)
  assert.equal(await resolvePlace({ name: 'Parisot' }, fake(), { sleep }), null)
})

test('plusieurs homonymes dont aucun ne porte la province → null', async () => {
  assert.equal(await resolvePlace({ name: 'Baghramyan', province: 'Syunik' }, fake(), { sleep }), null)
})

test('la recherche essaie fr puis en puis hy', async () => {
  const log = []
  await resolvePlace({ name: 'Introuvable' }, fake(log), { sleep })
  const langs = log.filter((u) => u.searchParams.get('action') === 'wbsearchentities').map((u) => u.searchParams.get('language'))
  assert.deepEqual(langs, ['fr', 'en', 'hy'])
})

test('pause entre appels', async () => {
  let n = 0
  await resolvePlace({ name: 'Kapan' }, fake(), { sleep: async () => { n++ } })
  assert.ok(n >= 1)
})

const page = (title, author) => ({
  title,
  imageinfo: [{ thumburl: 'https://x/t.jpg', url: 'https://x/o.jpg', width: 2000, height: 1000, mime: 'image/jpeg', descriptionurl: 'https://commons/' + title, extmetadata: { Artist: { value: author }, LicenseShortName: { value: 'CC BY-SA 4.0' } } }],
})

test('photosFor écarte les collages et « See above »', async () => {
  const places = [
    { name: 'Kapan', image: 'Kapan collage.jpg' },
    { name: 'Gyumri', image: 'Gyumri.jpg' },
    { name: 'Vanadzor', image: 'Vanadzor.jpg' },
    { name: 'Sans image' },
  ]
  const f = async (url) => {
    const t = new URL(String(url)).searchParams.get('titles')
    if (t.includes('collage')) return json({ query: { pages: [page('File:Kapan collage.jpg', 'Bob')] } })
    if (t.includes('Gyumri')) return json({ query: { pages: [page('File:Gyumri.jpg', 'See above')] } })
    return json({ query: { pages: [page('File:Vanadzor.jpg', 'Alice')] } })
  }
  const out = await photosFor(places, f, { sleep })
  assert.equal(out.length, 1)
  assert.equal(out[0].place, 'Vanadzor')
  assert.equal(out[0].author, 'Alice')
  assert.equal(out[0].license, 'CC BY-SA 4.0')
  assert.ok(out[0].commonsUrl)
})

test('photosFor respecte max', async () => {
  const places = ['A', 'B', 'C'].map((n) => ({ name: n, image: n + '.jpg' }))
  const f = async (u) => json({ query: { pages: [page(new URL(String(u)).searchParams.get('titles'), 'Al')] } })
  const out = await photosFor(places, f, { max: 2, sleep })
  assert.equal(out.length, 2)
})

const scene = (template, extra = {}) => ({ template, factIds: ['f1'], ...extra })
const PL = (n) => ({ name: n, qid: 'Q' + n, lat: 1, lon: 2, labels: {} })
const fiche = (scenes) => ({ title: 'T', places: [{ name: 'A' }, { name: 'B' }], scenes })

test('applyPlaces : un lieu introuvable ne fait pas tomber la scène (centre Nairi) ; carte → photos, comparaison sans lieux', () => {
  const f = fiche([
    scene('keyNumber', { value: '1' }),
    scene('map', { places: ['A', 'B'], bubbles: [{ place: 'A', value: '1' }, { place: 'B', value: '2' }] }),
    scene('photos', { places: ['B'] }),
    scene('tally', { values: ['1', '2'] }),
    scene('compare', { values: ['1', '2'], places: ['A', 'B'] }),
    scene('keyNumber', { value: '3' }),
  ])
  const { fiche: out, problems } = applyPlaces(f, [PL('A')])
  assert.deepEqual(out.scenes.map((s) => s.template), ['keyNumber', 'map', 'photos', 'tally', 'compare', 'keyNumber'])
  assert.deepEqual(out.scenes[2].places, [])
  assert.equal(out.scenes[4].places, undefined)
  assert.deepEqual(out.scenes[1].places, ['A'])
  assert.deepEqual(out.scenes[1].bubbles, [{ place: 'A', value: '1' }])
  assert.deepEqual(problems, [])
  assert.equal(f.scenes.length, 6) // entrée intacte
})

test('applyPlaces : tout résolu, aucun problème', () => {
  const f = fiche([scene('keyNumber', { value: '1' }), scene('map', { places: ['A'] }), scene('photos', { places: ['A'] }), scene('tally', { values: ['1', '2'] }), scene('compare', { values: ['1', '2'], places: ['A', 'B'] })])
  const { problems, fiche: out } = applyPlaces(f, [PL('A'), PL('B')])
  assert.deepEqual(problems, [])
  assert.equal(out.scenes.length, 5)
})

test('R7 : deux homonymes exacts sans province → null', async () => {
  assert.equal(await resolvePlace({ name: 'Baghramyan' }, fake(), { sleep }), null)
})

test('R7 : deux homonymes exacts avec province → celui de la province', async () => {
  const p = await resolvePlace({ name: 'Baghramyan', province: 'Armavir' }, fake(), { sleep })
  assert.equal(p.qid, 'Q138684251')
})

test('R7 : un seul libellé exact l’emporte sur les autres résultats (Sevan)', async () => {
  const p = await resolvePlace({ name: 'Sevan' }, fake(), { sleep })
  assert.equal(p.qid, 'Q50')
})

// Finding 7 : un pays n'est pas un lieu photographiable (« Turquie » → une vue d'Istanbul pour Antalya).
test('resolvePlace : un pays (P31 Q6256 ou Q3624078) est marqué isCountry', async () => {
  const ents = {
    Q43: { id: 'Q43', labels: lab({ fr: 'Turquie', en: 'Turkey' }), descriptions: {}, claims: { P625: claim(coord), P17: item('Q43'), P31: item('Q3624078'), P18: claim('Istanbul.jpg') } },
    Q399: { id: 'Q399', labels: lab({ fr: 'Arménie', en: 'Armenia' }), descriptions: {}, claims: { P625: claim(coord), P17: item('Q399'), P31: [...item('Q6256'), ...item('Q3624078')] } },
  }
  const search = { Turquie: ['Q43'], Arménie: ['Q399'] }
  const f = async (url) => {
    const p = new URL(String(url)).searchParams
    if (p.get('action') === 'wbsearchentities') return json({ search: (p.get('language') === 'fr' ? search[p.get('search')] ?? [] : []).map((id) => ({ id })) })
    return json({ entities: Object.fromEntries(p.get('ids').split('|').map((i) => [i, ents[i]])) })
  }
  assert.equal((await resolvePlace({ name: 'Turquie', country: 'Turquie' }, f, { sleep })).isCountry, true)
  assert.equal((await resolvePlace({ name: 'Arménie' }, f, { sleep })).isCountry, true)
  assert.equal((await resolvePlace({ name: 'Kapan' }, fake(), { sleep })).isCountry, undefined)
})

// 30 nov. 2026 : « Téhéran » (country Iran) résolu en Teheran, Illinois — l'épingle tombait sur les États-Unis.
test('resolvePlace : avec un « country », le lieu doit appartenir à ce pays (homonyme étranger écarté)', async () => {
  const ents = {
    Q122560315: { id: 'Q122560315', labels: lab({ fr: 'Teheran', en: 'Teheran' }), descriptions: {}, claims: { P625: claim(coord), P17: item('Q30') } },
    Q3616: { id: 'Q3616', labels: lab({ fr: 'Téhéran', en: 'Tehran' }), descriptions: {}, claims: { P625: claim(coord), P17: item('Q794') } },
    Q30: { id: 'Q30', labels: lab({ fr: 'États-Unis', en: 'United States' }), descriptions: {}, claims: { P298: claim('USA') } },
    Q794: { id: 'Q794', labels: lab({ fr: 'Iran', en: 'Iran' }), descriptions: {}, claims: { P298: claim('IRN') } },
  }
  const search = { Téhéran: ['Q122560315', 'Q3616'], Springfield: ['Q122560315'] }
  const f = async (url) => {
    const p = new URL(String(url)).searchParams
    if (p.get('action') === 'wbsearchentities') return json({ search: (p.get('language') === 'fr' ? search[p.get('search')] ?? [] : []).map((id) => ({ id })) })
    return json({ entities: Object.fromEntries(p.get('ids').split('|').map((i) => [i, ents[i]])) })
  }
  const p = await resolvePlace({ name: 'Téhéran', country: 'Iran' }, f, { sleep })
  assert.equal(p.qid, 'Q3616')
  assert.equal(p.iso3, 'IRN')
  // Aucun candidat dans le pays demandé : pas de lieu plutôt qu'un lieu faux.
  assert.equal(await resolvePlace({ name: 'Springfield', country: 'Iran' }, f, { sleep }), null)
})

test('photosFor saute un pays', async () => {
  const seen = []
  const f = async (u) => { const t = new URL(String(u)).searchParams.get('titles'); seen.push(t); return json({ query: { pages: [page(t, 'Al')] } }) }
  const out = await photosFor([{ name: 'Turquie', image: 'Istanbul.jpg', isCountry: true }, { name: 'Kapan', image: 'Kapan.jpg' }], f, { sleep })
  assert.deepEqual(out.map((p) => p.place), ['Kapan'])
  assert.ok(!seen.some((t) => t.includes('Istanbul')))
})

// Finding 2 : une carte dont un lieu sort de la fenêtre projetée devient une scène photos.
test('mapsInWindow : map hors fenêtre → photos (mêmes lieux, sans bulles), map dans la fenêtre intacte', async () => {
  const { mapsInWindow, inMapWindow, MAP_MARGIN } = await import('../scripts/lib/actu-enrich.mjs')
  const { PROJ } = await import('../video/scripts/actu-map.mjs')
  const yerevan = { name: 'Erevan', lat: 40.18, lon: 44.51 }
  const quito = { name: 'Quito', lat: -0.22, lon: -78.51 }
  const bord = { name: 'Bord', lat: PROJ.lat1 + MAP_MARGIN - 0.01, lon: PROJ.lon0 - MAP_MARGIN + 0.01 }
  assert.ok(inMapWindow(yerevan) && inMapWindow(bord) && !inMapWindow(quito))
  assert.ok(!inMapWindow({ name: 'Loin', lat: PROJ.lat1 + MAP_MARGIN + 0.01, lon: 44.5 }))
  const f = fiche([
    scene('map', { places: ['Erevan', 'Quito'], bubbles: [{ place: 'Erevan', value: '1' }] }),
    scene('map', { factIds: ['f2'], places: ['Erevan', 'Bord'] }),
    scene('keyNumber', { value: '1' }),
  ])
  const out = mapsInWindow(f, [yerevan, quito, bord])
  assert.deepEqual(out.scenes[0], { template: 'photos', factIds: ['f1'], places: ['Erevan', 'Quito'] })
  assert.deepEqual(out.scenes[1], f.scenes[1])
  assert.equal(f.scenes[0].template, 'map') // entrée intacte
})

// « situer » : le pays éclairé sur le planisphère se désigne par son code ISO 3 (P298), jamais deviné.
const isoFetch = (ents, search) => async (url) => {
  const p = new URL(String(url)).searchParams
  if (p.get('action') === 'wbsearchentities') return json({ search: (p.get('language') === 'fr' ? search[p.get('search')] ?? [] : []).map((id) => ({ id })) })
  return json({ entities: Object.fromEntries(p.get('ids').split('|').map((i) => [i, ents[i]])) })
}
const ISO_ENTS = {
  Q2807: { id: 'Q2807', labels: lab({ fr: 'Madrid', en: 'Madrid' }), descriptions: {}, claims: { P625: claim(coord), P17: item('Q29') } },
  Q29: { id: 'Q29', labels: lab({ fr: 'Espagne', en: 'Spain' }), descriptions: {}, claims: { P625: claim(coord), P17: item('Q29'), P31: item('Q6256'), P298: claim('ESP') } },
  Q77: { id: 'Q77', labels: lab({ fr: 'Nullepart', en: 'Nullepart' }), descriptions: {}, claims: { P625: claim(coord), P17: item('Q78') } },
  Q78: { id: 'Q78', labels: lab({ fr: 'Sansiso', en: 'Sansiso' }), descriptions: {}, claims: { P625: claim(coord) } },
}
const ISO_SEARCH = { Madrid: ['Q2807'], Espagne: ['Q29'], Nullepart: ['Q77'] }

test('resolvePlace : iso3 d’une ville = P298 de son pays (P17)', async () => {
  const p = await resolvePlace({ name: 'Madrid', country: 'Espagne' }, isoFetch(ISO_ENTS, ISO_SEARCH), { sleep })
  assert.equal(p.iso3, 'ESP')
})

test('resolvePlace : iso3 d’un pays = sa propre P298', async () => {
  const p = await resolvePlace({ name: 'Espagne', country: 'Espagne' }, isoFetch(ISO_ENTS, ISO_SEARCH), { sleep })
  assert.equal(p.iso3, 'ESP')
})

test('resolvePlace : P298 absente → pas de champ iso3, sans échec', async () => {
  const p = await resolvePlace({ name: 'Nullepart', country: 'Sansiso' }, isoFetch(ISO_ENTS, ISO_SEARCH), { sleep })
  assert.ok(p)
  assert.ok(!('iso3' in p))
})

// placeScenes : la carte d'Arménie ou le planisphère, selon que les lieux tiennent dans la fenêtre.
test('placeScenes : map avec un lieu hors fenêtre → locator (3 lieux au plus, sans bulles)', async () => {
  const { placeScenes } = await import('../scripts/lib/actu-enrich.mjs')
  const places = [{ name: 'Erevan', lat: 40.18, lon: 44.51 }, { name: 'Madrid', lat: 40.4, lon: -3.7 }, { name: 'A', lat: 1, lon: 1 }, { name: 'B', lat: 2, lon: 2 }]
  const f = fiche([scene('map', { places: ['Erevan', 'Madrid', 'A', 'B'], bubbles: [{ place: 'Madrid', value: '1' }] }), scene('keyNumber', { value: '1' })])
  const out = placeScenes(f, places, [0, 0])
  assert.deepEqual(out.scenes[0], { template: 'locator', factIds: ['f1'], places: ['Madrid', 'A', 'B'] })
  assert.equal(f.scenes[0].template, 'map')
})

test('placeScenes : locator dont tous les lieux sont dans la fenêtre → map', async () => {
  const { placeScenes } = await import('../scripts/lib/actu-enrich.mjs')
  const places = [{ name: 'Achtarak', lat: 40.3, lon: 44.35 }]
  const out = placeScenes(fiche([scene('locator', { places: ['Achtarak'] })]), places, [0])
  assert.deepEqual(out.scenes[0], { template: 'map', factIds: ['f1'], places: ['Achtarak'] })
})

test('placeScenes : sans locator, seule la première scène photos sans photo et hors fenêtre en devient un', async () => {
  const { placeScenes } = await import('../scripts/lib/actu-enrich.mjs')
  const places = [{ name: 'Madrid', lat: 40.4, lon: -3.7 }]
  const f = fiche([scene('keyNumber', { value: '1' }), scene('photos', { places: ['Madrid'] }), scene('photos', { places: ['Madrid'] })])
  const out = placeScenes(f, places, [0, 0, 0])
  assert.deepEqual(out.scenes.map((s) => s.template), ['keyNumber', 'locator', 'photos'])
})

test('placeScenes : une scène photos qui a une photo reste inchangée ; un locator existant dispense d’en créer', async () => {
  const { placeScenes } = await import('../scripts/lib/actu-enrich.mjs')
  const places = [{ name: 'Madrid', lat: 40.4, lon: -3.7 }]
  const f = fiche([scene('keyNumber', { value: '1' }), scene('photos', { places: ['Madrid'] })])
  assert.deepEqual(placeScenes(f, places, [0, 1]).scenes[1].template, 'photos')
  const g = fiche([scene('map', { places: ['Madrid'] }), scene('photos', { places: ['Madrid'] })])
  assert.deepEqual(placeScenes(g, places, [0, 0]).scenes.map((s) => s.template), ['locator', 'photos'])
})

test('placeScenes : photos dans la fenêtre (ou lieu inconnu) reste photos', async () => {
  const { placeScenes } = await import('../scripts/lib/actu-enrich.mjs')
  const places = [{ name: 'Achtarak', lat: 40.3, lon: 44.35 }]
  const f = fiche([scene('photos', { places: ['Achtarak'] }), scene('photos', { places: ['Inconnu'] })])
  assert.deepEqual(placeScenes(f, places, [0, 0]).scenes.map((s) => s.template), ['photos', 'photos'])
})

// Le décompte de l'édition = la règle du rendu (Photos.tsx scenePhotos) : src + auteur + licence, 4 au plus.
test('scenePhotoCounts : mêmes photos que le rendu', async () => {
  const { scenePhotoCounts } = await import('../scripts/lib/actu-enrich.mjs')
  const f = {
    photos: [
      { place: 'A', src: 'photos/1.jpg', author: 'Al', license: 'CC' },
      { place: 'B', src: 'photos/2.jpg', author: '  ', license: 'CC' },
      { place: 'C', src: 'photos/3.jpg', author: 'Al', license: '' },
      { place: 'D', author: 'Al', license: 'CC' },
      { place: 'E', src: 'photos/5.jpg', author: 'Al', license: 'CC' },
    ],
    scenes: [{ template: 'photos', places: ['A', 'B', 'C', 'D', 'E'] }, { template: 'keyNumber' }, { template: 'photos', places: ['B'] }, { template: 'locator', places: ['A'] }],
  }
  assert.deepEqual(scenePhotoCounts(f), [2, 0, 0, 0])
  const g = { photos: ['A', 'B', 'C', 'D', 'E'].map((p, i) => ({ place: p, src: `p${i}.jpg`, author: 'x', license: 'y' })), scenes: [{ template: 'photos', places: ['A', 'B', 'C', 'D', 'E'] }] }
  assert.deepEqual(scenePhotoCounts(g), [4])
})

test('resolvePlace : la requête du pays (P17) en échec → lieu gardé, sans iso3', async () => {
  const inner = isoFetch(ISO_ENTS, ISO_SEARCH)
  const f = async (url) => {
    const p = new URL(String(url)).searchParams
    if (p.get('action') === 'wbgetentities' && p.get('ids') === 'Q29') return { ok: false, status: 500, json: async () => ({}) }
    return inner(url)
  }
  const p = await resolvePlace({ name: 'Madrid', country: 'Espagne' }, f, { sleep })
  assert.equal(p.qid, 'Q2807')
  assert.ok(!('iso3' in p))
})

test('placeScenes : photos → locator ne garde que les lieux hors fenêtre', async () => {
  const { placeScenes } = await import('../scripts/lib/actu-enrich.mjs')
  const places = [{ name: 'Erevan', lat: 40.18, lon: 44.51 }, { name: 'Madrid', lat: 40.4, lon: -3.7 }]
  const out = placeScenes(fiche([scene('photos', { places: ['Erevan', 'Madrid'] })]), places, [0])
  assert.deepEqual(out.scenes[0].places, ['Madrid'])
})

// Rangs Wikidata : un P17 `deprecated` est ignoré, un `preferred` passe avant un `normal`.
test('resolvePlace : iso3 ignore les P17 dépréciés et préfère le rang preferred', async () => {
  const rk = (id, rank) => [{ rank, mainsnak: { datavalue: { value: { id } } } }]
  const ents = {
    ...ISO_ENTS,
    Q29: { ...ISO_ENTS.Q29, claims: { ...ISO_ENTS.Q29.claims, P298: [{ rank: 'deprecated', mainsnak: { datavalue: { value: 'XXX' } } }, ...claim('ESP')] } },
    Q31: { id: 'Q31', labels: lab({ fr: 'Belgique', en: 'Belgium' }), descriptions: {}, claims: { P625: claim(coord), P17: item('Q31'), P31: item('Q6256'), P298: claim('BEL') } },
    Q90: { id: 'Q90', labels: lab({ fr: 'Frontville', en: 'Frontville' }), descriptions: {}, claims: { P625: claim(coord), P17: [...rk('Q78', 'deprecated'), ...rk('Q31', 'normal'), ...rk('Q29', 'preferred')] } },
    Q91: { id: 'Q91', labels: lab({ fr: 'Seulville', en: 'Seulville' }), descriptions: {}, claims: { P625: claim(coord), P17: rk('Q29', 'deprecated') } },
  }
  const search = { ...ISO_SEARCH, Frontville: ['Q90'], Seulville: ['Q91'] }
  const a = await resolvePlace({ name: 'Frontville', country: 'Espagne' }, isoFetch(ents, search), { sleep })
  assert.equal(a.iso3, 'ESP')
  const b = await resolvePlace({ name: 'Seulville', country: 'Espagne' }, isoFetch(ents, search), { sleep })
  assert.ok(!('iso3' in b))
  const c = await resolvePlace({ name: 'Espagne', country: 'Espagne' }, isoFetch(ents, search), { sleep })
  assert.equal(c.iso3, 'ESP') // le P298 déprécié XXX est écarté
})

// Chaîne complète : une scène photos sans lieux (places: [] après parseFiche) survit et reçoit un fond.
test('chaîne parseFiche → applyPlaces → scenePhotoCounts → placeScenes → pickBackdrops : photos sans lieux gardée', async () => {
  const { scenePhotoCounts, placeScenes } = await import('../scripts/lib/actu-enrich.mjs')
  const { pickBackdrops } = await import('../scripts/lib/actu-backdrops.mjs')
  const fiche = {
    places: [{ name: 'Achtarak' }],
    photos: [],
    scenes: [
      { template: 'keyNumber', factIds: ['f1'] },
      { template: 'map', factIds: ['f2'], places: ['Achtarak'] },
      { template: 'photos', factIds: ['f3'], places: [] },
      { template: 'tally', factIds: ['f4'] },
      { template: 'quote', factIds: ['f5'] },
    ],
  }
  const places = [{ name: 'Achtarak', lat: 40.3, lon: 44.3, labels: {} }]
  const { fiche: f, problems } = applyPlaces(fiche, places)
  assert.deepEqual(problems, [])
  assert.equal(f.scenes.length, 5)
  const counts = scenePhotoCounts(f)
  const placed = placeScenes(f, places, counts)
  const bank = [{ file: 'actu-backdrops/politique/politique-01-a.jpg', id: 'politique-01', theme: 'politique' }]
  const files = pickBackdrops({ scenes: placed.scenes, photoCounts: counts, choices: { 1: ['politique-01'], 2: ['politique-01'] }, bank })
  assert.equal(placed.scenes[2].template, 'photos')
  assert.ok(files[2], 'la scène photos sans lieux reçoit un fond illustré choisi pour elle')
  assert.equal(files[1], null)
  // et une photos dont tous les lieux sont non résolus reste, sans lieu
  const g = applyPlaces({ ...fiche, scenes: fiche.scenes.map((s, i) => (i === 2 ? { ...s, places: ['Inconnu'] } : s)) }, places)
  assert.equal(g.fiche.scenes.length, 5)
  assert.deepEqual(g.fiche.scenes[2].places, [])
})

// Portraits : une personne = un être humain (P31 Q5) au libellé exact, unique, avec une image (P18).
test('resolvePerson : humain unique au libellé exact → qid + image ; homonymes, non-humain ou sans image → null', async () => {
  const { resolvePerson } = await import('../scripts/lib/actu-enrich.mjs')
  const human = (id, fr, img) => ({ id, labels: lab({ fr, en: fr }), descriptions: {}, claims: { P31: item('Q5'), ...(img ? { P18: claim(img) } : {}) } })
  const ents = {
    Q1: human('Q1', 'Nikol Pachinian', 'Pashinyan 2024.jpg'),
    Q2: { id: 'Q2', labels: lab({ fr: 'Nikol Pachinian' }), descriptions: {}, claims: { P31: item('Q5398426'), P18: claim('Serie.jpg') } }, // une série, pas un humain
    Q3: human('Q3', 'Jean Dupont', 'A.jpg'),
    Q4: human('Q4', 'Jean Dupont', 'B.jpg'),
    Q5: human('Q5', 'Sans Image', null),
    Q6: human('Q6', 'Nikol Pachinian Junior', 'J.jpg'),
  }
  const search = { 'Nikol Pachinian': ['Q2', 'Q6', 'Q1'], 'Jean Dupont': ['Q3', 'Q4'], 'Sans Image': ['Q5'] }
  const f = async (url) => {
    const p = new URL(String(url)).searchParams
    if (p.get('action') === 'wbsearchentities') return json({ search: (p.get('language') === 'fr' ? search[p.get('search')] ?? [] : []).map((id) => ({ id })) })
    return json({ entities: Object.fromEntries(p.get('ids').split('|').map((i) => [i, ents[i]])) })
  }
  const p = await resolvePerson({ name: 'Nikol Pachinian' }, f, { sleep })
  assert.equal(p.qid, 'Q1')
  assert.equal(p.image, 'Pashinyan 2024.jpg')
  assert.equal(await resolvePerson({ name: 'Jean Dupont' }, f, { sleep }), null)
  assert.equal(await resolvePerson({ name: 'Sans Image' }, f, { sleep }), null)
  assert.equal(await resolvePerson({ name: 'Personne' }, f, { sleep }), null)
})

test('scenePhotoCounts : un portrait compte sa photo (1 au plus)', async () => {
  const { scenePhotoCounts } = await import('../scripts/lib/actu-enrich.mjs')
  const f = {
    photos: [{ place: 'Nikol Pachinian', src: 'photos/1.jpg', author: 'Al', license: 'CC BY 4.0' }],
    scenes: [{ template: 'keyNumber' }, { template: 'portrait', person: 'Nikol Pachinian' }, { template: 'portrait', person: 'Inconnu' }],
  }
  assert.deepEqual(scenePhotoCounts(f), [0, 1, 0])
})

// Homonymes : la personnalité de l'actualité l'emporte seulement si elle écrase les autres (pages Wikipédia).
test('resolvePerson : homonymes départagés par une notoriété écrasante, jamais de justesse', async () => {
  const { resolvePerson } = await import('../scripts/lib/actu-enrich.mjs')
  const links = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`w${i}wiki`, { title: 'x' }]))
  const h = (id, n, img = `${id}.jpg`) => ({ id, labels: lab({ fr: 'Pedro Sánchez' }), sitelinks: links(n), claims: { P31: item('Q5'), P18: claim(img) } })
  const run = async (list) => {
    const ents = Object.fromEntries(list.map((e) => [e.id, e]))
    const f = async (url) => {
      const p = new URL(String(url)).searchParams
      if (p.get('action') === 'wbsearchentities') return json({ search: p.get('language') === 'fr' ? list.map((e) => ({ id: e.id })) : [] })
      return json({ entities: Object.fromEntries(p.get('ids').split('|').map((i) => [i, ents[i]])) })
    }
    return resolvePerson({ name: 'Pedro Sánchez' }, f, { sleep })
  }
  assert.equal((await run([h('Q10', 5), h('Q11', 103), h('Q12', 1)])).qid, 'Q11')
  assert.equal(await run([h('Q10', 40), h('Q11', 103)]), null) // pas assez d'écart
  assert.equal(await run([h('Q10', 2), h('Q11', 12)]), null) // trop peu connue pour trancher
})

test('resolvePlaceOrCountry : un pays sans « country » est retrouvé comme pays ; une ville étrangère non', async () => {
  const { resolvePlaceOrCountry } = await import('../scripts/lib/actu-enrich.mjs')
  const ents = {
    Q212: { id: 'Q212', labels: lab({ fr: 'Ukraine', en: 'Ukraine' }), descriptions: {}, claims: { P625: claim(coord), P17: item('Q212'), P31: item('Q6256'), P298: claim('UKR') } },
    Q90: { id: 'Q90', labels: lab({ fr: 'Paris', en: 'Paris' }), descriptions: {}, claims: { P625: claim(coord), P17: item('Q142') } },
    Q142: { id: 'Q142', labels: lab({ fr: 'France', en: 'France' }), descriptions: {}, claims: { P298: claim('FRA') } },
  }
  const f = isoFetch(ents, { Ukraine: ['Q212'], Paris: ['Q90'] })
  const u = await resolvePlaceOrCountry({ name: 'Ukraine' }, f, { sleep })
  assert.equal(u.qid, 'Q212')
  assert.equal(u.iso3, 'UKR')
  assert.equal(await resolvePlaceOrCountry({ name: 'Paris' }, f, { sleep }), null)
})

test('resolveSubject : une chose par son libellé ou son alias, avec image et vidéo ; ni humain ni pays', async () => {
  const { resolveSubject } = await import('../scripts/lib/actu-enrich.mjs')
  const ents = {
    Q1: { id: 'Q1', labels: lab({ fr: 'Organisation du traité de sécurité collective' }), aliases: { fr: [{ language: 'fr', value: 'OTSC' }] }, claims: { P31: item('Q484652'), P18: claim('CSTO summit.jpg'), P10: claim('CSTO.webm') } },
    Q2: { id: 'Q2', labels: lab({ fr: 'Espagne' }), claims: { P31: item('Q6256'), P18: claim('Spain.jpg') } },
    Q3: { id: 'Q3', labels: lab({ fr: 'Jean Monnet' }), claims: { P31: item('Q5'), P18: claim('Monnet.jpg') } },
  }
  const f = isoFetch(ents, { OTSC: ['Q1'], Espagne: ['Q2'], 'Jean Monnet': ['Q3'] })
  assert.deepEqual(await resolveSubject({ name: 'OTSC' }, f, { sleep }), { name: 'OTSC', qid: 'Q1', image: 'CSTO summit.jpg', video: 'CSTO.webm' })
  assert.equal(await resolveSubject({ name: 'Espagne' }, f, { sleep }), null)
  assert.equal(await resolveSubject({ name: 'Jean Monnet' }, f, { sleep }), null)
})

test('applyPlaces : accroche sur un lieu introuvable → la première scène à chiffre ou à carte passe devant', () => {
  const f = fiche([scene('map', { places: ['X'] }), scene('portrait', { person: 'P' }), scene('keyNumber', { value: '3' }), scene('quote'), scene('tally', { values: ['1', '2'] })])
  const { fiche: out } = applyPlaces(f, [PL('A')])
  assert.deepEqual(out.scenes.map((s) => s.template), ['keyNumber', 'photos', 'portrait', 'quote', 'tally'])
})
test('applyPlaces : deux scènes sans lieu ni image au plus, les suivantes tombent', () => {
  const f = fiche([scene('keyNumber', { value: '1' }), scene('map', { places: ['X'] }), scene('photos', { places: ['Y'] }), scene('locator', { places: ['Z'] }), scene('quote'), scene('tally', { values: ['1', '2'] })])
  assert.deepEqual(applyPlaces(f, []).fiche.scenes.map((s) => s.template), ['keyNumber', 'photos', 'photos', 'quote', 'tally'])
})
