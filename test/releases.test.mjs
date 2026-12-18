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
import { releaseName, toPrune, deploySite } from '../scripts/lib/releases.mjs'

test('releaseName en UTC, triable', () => {
  assert.equal(releaseName(new Date('2026-12-18T05:04:03Z')), '20261218-050403')
})

test('toPrune garde les 3 plus récentes', () => {
  const all = ['20261201-000000', '20261202-000000', '20261203-000000', '20261204-000000', '20261205-000000']
  assert.deepEqual(toPrune(all, '20261205-000000').sort(), ['20261201-000000', '20261202-000000'])
})

test('toPrune ne touche jamais à current, même ancienne', () => {
  const all = ['20261201-000000', '20261202-000000', '20261203-000000', '20261204-000000', '20261205-000000']
  assert.ok(!toPrune(all, '20261201-000000').includes('20261201-000000'))
})

function fakeRun(fail = null) {
  const calls = []
  const run = (cmd, args) => {
    calls.push([cmd, ...args].join(' '))
    if (fail && cmd === fail) return { code: 23, stdout: '' }
    if (args.includes('list')) return { code: 0, stdout: 'current 20261204-000000\n20261201-000000\n20261202-000000\n20261203-000000\n20261204-000000\n' }
    return { code: 0, stdout: '' }
  }
  return { run, calls }
}

test('rsync en échec : pas d’activation, erreur levée', () => {
  const { run, calls } = fakeRun('rsync')
  assert.throws(() => deploySite({ site: 'ch', run, now: new Date('2026-12-18T05:00:00Z') }), /rsync/)
  assert.ok(!calls.some((c) => c.includes(' activate ')))
})

test('succès : rsync → activate → list → remove des anciennes', () => {
  const { run, calls } = fakeRun()
  deploySite({ site: 'org', run, now: new Date('2026-12-18T05:00:00Z') })
  const i = (s) => calls.findIndex((c) => c.includes(s))
  assert.ok(i('rsync') < i(' activate org 20261218-050000') && i(' activate ') < i(' list org'))
  assert.ok(calls.some((c) => c.includes('rsync') && c.includes('org/releases/20261218-050000/')))
  assert.ok(calls.some((c) => c.includes('--link-dest=/org/current/')))
  // list renvoie 4 versions + la nouvelle n'y est pas (faux) : élagage des plus vieilles seulement
  assert.ok(calls.some((c) => c.endsWith(' remove org 20261201-000000')))
  assert.ok(!calls.some((c) => c.endsWith(' remove org 20261204-000000')))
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
  ]) {
    assert.notEqual(parse(c).status, 0, `accepté à tort : ${c}`)
  }
})

test('porte : mode analyse n’exécute rien', { skip: !hasBash }, () => {
  assert.equal(execFileSync('bash', [gate], { env: { ...process.env, ROBOT_GATE_PARSE: '1', SSH_ORIGINAL_COMMAND: 'list ch' }, encoding: 'utf8' }).trim(), 'list ch')
})
