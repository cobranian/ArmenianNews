// Les workflows ne s'exécutent pas en test ; on garde ici les trois règles
// dont l'oubli ne se verrait qu'en production.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { SHORT_DRAFTED_MARK } from '../scripts/lib/culture-short.mjs'
import { SHORT_IMAGE_REFETCHED_MARK } from '../scripts/lib/culture-short-credits.mjs'

const FILES = ['articles.yml', 'articles-translate.yml', 'articles-check.yml', 'articles-closed.yml', 'articles-publish.yml', 'articles-revise.yml', 'articles-ideas.yml', 'articles-backfill.yml']
// Fins de ligne normalisées : sous Windows (core.autocrlf), git extrait les
// workflows en CRLF, et les motifs multilignes ne verraient plus rien.
const read = async (f) =>
  (await readFile(new URL(`../.github/workflows/${f}`, import.meta.url), 'utf-8')).replace(/\r\n/g, '\n')

for (const f of FILES) {
  test(`${f} : aucun secret Firebase`, async () => {
    assert.doesNotMatch(await read(f), /FIREBASE/)
  })
  test(`${f} : aucune donnée non fiable interpolée dans un run:`, async () => {
    const y = await read(f)
    const runs = [...y.matchAll(/run: \|\n((?:\s{10,}.*\n?)+)/g)].map((m) => m[1]).join('\n')
    assert.doesNotMatch(runs, /\$\{\{\s*(github\.event\.pull_request\.(title|body|head\.ref)|github\.event\.comment\.body|github\.event\.issue\.(title|body)|github\.head_ref|steps\.[^}]*outputs\.(title|branch))/)
  })
}

test('traduction : rebase avant le push (un relecteur a pu pousser entre-temps)', async () => {
  const y = await read('articles-translate.yml')
  assert.match(y, /pull --rebase origin "\$BRANCH"/)
  assert.ok(y.indexOf('pull --rebase') < y.indexOf('git push origin "HEAD:$BRANCH"'), 'rebase avant le push')
  assert.match(y, /rebase --abort/)
})

test('articles-revise.yml : OWNER et /corrige exigés dans le if', async () => {
  const y = await read('articles-revise.yml')
  const m = y.match(/^ {4}if: >-\n((?: {6}.*\n)+)/m)
  assert.ok(m, 'if: du job')
  const cond = m[1]
  assert.match(cond, /github\.event\.issue\.pull_request/)
  assert.match(cond, /github\.event\.comment\.author_association == 'OWNER'/)
  assert.match(cond, /startsWith\(github\.event\.comment\.body, '\/corrige'\)/)
  assert.doesNotMatch(cond, /\|\|/, 'aucune alternative qui contournerait la garde')
  assert.match(y, /issue_comment:\n\s+types: \[created\]/)
  assert.match(y, /cancel-in-progress: false/)
  // Le corps du commentaire n'atteint le script que par env: puis fichier.
  assert.match(y, /COMMENT: \$\{\{ github\.event\.comment\.body \}\}/)
  assert.match(y, /culture\/\*\)/, 'branche culture/ seulement')
  assert.match(y, /"OPEN"/, 'PR ouverte seulement')
})

test('articles-revise.yml : concurrence au niveau du job, pas du workflow', async () => {
  const y = await read('articles-revise.yml')
  // Au niveau du workflow, n'importe quel commentaire (job ensuite sauté par
  // le if:) entrerait dans le groupe et évincerait un /corrige en attente.
  assert.doesNotMatch(y, /^concurrency:/m)
  const job = y.slice(y.indexOf('\n  revise:\n'))
  assert.match(job, /^ {4}concurrency:\n {6}group: culture-revise-\$\{\{ github\.event\.issue\.number \}\}\n {6}cancel-in-progress: false$/m)
})

test('articles-revise.yml : la réponse part dans une dernière étape always()', async () => {
  const y = await read('articles-revise.yml')
  const last = y.slice(y.lastIndexOf('      - name:'))
  assert.match(last, /if: always\(\)/)
  assert.match(last, /gh pr comment "\$PR" --body-file "\$RUNNER_TEMP\/reply\.md"/)
  assert.ok(y.indexOf('git push origin') < y.lastIndexOf('      - name:'), 'le push précède l’étape de réponse')
})

test('articles-revise.yml : rebase avant push', async () => {
  const y = await read('articles-revise.yml')
  assert.match(y, /pull --rebase origin "\$BRANCH"/)
  assert.ok(y.indexOf('pull --rebase') < y.indexOf('git push origin "HEAD:$BRANCH"'), 'rebase avant le push')
  assert.match(y, /rebase --abort/)
})

test('articles-ideas.yml : OWNER exigé, pas sur une PR, titre exact, /ajoute ou /rejette', async () => {
  const y = await read('articles-ideas.yml')
  const m = y.match(/^ {4}if: >-\n((?: {6}.*\n)+)/m)
  assert.ok(m, 'if: du job')
  const cond = m[1]
  assert.match(cond, /!github\.event\.issue\.pull_request &&/)
  assert.match(cond, /github\.event\.issue\.title == 'Culture : idées de sujets' &&/)
  // Dépôt public : une issue homonyme d'un tiers porterait un JSON fabriqué.
  assert.match(cond, /github\.event\.issue\.user\.login == 'github-actions\[bot\]' &&/)
  assert.match(cond, /github\.event\.comment\.author_association == 'OWNER' &&/)
  assert.match(cond, /\(startsWith\(github\.event\.comment\.body, '\/ajoute'\) \|\| startsWith\(github\.event\.comment\.body, '\/rejette'\)\)/)
  // Le seul || est celui des deux commandes, entre parenthèses : aucune
  // alternative ne contourne les gardes.
  assert.equal(cond.match(/\|\|/g).length, 1)
  assert.match(y, /issue_comment:\n\s+types: \[created\]/)
  assert.doesNotMatch(y, /^concurrency:/m, 'concurrence au niveau du job')
  assert.match(y.slice(y.indexOf('\n  ideas:\n')), /^ {4}concurrency:\n {6}group: culture-ideas\n {6}cancel-in-progress: false$/m)
  assert.match(y, /^permissions:\n {2}contents: write\n {2}issues: write\n\n/m)
  assert.match(y, /COMMENT: \$\{\{ github\.event\.comment\.body \}\}/)
  // Le corps est relu APRÈS l'attente du groupe : celui de l'événement daterait
  // d'avant le /ajoute précédent.
  assert.match(y, /gh issue view "\$ISSUE" --json body/)
  assert.match(y, /ref: main/)
})

test('articles-ideas.yml : commit sur main par la boucle rebase/push, puis issue, réponse always()', async () => {
  const y = await read('articles-ideas.yml')
  assert.match(y, /git commit -m "Culture : sujets ajoutés depuis les idées"/)
  assert.match(y, /for i in 1 2 3; do\n\s+git pull --rebase origin main && git push origin HEAD:main/)
  assert.ok(y.indexOf('git push origin HEAD:main') < y.indexOf('gh issue edit "$ISSUE" --body-file'), 'sujets.json sur main avant de réécrire l’issue')
  const last = y.slice(y.lastIndexOf('      - name:'))
  assert.match(last, /if: always\(\)/)
  assert.match(last, /gh issue comment "\$ISSUE" --body-file "\$RUNNER_TEMP\/reply\.md"/)
  assert.match(last, /gh issue close "\$ISSUE"/)
  // « issue fermée » n'est écrit qu'une fois la fermeture réussie, et la
  // réponse part après.
  assert.match(last, /if gh issue close "\$ISSUE"; then\n\s+printf '%s\\n' "Plus aucune idée en attente : issue fermée\."/)
  assert.ok(last.indexOf('gh issue close') < last.indexOf('gh issue comment'), 'fermeture avant la réponse')
  // Pas d'attente inutile après le dernier essai.
  assert.match(y, /\[ "\$i" -lt 3 \] && sleep 10/)
  assert.match(y, /👀 absent/, 'commande perdue documentée')
})

test('articles.yml : seule une issue d’idées DU ROBOT compte comme ouverte', async () => {
  const y = await read('articles.yml')
  assert.match(y, /gh issue list --state open --author app\/github-actions --search 'in:title "Culture : idées de sujets"'/)
})

test('culture-draft : --out-body par défaut hors du dépôt', async () => {
  const src = await readFile(new URL('../scripts/culture-draft.mjs', import.meta.url), 'utf-8')
  assert.match(src, /'out-body': \{ type: 'string', default: path\.join\(tmpdir\(\), 'culture-body\.md'\) \}/)
})

test('les robots publient le statut culture-check eux-mêmes', async () => {
  for (const f of ['articles.yml', 'articles-translate.yml', 'articles-revise.yml']) assert.match(await read(f), /statuses\/.*context=culture-check/s, f)
})

// La décision de publier ne doit dépendre ni du contains() du if: (qui voit
// la section du robot), ni du code de la branche relue (une branche ouverte
// avant le correctif en garde l'ancien) : elle lit le module de la BASE.
test('articles-publish.yml : la case est contrôlée par le code de la base, avant tout', async () => {
  const y = await read('articles-publish.yml')
  const gate = y.indexOf('git show FETCH_HEAD:scripts/lib/culture-checkbox.mjs')
  assert.ok(gate > 0)
  assert.match(y, /git fetch --no-tags --depth=1 origin "\$GITHUB_BASE_REF"/)
  // Corps passé en JSON (F7) : un octet NUL ne tronque pas la variable.
  assert.match(y, /BODY_JSON: \$\{\{ toJSON\(github\.event\.pull_request\.body\) \}\}/)
  assert.match(y, /factsChecked\(JSON\.parse\(process\.env\.BODY_JSON\)\)/)
  assert.ok(gate < y.indexOf('npm ci'), 'avant npm ci')
  assert.ok(gate < y.indexOf('scripts/culture-check.mjs'), 'avant la traduction')
  assert.ok(gate < y.indexOf('gh pr merge'), 'avant la fusion')
  assert.doesNotMatch(y.slice(gate - 600, gate + 600), /continue-on-error/)
  // Lu seul par git show : un import le rendrait inutilisable.
  const src = await readFile(new URL('../scripts/lib/culture-checkbox.mjs', import.meta.url), 'utf-8')
  assert.doesNotMatch(src, /^\s*import\b|\bimport\s*\(|^\s*export\s+[^\n]*\bfrom\s+['"]/m)
})

test('articles.yml : cron quotidien 0 3 * * *', async () => {
  const y = await read('articles.yml')
  assert.match(y, /cron: '0 3 \* \* \*'/)
  assert.doesNotMatch(y, /cron: '0 6 \* \* 1'/)
  assert.match(y, /^name: Culture — brouillon quotidien$/m)
})

// Du 7 au 13 déc. 2026 : PR refusée une nuit, branche restée, push refusé les
// six suivantes. La branche poussée par le job repart avec lui.
test('articles.yml : une PR refusée ne laisse pas de branche orpheline', async () => {
  const y = await read('articles.yml')
  assert.match(y, /if ! gh pr create [^\n]+; then\n\s+git push origin --delete "culture\/\$SLUG" \|\| true\n\s+exit 1\n/)
})

test('articles.yml : idées seulement sans issue ouverte (--ideas-open)', async () => {
  const y = await read('articles.yml')
  assert.match(y, /gh issue list --state open --author app\/github-actions --search 'in:title "Culture : idées de sujets"'/)
  assert.match(y, /--ideas-open/)
  assert.match(y, /if: steps\.draft\.outputs\.ideas == '1'/)
  assert.doesNotMatch(y, /outputs\.issue/)
  const src = await readFile(new URL('../scripts/culture-draft.mjs', import.meta.url), 'utf-8')
  assert.match(src, /'ideas-open': \{ type: 'boolean'/)
  assert.match(src, /'out-ideas': \{ type: 'string', default: path\.join\(tmpdir\(\), 'culture-ideas\.md'\) \}/)
})

// Scan sécurité du 31 oct. 2026 (F1) : deux PR de fork nommées culture/*
// remplissaient la file de relecture et bloquaient chaque brouillon.
test('articles.yml : les PR de forks ne comptent pas dans la file de relecture', async () => {
  const y = await read('articles.yml')
  const line = y.split('\n').find((l) => l.includes('gh pr list') && l.includes('open.json'))
  assert.ok(line, 'étape « Branches des PR ouvertes » introuvable')
  assert.match(line, /select\(\.isCrossRepository == false\)/)
  assert.doesNotMatch(line, /--author/, 'les PR de correction ouvertes à la main doivent compter')
})

// Revue du 20 nov. 2026 : un short.fr.json absent du brouillon est rédigé À LA
// PUBLICATION (culture-translate). La case « Faits vérifiés » ne l'a pas
// approuvé : la fusion attend un second geste, et la fusion à la main ne rend
// pas de vidéo. La marque relie trois fichiers ; un seul renommé, et le texte
// partirait sur YouTube sans relecture, sans qu'aucun contrôle ne tombe.
test('texte de vidéo rédigé à la publication : la fusion attend, la fusion à la main ne rend rien', async () => {
  const src = (await readFile(new URL('../scripts/culture-translate.mjs', import.meta.url), 'utf-8')).replace(/\r\n/g, '\n')
  assert.match(src, /\$\{SHORT_DRAFTED_MARK\}/)
  // Seul un short.fr.json ABSENT est rédigé ; présent, il n'est jamais réécrit.
  const writes = [...src.matchAll(/writeFile\(path\.join\(base, 'short\.fr\.json'\)/g)]
  assert.equal(writes.length, 1)
  const guard = src.lastIndexOf('if (frState.draft) {', writes[0].index)
  assert.ok(guard > 0 && !src.slice(guard, writes[0].index).includes('\n}\n'), 'l’écriture de short.fr.json doit rester sous « if (frState.draft) »')

  const pub = await read('articles-publish.yml')
  assert.ok(pub.includes(`grep -q "${SHORT_DRAFTED_MARK}"`))
  assert.match(pub, /shortdrafted=1/)
  assert.match(pub, /- name: Contrôle final, fusion, déploiement\n\s*if: steps\.prep\.outputs\.fallback != '1' && steps\.prep\.outputs\.shortdrafted != '1'/)

  const merged = (await readFile(new URL('../.github/workflows/articles-merged.yml', import.meta.url), 'utf-8')).replace(/\r\n/g, '\n')
  assert.ok(merged.includes(`grep -q "${SHORT_DRAFTED_MARK}"`))
  assert.match(merged, /if \[ -z "\$drafted" \](?: && \[ -z "\$imgheld" \])?; then gh workflow run video\.yml/)
})

// Le résumé n'est écrit qu'à la fin de culture-translate : un passage qui
// meurt après avoir écrit short.fr.json n'en laisse aucun, donc aucune marque.
// La retenue doit aussi se décider sur l'état du fichier (avant / après).
test('texte de vidéo rédigé : la retenue se décide aussi sur le fichier, pas seulement sur le résumé', async () => {
  const pub = await read('articles-publish.yml')
  assert.match(pub, /short_avant=; \[ -f "\$SHORT_FR" \] && short_avant=1/)
  assert.ok(pub.indexOf('short_avant=;') < pub.indexOf('node scripts/culture-translate.mjs'), 'mesuré avant la traduction')
  assert.match(pub, /if \[ -z "\$short_avant" \] && \[ -f "\$SHORT_FR" \]; then\n\s*echo "shortdrafted=1"/)
  const merged = await read('articles-merged.yml')
  assert.ok(merged.indexOf('short_avant=;') < merged.indexOf('node scripts/culture-translate.mjs'), 'mesuré avant la traduction')
  assert.match(merged, /if \[ -z "\$short_avant" \] && \[ -f "\$D\/short\.fr\.json" \]; then drafted=1; fi/)
})

// Revue de sécurité du 5 déc. 2026 (F8) : une image de la vidéo remplacée à
// la main est relue sur Commons PENDANT la publication — ni elle ni son crédit
// n'ont été vus. Même retenue que le texte de vidéo rédigé à la publication ;
// la marque relie quatre fichiers, un seul renommé et elle partirait.
test('image de la vidéo relue à la publication : la fusion attend, la fusion à la main ne rend rien', async () => {
  const src = (await readFile(new URL('../scripts/culture-translate.mjs', import.meta.url), 'utf-8')).replace(/\r\n/g, '\n')
  assert.match(src, /refetchedImageLines\(shortSync\.refetched, SHORT_IMAGE_REFETCHED_MARK\)/)
  // Écrit avant la suite : un passage qui meurt plus loin garde sa marque.
  assert.ok(src.includes('if (shortSync.refetched.length && values.summary) await writeFile(values.summary'))

  const pub = await read('articles-publish.yml')
  assert.ok(pub.includes(`grep -q "${SHORT_IMAGE_REFETCHED_MARK}"`))
  assert.match(pub, /imagesrefetched=1/)
  assert.match(pub, /- name: Contrôle final, fusion, déploiement\n\s*if: .*steps\.prep\.outputs\.imagesrefetched != '1'/)

  const merged = await read('articles-merged.yml')
  assert.ok(merged.includes(`grep -q "${SHORT_IMAGE_REFETCHED_MARK}"`))
  assert.match(merged, /if \[ -z "\$drafted" \] && \[ -z "\$imgheld" \]; then gh workflow run video\.yml/)
})

// Une PR culture/* qui touche du code ne fusionne jamais d'elle-même, même
// cochée « Faits vérifiés » : le contrôle porte sur le commit exact qui
// tourne puis fusionne (compare base...SHA), avec le module de la BASE, et
// AVANT npm ci (un package.json de la PR exécuterait son code).
test('articles-publish contrôle les chemins avant de fusionner', async () => {
  const y = await read('articles-publish.yml')
  assert.ok(y.includes('git show FETCH_HEAD:scripts/robot-paths-check.mjs'), 'CLI lu sur la base')
  assert.ok(y.includes('git show FETCH_HEAD:scripts/lib/robot-paths.mjs'), 'liste lue sur la base')
  const npmCi = y.indexOf('- run: npm ci')
  assert.ok(y.indexOf('garde/scripts/robot-paths-check.mjs" --culture') > 0, 'liste de la culture')
  const premier = y.indexOf('bash -e "$RUNNER_TEMP/garde/verifier.sh" "$(git rev-parse HEAD)"')
  assert.ok(premier > 0 && premier < npmCi, 'commit relu jugé avant npm ci')
  const dernier = y.indexOf('bash -e "$RUNNER_TEMP/garde/verifier.sh" "$SHA"')
  const fusion = y.indexOf('GH_TOKEN="$MERGE_TOKEN" gh pr merge')
  assert.ok(dernier > npmCi && dernier < fusion, 'commit final rejugé juste avant la fusion')
  assert.ok(dernier < y.lastIndexOf('node scripts/culture-check.mjs'), 'avant le contrôle final (code de la branche)')
  assert.ok(y.slice(dernier, fusion).includes('SHA="$(git rev-parse HEAD)"') === false, 'le SHA jugé est celui fusionné')
  assert.ok(y.lastIndexOf('SHA="$(git rev-parse HEAD)"', dernier) > y.lastIndexOf('- name:', dernier), 'SHA pris dans la même étape')
  assert.match(y, /--match-head-commit "\$SHA"/)
  assert.match(y, /repos\/\$GITHUB_REPOSITORY\/compare\//)
  assert.match(y, /previous_filename/, 'un renommage compte aussi son ancien chemin')
  assert.match(y, /gh pr comment "\$PR" --body-file "\$RUNNER_TEMP\/hors-culture\.md"/)
})

// Une fusion faite avec le jeton de l'App déclenche `pull_request: closed` :
// articles-merged.yml ne doit répondre qu'aux fusions humaines (sinon vidéos
// rendues deux fois — 56 requêtes TTS par sujet sur un quota de 100/jour).
test('articles-merged : une fusion par un robot ne relance rien', async () => {
  const y = await read('articles-merged.yml')
  assert.match(y, /!endsWith\(github\.event\.pull_request\.merged_by\.login, '\[bot\]'\)/)
})

test('le jeton de l’App sert au push de main et à la fusion, jamais aux autres appels gh', async () => {
  for (const f of ['articles-closed.yml', 'articles-ideas.yml', 'articles-merged.yml']) {
    const y = await read(f)
    assert.match(y, /token: \$\{\{ steps\.app\.outputs\.token \|\| github\.token \}\}/, `${f} : checkout`)
    assert.match(y, /permission-contents: write/, f)
  }
  const p = await read('articles-publish.yml')
  // Le checkout de la branche relue garde GITHUB_TOKEN : un push de l'App y
  // déclencherait `synchronize`, donc une publication qui annule celle-ci.
  const co = p.slice(p.indexOf('actions/checkout@'), p.indexOf('\n      - ', p.indexOf('actions/checkout@')))
  assert.doesNotMatch(co, /token:/)
  assert.match(p, /GH_TOKEN="\$MERGE_TOKEN" gh pr merge/)
  assert.match(p, /MERGE_TOKEN: \$\{\{ steps\.app\.outputs\.token \|\| github\.token \}\}/)
  assert.match(p, /permission-pull-requests: write/)
})
