// Garde : la musique d'un sujet (« L'actualité en vidéo ») varie, reste dans le ton et sous licence Pixabay.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { MUSIC_BY_THEME, MUSIC_KEYS, pickMusic } from '../scripts/lib/actu-music.mjs'
import { THEMES } from '../scripts/lib/actu-fiche.mjs'

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8')).TRACKS
const TRACKS = { ...json('../video/src/shorts/music.json'), ...json('../video/src/actu/music.json') }

test('chaque thème a au moins 3 pistes connues, sous licence Pixabay, présentes sur disque', () => {
  for (const t of THEMES) {
    assert.ok(MUSIC_BY_THEME[t]?.length >= 3, t)
    for (const k of MUSIC_BY_THEME[t]) {
      assert.ok(MUSIC_KEYS.includes(k), k)
      assert.match(TRACKS[k].license, /Pixabay/)
      assert.ok(existsSync(new URL(`../video/public/${TRACKS[k].file}`, import.meta.url)), TRACKS[k].file)
    }
  }
})
test('un sujet grave n’a ni folk ni oud', () => {
  for (const t of ['securite', 'sante']) for (const k of ['folk', 'medina']) assert.ok(!MUSIC_BY_THEME[t].includes(k))
})
test('trois sujets politiques : trois pistes différentes', () => {
  const taken = []
  for (let i = 0; i < 3; i++) taken.push(pickMusic({ theme: 'politique', tracks: TRACKS, taken }).key)
  assert.equal(new Set(taken).size, 3)
})
test('la moins récemment utilisée d’abord ; une piste non Pixabay est écartée', () => {
  assert.equal(pickMusic({ theme: 'politique', tracks: TRACKS, usage: { atlas: '2026-11-30', whispers: '2026-11-29', echoes: '2026-11-30' } }).key, 'whispers')
  const tracks = { ...TRACKS, atlas: { ...TRACKS.atlas, license: 'CC BY-SA 4.0' } }
  assert.equal(pickMusic({ theme: 'politique', tracks }).key, 'echoes')
})
