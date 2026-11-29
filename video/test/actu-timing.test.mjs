// Garde : le minutage des mots (alignement caractère par caractère sur Whisper,
// ou par pauses pour l'arménien). Tests purs : ni whisper ni ffmpeg.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { alignChars, alignByPauses, parseSilences } from '../scripts/actu-timing.mjs'

const fx = (n) => new URL(`./fixtures/${n}`, import.meta.url)
const lines = readFileSync(fx('actu-script.fr.txt'), 'utf8').trim().split(/\r?\n/)
const tokens = JSON.parse(readFileSync(fx('actu-whisper.fr.json'), 'utf8'))

test('actu alignChars : Kapan de la scène 1 démarre vers 10,7 s', () => {
  const words = alignChars(lines, tokens)
  const kapan = words.find((w) => w.scene === 1 && w.text.startsWith('Kapan'))
  assert.ok(kapan)
  assert.ok(kapan.startMs >= 10600 && kapan.startMs <= 10800, String(kapan.startMs))
})

test('actu alignChars : croissant, bien formé, scènes = index de ligne', () => {
  const words = alignChars(lines, tokens)
  assert.equal(words.length, lines.join(' ').split(/\s+/).length)
  assert.equal(words.at(-1).scene, lines.length - 1)
  words.forEach((w, i) => {
    assert.ok(w.endMs >= w.startMs)
    if (i) assert.ok(w.startMs >= words[i - 1].startMs)
  })
})

test('actu parseSilences : paires début/fin depuis le stderr de ffmpeg', () => {
  const err = `[silencedetect @ 0x1] silence_start: 0
[silencedetect @ 0x1] silence_end: 0.42 | silence_duration: 0.42
[silencedetect @ 0x1] silence_start: 3.5
[silencedetect @ 0x1] silence_end: 3.9 | silence_duration: 0.4`
  assert.deepEqual(parseSilences(err), [[0, 0.42], [3.5, 3.9]])
  assert.deepEqual(parseSilences(''), [])
})

test('actu alignByPauses : sans aucun silence, mots répartis et croissants', () => {
  const words = alignByPauses(lines, [], 60)
  assert.equal(words.length, lines.join(' ').split(/\s+/).length)
  words.forEach((w, i) => {
    assert.ok(w.endMs >= w.startMs)
    if (i) assert.ok(w.startMs >= words[i - 1].startMs)
  })
  assert.ok(words.at(-1).endMs <= 60000)
  assert.equal(words.at(-1).scene, lines.length - 1)
})

test('actu alignByPauses : une pause longue sépare deux phrases', () => {
  const two = ['Un deux trois. Quatre cinq six.']
  const words = alignByPauses(two, [[2, 3]], 6)
  const quatre = words.find((w) => w.text === 'Quatre')
  assert.ok(quatre.startMs >= 2900 && quatre.startMs <= 3100, String(quatre.startMs))
})
