// Garde : le contrôle d'un MP4 rendu (durée ±2 s, audio présent, volume moyen ≥ −30 dB)
// et les petits lecteurs de sortie ffprobe / volumedetect, sur des échantillons enregistrés.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkMedia, missingBackdrops, parseProbe, parseMeanVolume } from '../scripts/actu-check.mjs'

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

// Finding 1 : ce qui est sur disque repasse les gardes de contenu avant la voix et le rendu.
test('subjectProblems : dossier sans fiche.json ou sans script → refus lisible', async () => {
  const { mkdtempSync, writeFileSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { subjectProblems } = await import('../scripts/actu-check.mjs')
  const d = mkdtempSync(join(tmpdir(), 'ac-'))
  assert.deepEqual(subjectProblems(d, 'fr'), ['pas de fiche.json'])
  const fiche = JSON.parse((await import('node:fs')).readFileSync(new URL('../../test/fixtures/actu-elections-fiche.json', import.meta.url), 'utf8'))
  writeFileSync(join(d, 'fiche.json'), JSON.stringify(fiche))
  assert.deepEqual(subjectProblems(d, 'fr'), ['pas de script.fr.json'])
  writeFileSync(join(d, 'script.fr.json'), JSON.stringify({ lang: 'fr', scenes: [{ spoken: 'Il y a 233,494 électeurs.', eyebrow: '', title: '', labels: ['x'] }], outro: { spoken: 'Fin.', kicker: '' } }))
  const p = subjectProblems(d, 'fr')
  assert.ok(p.some((x) => /1 scènes pour une fiche à 8/.test(x)), JSON.stringify(p))
  assert.ok(p.some((x) => /ambigu.*233,494/.test(x)), JSON.stringify(p))
})

test('missingBackdrops : liste les fonds absents, ignore les null', () => {
  const pub = mkdtempSync(join(tmpdir(), 'bd-'))
  mkdirSync(join(pub, 'b'))
  writeFileSync(join(pub, 'b', 'ok.jpg'), 'x')
  assert.deepEqual(missingBackdrops({ backdrops: ['b/ok.jpg', null, 'b/manque.jpg'] }, pub), ['b/manque.jpg'])
  assert.deepEqual(missingBackdrops({}, pub), [])
  assert.deepEqual(missingBackdrops({ backdrops: [null, 'b/ok.jpg'] }, pub), [])
})
