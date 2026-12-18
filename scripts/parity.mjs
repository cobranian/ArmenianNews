// node scripts/parity.mjs --site ch|org --vps <ip> [--insecure] [--ref <origine>]
//
// Interroge chaque URL de parityUrls() deux fois — la référence (par défaut la
// production, https://<hôte>) et le VPS (même nom d'hôte, résolu sur <ip> par
// curl --resolve) — et compare code, Location et en-têtes de firebase.json.
// --insecure : le VPS sert un certificat interne avant la bascule DNS.
// --ref : après la bascule, la référence devient la copie Firebase
// (https://armenie-info.web.app), interrogée avec le même chemin.
// Sort en 1 au moindre écart. curl plutôt que fetch : seul moyen simple de
// forcer l'IP sans toucher au fichier hosts, et le même client des deux côtés.
import { execFileSync } from 'node:child_process'
import { devNull } from 'node:os'
import { SITES } from '../sites.config.js'
import { parityUrls, compareResponses } from './lib/parity.mjs'

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : null
}
const siteId = arg('site')
const vps = arg('vps')
if (!SITES[siteId] || !vps) {
  console.error('usage : node scripts/parity.mjs --site ch|org --vps <ip> [--insecure] [--ref <origine>]')
  process.exit(2)
}
const host = new URL(SITES[siteId].host).host
const ref = arg('ref') || `https://${host}`
const insecure = process.argv.includes('--insecure')

function head(url, extra = []) {
  const out = execFileSync('curl', ['-s', '-o', devNull, '-D', '-', '--max-time', '20', ...extra, url], { encoding: 'utf8' })
  const blocks = out.trim().split(/\r?\n\r?\n/)
  const lines = blocks[blocks.length - 1].split(/\r?\n/)
  const status = Number(lines[0].split(' ')[1])
  const headers = {}
  for (const l of lines.slice(1)) {
    const i = l.indexOf(':')
    if (i > 0) headers[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim()
  }
  return { status, headers }
}

let ecarts = 0
for (const path of parityUrls(siteId)) {
  const a = head(ref + path)
  const b = head(`https://${host}${path}`, ['--resolve', `${host}:443:${vps}`, ...(insecure ? ['-k'] : [])])
  const d = compareResponses(a, b)
  if (d.length) {
    ecarts += d.length
    console.log(`✗ ${path}\n    ${d.join('\n    ')}`)
  } else {
    console.log(`✓ ${path} → ${a.status}`)
  }
}
console.log(ecarts ? `\n${ecarts} écart(s).` : '\nAucun écart.')
process.exit(ecarts ? 1 : 0)
