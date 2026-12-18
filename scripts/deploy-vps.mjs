// node scripts/deploy-vps.mjs --site ch|org
//
// Envoie dist/<site>/ au VPS dans une version neuve, l'active, efface les
// anciennes (scripts/lib/releases.mjs). Lancé par hourly.yml quand
// DEPLOY_TARGET vaut `both` ou `vps`, sur le runner de la maison.
// Secrets : VPS_HOST (adresse), VPS_SSH_KEY (clé privée du robot, bornée sur
// le VPS par robot-gate), VPS_KNOWN_HOSTS (empreinte du VPS : pas de
// « accept-new », une machine qui se ferait passer pour le VPS recevrait
// sinon le site — et rien d'autre, mais autant ne pas lui laisser).
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { deploySite, keyDir } from './lib/releases.mjs'

const i = process.argv.indexOf('--site')
const site = i > 0 ? process.argv[i + 1] : null
const { VPS_HOST, VPS_SSH_KEY, VPS_KNOWN_HOSTS } = process.env
if (!site || !VPS_HOST || !VPS_SSH_KEY || !VPS_KNOWN_HOSTS) {
  console.error('usage : VPS_HOST=… VPS_SSH_KEY=… VPS_KNOWN_HOSTS=… node scripts/deploy-vps.mjs --site ch|org')
  process.exit(2)
}

const dir = mkdtempSync(join(keyDir(), 'deploy-vps-'))
try {
  const key = join(dir, 'key')
  const known = join(dir, 'known_hosts')
  writeFileSync(key, VPS_SSH_KEY.trim() + '\n', { mode: 0o600 })
  writeFileSync(known, VPS_KNOWN_HOSTS.trim() + '\n')
  const ssh = {
    target: `robot@${VPS_HOST}`,
    args: ['-i', key, '-o', 'IdentitiesOnly=yes', '-o', `UserKnownHostsFile=${known}`, '-o', 'StrictHostKeyChecking=yes', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=20', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=4'],
  }
  const run = (cmd, args) => {
    const r = spawnSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
    return { code: r.status ?? 1, stdout: r.stdout || '' }
  }
  const rel = deploySite({ site, run, ssh })
  console.log(`✓ ${site} : version ${rel} en ligne sur le VPS`)
} catch (e) {
  console.error(`✗ deploy-vps : ${e.message}`)
  process.exitCode = 1
} finally {
  rmSync(dir, { recursive: true, force: true })
}
