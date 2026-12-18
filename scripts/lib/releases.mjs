// Versions du site sur le VPS : /srv/site/<site>/releases/<AAAAMMJJ-HHMMSS>/,
// et `current`, lien symbolique vers celle qui est servie. Le robot envoie
// une version neuve, l'active d'un coup, puis efface les plus anciennes.
//
// L'ordre est la garantie : rsync d'abord, activation seulement s'il a
// réussi. Un disque plein ou une coupure de courant à la maison pendant
// l'envoi laisse une version incomplète que personne ne sert — le site reste
// sur `current`. Le VPS ne fait que valider (infra/vps/robot-gate.sh) ; le
// choix de ce qu'on efface est ici, testé.

export const KEEP = 3

export function releaseName(date) {
  return date.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)
}

export function toPrune(existing, current, keep = KEEP) {
  const newest = [...existing].sort().reverse().slice(0, keep)
  return existing.filter((r) => r !== current && !newest.includes(r))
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
  const sshCmd = ['ssh', ...ssh.args].join(' ')
  const r = run('rsync', ['-a', '--delete', `--link-dest=/${site}/current/`, '-e', sshCmd, `${distDir}/${site}/`, `${ssh.target}:${site}/releases/${rel}/`])
  if (r.code !== 0) throw new Error(`rsync ${site} : code ${r.code} — version ${rel} non activée`)
  remote('activate', site, rel)
  const lines = remote('list', site).trim().split('\n')
  const current = lines[0].replace(/^current\s+/, '')
  for (const old of toPrune(lines.slice(1).filter(Boolean), current)) remote('remove', site, old)
  return rel
}
