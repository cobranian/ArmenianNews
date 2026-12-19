// Invariant gardé : le robot pousse HEAD sur une branche `robot-data/…` et ne
// rend la main qu'une fois son commit ANCÊTRE de <remote>/main (le registre
// social doit être sur main avant l'envoi) ; une branche disparue sans que le
// commit soit sur main est un refus ; sans promoteur, on sort en `timeout` ;
// deux robots qui poussent ensemble arrivent tous deux sur main ; sur timeout,
// le robot supprime sa branche, qui ne peut plus atterrir sur main après lui ;
// la CLI rend 0 / 2 / 3 / 1 (promoted / refused / timeout / erreur), et
// --sans-attendre puis --attendre découpent les deux moitiés.
// Dépôts git temporaires, un dépôt nu en guise de remote, aucun réseau.
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { robotPush, branchName, timeoutFromEnv, attendre, analyserArgs } from '../scripts/robot-push.mjs'
import { promote } from '../scripts/robot-promote.mjs'

const racines = []
// Délai des attentes qui doivent aboutir : généreux pour un runner lent, sans
// coût en local (l'attente rend la main dès que le commit est sur main).
const LONG = 120000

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
    const r = await robotPush({ cwd: ctx.robot, branch: 'robot-data/t1', timeoutMs: LONG, pollMs: 50 })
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
    const r = await robotPush({ cwd: ctx.robot, branch: 'robot-data/t2', timeoutMs: LONG, pollMs: 50 })
    assert.equal(r, 'refused')
  } finally {
    await arret()
  }
})

test('timeout sans promoteur', async () => {
  const ctx = monter()
  commiter(ctx.robot, 'src/data/c.json', '{"c":1}\n')
  const r = await robotPush({ cwd: ctx.robot, branch: 'robot-data/t3', timeoutMs: 300, pollMs: 50, graceMs: 50, log: () => {} })
  assert.equal(r, 'timeout')
})

test('deux branches poussées ensemble arrivent toutes deux sur main', async () => {
  const ctx = monter()
  commiter(ctx.robot, 'src/data/d1.json', '{"d":1}\n')
  commiter(ctx.robot2, 'src/data/d2.json', '{"d":2}\n')
  const arret = demarrerPromoteur(ctx.promoteur)
  try {
    const [a, b] = await Promise.all([
      robotPush({ cwd: ctx.robot, branch: 'robot-data/t4a', timeoutMs: LONG, pollMs: 50 }),
      robotPush({ cwd: ctx.robot2, branch: 'robot-data/t4b', timeoutMs: LONG, pollMs: 50 }),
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
      timeoutMs: LONG,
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
      timeoutMs: LONG,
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
      timeoutMs: LONG,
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

// --- Abandon sur timeout (une branche fusionnée après l'abandon du job ferait
// entrer dans main un registre qui marque comme envoyé ce qui n'est pas parti).

test('timeout : le robot supprime sa branche, un passage ultérieur ne la fusionne pas', async () => {
  const ctx = monter()
  commiter(ctx.robot, 'src/data/h.json', '{"h":1}\n')
  const lignes = []
  const r = await robotPush({ cwd: ctx.robot, branch: 'robot-data/t8', timeoutMs: 300, pollMs: 50, graceMs: 50, log: (l) => lignes.push(l) })
  assert.equal(r, 'timeout')
  assert.equal(git(ctx.robot, ['ls-remote', '--heads', 'origin', 'refs/heads/robot-data/t8']), '', lignes.join('\n'))
  const avant = git(ctx.dir, ['--git-dir', ctx.remote, 'rev-parse', 'main'])
  assert.deepEqual(await promote({ cwd: ctx.promoteur }), [])
  assert.equal(git(ctx.dir, ['--git-dir', ctx.remote, 'rev-parse', 'main']), avant)
})

test('timeout, mais le commit atterrit pendant le délai de grâce : promoted', async () => {
  const ctx = monter()
  commiter(ctx.robot, 'src/data/i.json', '{"i":1}\n')
  const sha = git(ctx.robot, ['rev-parse', 'HEAD'])
  const r = await robotPush({
    cwd: ctx.robot,
    branch: 'robot-data/t9',
    timeoutMs: 300,
    pollMs: 50,
    graceMs: 4000,
    log: () => {},
    // Un promoteur « en vol » : main reçoit le commit après la fin de l'attente.
    dispatch: () => {
      setTimeout(() => git(ctx.robot, ['push', ctx.remote, `${sha}:refs/heads/main`]), 700)
    },
  })
  assert.equal(r, 'promoted')
})

test('timeout : une branche qui a bougé n’est pas supprimée (bail sur le sha)', async () => {
  const ctx = monter()
  commiter(ctx.robot, 'src/data/j.json', '{"j":1}\n')
  const sha = git(ctx.robot, ['rev-parse', 'HEAD'])
  commiter(ctx.robot2, 'src/data/k.json', '{"k":1}\n')
  git(ctx.robot, ['push', 'origin', `${sha}:refs/heads/robot-data/t10`])
  git(ctx.robot2, ['push', '-f', 'origin', 'HEAD:refs/heads/robot-data/t10'])
  const autre = git(ctx.robot2, ['rev-parse', 'HEAD'])
  const lignes = []
  const r = await attendre({ cwd: ctx.robot, branch: 'robot-data/t10', sha, timeoutMs: 200, pollMs: 50, graceMs: 50, log: (l) => lignes.push(l) })
  assert.equal(r, 'timeout')
  assert.ok(git(ctx.robot, ['ls-remote', '--heads', 'origin', 'refs/heads/robot-data/t10']).startsWith(autre))
  assert.ok(lignes.some((l) => l.includes('déplacée')), lignes.join('\n'))
})

// --- CLI : codes de sortie et modes --sans-attendre / --attendre.

const CLI = fileURLToPath(new URL('../scripts/robot-push.mjs', import.meta.url))

// Un PATH où `gh` ne peut être QUE le faux : la CLI lance la promotion par
// `gh workflow run`, qui ne doit jamais atteindre le vrai GitHub.
function pathSansGh(dir) {
  const faux = join(dir, 'faux-bin')
  mkdirSync(faux, { recursive: true })
  const appels = join(dir, 'gh-appels.txt')
  if (process.platform !== 'win32') {
    writeFileSync(join(faux, 'gh'), `#!/bin/sh\necho "$*" >> '${appels}'\nexit 0\n`)
    chmodSync(join(faux, 'gh'), 0o755)
  }
  const exe = process.platform === 'win32' ? 'git.exe' : 'git'
  const ghs = ['gh', 'gh.exe', 'gh.cmd', 'gh.bat']
  const actuel = Object.entries(process.env).find(([k]) => k.toUpperCase() === 'PATH')?.[1] ?? ''
  const tous = actuel.split(delimiter).filter(Boolean)
  // Le PATH courant, moins tout dossier qui contient un gh.
  const sains = tous.filter((d) => !ghs.some((g) => existsSync(join(d, g))))
  if (!sains.some((d) => existsSync(join(d, exe)))) {
    // git et gh côte à côte (/usr/bin sur ubuntu-latest) : git seul, par un lien.
    const gitDir = tous.find((d) => existsSync(join(d, exe)))
    assert.ok(gitDir, 'git introuvable dans le PATH')
    symlinkSync(join(gitDir, exe), join(faux, exe))
  }
  const dirs = [faux, ...sains]
  // Vérification : le seul gh joignable est le faux (aucun sous Windows).
  for (const d of dirs) for (const g of ghs) if (existsSync(join(d, g))) assert.equal(join(d, g), join(faux, 'gh'), 'vrai gh joignable')
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== 'PATH'))
  return { env: { ...env, PATH: dirs.join(delimiter) }, appels }
}

// Bornée : une attente qui ne trouverait pas git échouerait vite, sans geler la suite.
function cli(cwd, args, env) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env: { ROBOT_PUSH_TIMEOUT_MS: '20000', ...env }, timeout: 120000 })
}

test('CLI --sans-attendre : pousse, lance la promotion, écrit branch et sha, sans attendre', () => {
  const ctx = monter()
  commiter(ctx.robot, 'src/data/l.json', '{"l":1}\n')
  const sha = git(ctx.robot, ['rev-parse', 'HEAD'])
  const { env, appels } = pathSansGh(ctx.dir)
  const sortie = join(ctx.dir, 'github-output.txt')
  const r = cli(ctx.robot, ['--sans-attendre'], { ...env, GITHUB_OUTPUT: sortie, GITHUB_RUN_ID: '42', GITHUB_RUN_ATTEMPT: '1', GITHUB_JOB: 'snapshot' })
  assert.equal(r.status, 0, r.stderr)
  const m = readFileSync(sortie, 'utf8').match(/^branch=(robot-data\/42-1-snapshot-\d+)\nsha=([0-9a-f]{40})\n$/)
  assert.ok(m, readFileSync(sortie, 'utf8'))
  assert.equal(m[2], sha)
  assert.ok(r.stdout.includes(`sha=${sha}`))
  assert.ok(git(ctx.robot, ['ls-remote', '--heads', 'origin', `refs/heads/${m[1]}`]).startsWith(sha))
  if (process.platform !== 'win32') assert.match(readFileSync(appels, 'utf8'), /^workflow run robot-promote\.yml --ref main$/m)
  else assert.match(r.stderr, /✗ robot-push: dispatch/)
})

test('CLI --attendre : 0 si promu, 2 si refusé ; arguments invalides : 1', () => {
  const ctx = monter()
  const { env } = pathSansGh(ctx.dir)
  const surMain = git(ctx.robot, ['rev-parse', 'HEAD'])
  let r = cli(ctx.robot, ['--attendre', 'robot-data/x', surMain], env)
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /robot-push: promoted/)
  commiter(ctx.robot, 'src/data/m.json', '{"m":1}\n')
  r = cli(ctx.robot, ['--attendre', 'robot-data/absente', git(ctx.robot, ['rev-parse', 'HEAD'])], env)
  assert.equal(r.status, 2, r.stderr)
  assert.match(r.stderr, /^✗ robot-push: refused$/m)
  for (const args of [['--attendre', 'main', surMain], ['--attendre', 'robot-data/x', 'abc'], ['--attendre'], ['--autre']]) {
    r = cli(ctx.robot, args, env)
    assert.equal(r.status, 1, args.join(' '))
    assert.match(r.stderr, /^✗ robot-push: error: /m)
  }
})

test('analyserArgs : trois modes, rien d’autre', () => {
  assert.deepEqual(analyserArgs([]), { mode: 'tout' })
  assert.deepEqual(analyserArgs(['--sans-attendre']), { mode: 'pousser' })
  const sha = 'a'.repeat(40)
  assert.deepEqual(analyserArgs(['--attendre', 'robot-data/1-1-snapshot-2', sha]), { mode: 'attendre', branch: 'robot-data/1-1-snapshot-2', sha })
  for (const a of [['--attendre', 'robot-data/../main', sha], ['--attendre', 'robot-data/x', sha.toUpperCase()], ['--sans-attendre', 'x']]) {
    assert.throws(() => analyserArgs(a), a.join(' '))
  }
})

test('codes de sortie de la CLI : promoted 0, refused 2, timeout 3, sinon 1', () => {
  const src = readFileSync(CLI, 'utf8')
  assert.match(src, /const CODES = \{ promoted: 0, refused: 2, timeout: 3 \}/)
  assert.match(src, /process\.exit\(CODES\[resultat\] \?\? 1\)/)
})
