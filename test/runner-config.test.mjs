// Où tournent les workflows, et où part le site.
//
// Le robot tourne sur le runner auto-hébergé de la maison dès que la variable
// de dépôt ROBOT_RUNNER vaut `maison` ; sans elle, sur les machines de GitHub,
// comme avant. Ce test garde trois choses :
//  1. Un workflow déclenché par une PR ou un commentaire ne tourne JAMAIS sur
//     la maison, quelle que soit la variable : c'est le code d'autrui (une PR)
//     ou une consigne écrite par n'importe qui (un commentaire).
//  2. Les workflows planifiés ou lancés à la main suivent ROBOT_RUNNER — un
//     oubli laisserait un job sur GitHub, à compter dans les 2 000 minutes
//     d'un dépôt privé, sans que rien ne le signale.
//  3. Sans DEPLOY_TARGET, le déploiement reste celui d'aujourd'hui (Firebase
//     seul) : la fusion de ce changement ne change rien en production.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const dir = new URL('../.github/workflows/', import.meta.url)
const files = readdirSync(dir).filter((f) => f.endsWith('.yml'))
const read = (f) => readFileSync(new URL(f, dir), 'utf8').replace(/\r\n/g, '\n')

// Les déclencheurs : clés de premier niveau du bloc `on:`.
function triggers(y) {
  const block = y.split('\n')
  const i = block.findIndex((l) => /^on:\s*$/.test(l))
  const out = []
  for (const l of block.slice(i + 1)) {
    if (/^\S/.test(l)) break
    const m = l.match(/^ {2}([a-z_]+):/)
    if (m) out.push(m[1])
  }
  return out
}
const runsOn = (y) => [...y.matchAll(/^\s+runs-on:\s*(.+)$/gm)].map((m) => m[1].trim())

const UNTRUSTED = ['pull_request', 'pull_request_target', 'issue_comment']
const ROBOT = ['hourly.yml', 'video.yml', 'articles.yml', 'articles-backfill.yml', 'newsletter.yml', 'social-check.yml', 'social-test.yml', 'diag.yml']
const EXPR = "${{ vars.ROBOT_RUNNER || 'ubuntu-latest' }}"

test('PR et commentaires : jamais sur la maison', () => {
  for (const f of files) {
    const y = read(f)
    if (!triggers(y).some((t) => UNTRUSTED.includes(t))) continue
    for (const r of runsOn(y)) assert.equal(r, 'ubuntu-latest', `${f} : ${r}`)
  }
})

test('les workflows du robot suivent ROBOT_RUNNER', () => {
  for (const f of ROBOT) {
    const y = read(f)
    assert.ok(!triggers(y).some((t) => UNTRUSTED.includes(t)), `${f} a un déclencheur non fiable`)
    const r = runsOn(y)
    assert.ok(r.length > 0, f)
    for (const x of r) assert.equal(x, EXPR, `${f} : ${x}`)
  }
})

test('tout workflow est classé : robot ou GitHub', () => {
  for (const f of files) {
    const y = read(f)
    const untrusted = triggers(y).some((t) => UNTRUSTED.includes(t))
    assert.ok(untrusted || ROBOT.includes(f), `${f} : ni déclenché par une PR/un commentaire, ni dans ROBOT`)
  }
})

const hourly = read('hourly.yml')
const step = (name) => {
  const i = hourly.indexOf(`- name: ${name}`)
  assert.ok(i > 0, name)
  return hourly.slice(i, hourly.indexOf('\n      - ', i + 1))
}

test('Firebase par défaut, VPS seulement sur demande', () => {
  assert.match(step('Deploy to Firebase Hosting'), /if: \(vars\.DEPLOY_TARGET \|\| 'firebase'\) != 'vps'/)
  const vps = step('Déployer sur le VPS')
  assert.match(vps, /if: vars\.DEPLOY_TARGET == 'both' \|\| vars\.DEPLOY_TARGET == 'vps'/)
  for (const s of ['VPS_HOST', 'VPS_SSH_KEY', 'VPS_KNOWN_HOSTS']) assert.ok(vps.includes(`\${{ secrets.${s} }}`), s)
  assert.ok(vps.includes('node scripts/deploy-vps.mjs --site ch') && vps.includes('node scripts/deploy-vps.mjs --site org'))
})

test('le VPS reçoit avant la sonde de production', () => {
  const v = hourly.indexOf('- name: Déployer sur le VPS')
  assert.ok(v > 0 && v < hourly.indexOf('- name: Sonder la production'))
})

test('signal « robot vivant » à chaque passage, échec compris', () => {
  const s = step('Signal « robot vivant »')
  assert.match(s, /if: always\(\)/)
  assert.ok(s.includes('${{ secrets.HC_PING_URL }}'))
  assert.ok(s.includes('/fail'))
})

test('un passage annulé ne déclenche pas d’alerte ; seul un échec envoie /fail', () => {
  const s = step('Signal « robot vivant »')
  assert.ok(s.includes('cancelled'), 'cas « annulé » traité')
  assert.match(s, /"\$JOB_STATUS" = "failure"/)
})

// Les pages nouvelles se soumettent dès qu'UN déploiement les a publiées : si
// le VPS échoue pendant l'essai (Firebase sert encore), l'écart du passage ne
// doit pas être perdu — le suivant relirait des sitemaps qui les contiennent.
test('IndexNow et Google : soumis dès qu’un déploiement a réussi', () => {
  for (const name of ['IndexNow — soumettre les pages nouvelles', 'Google — renvoyer les sitemaps changés']) {
    assert.match(step(name), /if: always\(\) && \(steps\.firebase\.outcome == 'success' \|\| steps\.vps\.outcome == 'success'\)/, name)
  }
  assert.match(step('Deploy to Firebase Hosting'), /id: firebase/)
  assert.match(step('Déployer sur le VPS'), /id: vps/)
})
