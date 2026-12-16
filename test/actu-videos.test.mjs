// Garde : le manifeste des vidéos d'actualité (src/data/actu-videos.json). Une entrée par vidéo publiée sur R2 ;
// purge à 7 jours (manifeste ET R2), 48 h sur le site, langue de la page seulement. Logique pure, aucun réseau.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { videoKey, addVideos, purgeVideos, recentVideos, removeVideo } from '../scripts/lib/actu-videos.mjs'

const NOW = '2026-12-02T12:00:00.000Z'
const ago = h => new Date(Date.parse(NOW) - h * 3600e3).toISOString()
const entry = (key, lang, hours, extra = {}) => ({
  id: videoKey('2026-12-02', key, lang),
  lang,
  date: ago(hours),
  rubrique: 'armenie',
  title: `Titre ${key}`,
  duration: 50,
  src: `https://pub-x.r2.dev/actu/2026-12-02/${key}-${lang}.mp4`,
  poster: `https://pub-x.r2.dev/actu/2026-12-02/${key}-${lang}.jpg`,
  sources: [{ source: 'armenpress', url: 'https://armenpress.am/x' }],
  ...extra,
})

test('videoKey : date/clé-langue', () => {
  assert.equal(videoKey('2026-12-02', 'baisse-du-taux', 'fr'), '2026-12-02/baisse-du-taux-fr')
})

test('le manifeste commité est lisible et vide au départ', () => {
  const m = JSON.parse(readFileSync(new URL('../src/data/actu-videos.json', import.meta.url), 'utf8'))
  assert.ok(Array.isArray(m.videos))
})

test('addVideos : même id remplacé, jamais doublé ; plus récente en tête', () => {
  let m = addVideos({ videos: [] }, [entry('a', 'fr', 5)])
  m = addVideos(m, [entry('a', 'fr', 1, { title: 'nouveau' }), entry('b', 'fr', 3)])
  assert.deepEqual(m.videos.map(v => [v.id, v.title]), [['2026-12-02/a-fr', 'nouveau'], ['2026-12-02/b-fr', 'Titre b']])
})

test('purgeVideos : au-delà de 7 jours, retirées et rendues', () => {
  const vieux = entry('vieux', 'fr', 8 * 24)
  const r = purgeVideos({ videos: [vieux, entry('recent', 'fr', 6 * 24)] }, NOW)
  assert.deepEqual(r.removed.map(v => v.id), [vieux.id])
  assert.deepEqual(r.manifest.videos.map(v => v.id), ['2026-12-02/recent-fr'])
})

test('recentVideos : langue, 48 h, entrées saines seulement, plus récente en tête', () => {
  const m = {
    videos: [
      entry('vieille', 'fr', 49),
      entry('b', 'fr', 10),
      entry('ru', 'ru', 1),
      entry('a', 'fr', 2),
      entry('sans-src', 'fr', 1, { src: undefined }),
      entry('http', 'fr', 1, { src: 'http://pub-x.r2.dev/a.mp4' }),
      entry('sans-titre', 'fr', 1, { title: '' }),
    ],
  }
  assert.deepEqual(recentVideos(m, 'fr', NOW).map(v => v.id), ['2026-12-02/a-fr', '2026-12-02/b-fr'])
})

test('recentVideos : manifeste vide ou mal formé → []', () => {
  for (const m of [{}, { videos: null }, null, undefined, { videos: [null, 3] }]) assert.deepEqual(recentVideos(m, 'fr', NOW), [])
})

test('removeVideo : id connu retiré, id inconnu sans effet', () => {
  const m = { videos: [entry('a', 'fr', 1), entry('b', 'fr', 2)] }
  const r = removeVideo(m, '2026-12-02/a-fr')
  assert.equal(r.removed.id, '2026-12-02/a-fr')
  assert.deepEqual(r.manifest.videos.map(v => v.id), ['2026-12-02/b-fr'])
  const z = removeVideo(m, 'inconnu')
  assert.equal(z.removed, null)
  assert.deepEqual(z.manifest.videos, m.videos)
})

// Plan 3, tâche 3 : le module virtuel ne livre au bundle que les langues de la vitrine, filtrées à 48 h.
test('actuVideosModule : langues de la vitrine seulement, 48 h, vide si rien', async () => {
  const { actuVideosModule } = await import('../scripts/lib/actu-videos.mjs')
  const m = { videos: [entry('a', 'fr', 1), entry('b', 'ru', 1), entry('c', 'fr', 50)] }
  assert.deepEqual(actuVideosModule(m, ['fr', 'de', 'it'], NOW), { fr: [m.videos[0]] })
  assert.deepEqual(actuVideosModule({ videos: [] }, ['fr', 'de', 'it'], NOW), {})
})

test('vite.config.js : virtual:actu-videos déclaré et branché, âge mesuré sur meta.generatedAt', () => {
  const vite = readFileSync(new URL('../vite.config.js', import.meta.url), 'utf8')
  assert.match(vite, /virtual:actu-videos/)
  assert.match(vite, /plugins: \[[^\]]*actuVideos\(\)/)
  assert.match(vite, /actuVideosModule\(.*generatedAt\)/)
})

// Plan 3, tâche 3 (suite) : l'hôte R2 est dans media-src des DEUX blocs headers (sinon la prod bloque les MP4, la
// prévisualisation non) ; actu-publish refuse une autre adresse.
test('CSP : ACTU_VIDEO_HOST dans les deux media-src de firebase.json', async () => {
  const { ACTU_VIDEO_HOST } = await import('../scripts/lib/actu-videos.mjs')
  assert.match(ACTU_VIDEO_HOST, /^https:\/\/pub-[0-9a-f]{32}\.r2\.dev$/)
  // la CSP du site (règle « ** ») de chaque vitrine ; celle des pages Musique en dérive (test/musique.test.mjs)
  const fb = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'))
  const csps = fb.hosting.map((h) => h.headers.find((x) => x.source === '**').headers.find((k) => k.key === 'Content-Security-Policy').value)
  const media = csps.map((c) => c.match(/media-src ([^;]*)/)[1].split(' '))
  assert.equal(media.length, 2)
  for (const m of media) assert.ok(m.includes(ACTU_VIDEO_HOST))
})
