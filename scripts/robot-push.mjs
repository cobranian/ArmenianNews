// Le robot ne pousse plus main : il pousse HEAD sur une branche jetable
// `robot-data/…` puis attend qu'un workflow l'ait fusionnée dans main.
// `promoted` n'est rendu que lorsque le commit est ANCÊTRE de <remote>/<main> :
// le job social doit voir son registre sur main AVANT d'envoyer quoi que ce soit.
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

function git(cwd, args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 64 * 1024 * 1024,
  })
}

function estAncetre(cwd, sha, ref) {
  try {
    git(cwd, ['merge-base', '--is-ancestor', sha, ref])
    return true
  } catch {
    return false
  }
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

// Hors Actions (variables absentes) : `local`, pour que le nom reste valide.
export function branchName(env = process.env) {
  const sain = (v) => String(v || 'local').replace(/[^A-Za-z0-9_.-]/g, '-')
  return `robot-data/${sain(env.GITHUB_RUN_ID)}-${sain(env.GITHUB_RUN_ATTEMPT)}-${sain(env.GITHUB_JOB)}-${Date.now()}`
}

// Appel git qui peut échouer pendant l'attente (réseau, GitHub) : null, et
// le tour suivant réessaie — un incident passager ne tue pas le job.
function tenter(cwd, args, log) {
  try {
    return git(cwd, args)
  } catch (e) {
    log(`✗ robot-push: attente: git ${args[0]} : ${String(e.stderr || e.message).trim().split('\n')[0]}`)
    return null
  }
}

// La promotion n'est pas déclenchée par le push : un push fait avec le
// GITHUB_TOKEN ne lance aucun workflow. On la lance donc nous-mêmes
// (workflow_dispatch, permis à ce jeton avec `actions: write`).
export function lancerPromotion() {
  execFileSync('gh', ['workflow', 'run', 'robot-promote.yml', '--ref', 'main'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
  })
}

// Délai d'attente de la CLI : ROBOT_PUSH_TIMEOUT_MS s'il est un entier
// strictement positif (chiffres seuls), sinon le défaut de robotPush.
export function timeoutFromEnv(env = process.env) {
  const v = env.ROBOT_PUSH_TIMEOUT_MS
  if (typeof v !== 'string' || !/^[0-9]+$/.test(v.trim())) return undefined
  const n = Number(v.trim())
  return Number.isSafeInteger(n) && n > 0 ? n : undefined
}

const journal = (l) => process.stderr.write(l + '\n')

// dispatch : appelé une fois, juste après le push ; une erreur n'arrête pas
// l'attente (un autre passage de la promotion peut fusionner la branche).
export async function robotPush({
  cwd,
  remote = 'origin',
  main = 'main',
  branch,
  timeoutMs = 600000,
  pollMs = 5000,
  dispatch = () => {},
  log = journal,
}) {
  const sha = git(cwd, ['rev-parse', 'HEAD']).trim()
  git(cwd, ['push', remote, `HEAD:refs/heads/${branch}`])
  try {
    await dispatch()
  } catch (e) {
    log(`✗ robot-push: dispatch: ${String(e.stderr || e.message).trim().split('\n')[0]}`)
  }
  const limite = Date.now() + timeoutMs
  for (;;) {
    // Ancêtre d'abord : le promoteur a pu fusionner puis supprimer la branche.
    if (tenter(cwd, ['fetch', remote, main], log) !== null && estAncetre(cwd, sha, `${remote}/${main}`)) return 'promoted'
    const heads = tenter(cwd, ['ls-remote', '--heads', remote, `refs/heads/${branch}`], log)
    if (heads !== null && heads.trim() === '') {
      // Dernier contrôle après un fetch frais, contre la course fusion/suppression.
      if (tenter(cwd, ['fetch', remote, main], log) !== null) {
        return estAncetre(cwd, sha, `${remote}/${main}`) ? 'promoted' : 'refused'
      }
    }
    if (Date.now() >= limite) return 'timeout'
    await dormir(pollMs)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let resultat
  try {
    const timeoutMs = timeoutFromEnv()
    resultat = await robotPush({
      cwd: process.cwd(),
      branch: branchName(),
      dispatch: lancerPromotion,
      ...(timeoutMs ? { timeoutMs } : {}),
    })
  } catch (e) {
    resultat = `error: ${String(e.stderr || e.message).trim().split('\n')[0]}`
  }
  if (resultat !== 'promoted') {
    process.stderr.write(`✗ robot-push: ${resultat}\n`)
    process.exit(1)
  }
  process.stdout.write('robot-push: promoted\n')
}
