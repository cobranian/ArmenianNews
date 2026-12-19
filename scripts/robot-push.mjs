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

export async function robotPush({ cwd, remote = 'origin', main = 'main', branch, timeoutMs = 300000, pollMs = 5000 }) {
  const sha = git(cwd, ['rev-parse', 'HEAD']).trim()
  git(cwd, ['push', remote, `HEAD:refs/heads/${branch}`])
  const limite = Date.now() + timeoutMs
  for (;;) {
    git(cwd, ['fetch', remote, main])
    // Ancêtre d'abord : le promoteur a pu fusionner puis supprimer la branche.
    if (estAncetre(cwd, sha, `${remote}/${main}`)) return 'promoted'
    const presente = git(cwd, ['ls-remote', '--heads', remote, branch]).trim() !== ''
    if (!presente) {
      // Dernier contrôle après un fetch frais, contre la course fusion/suppression.
      git(cwd, ['fetch', remote, main])
      return estAncetre(cwd, sha, `${remote}/${main}`) ? 'promoted' : 'refused'
    }
    if (Date.now() >= limite) return 'timeout'
    await dormir(pollMs)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const resultat = await robotPush({ cwd: process.cwd(), branch: branchName() })
  if (resultat !== 'promoted') {
    process.stderr.write(`✗ robot-push: ${resultat}\n`)
    process.exit(1)
  }
  process.stdout.write('robot-push: promoted\n')
}
