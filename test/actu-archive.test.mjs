// Garde : les images d'archive (photos et vidéos Commons) qui passent AVANT les dessins Gemini.
// Une archive montre une chose, une personne ou un lieu que les faits de la scène nomment, rien d'autre. Jamais deux fois la même dans une vidéo, jamais ce qu'une carte photo montre déjà.
import test from 'node:test'
import assert from 'node:assert/strict'
import { pickArchive, notAPicture, transcodeUrl } from '../scripts/lib/actu-archive.mjs'

const facts = [
  { id: 'f1', text: 'Le Congrès des députés compte 350 sièges.' },
  { id: 'f2', text: 'Pedro Sánchez reconnaît la défaite du PSOE.' },
  { id: 'f3', text: 'La participation atteint 78 %.' },
]
const ent = (name, o = {}) => ({ name, image: `${name}.jpg`, ...o })

test('pickArchive : l’entité nommée par les faits de la scène passe en tête, la vidéo avant la photo', () => {
  const scenes = [
    { template: 'keyNumber', factIds: ['f1'] },
    { template: 'quote', factIds: ['f2'] },
    { template: 'keyNumber', factIds: ['f3'] },
  ]
  const entities = [ent('Pedro Sánchez'), ent('Congrès des députés', { video: 'Congreso.webm' })]
  const out = pickArchive({ scenes, facts, entities, wants: [true, true, true] })
  assert.deepEqual(out[0], { name: 'Congrès des députés', kind: 'video', file: 'Congreso.webm' })
  assert.deepEqual(out[1], { name: 'Pedro Sánchez', kind: 'image', file: 'Pedro Sánchez.jpg' })
  assert.equal(out[2], null) // plus aucune entité libre : la scène garde un dessin
})

test('pickArchive : scène qui ne veut pas de fond → null ; entité déjà montrée (portrait, photos) exclue', () => {
  const scenes = [{ template: 'map', factIds: ['f1'] }, { template: 'keyNumber', factIds: ['f2'] }]
  const entities = [ent('Pedro Sánchez'), ent('Congrès des députés')]
  const out = pickArchive({ scenes, facts, entities, wants: [false, true], shown: new Set(['Pedro Sánchez']) })
  assert.deepEqual(out, [null, null]) // l'entité de la scène est déjà montrée : pas d'image hors sujet à la place
})

test('pickArchive : une entité sans image ni vidéo est ignorée', () => {
  const out = pickArchive({ scenes: [{ template: 'quote', factIds: ['f2'] }], facts, entities: [{ name: 'Pedro Sánchez' }], wants: [true] })
  assert.deepEqual(out, [null])
})

test('notAPicture : logos, drapeaux, cartes, blasons, sceaux et schémas écartés', () => {
  for (const f of ['PSOE logo.svg', 'Flag of Spain.svg', 'Spain location map.png', 'Coat of arms of Madrid.jpg', 'Seal of the CSTO.png', 'Parliament diagram.svg']) assert.ok(notAPicture(f), f)
  assert.ok(!notAPicture('Congreso de los Diputados (Madrid) 01.jpg'))
})

test('transcodeUrl : la version 480p que Commons calcule pour une vidéo', () => {
  assert.equal(
    transcodeUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/Some_clip.webm', '480p.vp9.webm'),
    'https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ab/Some_clip.webm/Some_clip.webm.480p.vp9.webm',
  )
  assert.equal(transcodeUrl('https://example.org/x.webm', '480p.vp9.webm'), null)
})

test('fetchArchive : photo libre téléchargée ; licence non libre ou vidéo illisible → null', async () => {
  const { fetchArchive } = await import('../scripts/lib/actu-archive.mjs')
  const page = (o) => ({ query: { pages: { 1: { imageinfo: [{ url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/X.webm', thumburl: 't', descriptionurl: 'd', width: 1600, size: 1e6, extmetadata: { Artist: { value: '<a>Al</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } }, ...o }] } } } })
  const f = (o) => async () => ({ ok: true, json: async () => page(o), text: async () => JSON.stringify(page(o)), arrayBuffer: async () => new ArrayBuffer(8) })
  const download = async () => Buffer.from('img')
  const img = await fetchArchive({ kind: 'image', file: 'X.jpg' }, { fetchImpl: f({ mime: 'image/jpeg' }), download })
  assert.equal(img.kind, 'image')
  assert.equal(img.author, 'Al')
  assert.equal(await fetchArchive({ kind: 'image', file: 'X.jpg' }, { fetchImpl: f({ mime: 'image/jpeg', extmetadata: { Artist: { value: 'Al' }, LicenseShortName: { value: 'Fair use' } } }), download }), null)
  const ok = await fetchArchive({ kind: 'video', file: 'X.webm' }, { fetchImpl: f({ mime: 'video/webm' }), toMp4: async () => ({ buffer: Buffer.from('mp4'), durationSec: 12 }) })
  assert.equal(ok.kind, 'video')
  assert.equal(ok.durationSec, 12)
  assert.equal(await fetchArchive({ kind: 'video', file: 'X.webm' }, { fetchImpl: f({ mime: 'video/webm' }), toMp4: async () => null }), null)
})

test('stateMedia : agences d’État écartées, service de presse et photographes gardés', async () => {
  const { stateMedia } = await import('../scripts/lib/actu-archive.mjs')
  for (const a of ['Информационное агентство БелТА', 'BelTA', 'TASS', 'Sputnik', 'Xinhua', 'Anadolu Agency', 'AZERTAC', 'RT']) assert.ok(stateMedia(a), a)
  for (const a of ['Пресс-служба Президента России', 'Aitenir', 'Robert Tassin', 'Artur Trtov']) assert.ok(!stateMedia(a), a)
})
