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
// Chez GitHub sans être déclenchés par autrui : ils portent les droits sur main.
const GITHUB = ['robot-promote.yml']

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
    assert.ok(untrusted || ROBOT.includes(f) || GITHUB.includes(f), `${f} : ni déclenché par une PR/un commentaire, ni dans ROBOT, ni dans GITHUB`)
  }
  for (const f of GITHUB) for (const r of runsOn(read(f))) assert.equal(r, 'ubuntu-latest', `${f} : ${r}`)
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

// --- Le robot ne pousse plus main : il pousse une branche robot-data/… que
// robot-promote.yml (chez GitHub, code de main) vérifie et fusionne.

// Les jobs d'un workflow : nom → texte, du titre du job au suivant.
function jobs(y) {
  const debut = y.indexOf('\njobs:\n')
  assert.ok(debut >= 0, 'bloc jobs:')
  const corps = y.slice(debut + 7)
  const out = {}
  const re = /^ {2}([A-Za-z0-9_-]+):\s*$/gm
  const marques = [...corps.matchAll(re)]
  marques.forEach((m, i) => {
    out[m[1]] = corps.slice(m.index, i + 1 < marques.length ? marques[i + 1].index : undefined)
  })
  return out
}
// L'en-tête d'un job : ce qui précède `steps:` (if, runs-on, permissions, env).
const entete = (job) => job.slice(0, job.indexOf('\n    steps:'))
// La condition du job, sur une ligne ou en bloc `>-`.
function jobIf(job) {
  const h = entete(job)
  const m = h.match(/^ {4}if: (.*)$((?:\n {6,}.*)*)/m)
  return m ? (m[1] + m[2]).replace(/\s+/g, ' ') : ''
}
// Les permissions effectives d'un job : les siennes, sinon celles du workflow.
function permissions(y, job) {
  const bloc = (txt, indent) => {
    const m = txt.match(new RegExp(`^ {${indent}}permissions:\\s*\\n((?: {${indent + 2}}.*\\n?)+)`, 'm'))
    return m ? m[1] : null
  }
  return bloc(entete(job), 4) ?? bloc(y.slice(0, y.indexOf('\njobs:\n') + 1), 0) ?? ''
}
// Les étapes d'un job, chacune du « - » au suivant.
const etapes = (job) => job.slice(job.indexOf('\n    steps:')).split(/\n {6}- /).slice(1)

test('les jobs du robot ne tournent que depuis main', () => {
  for (const f of files) {
    const y = read(f)
    for (const [nom, job] of Object.entries(jobs(y))) {
      const r = entete(job).match(/^ {4}runs-on:\s*(.+)$/m)
      if (!r || r[1].trim() !== EXPR) continue
      assert.ok(jobIf(job).includes("github.ref == 'refs/heads/main'"), `${f} / ${nom} : ${jobIf(job) || '(aucun if)'}`)
    }
  }
})

test('le robot ne pousse jamais main lui-même', () => {
  for (const f of ROBOT) {
    for (const l of read(f).split('\n')) {
      if (!/\bgit push\b/.test(l)) continue
      // Seules les branches de relecture Culture (PR ouvertes par le robot).
      assert.match(l, /^\s*git push (?:-u )?origin (?:--delete )?"culture\/\$SLUG"(?: \|\| true)?$|^\s*git push -u origin "\$BRANCH"$/, `${f} : ${l.trim()}`)
      assert.doesNotMatch(l, /main/, `${f} : ${l.trim()}`)
    }
    assert.doesNotMatch(read(f), /gh pr merge|git\/refs\/heads\/main/, f)
  }
  for (const f of ['hourly.yml', 'video.yml', 'newsletter.yml']) assert.ok(read(f).includes('node scripts/robot-push.mjs'), f)
})

test('robot-push lance la promotion : actions: write et GH_TOKEN partout où il est appelé', () => {
  assert.doesNotMatch(hourly.slice(0, hourly.indexOf('\njobs:\n')), /actions: write/, 'hourly : pas au niveau du workflow')
  let n = 0
  for (const f of files) {
    const y = read(f)
    for (const [nom, job] of Object.entries(jobs(y))) {
      if (!job.includes('scripts/robot-push.mjs')) continue
      // Dans un workflow à plusieurs jobs : au JOB, pas hérité du workflow —
      // seuls les jobs qui poussent l'ont. Un workflow à un seul job peut le
      // poser au niveau du workflow (c'est le même périmètre).
      if (Object.keys(jobs(y)).length > 1) {
        const propres = entete(job).match(/^ {4}permissions:\s*\n((?: {6}.*\n?)+)/m)
        assert.ok(propres, `${f} / ${nom} : permissions posées au job`)
        assert.match(propres[1], /^ {6}actions: write\b/m, `${f} / ${nom} : actions: write`)
      } else {
        assert.match(permissions(y, job), /^\s*actions: write\b/m, `${f} / ${nom} : actions: write`)
      }
      const jobEnv = /^ {4}env:\s*\n(?: {6}.*\n)*? {6}GH_TOKEN: /m.test(entete(job) + '\n')
      // --attendre ne lance pas la promotion : pas de jeton, moindre privilège.
      for (const s of etapes(job).filter((e) => e.includes('scripts/robot-push.mjs') && !e.includes('robot-push.mjs --attendre'))) {
        n++
        assert.ok(jobEnv || /^ {10}GH_TOKEN: \$\{\{ (github\.token|secrets\.GITHUB_TOKEN) \}\}$/m.test(s), `${f} / ${nom} : GH_TOKEN pour « ${s.split('\n')[0]} »`)
      }
    }
  }
  assert.ok(n >= 8, `${n} étapes appellent robot-push`)
})

// Un push fait avec le jeton de l'App DÉCLENCHE `on: push` : sans cette garde,
// chaque promotion relancerait build et déploiement.
test('hourly : un commit de promotion (« robot: ») ne relance rien', () => {
  const j = jobs(hourly)
  const skip = "(github.event_name != 'push' || !startsWith(github.event.head_commit.message, 'robot: '))"
  assert.ok(jobIf(j.snapshot).includes(skip), jobIf(j.snapshot))
  for (const n of ['social', 'youtube']) assert.ok(jobIf(j[n]).includes("needs.snapshot.result == 'success'"), n)
  assert.ok(read('../../scripts/robot-promote.mjs').includes("'-m', `robot: ${branch}`"), 'message du commit de promotion')
})

const promoteYml = () => read('robot-promote.yml')

test('la promotion tourne chez GitHub et exécute le code de main', () => {
  const y = promoteYml()
  assert.deepEqual(runsOn(y), ['ubuntu-latest'])
  // Lancée seulement à la main/par le robot, jamais par un push : un run
  // déclenché depuis robot-data/** exécuterait la copie du fichier portée
  // par cette branche, avec PROMOTION_APP_KEY.
  assert.deepEqual(triggers(y), ['workflow_dispatch'])
  assert.doesNotMatch(y, /^ {2}push:/m)
  assert.ok(jobIf(jobs(y).promote).includes("github.ref == 'refs/heads/main'"), 'garde main')
  const co = y.slice(y.indexOf('actions/checkout@'), y.indexOf('\n      - ', y.indexOf('actions/checkout@')))
  assert.match(co, /ref: main\b/)
  // Historique tronqué (R16) : un clone complet, 2 à 5 fois par heure, serait lent.
  assert.match(co, /fetch-depth: 200\b/)
  assert.match(co, /filter: blob:none/)
  assert.match(co, /token: \$\{\{ steps\.app\.outputs\.token \|\| github\.token \}\}/)
  assert.match(y, /uses: actions\/create-github-app-token@[0-9a-f]{40} # v\d+\.\d+\.\d+/)
  assert.match(y, /^concurrency:\n {2}group: robot-promote\n {2}cancel-in-progress: false$/m)
  assert.ok(y.includes('node scripts/robot-promote.mjs > "$RUNNER_TEMP/promo.json"'))
})

test('promotion : refus et erreurs alertent par une issue [robot-refus] assignée, sans recopier l’erreur brute', () => {
  const y = promoteYml()
  assert.ok(y.includes('[robot-refus]'))
  assert.ok(y.includes('--assignee cobranian'))
  assert.match(y, /select\(\.result == "refused" or \.result == "error"\)/)
  assert.match(y, /--author app\/github-actions/, 'dédoublonnée sur les issues du robot seul')
  assert.doesNotMatch(y, /\.error\b/, 'le texte brut de l’erreur reste au log')
  assert.match(y, /\.result == "conflict"/)
  // La promotion elle-même en échec alerte aussi, puis laisse le run rouge.
  assert.match(y, /PROMO: \$\{\{ steps\.promo\.outcome \}\}/)
  assert.ok(y.includes('promotion en échec (voir le log)') || y.includes('Promotion en échec (voir le log)'))
  // always() seul : un job arrivé à timeout-minutes compte comme annulé.
  assert.match(y, /- name: Alerter \(issue \[robot-refus\]\)\n {8}if: always\(\)\n/)
  assert.match(y, /\[ -z "\$echec" \]\s*$/)
})

// Sans l'App, le jeton GITHUB_TOKEN fait le travail d'aujourd'hui (R2).
test('jeton de l’App : facultatif tant que PROMOTION_APP_ID est vide', () => {
  for (const f of files) {
    const y = read(f)
    for (const m of y.matchAll(/- name: [^\n]*\n {8}id: app\n {8}if: ([^\n]+)\n {8}uses: actions\/create-github-app-token@/g)) {
      assert.match(m[1], /vars\.PROMOTION_APP_ID != ''/, f)
    }
    if (y.includes('create-github-app-token')) assert.ok(/id: app\n {8}if: [^\n]*vars\.PROMOTION_APP_ID != ''/.test(y), f)
    for (const m of y.matchAll(/steps\.app\.outputs\.token(.{0,20})/g)) assert.match(m[1], /^ \|\| github\.token/, `${f} : repli GITHUB_TOKEN`)
  }
})

test('PROMOTION_APP_KEY n’apparaît que dans les workflows sur ubuntu-latest', () => {
  let vus = 0
  for (const f of files) {
    const y = read(f)
    if (!y.includes('PROMOTION_APP_KEY')) continue
    vus++
    for (const r of runsOn(y)) assert.equal(r, 'ubuntu-latest', `${f} : ${r}`)
  }
  assert.ok(vus >= 5, `${vus} workflows`)
})

// Un « : » suivi d'une espace dans un scalaire YAML nu (sans guillemets ni
// bloc `>-` / `|`) le coupe en clé : le workflow ENTIER devient invalide, et
// rien ne le dit avant que GitHub refuse de le lancer. Payé pendant ce
// chantier : `startsWith(…, 'robot: ')` sur la ligne `if:` de hourly.yml.
test('aucun scalaire YAML nu ne contient « : »', () => {
  for (const f of files) {
    read(f)
      .split('\n')
      .forEach((l, i) => {
        if (/^\s*#/.test(l)) return
        const m = l.match(/^\s*(?:- )?[A-Za-z0-9_-]+: (.+)$/)
        if (!m) return
        const v = m[1].replace(/\s+#\s.*$/, '')
        if (/^["'>|{[&*!]/.test(v)) return
        assert.doesNotMatch(v, /: |:$/, `${f}:${i + 1} : ${l.trim()}`)
      })
  }
})

// Les workflows sont du code qui porte les secrets : une PR qui en modifie un
// est analysée chez GitHub (jamais sur la maison) par actionlint et zizmor,
// dont les versions — et l'empreinte du binaire — sont épinglées.
test('workflows-lint tourne sur les PR, chez GitHub, outils épinglés', () => {
  const y = read('workflows-lint.yml')
  assert.deepEqual(triggers(y), ['pull_request'])
  assert.match(y, /^ {4}paths:\n {6}- '\.github\/workflows\/\*\*'$/m)
  assert.deepEqual(runsOn(y), ['ubuntu-latest'])
  assert.match(y, /^permissions:\n {2}contents: read$/m, 'lecture seule')
  assert.match(y, /uses: actions\/checkout@[0-9a-f]{40} # v\d+\.\d+\.\d+/)
  assert.match(y, /ACTIONLINT_VERSION: \d+\.\d+\.\d+/)
  assert.match(y, /ACTIONLINT_SHA256: [0-9a-f]{64}/)
  assert.ok(y.includes('sha256sum -c'), 'empreinte du binaire vérifiée')
  // shellcheck épinglé lui aussi (pas celui de l'image), et branché sur actionlint.
  assert.match(y, /SHELLCHECK_VERSION: \d+\.\d+\.\d+/)
  assert.match(y, /SHELLCHECK_SHA256: [0-9a-f]{64}/)
  assert.equal((y.match(/sha256sum -c -/g) || []).length, 2, 'deux empreintes vérifiées')
  assert.match(y, /actionlint" -color -shellcheck="\$RUNNER_TEMP\/shellcheck-v\$\{SHELLCHECK_VERSION\}\/shellcheck"/)
  assert.doesNotMatch(y, /-shellcheck=(?:"")?(?:\s|$)|-ignore\b/, 'ni shellcheck coupé, ni exclusion globale')
  assert.match(y, /zizmor==\d+\.\d+\.\d+/)
  assert.match(y, /\bactionlint\b/)
  assert.doesNotMatch(y, /zizmor(?!==)\s+\.github|releases\/latest|@latest/, 'ni dernière version, ni zizmor non épinglé')
})

// Le déploiement n'attend plus la promotion : le snapshot pousse sans attendre,
// déploie, puis vérifie l'arrivée sur main à la fin (R15).
test('hourly : le snapshot pousse sans attendre et attend l’arrivée sur main en dernier', () => {
  const j = jobs(hourly).snapshot
  const commit = step('Commit refreshed data')
  assert.match(commit, /id: commit\b/)
  assert.ok(commit.includes('node scripts/robot-push.mjs --sans-attendre'), commit)
  assert.doesNotMatch(commit, /pull --rebase|for i in/, 'ni rebase ni boucle de reprise')
  const attente = step("Attendre l'arrivée de l'instantané sur main")
  assert.match(attente, /if: steps\.commit\.outputs\.branch != ''/)
  assert.match(attente, /timeout-minutes: 15\b/)
  assert.ok(attente.includes('node scripts/robot-push.mjs --attendre "$BRANCH" "$SHA"'))
  assert.match(attente, /BRANCH: \$\{\{ steps\.commit\.outputs\.branch \}\}/)
  // Après tout le travail (déploiement, sonde, IndexNow…), juste avant le signal.
  const noms = etapes(j).map((e) => (e.match(/^name: (.+)$/m) || [])[1]).filter(Boolean)
  assert.equal(noms.at(-1), 'Signal « robot vivant »')
  assert.equal(noms.at(-2), "Attendre l'arrivée de l'instantané sur main")
  assert.ok(noms.indexOf('Build') < noms.indexOf('Deploy to Firebase Hosting'))
  assert.ok(noms.indexOf('Deploy to Firebase Hosting') < noms.indexOf("Attendre l'arrivée de l'instantané sur main"))
})

// Un refus (code 2) se répéterait à l'identique : seuls conflit/timeout reprennent.
test('aucune reprise de robot-push sur un refus', () => {
  for (const f of ['hourly.yml', 'video.yml']) {
    const y = read(f)
    for (const m of y.matchAll(/for [i_] in [^\n]*; do\n([\s\S]*?)\n\s*done/g)) {
      if (!m[1].includes('robot-push.mjs')) continue
      assert.match(m[1], /if node scripts\/robot-push\.mjs; then[\s\S]*?else\s+rc=\$\?/, `${f} : code de sortie lu`)
      assert.match(m[1], /"\$rc" = 2 \]/, `${f} : sortie sur refus`)
    }
  }
  assert.ok(read('../../scripts/robot-push.mjs').includes('const CODES = { promoted: 0, refused: 2, timeout: 3 }'))
})

// La suite de tests tourne sous Linux à chaque PR : sinon le premier passage
// Linux d'un test serait le job horaire de production (R13).
test('tests.yml : npm test sur chaque PR vers main, chez GitHub, en lecture seule', () => {
  const y = read('tests.yml')
  assert.deepEqual(triggers(y), ['pull_request'])
  assert.match(y, /^ {2}pull_request:\n {4}branches: \[main\]$/m)
  assert.deepEqual(runsOn(y), ['ubuntu-latest'])
  assert.match(y, /^permissions:\n {2}contents: read$/m)
  assert.match(y, /uses: actions\/checkout@[0-9a-f]{40} # v\d+\.\d+\.\d+\n {8}with:\n {10}persist-credentials: false/)
  assert.match(y, /uses: actions\/setup-node@[0-9a-f]{40} # v\d+\.\d+\.\d+/)
  const nodeHoraire = hourly.match(/node-version: (\d+)/)[1]
  assert.match(y, new RegExp(`node-version: ${nodeHoraire}\\b`), 'même Node que le job horaire')
  assert.match(y, /- run: npm ci\n/)
  assert.match(y, /run: npm test\n?$/m)
  assert.doesNotMatch(y, /secrets\.|git config --global/, 'ni secret, ni identité git qui masquerait le job horaire')
})
