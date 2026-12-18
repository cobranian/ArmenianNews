// Versions du site sur le VPS : /srv/site/<site>/releases/<AAAAMMJJ-HHMMSS>/,
// et `current`, lien symbolique vers celle qui est servie. Le robot envoie
// une version neuve, l'active d'un coup, puis efface les plus anciennes.
//
// L'ordre est la garantie : rsync d'abord, sceau puis activation seulement
// s'il a réussi. Un disque plein ou une coupure de courant à la maison pendant
// l'envoi laisse une version incomplète que personne ne sert — le site reste
// sur `current`. Le VPS ne fait que valider (infra/vps/robot-gate.sh) ; le
// choix de ce qu'on efface est ici, testé.

import { tmpdir } from 'node:os'

export const KEEP = 3

export function releaseName(date) {
  return date.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)
}

// existing : [{ name, sealed }]. Une version n'est scellée qu'après un envoi
// complet (gate `seal`) : un envoi inachevé ne compte jamais parmi les
// `keep` gardées — sinon deux échecs suivis d'un succès ne laisseraient
// comme retour arrière que des sites à moitié copiés — et il est effacé.
export function toPrune(existing, current, keep = KEEP) {
  const newest = existing.filter((r) => r.sealed).map((r) => r.name).sort().reverse().slice(0, keep)
  return existing.map((r) => r.name).filter((n) => n !== current && !newest.includes(n))
}

// La clé privée du robot ne doit pas survivre au job : RUNNER_TEMP est vidé
// par le runner après chaque job, annulé compris ; /tmp ne l'est jamais.
export function keyDir(env = process.env) {
  return env.RUNNER_TEMP || tmpdir()
}

function parseList(stdout) {
  const lines = stdout.trim().split('\n')
  const current = lines[0].replace(/^current\s*/, '')
  const existing = lines.slice(1).filter(Boolean).map((l) => {
    const [name, state] = l.trim().split(/\s+/)
    return { name, sealed: state === 'sealed' }
  })
  return { current, existing }
}

// run(cmd, args) -> { code, stdout } ; ssh = { target, args } (clé, hôtes connus).
export function deploySite({ site, run, now = new Date(), distDir = 'dist', ssh = { target: 'robot@vps', args: [] } }) {
  if (site !== 'ch' && site !== 'org') throw new Error(`site inconnu : ${site}`)
  const rel = releaseName(now)
  const remote = (...words) => {
    const r = run('ssh', [...ssh.args, ssh.target, ...words])
    if (r.code !== 0) throw new Error(`ssh ${words.join(' ')} : code ${r.code}`)
    return r.stdout
  }
  const prune = () => {
    const { current, existing } = parseList(remote('list', site))
    for (const old of toPrune(existing, current)) remote('remove', site, old)
  }
  // Élaguer AVANT d'envoyer : sur un disque plein, les restes des passages
  // en échec sont la place qui manque.
  prune()
  const sshCmd = ['ssh', ...ssh.args].join(' ')
  // --checksum : chaque build réécrit les dates de tous les fichiers ; avec la
  // comparaison rapide (taille + date), --link-dest ne partagerait rien et
  // chaque version serait une copie complète.
  const r = run('rsync', ['-a', '--checksum', '--delete', `--link-dest=/${site}/current/`, '-e', sshCmd, `${distDir}/${site}/`, `${ssh.target}:${site}/releases/${rel}/`])
  if (r.code !== 0) throw new Error(`rsync ${site} : code ${r.code} — version ${rel} non activée`)
  remote('seal', site, rel)
  remote('activate', site, rel)
  prune()
  return rel
}
