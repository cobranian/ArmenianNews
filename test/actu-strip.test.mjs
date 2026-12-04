// Garde : le bandeau « L'actualité en vidéo » de l'accueil (plan 3, tâche 5). Juste sous la une (avant la brève
// de/it), dans les sept langues ; un clic ouvre la liste des nouvelles PUIS les vidéos Culture.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
const app = read('src/App.jsx')
const strip = read('src/components/VideoStrip.jsx')

test('actu.videoTitle : déclaré dans les sept blocs STRINGS', () => {
  const i18n = read('src/i18n.jsx')
  assert.equal((i18n.match(/'actu\.videoTitle':/g) ?? []).length, 7)
  assert.match(i18n, /'actu\.videoTitle': "L'actualité en vidéo"/)
})

// Décision de Nareg (3 déc.) : les nouvelles restent SÉPARÉES de la Culture — leur lecteur ne lit que les nouvelles.
test('App : le bandeau d’actualité vient avant la culture en vidéo, et son lecteur ne lit que les nouvelles', () => {
  assert.match(app, /from 'virtual:actu-videos'/)
  const actu = app.indexOf('titleKey="actu.videoTitle"')
  assert.ok(actu > 0 && actu < app.indexOf('<VideoStrip videos={(VIDEOS'), 'bandeau avant la culture en vidéo')
  assert.doesNotMatch(app, /playlist=/)
  assert.doesNotMatch(strip, /playlist/)
})

test('deux bandes, deux id ; la carte d’actualité montre son affiche et sa durée', () => {
  assert.match(app, /id="actu-videos"/)
  assert.match(strip, /id = 'videos'/)
  assert.match(strip, /id=\{id\}/)
  assert.match(strip, /v\.poster/)
  assert.match(strip, /formatDuration/)
})

test('formatDuration : m:ss', async () => {
  const { formatDuration } = await import('../src/videoItem.js')
  assert.equal(formatDuration(50), '0:50')
  assert.equal(formatDuration(65), '1:05')
  assert.equal(formatDuration(undefined), null)
})
