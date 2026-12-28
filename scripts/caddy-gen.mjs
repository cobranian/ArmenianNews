// npm run caddy:gen — réécrit infra/vps/Caddyfile.{acme,internal} depuis
// firebase.json, et infra/vps/cloudflare-ips.txt depuis CLOUDFLARE_RANGES.
// `internal` sert pendant l'essai, avant que le DNS pointe sur le VPS
// (certificat local, curl -k) ; `acme` ensuite (Let's Encrypt).
//
// npm run caddy:gen -- --check : n'écrit rien, compare CLOUDFLARE_RANGES à la
// liste que Cloudflare publie (réseau). Sort en 1 si elles diffèrent : une
// plage absente d'ici, c'est l'adresse du lecteur perdue dans le journal, et,
// une fois l'origine fermée, des lecteurs refusés (521).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { caddyfileFrom, HOSTS, CLOUDFLARE_RANGES } from './lib/caddy-config.mjs'

if (process.argv.includes('--check')) {
  const lists = await Promise.all(
    ['ips-v4', 'ips-v6'].map(async (p) => {
      const res = await fetch(`https://www.cloudflare.com/${p}`, { signal: AbortSignal.timeout(20000) })
      if (!res.ok) throw new Error(`${p} : HTTP ${res.status}`)
      return (await res.text()).split(/\s+/).filter(Boolean)
    }),
  )
  const live = new Set(lists.flat())
  const here = new Set(CLOUDFLARE_RANGES)
  const missing = [...live].filter((r) => !here.has(r))
  const extra = [...here].filter((r) => !live.has(r))
  if (live.size < 10) throw new Error(`liste Cloudflare suspecte (${live.size} plages)`)
  for (const r of missing) console.error(`✗ plage Cloudflare absente d'ici : ${r}`)
  for (const r of extra) console.error(`✗ plage qui n'est plus chez Cloudflare : ${r}`)
  if (missing.length || extra.length) process.exit(1)
  console.log(`✓ ${here.size} plages Cloudflare à jour`)
  process.exit(0)
}

const fb = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'))
mkdirSync(new URL('../infra/vps/', import.meta.url), { recursive: true })
for (const tls of ['acme', 'internal']) {
  const out = new URL(`../infra/vps/Caddyfile.${tls}`, import.meta.url)
  writeFileSync(out, caddyfileFrom(fb, { hosts: HOSTS, tls }))
  console.log(`✓ infra/vps/Caddyfile.${tls}`)
}
writeFileSync(new URL('../infra/vps/cloudflare-ips.txt', import.meta.url), CLOUDFLARE_RANGES.join('\n') + '\n')
console.log('✓ infra/vps/cloudflare-ips.txt')
