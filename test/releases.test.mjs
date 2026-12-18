// Déploiement vers le VPS (scripts/lib/releases.mjs, infra/vps/robot-gate.sh).
// Ce que ce test garde :
//  - une version incomplète ne devient JAMAIS `current` : si rsync échoue
//    (disque plein, coupure de courant à la maison), l'activation n'est pas
//    appelée et le déploiement échoue franchement ;
//  - l'élagage garde les 3 plus récentes et ne touche jamais à `current` ;
//  - la porte SSH du VPS n'accepte que quatre formes de commande, et refuse
//    tout chemin qui sortirait de /srv/site/<site>/releases/.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { releaseName, toPrune, deploySite, keyDir } from '../scripts/lib/releases.mjs'

test('releaseName en UTC, triable', () => {
  assert.equal(releaseName(new Date('2026-12-18T05:04:03Z')), '20261218-050403')
})

const sealed = (name) => ({ name, sealed: true })
const partial = (name) => ({ name, sealed: false })

test('toPrune garde les 3 versions scellées les plus récentes', () => {
  const all = ['20261201-000000', '20261202-000000', '20261203-000000', '20261204-000000', '20261205-000000'].map(sealed)
  assert.deepEqual(toPrune(all, '20261205-000000').sort(), ['20261201-000000', '20261202-000000'])
})

test('toPrune ne touche jamais à current, même ancienne', () => {
  const all = ['20261201-000000', '20261202-000000', '20261203-000000', '20261204-000000', '20261205-000000'].map(sealed)
  assert.ok(!toPrune(all, '20261201-000000').includes('20261201-000000'))
})

test('toPrune efface les envois inachevés, qui ne comptent pas parmi les 3 gardées', () => {
  const all = [sealed('20261201-000000'), sealed('20261202-000000'), sealed('20261203-000000'), partial('20261204-000000'), partial('20261205-000000')]
  assert.deepEqual(toPrune(all, '20261203-000000').sort(), ['20261204-000000', '20261205-000000'])
})

test('keyDir : la clé va dans RUNNER_TEMP, que le runner vide après chaque job', () => {
  assert.equal(keyDir({ RUNNER_TEMP: '/home/runner/r1/_work/_temp' }), '/home/runner/r1/_work/_temp')
})

const LIST = 'current 20261204-000000\n20261201-000000 sealed\n20261202-000000 sealed\n20261203-000000 sealed\n20261204-000000 sealed\n20261217-230000 partial\n'
function fakeRun(fail = null) {
  const calls = []
  const run = (cmd, args) => {
    calls.push([cmd, ...args].join(' '))
    if (fail && cmd === fail) return { code: 23, stdout: '' }
    if (args.includes('list')) return { code: 0, stdout: LIST }
    return { code: 0, stdout: '' }
  }
  return { run, calls }
}

test('rsync en échec : ni sceau ni activation, erreur levée', () => {
  const { run, calls } = fakeRun('rsync')
  assert.throws(() => deploySite({ site: 'ch', run, now: new Date('2026-12-18T05:00:00Z') }), /rsync/)
  assert.ok(!calls.some((c) => c.includes(' activate ') || c.includes(' seal ')))
})

test('disque plein : les envois inachevés sont effacés AVANT le nouvel envoi', () => {
  const { run, calls } = fakeRun('rsync')
  assert.throws(() => deploySite({ site: 'ch', run, now: new Date('2026-12-18T05:00:00Z') }))
  const rm = calls.findIndex((c) => c.endsWith(' remove ch 20261217-230000'))
  assert.ok(rm >= 0 && rm < calls.findIndex((c) => c.startsWith('rsync')))
})

test('succès : rsync → seal → activate → élagage', () => {
  const { run, calls } = fakeRun()
  deploySite({ site: 'org', run, now: new Date('2026-12-18T05:00:00Z') })
  const i = (s) => calls.findIndex((c) => c.includes(s))
  assert.ok(i('rsync') < i(' seal org 20261218-050000') && i(' seal ') < i(' activate org 20261218-050000'))
  assert.ok(calls.some((c) => c.includes('rsync') && c.includes('org/releases/20261218-050000/')))
  assert.ok(calls.some((c) => c.includes('--link-dest=/org/current/')))
  assert.ok(calls.some((c) => c.endsWith(' remove org 20261201-000000')))
  assert.ok(!calls.some((c) => c.endsWith(' remove org 20261204-000000')))
})

test('rsync compare le contenu (--checksum) : chaque build réécrit les dates, sans quoi rien ne serait partagé', () => {
  const { run, calls } = fakeRun()
  deploySite({ site: 'ch', run })
  assert.ok(calls.some((c) => c.startsWith('rsync') && c.includes(' --checksum ')))
})

// La porte SSH, exécutée sous bash en mode analyse seule.
const gate = fileURLToPath(new URL('../infra/vps/robot-gate.sh', import.meta.url))
const hasBash = spawnSync('bash', ['-c', 'true']).status === 0
const parse = (command) => spawnSync('bash', [gate], { env: { ...process.env, ROBOT_GATE_PARSE: '1', SSH_ORIGINAL_COMMAND: command }, encoding: 'utf8' })

test('porte : formes acceptées', { skip: !hasBash }, () => {
  for (const [c, out] of [
    ['activate ch 20261218-120000', 'activate ch 20261218-120000'],
    ['remove org 20261201-000000', 'remove org 20261201-000000'],
    ['list ch', 'list ch'],
    ['seal org 20261218-120000', 'seal org 20261218-120000'],
    ['rsync --server -logDtpre.iLsfxCIvu --delete --link-dest=/ch/current/ . ch/releases/20261218-120000/', 'rsync ch 20261218-120000'],
  ]) {
    const r = parse(c)
    assert.equal(r.status, 0, c + ' ' + r.stderr)
    assert.equal(r.stdout.trim(), out)
  }
})

test('porte : tout le reste est refusé', { skip: !hasBash }, () => {
  for (const c of [
    'activate ch ../x', 'activate xx 20261218-120000', 'rm -rf /', 'activate ch 20261218-120000; ls',
    'activate ch 20261218-120000 extra', '', 'list', 'remove ch current',
    'rsync --server . ch/releases/../../etc/', 'rsync --server . org/current/', 'rsync --server --link-dest=/org/current/ . ch/releases/20261218-120000/', 'rsync --server --link-dest=../../current/ . ch/releases/20261218-120000/', 'rsync --server --remove-source-files . ch/releases/20261218-120000/', 'rsync --sender . ch/releases/20261218-120000/',
    'rsync --server -e.LsfxC . ch/releases/20261218-120000/ ; id',
    'list ch\nactivate ch 20261218-120000', 'rsync --server . ch/releases/20261218-120000/\r',
  ]) {
    assert.notEqual(parse(c).status, 0, `accepté à tort : ${c}`)
  }
})

test('porte : mode analyse n’exécute rien', { skip: !hasBash }, () => {
  assert.equal(execFileSync('bash', [gate], { env: { ...process.env, ROBOT_GATE_PARSE: '1', SSH_ORIGINAL_COMMAND: 'list ch' }, encoding: 'utf8' }).trim(), 'list ch')
})

// rsync n'écrit que dans une version NEUVE : sinon la clé du robot pourrait
// réécrire une version scellée, ou celle en ligne, sans passer par activate.
test('porte : rsync refusé vers une version qui existe déjà', { skip: !hasBash }, () => {
  const base = mkdtempSync(join(tmpdir(), 'gate-'))
  mkdirSync(join(base, 'ch', 'releases', '20261218-120000'), { recursive: true })
  const run = (rel) => spawnSync('bash', [gate], { env: { ...process.env, ROBOT_GATE_PARSE: '1', ROBOT_GATE_BASE: base.replace(/\\/g, '/'), SSH_CONNECTION: '', SSH_ORIGINAL_COMMAND: `rsync --server -logDtpre.iLsfxCIvu --delete . ch/releases/${rel}/` }, encoding: 'utf8' })
  assert.notEqual(run('20261218-120000').status, 0)
  assert.equal(run('20261218-130000').status, 0)
  rmSync(base, { recursive: true, force: true })
})

