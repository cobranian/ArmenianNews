// Le robot ne pousse plus main : il pousse HEAD sur une branche jetable
// `robot-data/…` puis attend qu'un workflow l'ait fusionnée dans main.
// `promoted` n'est rendu que lorsque le commit est ANCÊTRE de <remote>/<main> :
// le job social doit voir son registre sur main AVANT d'envoyer quoi que ce soit.
//
// Sur `timeout`, le robot SUPPRIME sa branche (avec bail sur son sha) avant de
// rendre la main : une branche fusionnée APRÈS l'abandon du job ferait entrer
// dans main un registre qui marque comme envoyé ce qui n'est jamais parti.
// Le promoteur, lui, revérifie la branche juste avant de pousser main
// (robot-promote.mjs) ; le court délai puis le dernier fetch couvrent la
// fenêtre entre les deux.
//
// CLI :
//   node scripts/robot-push.mjs                       pousser puis attendre
//   node scripts/robot-push.mjs --sans-attendre       pousser, lancer la promotion,
//        écrire branch= et sha= (sortie standard, et $GITHUB_OUTPUT s'il est défini)
//   node scripts/robot-push.mjs --attendre <branche> <sha>   attendre seulement
// Codes de sortie : 0 promoted (ou poussée faite), 2 refused, 3 timeout,
// 1 erreur. Seul un conflit/timeout justifie une reprise, jamais un refus.
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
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
const premiereLigne = (e) => String(e.stderr || e.message).trim().split('\n')[0]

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
    log(`✗ robot-push: attente: git ${args[0]} : ${premiereLigne(e)}`)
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

// Pousse HEAD sur `branch` puis lance la promotion. La branche est neuve et
// unique : un push retenté est sans risque (déjà fait = « up-to-date »).
// dispatch : une erreur n'arrête rien (un autre passage de la promotion peut
// fusionner la branche).
export async function pousser({ cwd, remote = 'origin', branch, dispatch = () => {}, log = journal, essais = 3, pauseMs = 5000 }) {
  const sha = git(cwd, ['rev-parse', 'HEAD']).trim()
  for (let i = 1; ; i++) {
    try {
      git(cwd, ['push', remote, `${sha}:refs/heads/${branch}`])
      break
    } catch (e) {
      if (i >= essais) throw e
      log(`✗ robot-push: push (essai ${i}) : ${premiereLigne(e)}`)
      await dormir(pauseMs)
    }
  }
  try {
    await dispatch()
  } catch (e) {
    log(`✗ robot-push: dispatch: ${premiereLigne(e)}`)
  }
  return { branch, sha }
}

// Supprime `branch` sur le remote seulement si elle pointe encore sur `sha`.
// Vrai si la branche n'existe plus à la fin (supprimée ici ou ailleurs).
async function supprimerSaBranche(cwd, remote, branch, sha, log, pauseMs) {
  for (let i = 1; i <= 3; i++) {
    try {
      git(cwd, ['push', `--force-with-lease=refs/heads/${branch}:${sha}`, remote, `:refs/heads/${branch}`])
      return true
    } catch (e) {
      // Bail refusé : la branche a déjà disparu (fusionnée, refusée) ou a bougé.
      const heads = tenter(cwd, ['ls-remote', '--heads', remote, `refs/heads/${branch}`], log)
      if (heads !== null && heads.trim() === '') return true
      if (heads !== null && !heads.startsWith(sha)) {
        log(`✗ robot-push: branche ${branch} déplacée, non supprimée`)
        return false
      }
      log(`✗ robot-push: suppression de ${branch} (essai ${i}) : ${premiereLigne(e)}`)
      await dormir(pauseMs)
    }
  }
  return false
}

// Attend que `sha` (poussé sur `branch`) soit ancêtre de <remote>/<main>.
// graceMs : délai entre la suppression (sur timeout) et le dernier fetch.
export async function attendre({
  cwd,
  remote = 'origin',
  main = 'main',
  branch,
  sha,
  timeoutMs = 600000,
  pollMs = 5000,
  graceMs = 10000,
  log = journal,
}) {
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
    if (Date.now() >= limite) break
    await dormir(pollMs)
  }
  // Abandon : la branche ne doit plus pouvoir atterrir sur main après nous.
  const supprimee = await supprimerSaBranche(cwd, remote, branch, sha, log, Math.min(pollMs, 5000))
  if (!supprimee) log(`✗ robot-push: ${branch} n'a pas pu être supprimée : elle peut encore être fusionnée`)
  await dormir(graceMs)
  for (let i = 0; i < 3; i++) {
    if (tenter(cwd, ['fetch', remote, main], log) !== null) {
      return estAncetre(cwd, sha, `${remote}/${main}`) ? 'promoted' : 'timeout'
    }
    await dormir(Math.min(pollMs, 5000))
  }
  return 'timeout'
}

// Pousser puis attendre (social, youtube, vidéo, lettre : ils DOIVENT
// attendre avant d'envoyer).
export async function robotPush({ cwd, remote = 'origin', main = 'main', branch, timeoutMs = 600000, pollMs = 5000, graceMs = 10000, dispatch = () => {}, log = journal }) {
  const { sha } = await pousser({ cwd, remote, branch, dispatch, log })
  return attendre({ cwd, remote, main, branch, sha, timeoutMs, pollMs, graceMs, log })
}

const CODES = { promoted: 0, refused: 2, timeout: 3 }
const BRANCHE = /^robot-data\/[A-Za-z0-9_.-]+$/
const SHA = /^[0-9a-f]{40}$/

// Analyse des arguments de la CLI : { mode: 'tout' | 'pousser' | 'attendre', branch?, sha? }.
export function analyserArgs(argv) {
  if (argv.length === 0) return { mode: 'tout' }
  if (argv.length === 1 && argv[0] === '--sans-attendre') return { mode: 'pousser' }
  if (argv.length === 3 && argv[0] === '--attendre') {
    const [, branch, sha] = argv
    if (!BRANCHE.test(branch)) throw new Error(`branche invalide : ${branch}`)
    if (!SHA.test(sha)) throw new Error(`sha invalide : ${sha}`)
    return { mode: 'attendre', branch, sha }
  }
  throw new Error(`arguments invalides : ${argv.join(' ')} (attendu : rien, --sans-attendre, ou --attendre <branche> <sha>)`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let resultat
  try {
    const args = analyserArgs(process.argv.slice(2))
    const timeoutMs = timeoutFromEnv()
    const delai = timeoutMs ? { timeoutMs } : {}
    const cwd = process.cwd()
    if (args.mode === 'pousser') {
      const { branch, sha } = await pousser({ cwd, branch: branchName(), dispatch: lancerPromotion })
      const lignes = `branch=${branch}\nsha=${sha}\n`
      if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lignes)
      process.stdout.write(lignes)
      process.exit(0)
    }
    resultat =
      args.mode === 'attendre'
        ? await attendre({ cwd, branch: args.branch, sha: args.sha, ...delai })
        : await robotPush({ cwd, branch: branchName(), dispatch: lancerPromotion, ...delai })
  } catch (e) {
    resultat = `error: ${premiereLigne(e)}`
  }
  if (resultat !== 'promoted') {
    process.stderr.write(`✗ robot-push: ${resultat}\n`)
    process.exit(CODES[resultat] ?? 1)
  }
  process.stdout.write('robot-push: promoted\n')
}
