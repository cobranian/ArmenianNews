// Invariant gardé : le robot pousse HEAD sur une branche `robot-data/…` et ne
// rend la main qu'une fois son commit ANCÊTRE de <remote>/main (le registre
// social doit être sur main avant l'envoi) ; une branche disparue sans que le
// commit soit sur main est un refus ; sans promoteur, on sort en `timeout` ;
// deux robots qui poussent ensemble arrivent tous deux sur main.
// Dépôts git temporaires, un dépôt nu en guise de remote, aucun réseau.
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { robotPush, branchName, timeoutFromEnv } from '../scripts/robot-push.mjs'
import { promote } from '../scripts/robot-promote.mjs'

const racines = []

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function configurer(cwd) {
  git(cwd, ['config', 'user.name', 'Test'])
  git(cwd, ['config', 'user.email', 'test@example.invalid'])
  git(cwd, ['config', 'core.autocrlf', 'false'])
}

function ecrire(cwd, chemin, contenu) {
  const p = join(cwd, chemin)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, contenu)
}

function monter() {
  const dir = mkdtempSync(join(tmpdir(), 'robot-push-'))
  racines.push(dir)
  const remote = join(dir, 'remote.git')
  git(dir, ['init', '--bare', '-b', 'main', remote])
  const robot = join(dir, 'robot')
  git(dir, ['clone', '-c', 'core.autocrlf=false', remote, robot])
  configurer(robot)
  git(robot, ['checkout', '-B', 'main'])
  ecrire(robot, 'scripts/x.mjs', 'export const x = 1\n')
  ecrire(robot, 'src/data/a.json', '{"a":1}\n')
  git(robot, ['add', '-A'])
  git(robot, ['commit', '-m', 'init'])
  git(robot, ['push', 'origin', 'main'])
  const promoteur = join(dir, 'promoteur')
  git(dir, ['clone', '-c', 'core.autocrlf=false', remote, promoteur])
  configurer(promoteur)
  const robot2 = join(dir, 'robot2')
  git(dir, ['clone', '-c', 'core.autocrlf=false', remote, robot2])
  configurer(robot2)
  return { dir, remote, robot, robot2, promoteur }
}

function commiter(cwd, chemin, contenu) {
  ecrire(cwd, chemin, contenu)
  git(cwd, ['add', '-A'])
  git(cwd, ['commit', '-m', `données ${chemin}`])
}

// Promoteur simulé : un passage de promote() à la fois, puis une pause.
// Jamais deux passages ensemble (l'un réinitialiserait le dépôt de l'autre),
// et une erreur fait ÉCHOUER le test au lieu d'être avalée : `npm test` passe
// avant le scrape dans hourly.yml, un test instable gèlerait le robot.
function demarrerPromoteur(cwd, ms = 40) {
  let actif = true
  let erreur = null
  const boucle = (async () => {
    while (actif) {
      try {
        await promote({ cwd })
      } catch (e) {
        erreur = e
        return
      }
      await new Promise((r) => setTimeout(r, ms))
    }
  })()
  return async () => {
    actif = false
    await boucle
    if (erreur) throw erreur
  }
}

after(() => {
  for (const d of racines) rmSync(d, { recursive: true, force: true })
})

test('promoted quand la promotion fusionne', async () => {
  const ctx = monter()
  commiter(ctx.robot, 'src/data/b.json', '{"b":1}\n')
  const arret = demarrerPromoteur(ctx.promoteur)
  try {
    const r = await robotPush({ cwd: ctx.robot, branch: 'robot-data/t1', timeoutMs: 10000, pollMs: 50 })
    assert.equal(r, 'promoted')
  } finally {
    await arret()
  }
  git(ctx.promoteur, ['fetch', 'origin'])
  assert.equal(git(ctx.promoteur, ['show', 'origin/main:src/data/b.json']), '{"b":1}')
})

test('refused quand la branche disparaît sans que le commit soit sur main', async () => {
  const ctx = monter()
  commiter(ctx.robot, 'scripts/x.mjs', 'export const x = 2\n')
  const arret = demarrerPromoteur(ctx.promoteur)
  try {
    const r = await robotPush({ cwd: ctx.robot, branch: 'robot-data/t2', timeoutMs: 10000, pollMs: 50 })
    assert.equal(r, 'refused')
  } finally {
    await arret()
  }
})

test('timeout sans promoteur', async () => {
  const ctx = monter()
  commiter(ctx.robot, 'src/data/c.json', '{"c":1}\n')
  const r = await robotPush({ cwd: ctx.robot, branch: 'robot-data/t3', timeoutMs: 300, pollMs: 50 })
  assert.equal(r, 'timeout')
})

test('deux branches poussées ensemble arrivent toutes deux sur main', async () => {
  const ctx = monter()
  commiter(ctx.robot, 'src/data/d1.json', '{"d":1}\n')
  commiter(ctx.robot2, 'src/data/d2.json', '{"d":2}\n')
  const arret = demarrerPromoteur(ctx.promoteur)
  try {
    const [a, b] = await Promise.all([
      robotPush({ cwd: ctx.robot, branch: 'robot-data/t4a', timeoutMs: 15000, pollMs: 50 }),
      robotPush({ cwd: ctx.robot2, branch: 'robot-data/t4b', timeoutMs: 15000, pollMs: 50 }),
    ])
    assert.equal(a, 'promoted')
    assert.equal(b, 'promoted')
  } finally {
    await arret()
  }
  git(ctx.promoteur, ['fetch', 'origin'])
  assert.equal(git(ctx.promoteur, ['show', 'origin/main:src/data/d1.json']), '{"d":1}')
  assert.equal(git(ctx.promoteur, ['show', 'origin/main:src/data/d2.json']), '{"d":2}')
})

test('branchName : préfixe robot-data/, run, tentative et job', () => {
  const n = branchName({ GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '2', GITHUB_JOB: 'snapshot' })
  assert.match(n, /^robot-data\/123-2-snapshot-\d+$/)
})

test('branchName hors Actions : valeurs `local`, nom valide', () => {
  const n = branchName({})
  assert.match(n, /^robot-data\/local-local-local-\d+$/)
  git(process.cwd(), ['check-ref-format', `refs/heads/${n}`])
})

test('la promotion est lancée juste après le push, la branche déjà sur le remote', async () => {
  const ctx = monter()
  commiter(ctx.robot, 'src/data/e.json', '{"e":1}\n')
  const vus = []
  const arret = demarrerPromoteur(ctx.promoteur)
  try {
    const r = await robotPush({
      cwd: ctx.robot,
      branch: 'robot-data/t5',
      timeoutMs: 10000,
      pollMs: 50,
      dispatch: () => vus.push(git(ctx.robot, ['ls-remote', '--heads', 'origin', 'refs/heads/robot-data/t5']) !== ''),
    })
    assert.equal(r, 'promoted')
  } finally {
    await arret()
  }
  assert.deepEqual(vus, [true])
})

test('un lancement de promotion en échec n’arrête pas l’attente', async () => {
  const ctx = monter()
  commiter(ctx.robot, 'src/data/f.json', '{"f":1}\n')
  const lignes = []
  const arret = demarrerPromoteur(ctx.promoteur)
  try {
    const r = await robotPush({
      cwd: ctx.robot,
      branch: 'robot-data/t6',
      timeoutMs: 10000,
      pollMs: 50,
      dispatch: () => {
        throw new Error('gh: HTTP 403')
      },
      log: (l) => lignes.push(l),
    })
    assert.equal(r, 'promoted')
  } finally {
    await arret()
  }
  assert.ok(lignes.some((l) => l.startsWith('✗ robot-push: dispatch')), lignes.join('\n'))
})

// Un fetch ou un ls-remote en échec pendant l'attente (réseau, GitHub) est
// retenté au tour suivant : il ne tue pas le job, et ne passe pas pour un refus.
test('remote injoignable pendant l’attente : retenté, puis promoted', async () => {
  const ctx = monter()
  commiter(ctx.robot, 'src/data/g.json', '{"g":1}\n')
  const ailleurs = `${ctx.remote}.ailleurs`
  let arret = async () => {}
  const lignes = []
  try {
    const r = await robotPush({
      cwd: ctx.robot,
      branch: 'robot-data/t7',
      timeoutMs: 10000,
      pollMs: 50,
      dispatch: () => {
        renameSync(ctx.remote, ailleurs)
        setTimeout(() => {
          renameSync(ailleurs, ctx.remote)
          arret = demarrerPromoteur(ctx.promoteur)
        }, 400)
      },
      log: (l) => lignes.push(l),
    })
    assert.equal(r, 'promoted')
  } finally {
    await arret()
  }
  assert.ok(lignes.some((l) => l.startsWith('✗ robot-push: attente')), lignes.join('\n'))
})

test('CLI : une erreur sort en 1 avec « ✗ robot-push: error: »', () => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-push-cli-'))
  racines.push(dir)
  const cli = fileURLToPath(new URL('../scripts/robot-push.mjs', import.meta.url))
  const r = spawnSync(process.execPath, [cli], { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CEILING_DIRECTORIES: dirname(dir) } })
  assert.equal(r.status, 1)
  assert.match(r.stderr, /^✗ robot-push: error: /m)
})

test('ROBOT_PUSH_TIMEOUT_MS : entier strictement positif, sinon ignoré', () => {
  assert.equal(timeoutFromEnv({ ROBOT_PUSH_TIMEOUT_MS: '900000' }), 900000)
  assert.equal(timeoutFromEnv({ ROBOT_PUSH_TIMEOUT_MS: ' 1200 ' }), 1200)
  for (const v of [undefined, '', '0', '-5', '1.5', '1e6', 'abc', '600000ms', '99999999999999999999']) {
    assert.equal(timeoutFromEnv({ ROBOT_PUSH_TIMEOUT_MS: v }), undefined, String(v))
  }
})

test('délai par défaut : 10 minutes', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../scripts/robot-push.mjs', import.meta.url), 'utf8')
  assert.match(src, /timeoutMs = 600000,/)
})
