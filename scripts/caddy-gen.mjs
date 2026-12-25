// npm run caddy:gen — réécrit infra/vps/Caddyfile.{acme,internal} depuis
// firebase.json. `internal` sert pendant l'essai, avant que le DNS pointe sur
// le VPS (certificat local, curl -k) ; `acme` ensuite (Let's Encrypt).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { caddyfileFrom, HOSTS } from './lib/caddy-config.mjs'

const fb = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'))
mkdirSync(new URL('../infra/vps/', import.meta.url), { recursive: true })
for (const tls of ['acme', 'internal']) {
  const out = new URL(`../infra/vps/Caddyfile.${tls}`, import.meta.url)
  writeFileSync(out, caddyfileFrom(fb, { hosts: HOSTS, tls }))
  console.log(`✓ infra/vps/Caddyfile.${tls}`)
}
