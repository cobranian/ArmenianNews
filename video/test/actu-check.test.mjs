// Garde : le contrôle d'un MP4 rendu (durée ±2 s, audio présent, volume moyen ≥ −30 dB)
// et les petits lecteurs de sortie ffprobe / volumedetect, sur des échantillons enregistrés.
import test from 'node:test'
import assert from 'node:assert/strict'
import { checkMedia, parseProbe, parseMeanVolume } from '../scripts/actu-check.mjs'

const ok = { duration: 50, hasAudio: true, meanVolumeDb: -20 }
test('checkMedia : cas sain', () => assert.deepEqual(checkMedia(ok, 50), []))
test('checkMedia : tolérance ±2 s incluse', () => {
  assert.deepEqual(checkMedia({ ...ok, duration: 52 }, 50), [])
  assert.deepEqual(checkMedia({ ...ok, duration: 48 }, 50), [])
})
test('checkMedia : muet', () => {
  const p = checkMedia({ ...ok, hasAudio: false, meanVolumeDb: null }, 50)
  assert.equal(p.length, 1); assert.match(p[0], /audio/)
})
test('checkMedia : −40 dB trop bas', () => {
  const p = checkMedia({ ...ok, meanVolumeDb: -40 }, 50)
  assert.equal(p.length, 1); assert.match(p[0], /volume/)
})
test('checkMedia : durée −5 s', () => {
  const p = checkMedia({ ...ok, duration: 45 }, 50)
  assert.equal(p.length, 1); assert.match(p[0], /durée/)
})

const probeOut = JSON.stringify({
  streams: [{ codec_type: 'video', width: 720, height: 1280 }, { codec_type: 'audio', codec_name: 'aac' }],
  format: { duration: '52.133000' },
})
test('parseProbe : durée, audio, taille', () => {
  assert.deepEqual(parseProbe(probeOut), { duration: 52.133, hasAudio: true, width: 720, height: 1280 })
})
test('parseProbe : sans flux audio', () => {
  const o = JSON.stringify({ streams: [{ codec_type: 'video', width: 720, height: 1280 }], format: { duration: '3' } })
  assert.equal(parseProbe(o).hasAudio, false)
})
const vol = `[Parsed_volumedetect_0 @ 000001] n_samples: 4800000\n[Parsed_volumedetect_0 @ 000001] mean_volume: -21.3 dB\n[Parsed_volumedetect_0 @ 000001] max_volume: -3.0 dB\n`
test('parseMeanVolume', () => {
  assert.equal(parseMeanVolume(vol), -21.3)
  assert.equal(parseMeanVolume('rien'), null)
})
