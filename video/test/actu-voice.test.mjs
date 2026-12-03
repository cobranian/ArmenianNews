// Garde : la partie pure de la voix d'un sujet (lignes, durée attendue, tolérance ±15 %)
// et voiceFor avec ses E/S injectées — un refus ne laisse aucun fichier.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spokenLines, expectedSeconds, withinRange, roundWords, voiceFor, NEWS_STYLE } from '../scripts/actu-voice.mjs'

const script = { lang: 'fr', scenes: [{ spoken: 'Un deux.' }, { spoken: 'Trois quatre.' }], outro: { spoken: 'Fin.' } }
const mk = () => { const d = mkdtempSync(join(tmpdir(), 'av-')); writeFileSync(join(d, 'script.fr.json'), JSON.stringify(script)); return d }
const lines = spokenLines(script)

test('spokenLines : scènes puis fin', () => assert.deepEqual(lines, ['Un deux.', 'Trois quatre.', 'Fin.']))
test('spokenLines : un spoken vide est refusé', () => assert.throws(() => spokenLines({ scenes: [{ spoken: '' }], outro: { spoken: 'x' } })))
test('expectedSeconds : caractères dits / RATE de la langue, nombres comptés partout', () => {
  assert.equal(expectedSeconds(['a'.repeat(179)], 'fr'), 10)
  assert.ok(expectedSeconds(['1,08%'], 'fr') > 4 * expectedSeconds(['aaaaa'], 'fr')) // un nombre se dit en lettres
  assert.equal(expectedSeconds(['a'.repeat(168)], 'de'), 10)
  assert.ok(expectedSeconds(['359.97'], 'en') > 3 * expectedSeconds(['aaaaaa'], 'en')) // en anglais aussi
})
test('withinRange : ±15 %', () => {
  assert.ok(withinRange(11.5, 10)); assert.ok(withinRange(8.5, 10))
  assert.ok(!withinRange(11.6, 10)); assert.ok(!withinRange(8.4, 10))
})
test('roundWords : entiers', () => assert.deepEqual(roundWords([{ text: 'a', scene: 0, startMs: 1.4, endMs: 2.6 }]), [{ text: 'a', scene: 0, startMs: 1, endMs: 3 }]))

const deps = (seconds, calls = {}) => ({
  synth: async (a) => { calls.synth = a; return { wav: Buffer.from('w'), model: 'm' } },
  ffmpeg: (args) => { const out = args.at(-1); if (out.endsWith('.mp3') || out.endsWith('.wav')) writeFileSync(out, 'x'); return '' },
  transcribeFn: async () => [{ text: 'Un deux. Trois quatre. Fin.', startMs: 0, endMs: 3000 }],
  probe: () => seconds, log: () => {}, gate: () => [],
})

test('voiceFor : durée plausible → mp3 + words arrondis, style TV', async () => {
  const d = mk(), calls = {}
  const r = await voiceFor(d, 'fr', deps(expectedSeconds(lines, 'fr'), calls))
  assert.equal(calls.synth.text, 'Un deux.\nTrois quatre.\nFin.')
  assert.equal(calls.synth.style, NEWS_STYLE)
  assert.ok(existsSync(join(d, 'voice.fr.mp3')))
  const w = JSON.parse(readFileSync(join(d, 'words.fr.json'), 'utf8'))
  assert.ok(w.every((x) => Number.isInteger(x.startMs) && Number.isInteger(x.endMs)))
  assert.equal(w.at(-1).scene, 2)
  assert.equal(r.model, 'm')
})

test('voiceFor : durée hors plage → refus, rien sur disque', async () => {
  const d = mk()
  const msgs = []
  const r = await voiceFor(d, 'fr', { ...deps(expectedSeconds(lines, 'fr') * 2), log: (m) => msgs.push(m) })
  assert.ok(r.refused)
  assert.ok(!existsSync(join(d, 'voice.fr.mp3')) && !existsSync(join(d, 'words.fr.json')))
  assert.match(msgs[0], /^✗ actu-video\/fr : .* — voix [\d.]+ s, attendu ~[\d.]+ s$/)
})

test('voiceFor : un sujet qui ne passe plus les gardes n’est pas dit (aucun appel TTS, rien sur disque)', async () => {
  const d = mk(), calls = {}, msgs = []
  const { gate: _gate, ...real } = deps(expectedSeconds(lines, 'fr'), calls) // garde réelle : pas de fiche.json ici
  const r = await voiceFor(d, 'fr', { ...real, log: (m) => msgs.push(m) })
  assert.ok(r.refused)
  assert.equal(calls.synth, undefined)
  assert.ok(!existsSync(join(d, 'voice.fr.mp3')) && !existsSync(join(d, 'words.fr.json')))
  assert.match(msgs[0], /^✗ actu-video\/fr : av-\S+ — pas de fiche\.json$/)
  const msgs2 = []
  await voiceFor(d, 'fr', { ...real, gate: () => ['scène 1 : nombre ambigu « 233,494 »', 'x'], log: (m) => msgs2.push(m) })
  assert.match(msgs2[0], /— scène 1 : nombre ambigu « 233,494 » ; x$/)
})
