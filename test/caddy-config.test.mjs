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
import { caddyfileFrom, HOSTS, siteBlock } from '../scripts/lib/caddy-config.mjs'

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

test('rewrites : la page de destination seulement quand aucun fichier ne répond, après les redirections', () => {
  for (const h of fb.hosting) {
    const b = siteBlock(cf, HOSTS[h.site].host)
    ;(h.rewrites || []).forEach((r, i) => {
      assert.ok(b.includes(`@w${i}s {\n\t\tpath_regexp \`${r.regex}\`\n\t\tpath */\n\t\tnot file {path}index.html\n\t}`), 'dossier : son index.html passe avant')
      assert.ok(b.includes(`@w${i}f {\n\t\tpath_regexp \`${r.regex}\`\n\t\tnot path */\n\t\tnot file {path}\n\t}`), 'fichier : il passe avant')
      for (const k of ['s', 'f']) {
        const at = b.indexOf(`rewrite @w${i}${k} ${r.destination}`)
        assert.ok(at > b.indexOf('redir @dir ') && at < b.indexOf('file_server {'), 'entre les redirections et les fichiers')
      }
    })
  }
})

test('rewrites : sans `rewrites`, rien ne change ; une forme inconnue est refusée', () => {
  const sans = { hosting: fb.hosting.map((h) => Object.fromEntries(Object.entries(h).filter(([k]) => k !== 'rewrites'))) }
  assert.ok(!caddyfileFrom(sans, { hosts: HOSTS, tls: 'acme' }).includes('rewrite @w'))
  const glob = { hosting: [{ ...fb.hosting[0], rewrites: [{ source: '**', destination: '/index.html' }] }] }
  assert.throws(() => caddyfileFrom(glob, { hosts: HOSTS, tls: 'acme' }), /réécriture non prise en charge/)
})

test('404 par vitrine servie avec sa page 404.html', () => {
  assert.match(siteBlock(cf, 'armenianews.org'), /handle_errors \{[\s\S]*rewrite \* \/404\.html[\s\S]*file_server/)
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
