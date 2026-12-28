// Le Caddyfile du VPS est GÉNÉRÉ depuis firebase.json, jamais écrit à la main.
// Ce que ce test garde : chaque vitrine reproduit exactement les réponses de
// Firebase mesurées en production le 18 déc. 2026 — en-têtes (CSP comprise,
// octet pour octet), redirections 301 avec la requête conservée, 404 par
// vitrine, dossier sans slash → 301 (Caddy dit 308 par défaut), http → https
// en 301 en gardant l'hôte, www → apex. Une CSP modifiée d'un seul côté (le
// piège « media-src » du CLAUDE.md) fait échouer le dernier test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { caddyfileFrom, HOSTS, siteBlock, CLOUDFLARE_RANGES, DEFAULT_CACHE } from '../scripts/lib/caddy-config.mjs'

const fb = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'))
const cf = caddyfileFrom(fb, { hosts: HOSTS, tls: 'acme' })

for (const h of fb.hosting) {
  const block = siteBlock(cf, HOSTS[h.site].host)

  test(`${h.site} : chaque en-tête de firebase.json figure dans son bloc, valeur exacte`, () => {
    for (const rule of h.headers) {
      for (const { key, value } of rule.headers) {
        assert.ok(block.includes(`${key} ${JSON.stringify(value)}`), `${key} absent ou différent`)
      }
    }
  })

  test(`${h.site} : chaque redirect devient un 301 vers la même destination, requête gardée`, () => {
    for (const r of h.redirects) {
      const dest = r.destination.replace(/:([a-z]+)/g, (_, n) => `{re.r.${n}}`)
      assert.ok(block.includes(` ${dest}{?query} 301`) && /redir @r\d+ /.test(block), `redirection vers ${r.destination}`)
    }
  })
}

test('les en-têtes sont posés dans un route (ordre de firebase.json, pas le tri de Caddy)', () => {
  assert.match(siteBlock(cf, 'armenianews.org'), /route \{[\s\S]*header [\s\S]*\}/)
})

test('dossier sans slash → 301 vers le chemin + slash, requête gardée, pas 308', () => {
  const b = siteBlock(cf, 'armenieinfo.ch')
  assert.ok(b.includes('redir @dir {re.dir.0}/{?query} 301'))
  assert.ok(b.includes('disable_canonical_uris'))
  // //evil.com/radio → « Location: //evil.com/radio/ » serait une redirection
  // ouverte vers un autre site : le chemin brut ne doit pas commencer par //.
  const dir = b.slice(b.indexOf('@dir {'), b.indexOf('\n\t}', b.indexOf('@dir {')))
  // Ni `//hôte`, ni `/\\hôte` (lu `//` par les navigateurs), ni `..` : seuls
  // des segments de caractères sûrs peuvent finir dans Location.
  const m = dir.match(/path_regexp dir `([^`]+)`/)
  // Location vient de la capture validée, jamais de {path} brut : que Caddy
  // teste le chemin nettoyé ou brut, ce qui part est ce qui a été validé.
  assert.match(b, /redir @dir \{re\.dir\.0\}\/\{\?query\} 301/)
  assert.ok(!b.includes('redir @dir {path}'))
  assert.ok(m && !dir.includes('not path_regexp'), 'liste blanche positive')
  const re = new RegExp(m[1])
  for (const ok of ['/radio', '/hy/events', '/breves/2026-12-18', '/play/echecs']) assert.ok(re.test(ok), ok)
  for (const ko of ['//evil.com/radio', '/\\evil.com/radio', '/\\evil.com/../radio', '/x/../radio', '/./radio', '/a//b', '/%5Cevil.com/../radio', '/%5cevil']) assert.ok(!re.test(ko), ko)
})

test('404 par vitrine servie avec sa page 404.html', () => {
  assert.match(siteBlock(cf, 'armenianews.org'), /handle_errors \{[\s\S]*rewrite \* \/404\.html[\s\S]*file_server/)
})

// Firebase pose les en-têtes de la page SERVIE : un 404 sur /assets/x.js
// répond avec le cache de 404.html, pas « immutable » (mesuré le 28 déc. 2026).
test('404 : la réécriture vers 404.html précède les en-têtes', () => {
  const b = siteBlock(cf, 'armenieinfo.ch')
  const err = b.slice(b.indexOf('handle_errors {'))
  assert.ok(err.indexOf('rewrite * /404.html') < err.indexOf('header '), 'rewrite avant header')
})

test('un fichier sans règle de cache reçoit celui de Firebase, sans écraser les autres', () => {
  for (const site of ['armenieinfo.ch', 'armenianews.org']) {
    const b = siteBlock(cf, site)
    assert.ok(b.includes(`header ?Cache-Control "${DEFAULT_CACHE}"`), site)
    assert.ok(!/header Cache-Control /.test(b), 'jamais de Cache-Control sans matcher : il écraserait les règles')
  }
})

// Derrière Cloudflare, l'adresse du lecteur vient de CF-Connecting-IP, crue
// seulement d'une plage Cloudflare. Sans `trusted_proxies`, le journal ne
// contiendrait que des adresses Cloudflare ; sans `strict`, un lecteur qui
// joint l'origine en direct y écrirait l'adresse de son choix.
test('bloc global : adresse du lecteur lue chez Cloudflare seulement', () => {
  for (const tls of ['acme', 'internal']) {
    const c = caddyfileFrom(fb, { hosts: HOSTS, tls })
    const g = c.slice(c.indexOf('\n{\n'), c.indexOf('\n}\n') + 3)
    assert.ok(c.indexOf('\n{\n') < c.indexOf('http://'), 'le bloc global précède tout site')
    assert.ok(g.includes(`trusted_proxies static ${CLOUDFLARE_RANGES.join(' ')}`))
    assert.ok(g.includes('trusted_proxies_strict'))
    assert.ok(g.includes('client_ip_headers CF-Connecting-IP'))
  }
  assert.ok(CLOUDFLARE_RANGES.length >= 20)
  for (const r of CLOUDFLARE_RANGES) assert.match(r, /^[0-9a-f:.]+\/\d+$/)
  // Une plage privée ou « tout Internet » rendrait l'en-tête falsifiable.
  for (const r of CLOUDFLARE_RANGES) assert.ok(!/^(10\.|192\.168\.|127\.|0\.0\.0\.0|::\/)/.test(r) && !r.endsWith('/0'), r)
})

test('journal d’accès par vitrine, borné, sans liste de dossier', () => {
  for (const [site, id] of [['armenieinfo.ch', 'ch'], ['armenianews.org', 'org']]) {
    const b = siteBlock(cf, site)
    assert.ok(b.includes(`output file /var/log/caddy/access-${id}.log {`), site)
    assert.match(b, /roll_keep_for 336h/)
    // `browse` afficherait le contenu d'un dossier sans index.html.
    assert.ok(!/\bbrowse\b/.test(b))
  }
})

test('cloudflare-ips.txt (lu par origine-fermee.sh) suit CLOUDFLARE_RANGES', () => {
  const onDisk = readFileSync(new URL('../infra/vps/cloudflare-ips.txt', import.meta.url), 'utf8')
  assert.equal(onDisk.replace(/\r/g, ''), CLOUDFLARE_RANGES.join('\n') + '\n')
})

test('fichiers cachés (ignore: **/.*) → 404', () => {
  assert.ok(siteBlock(cf, 'armenieinfo.ch').includes('@hidden path_regexp `/\\.`'))
  assert.ok(siteBlock(cf, 'armenieinfo.ch').includes('error @hidden 404'))
})

test('http → https en 301 en gardant l’hôte ; www → apex en 301', () => {
  assert.ok(cf.includes('redir https://{host}{uri} 301'))
  assert.ok(siteBlock(cf, 'www.armenianews.org').includes('redir https://armenianews.org{uri} 301'))
})

test('tls internal seulement en mode internal', () => {
  assert.ok(!cf.includes('tls internal'))
  assert.ok(caddyfileFrom(fb, { hosts: HOSTS, tls: 'internal' }).includes('tls internal'))
})

test('les Caddyfile versionnés sont à jour (npm run caddy:gen)', () => {
  for (const tls of ['acme', 'internal']) {
    const onDisk = readFileSync(new URL(`../infra/vps/Caddyfile.${tls}`, import.meta.url), 'utf8')
    assert.equal(onDisk, caddyfileFrom(fb, { hosts: HOSTS, tls }))
  }
})
