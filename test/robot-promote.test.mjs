// Invariant gardé : la promotion des branches `robot-data/*` ne fait entrer dans
// main que ce que la liste blanche permet, jugé sur le RÉSULTAT de la fusion
// comparé à main (pas sur la liste des commits) ; un refus laisse main intact,
// supprime la branche et laisse une étiquette `robot-refuse/…` ; un conflit
// garde la branche pour le passage suivant ; un seul passage traite toutes les
// branches en attente, de la plus ancienne à la plus récente ; tout ajout ou
// modification dont le mode n'est pas 100644 (lien symbolique, sous-module,
// exécutable) est refusé ; une branche supprimée ou déplacée par le robot
// pendant la fusion n'entre pas dans main ; un clone tronqué (fetch-depth)
// fusionne, et une branche sans base de fusion donne `error`, pas un plantage.
// Dépôts git temporaires, un dépôt nu en guise de remote, aucun réseau.
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promote } from '../scripts/robot-promote.mjs'

const racines = []

function git(cwd, args, env = {}) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

function ecrire(cwd, chemin, contenu) {
  const p = join(cwd, chemin)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, contenu)
}

function configurer(cwd) {
  git(cwd, ['config', 'user.name', 'Test'])
  git(cwd, ['config', 'user.email', 'test@example.invalid'])
  git(cwd, ['config', 'core.autocrlf', 'false'])
}

function dateDe(n) {
  return `2026-12-0${n}T10:00:00Z`
}

// Remote nu + clone « robot » + clone « promoteur », main avec trois fichiers.
function monter() {
  const dir = mkdtempSync(join(tmpdir(), 'robot-promote-'))
  racines.push(dir)
  const remote = join(dir, 'remote.git')
  git(dir, ['init', '--bare', '-b', 'main', remote])
  const robot = join(dir, 'robot')
  git(dir, ['clone', remote, robot])
  configurer(robot)
  git(robot, ['checkout', '-B', 'main'])
  ecrire(robot, 'README.md', 'hello\n')
  ecrire(robot, 'scripts/x.mjs', 'export const x = 1\n')
  ecrire(robot, 'src/data/a.json', '{"a":1}\n')
  git(robot, ['add', '-A'])
  git(robot, ['commit', '-m', 'init'])
  git(robot, ['push', 'origin', 'main'])
  const promoteur = join(dir, 'promoteur')
  git(dir, ['clone', remote, promoteur])
  configurer(promoteur)
  return { dir, remote, robot, promoteur }
}

// Le robot crée robot-data/<nom> depuis le main du remote et le pousse.
function brancheRobot(ctx, nom, fichiers, date) {
  const { robot } = ctx
  git(robot, ['fetch', 'origin'])
  git(robot, ['checkout', '-B', `robot-data/${nom}`, 'origin/main'])
  for (const [chemin, contenu] of Object.entries(fichiers)) ecrire(robot, chemin, contenu)
  git(robot, ['add', '-A'])
  git(robot, ['commit', '-m', `données ${nom}`], { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date })
  git(robot, ['push', 'origin', `robot-data/${nom}`])
  return git(robot, ['rev-parse', 'HEAD'])
}

// Branche dont le seul changement est une entrée d'index forgée (mode, sha, chemin).
function brancheForgee(ctx, nom, mode, sha, chemin) {
  const { robot } = ctx
  git(robot, ['fetch', 'origin'])
  git(robot, ['checkout', '-B', `robot-data/${nom}`, 'origin/main'])
  git(robot, ['update-index', '--add', '--cacheinfo', `${mode},${sha},${chemin}`])
  git(robot, ['commit', '-m', nom], { GIT_AUTHOR_DATE: dateDe(1), GIT_COMMITTER_DATE: dateDe(1) })
  git(robot, ['push', 'origin', `robot-data/${nom}`])
}

function blob(ctx, texte) {
  return execFileSync('git', ['hash-object', '-w', '--stdin'], {
    cwd: ctx.robot,
    input: texte,
    encoding: 'utf8',
  }).trim()
}

function mainDistant(ctx) {
  return git(ctx.dir, ['--git-dir', ctx.remote, 'rev-parse', 'main'])
}

function refDistante(ctx, ref) {
  return git(ctx.dir, ['--git-dir', ctx.remote, 'for-each-ref', '--format=%(objectname)', ref])
}

after(() => {
  for (const d of racines) rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
})

test('une branche de données est fusionnée puis supprimée', async () => {
  const ctx = monter()
  const tete = brancheRobot(ctx, 'a', { 'src/data/b.json': '{"b":1}\n' }, dateDe(1))
  const res = await promote({ cwd: ctx.promoteur })
  assert.deepEqual(res, [{ branch: 'robot-data/a', result: 'merged' }])
  git(ctx.dir, ['--git-dir', ctx.remote, 'merge-base', '--is-ancestor', tete, 'main'])
  assert.equal(refDistante(ctx, 'refs/heads/robot-data/a'), '')
})

test('une branche qui touche scripts/ est refusée', async () => {
  const ctx = monter()
  const avant = mainDistant(ctx)
  const tete = brancheRobot(ctx, 'mauvaise', { 'scripts/x.mjs': 'export const x = 2\n' }, dateDe(1))
  const res = await promote({ cwd: ctx.promoteur })
  assert.deepEqual(res, [{ branch: 'robot-data/mauvaise', result: 'refused', refused: ['scripts/x.mjs'], tag: 'robot-refuse/mauvaise' }])
  assert.equal(mainDistant(ctx), avant)
  assert.equal(refDistante(ctx, 'refs/heads/robot-data/mauvaise'), '')
  assert.equal(refDistante(ctx, 'refs/tags/robot-refuse/mauvaise'), tete)
})

test('public/cc/x.html est refusé', async () => {
  const ctx = monter()
  brancheRobot(ctx, 'html', { 'public/cc/x.html': '<h1>hameçon</h1>\n' }, dateDe(1))
  const res = await promote({ cwd: ctx.promoteur })
  assert.equal(res[0].result, 'refused')
  assert.deepEqual(res[0].refused, ['public/cc/x.html'])
})

test('fusion qui altère un script refusée', async () => {
  const ctx = monter()
  brancheRobot(ctx, 'piege', { 'src/data/b.json': '{"b":1}\n' }, dateDe(1))
  // main avance (commit humain), le robot le fusionne dans sa branche puis « résout » en touchant un script.
  ecrire(ctx.robot, 'README.md', 'hello v2\n')
  git(ctx.robot, ['add', '-A'])
  git(ctx.robot, ['commit', '-m', 'readme'])
  git(ctx.robot, ['push', 'origin', 'HEAD:refs/heads/main'])
  git(ctx.robot, ['checkout', 'robot-data/piege'])
  git(ctx.robot, ['fetch', 'origin'])
  git(ctx.robot, ['merge', '--no-ff', '--no-commit', 'origin/main'])
  ecrire(ctx.robot, 'scripts/x.mjs', 'export const x = 666\n')
  git(ctx.robot, ['add', '-A'])
  git(ctx.robot, ['commit', '-m', 'Merge main'], { GIT_COMMITTER_DATE: dateDe(2), GIT_AUTHOR_DATE: dateDe(2) })
  git(ctx.robot, ['push', 'origin', 'robot-data/piege'])
  const avant = mainDistant(ctx)
  const res = await promote({ cwd: ctx.promoteur })
  assert.deepEqual(res, [{ branch: 'robot-data/piege', result: 'refused', refused: ['scripts/x.mjs'], tag: 'robot-refuse/piege' }])
  assert.equal(mainDistant(ctx), avant)
})

test('main avancé entre-temps (commit humain sur README) : fusion sans conflit, merged', async () => {
  const ctx = monter()
  brancheRobot(ctx, 'a', { 'src/data/b.json': '{"b":1}\n' }, dateDe(1))
  ecrire(ctx.robot, 'README.md', 'hello v2\n')
  git(ctx.robot, ['add', '-A'])
  git(ctx.robot, ['commit', '-m', 'readme'])
  git(ctx.robot, ['push', 'origin', 'HEAD:refs/heads/main'])
  const res = await promote({ cwd: ctx.promoteur })
  assert.deepEqual(res, [{ branch: 'robot-data/a', result: 'merged' }])
  assert.equal(git(ctx.dir, ['--git-dir', ctx.remote, 'show', 'main:README.md']), 'hello v2')
  assert.equal(git(ctx.dir, ['--git-dir', ctx.remote, 'show', 'main:src/data/b.json']), '{"b":1}')
})

test('conflit sur un même JSON : conflict, main inchangé, branche gardée pour le passage suivant', async () => {
  const ctx = monter()
  brancheRobot(ctx, 'a', { 'src/data/a.json': '{"a":"robot"}\n' }, dateDe(1))
  git(ctx.robot, ['checkout', '-B', 'main', 'origin/main'])
  ecrire(ctx.robot, 'src/data/a.json', '{"a":"autre"}\n')
  git(ctx.robot, ['add', '-A'])
  git(ctx.robot, ['commit', '-m', 'autre'])
  git(ctx.robot, ['push', 'origin', 'HEAD:refs/heads/main'])
  const avant = mainDistant(ctx)
  const res = await promote({ cwd: ctx.promoteur })
  assert.deepEqual(res, [{ branch: 'robot-data/a', result: 'conflict' }])
  assert.equal(mainDistant(ctx), avant)
  assert.notEqual(refDistante(ctx, 'refs/heads/robot-data/a'), '')
  assert.equal(git(ctx.promoteur, ['status', '--porcelain']), '')
})

test('un seul passage promeut trois branches, de la plus ancienne à la plus récente', async () => {
  const ctx = monter()
  // noms à l'envers de l'ordre des dates, créées dans le désordre
  brancheRobot(ctx, 'm-milieu', { 'src/data/m.json': '{"m":1}\n' }, dateDe(2))
  brancheRobot(ctx, 'a-recente', { 'src/data/r.json': '{"r":1}\n' }, dateDe(3))
  brancheRobot(ctx, 'z-ancienne', { 'src/data/z.json': '{"z":1}\n' }, dateDe(1))
  const res = await promote({ cwd: ctx.promoteur })
  assert.deepEqual(
    res.map((r) => [r.branch, r.result]),
    [
      ['robot-data/z-ancienne', 'merged'],
      ['robot-data/m-milieu', 'merged'],
      ['robot-data/a-recente', 'merged'],
    ],
  )
  for (const f of ['m', 'r', 'z']) {
    assert.equal(git(ctx.dir, ['--git-dir', ctx.remote, 'show', `main:src/data/${f}.json`]), `{"${f}":1}`)
  }
})

for (const [titre, mode, nom] of [
  ['un lien symbolique sous src/data est refusé', '120000', 'lien'],
  ['un sous-module (160000) sous src/data est refusé', '160000', 'module'],
  ['un fichier exécutable (100755) sous src/data est refusé', '100755', 'exec'],
]) {
  test(titre, async () => {
    const ctx = monter()
    const sha = mode === '160000' ? git(ctx.robot, ['rev-parse', 'HEAD']) : blob(ctx, mode === '120000' ? '../../scripts/x.mjs' : '{"x":1}\n')
    brancheForgee(ctx, nom, mode, sha, 'src/data/x.json')
    const avant = mainDistant(ctx)
    const res = await promote({ cwd: ctx.promoteur })
    assert.equal(res[0].result, 'refused')
    assert.deepEqual(res[0].refused, ['src/data/x.json'])
    assert.equal(mainDistant(ctx), avant)
    assert.equal(refDistante(ctx, 'refs/heads/robot-data/' + nom), '')
  })
}

test('une branche supprimée entre-temps est ignorée et la suivante est promue', async () => {
  const ctx = monter()
  brancheRobot(ctx, 'a-ancienne', { 'src/data/p.json': '{"p":1}\n' }, dateDe(1))
  brancheRobot(ctx, 'b-valide', { 'src/data/q.json': '{"q":1}\n' }, dateDe(2))
  const res = await promote({
    cwd: ctx.promoteur,
    avantBranche: ({ branch }) => {
      if (branch === 'robot-data/a-ancienne') git(ctx.dir, ['--git-dir', ctx.remote, 'update-ref', '-d', 'refs/heads/robot-data/a-ancienne'])
    },
  })
  assert.deepEqual(res, [{ branch: 'robot-data/b-valide', result: 'merged' }])
  assert.equal(git(ctx.dir, ['--git-dir', ctx.remote, 'show', 'main:src/data/q.json']), '{"q":1}')
})

test('une branche en échec donne error sans arrêter le passage', async () => {
  const ctx = monter()
  brancheRobot(ctx, 'a-ancienne', { 'src/data/p.json': '{"p":1}\n' }, dateDe(1))
  brancheRobot(ctx, 'b-valide', { 'src/data/q.json': '{"q":1}\n' }, dateDe(2))
  const res = await promote({
    cwd: ctx.promoteur,
    avantPush: ({ branch }) => {
      if (branch === 'robot-data/a-ancienne') throw new Error('panne simulée')
    },
  })
  assert.equal(res[0].result, 'error')
  assert.match(res[0].error, /panne simulée/)
  assert.deepEqual(res[1], { branch: 'robot-data/b-valide', result: 'merged' })
})

test('main avancé pendant le passage : le push rejeté est retenté, merged', async () => {
  const ctx = monter()
  brancheRobot(ctx, 'a', { 'src/data/b.json': '{"b":1}\n' }, dateDe(1))
  let fait = false
  const res = await promote({
    cwd: ctx.promoteur,
    avantPush: () => {
      if (fait) return
      fait = true
      git(ctx.robot, ['checkout', '-B', 'main', 'origin/main'])
      ecrire(ctx.robot, 'README.md', 'hello v3\n')
      git(ctx.robot, ['add', '-A'])
      git(ctx.robot, ['commit', '-m', 'humain'])
      git(ctx.robot, ['push', 'origin', 'HEAD:refs/heads/main'])
    },
  })
  assert.deepEqual(res, [{ branch: 'robot-data/a', result: 'merged' }])
  assert.equal(git(ctx.dir, ['--git-dir', ctx.remote, 'show', 'main:README.md']), 'hello v3')
  assert.equal(git(ctx.dir, ['--git-dir', ctx.remote, 'show', 'main:src/data/b.json']), '{"b":1}')
})

test('le robot supprime sa branche pendant la fusion : rien n’entre dans main', async () => {
  const ctx = monter()
  brancheRobot(ctx, 'abandon', { 'src/data/b.json': '{"b":1}\n' }, dateDe(1))
  brancheRobot(ctx, 'suivante', { 'src/data/c.json': '{"c":1}\n' }, dateDe(2))
  const avant = mainDistant(ctx)
  const res = await promote({
    cwd: ctx.promoteur,
    avantPush: ({ branch }) => {
      if (branch === 'robot-data/abandon') git(ctx.dir, ['--git-dir', ctx.remote, 'update-ref', '-d', 'refs/heads/robot-data/abandon'])
    },
  })
  assert.deepEqual(res, [{ branch: 'robot-data/suivante', result: 'merged' }])
  assert.notEqual(mainDistant(ctx), avant)
  assert.throws(() => git(ctx.dir, ['--git-dir', ctx.remote, 'cat-file', '-e', 'main:src/data/b.json']))
  assert.equal(git(ctx.promoteur, ['status', '--porcelain']), '')
})

test('une branche déplacée pendant la fusion n’est pas fusionnée (reprise au passage suivant)', async () => {
  const ctx = monter()
  const premier = brancheRobot(ctx, 'bouge', { 'src/data/b.json': '{"b":1}\n' }, dateDe(1))
  const avant = mainDistant(ctx)
  let fait = false
  const res = await promote({
    cwd: ctx.promoteur,
    avantPush: () => {
      if (fait) return
      fait = true
      ecrire(ctx.robot, 'src/data/b.json', '{"b":2}\n')
      git(ctx.robot, ['add', '-A'])
      git(ctx.robot, ['commit', '-m', 'autre'])
      git(ctx.robot, ['push', 'origin', 'robot-data/bouge'])
    },
  })
  assert.deepEqual(res, [])
  assert.equal(mainDistant(ctx), avant)
  assert.notEqual(refDistante(ctx, 'refs/heads/robot-data/bouge'), premier)
})

test('clone tronqué (--depth) : la branche est fusionnée', async () => {
  const ctx = monter()
  for (let i = 0; i < 5; i++) {
    ecrire(ctx.robot, 'README.md', `hello ${i}\n`)
    git(ctx.robot, ['add', '-A'])
    git(ctx.robot, ['commit', '-m', `humain ${i}`])
  }
  git(ctx.robot, ['push', 'origin', 'HEAD:refs/heads/main'])
  const court = join(ctx.dir, 'court')
  git(ctx.dir, ['clone', '--depth', '2', pathToFileURL(ctx.remote).href, court])
  configurer(court)
  brancheRobot(ctx, 'a', { 'src/data/b.json': '{"b":1}\n' }, dateDe(1))
  const res = await promote({ cwd: court })
  assert.deepEqual(res, [{ branch: 'robot-data/a', result: 'merged' }])
  assert.equal(git(ctx.dir, ['--git-dir', ctx.remote, 'show', 'main:src/data/b.json']), '{"b":1}')
})

test('sans base de fusion : error, branche gardée, la suivante promue', async () => {
  const ctx = monter()
  // Branche orpheline : aucune base commune avec main (comme un historique tronqué trop court).
  git(ctx.robot, ['checkout', '--orphan', 'robot-data/orpheline'])
  git(ctx.robot, ['rm', '-rfq', '.'])
  ecrire(ctx.robot, 'src/data/o.json', '{"o":1}\n')
  git(ctx.robot, ['add', '-A'])
  git(ctx.robot, ['commit', '-m', 'orpheline'], { GIT_AUTHOR_DATE: dateDe(1), GIT_COMMITTER_DATE: dateDe(1) })
  git(ctx.robot, ['push', 'origin', 'robot-data/orpheline'])
  brancheRobot(ctx, 'suivante', { 'src/data/q.json': '{"q":1}\n' }, dateDe(2))
  const res = await promote({ cwd: ctx.promoteur })
  assert.equal(res[0].branch, 'robot-data/orpheline')
  assert.equal(res[0].result, 'error')
  assert.match(res[0].error, /aucune base de fusion/)
  assert.deepEqual(res[1], { branch: 'robot-data/suivante', result: 'merged' })
  assert.notEqual(refDistante(ctx, 'refs/heads/robot-data/orpheline'), '')
})
