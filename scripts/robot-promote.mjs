// Promotion vérifiée des branches `robot-data/*` vers main.
// À lancer (workflow hébergé par GitHub) dans un clone de main dont le remote
// est authentifié. Pour chaque branche, de la plus ancienne à la plus récente :
// on fusionne sans valider, on juge le RÉSULTAT comparé à main (liste blanche
// de robot-paths.mjs + mode 100644 exigé), puis on valide et pousse, ou on
// refuse (étiquette robot-refuse/…, rendue dans `tag`, branche supprimée).
// Jamais de --force.
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { checkPaths } from './lib/robot-paths.mjs'

function git(cwd, args, { input } = {}) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 256 * 1024 * 1024,
  })
}

function essayer(cwd, args) {
  try {
    return { ok: true, out: git(cwd, args) }
  } catch (e) {
    return { ok: false, out: String(e.stderr ?? e.message) }
  }
}

// Sortie de `git diff --raw -z` : « :ancienMode nouveauMode ancienSha nouveauSha STATUT \0 chemin [\0 chemin2] \0 ».
export function parseRaw(sortie) {
  const t = sortie.split('\0')
  const entrees = []
  let i = 0
  while (i < t.length && t[i] !== '') {
    const meta = t[i++].split(' ')
    const statut = meta[4][0]
    const entree = { status: statut, mode: meta[1], path: '' }
    if (statut === 'R' || statut === 'C') {
      entree.from = t[i++]
      entree.path = t[i++]
    } else {
      entree.path = t[i++]
    }
    entrees.push(entree)
  }
  return entrees
}

// Chemins refusés par la liste blanche, plus tout ajout/modification dont le
// nouveau mode n'est pas 100644 (lien symbolique, sous-module, exécutable) et
// tout changement de type.
export function jugerChangements(entrees) {
  const { refused } = checkPaths(entrees.map(({ status, path, from }) => ({ status, path, from })))
  const set = new Set(refused)
  for (const e of entrees) {
    if (e.status === 'D') continue
    if (e.status === 'T' || e.mode !== '100644') set.add(e.path)
  }
  return [...set].sort()
}

function branchesEnAttente(cwd, remote, prefix) {
  const sortie = git(cwd, [
    'for-each-ref',
    '--format=%(refname:short)%09%(committerdate:unix)',
    `refs/remotes/${remote}/${prefix}`,
  ])
  return sortie
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [ref, date] = l.split('\t')
      return { ref, branch: ref.slice(remote.length + 1), date: Number(date) }
    })
    .sort((a, b) => a.date - b.date || (a.branch < b.branch ? -1 : 1))
}

function supprimerBranche(cwd, remote, branch) {
  git(cwd, ['push', remote, '--delete', branch])
}

function etiqueter(cwd, remote, branch, prefix, sha) {
  const base = `robot-refuse/${branch.slice(prefix.length)}`
  let nom = base
  if (essayer(cwd, ['ls-remote', '--exit-code', '--tags', remote, `refs/tags/${base}`]).ok) {
    nom = `${base}-${sha.slice(0, 8)}`
  }
  git(cwd, ['tag', '-f', nom, sha])
  git(cwd, ['push', remote, `refs/tags/${nom}`])
  return nom
}

const TENTATIVES = 3

// Une tentative : 'rejete' si le push de main est refusé (main a bougé).
function tenter(cwd, { remote, main, prefix }, { ref, branch }, avantPush) {
  git(cwd, ['checkout', '-f', '-B', main, `${remote}/${main}`])
  git(cwd, ['clean', '-fdq'])
  const sha = git(cwd, ['rev-parse', ref]).trim()
  // Déjà contenue dans main : rien à fusionner.
  if (essayer(cwd, ['merge-base', '--is-ancestor', sha, `${remote}/${main}`]).ok) {
    supprimerBranche(cwd, remote, branch)
    return { branch, result: 'merged' }
  }
  const fusion = essayer(cwd, ['merge', '--no-ff', '--no-commit', ref])
  if (!fusion.ok) {
    essayer(cwd, ['merge', '--abort'])
    git(cwd, ['reset', '--hard', `${remote}/${main}`])
    return { branch, result: 'conflict' }
  }
  const entrees = parseRaw(git(cwd, ['diff', '--cached', '--raw', '-z', '-M', `${remote}/${main}`]))
  const refused = jugerChangements(entrees)
  if (refused.length > 0) {
    essayer(cwd, ['merge', '--abort'])
    git(cwd, ['reset', '--hard', `${remote}/${main}`])
    const tag = etiqueter(cwd, remote, branch, prefix, sha)
    supprimerBranche(cwd, remote, branch)
    return { branch, result: 'refused', refused, tag }
  }
  git(cwd, ['commit', '-m', `robot: ${branch}`])
  if (avantPush) avantPush({ cwd, branch })
  if (!essayer(cwd, ['push', remote, `HEAD:${main}`]).ok) return 'rejete'
  supprimerBranche(cwd, remote, branch)
  return { branch, result: 'merged' }
}

// null = la branche n'existe plus (le robot l'a supprimée) : on passe.
function traiter(cwd, opts, b, avantPush) {
  const { remote, main } = opts
  for (let i = 1; i <= TENTATIVES; i++) {
    git(cwd, ['fetch', '--prune', remote])
    if (!essayer(cwd, ['rev-parse', '--verify', '--quiet', b.ref]).ok) return null
    const r = tenter(cwd, opts, b, avantPush)
    if (r !== 'rejete') return r
    git(cwd, ['reset', '--hard', `${remote}/${main}`])
  }
  return { branch: b.branch, result: 'conflict' }
}

// avantBranche et avantPush : crochets réservés aux tests.
export async function promote({ cwd, remote = 'origin', main = 'main', prefix = 'robot-data/', avantBranche, avantPush }) {
  git(cwd, ['fetch', '--prune', remote])
  const resultats = []
  for (const b of branchesEnAttente(cwd, remote, prefix)) {
    try {
      if (avantBranche) avantBranche({ cwd, branch: b.branch })
      const r = traiter(cwd, { remote, main, prefix }, b, avantPush)
      if (r) resultats.push(r)
    } catch (e) {
      essayer(cwd, ['merge', '--abort'])
      essayer(cwd, ['reset', '--hard', `${remote}/${main}`])
      resultats.push({ branch: b.branch, result: 'error', error: String(e.stderr || e.message).trim() })
    }
  }
  return resultats
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const res = await promote({ cwd: process.cwd() })
  process.stdout.write(JSON.stringify(res) + '\n')
}
