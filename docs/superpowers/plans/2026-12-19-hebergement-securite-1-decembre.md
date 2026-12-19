# Sécurité de l'hébergement — plan 1 (décembre 2026) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faire en décembre, avant tout achat de matériel, les étapes 0 à 2 de la conception : comptes de Nareg résistants à l'hameçonnage, PC de développement audité, et un robot qui ne peut plus écrire que des données sur `main` (branche de données vérifiée par GitHub).

**Architecture:** Les tâches 1 à 3 sont des séances guidées avec Nareg (Claude guide et vérifie, Nareg saisit ; aucun secret ne passe par Claude) et produisent un rapport daté dans `docs/securite/`. Les tâches 4 à 9 sont du code : chaque job du robot pousse ses commits sur une branche jetable `robot-data/<…>` et attend leur arrivée sur `main` ; un workflow `robot-promote.yml`, sur les machines de GitHub, fusionne ces branches seulement si le résultat ne touche que les dossiers de données, avec l'identité d'une GitHub App, seule autorisée par le ruleset à faire avancer `main`.

**Tech Stack:** Node 22 (`node:test`, `node:child_process` → `git`), GitHub Actions (actions épinglées par SHA), `gh` CLI, GitHub Apps et rulesets, PowerShell 5.1 (audit du PC).

**Spec:** `docs/superpowers/specs/2026-12-19-hebergement-securite-design.md` (révise `2026-12-18-hebergement-maison-infomaniak-design.md`).

**Hors de ce plan** (plans 2 et 3, écrits à l'arrivée du matériel, en janvier) : VPS OVHcloud et ses tests, mini-PC (hôte, image, VM jetables Incus), sonde d'intégrité et alertes, tests des règles de la base des salles, test professionnel, DNS.

## Global Constraints

- Claude ne voit **jamais** un mot de passe, un code TOTP, une clé privée ou un code de récupération : Nareg saisit, Claude vérifie le résultat (`gh secret set` lit un fichier ou l'entrée standard, jamais un argument affiché).
- Tests d'intrusion **uniquement** sur les comptes, machines et dépôt de Nareg, avec son accord à chaque séance.
- Actions GitHub **épinglées par SHA** (règle du dépôt) ; `main` jamais forcé ni supprimé.
- Aucun déploiement lancé à la main depuis ce PC (`jamais-executer-deploiement-local`).
- Dossiers de données que le robot a le droit de faire entrer dans `main`, et extensions permises (mesuré : les commits `github-actions` des 30 derniers jours ne touchent rien d'autre) :
  - `src/data/` : `.json`, `.md`, `.webp`, `.jpg`, `.jpeg`, `.png`
  - `public/cc/`, `public/da/` : `.webp`, `.jpg`, `.jpeg`, `.png`, `.gif`
  - une suppression est permise sous ces trois dossiers quelle que soit l'extension.
- Branche du robot : préfixe `robot-data/` ; refusée : étiquette (tag) `robot-refuse/<suite du nom>`.
- Alerte = issue GitHub assignée à `cobranian`, titre marqué `[robot-refus]`, dédoublonnée comme `[prerender-down]` (notification Android par l'application GitHub).
- Rapports de séance : `docs/securite/AAAA-MM-JJ-<étape>.md`, **sans aucun secret**, chaque test avec son témoin.
- Toujours écrire à Nareg en français.

## Review Focus

1. **Deux jobs du robot poussent en même temps** (snapshot et social tournent dans des groupes de concurrence différents) : aucun des deux commits ne doit être perdu, et le registre social doit être sur `main` **avant** l'envoi. → `test/robot-push.test.mjs` « deux branches poussées ensemble arrivent toutes deux sur main ».
2. **GitHub ne garde qu'un run en attente par groupe de concurrence** : un run de promotion écarté ne doit pas laisser une branche orpheline. → chaque run de promotion traite **toutes** les branches `robot-data/*` en attente, de la plus ancienne à la plus récente ; test « un seul passage promeut trois branches ».
3. **Un fichier HTML ou JS glissé dans `public/cc/`** serait servi sous armenieinfo.ch (page d'hameçonnage à notre nom) : refusé par l'extension, pas seulement par le dossier. → test « `public/cc/x.html` refusé ».
4. **Un commit de fusion piégé** (le robot fusionne `main` dans sa branche et modifie un script « en résolvant ») : le contrôle porte sur le **résultat de la fusion comparé à `main`**, pas sur la liste des commits. → test « fusion qui altère scripts/x.mjs refusée ».
5. **Une PR `culture/*` qui touche du code** et que Nareg coche « Faits vérifiés » : `articles-publish.yml` ne doit fusionner que si la PR reste sous `src/data/culture/`. → test dans `test/culture-workflows.test.mjs` + contrôle dans le workflow.

---

### Task 1: Étape 0 — les comptes de Nareg (séance guidée)

**Files:**
- Create: `docs/securite/2026-12-XX-comptes.md` (date du jour de la séance)

**Interfaces:**
- Produces: la liste des comptes et leur second facteur, lue par la tâche 3 et la procédure de secours (tâche 9).

- [ ] **Step 1: Inventaire.** Avec Nareg, dresser dans le rapport la table `compte | critique ? | second facteur avant | après`. Comptes critiques fixés par la conception : Google, GitHub, Infomaniak, OVHcloud (à créer en janvier, noté « à faire »), Cloudflare, Meta. Secondaires au minimum : Buttondown, Bluesky, Telegram, LinkedIn, Proton, OpenRouter, Tailscale (s'il a son propre compte).
- [ ] **Step 2: Achat** par Nareg de deux clés FIDO2 avec NFC (compatibles Android). Le plan attend leur arrivée ; les étapes 3 à 6 ont lieu clés en main.
- [ ] **Step 3: Enrôlement des comptes critiques, dans l'ordre Google → GitHub → Infomaniak → Cloudflare → Meta.** Pour chacun : ajouter les **deux** clés ; imprimer les codes de récupération (rangés avec la clé de secours) ; retirer le SMS ; désactiver le TOTP là où la clé suffit, sinon le déplacer dans Aegis ; supprimer l'entrée TOTP du KeePass ; revoir les sessions actives et les applications tierces autorisées. Google : activer le **Programme Protection Avancée**. Si un service refuse les clés physiques, le noter (« TOTP dans Aegis »).
- [ ] **Step 4: Comptes secondaires** : codes TOTP déplacés du KeePass vers Aegis (Android), entrée TOTP supprimée du KeePass.
- [ ] **Step 5: Alerte de budget Google Cloud** sur le compte de facturation du projet `armenie-info` (seuil : 5 CHF/mois, alerte à 50 %, 90 %, 100 % vers l'adresse lue sur le téléphone). Aucune coupure automatique (décision de la conception).
- [ ] **Step 6: Tests 0, avec témoins.** Pour chaque compte critique, depuis une fenêtre de navigation privée : connexion avec mot de passe seul → **refusée** (la clé est exigée) ; Nareg confirme qu'aucun SMS n'est proposé. Témoin : la même connexion **avec** la clé réussit. Vérifier dans le KeePass qu'aucune entrée ne porte encore de champ TOTP (KeePassXC : colonne « TOTP » vide).
- [ ] **Step 7: Rapport et commit.** Le rapport liste comptes, résultats et écarts, sans aucun secret.

```bash
git add docs/securite/
git commit -m "docs(securite): étape 0, comptes passés aux clés physiques"
```

### Task 2: Étape 1 — audit du PC de développement (séance guidée)

**Files:**
- Create: `docs/securite/2026-12-XX-pc-dev.md`

- [ ] **Step 1: Démarrage et services** (lecture seule) : `Get-CimInstance Win32_StartupCommand`, `Get-ScheduledTask | ? State -ne Disabled | ? TaskPath -notlike '\Microsoft\*'`, `Get-Service | ? StartType -eq Automatic` hors éditeurs connus. Chaque inconnu est montré à Nareg, qui décide.
- [ ] **Step 2: Extensions des navigateurs** : lister celles de Chrome et Edge (dossiers `Extensions` des profils, noms lus dans les `manifest.json`), y compris les profils `.cache/` des scrapes. Nareg retire celles qu'il n'utilise plus.
- [ ] **Step 3: Accès en clair** : présence (jamais le contenu) de `~/.ssh/*` (clé sans phrase de passe : `ssh-keygen -y -P "" -f <clé>` qui réussit = **écart**), jetons `firebase`, `wrangler`, `gh` (`gh auth status`), fichiers `.env*` sous `Documents\Claude code` (`git check-ignore` depuis chaque dépôt pour vérifier qu'ils ne sont pas suivis), historique PowerShell (`(Get-PSReadLineOption).HistorySavePath`) cherché pour `token|secret|password|key=` (lignes signalées par numéro, jamais affichées).
- [ ] **Step 4: Corrections avec Nareg** : phrase de passe ajoutée aux clés SSH (`ssh-keygen -p -f <clé>`, saisie par Nareg) ; `firebase logout` et `wrangler logout` si aucun usage local ne les exige (le déploiement ne se fait jamais d'ici) ; lignes sensibles retirées de l'historique ; extensions retirées.
- [ ] **Step 5: Windows** : `Get-MpComputerStatus` (protection en temps réel, signatures à jour), analyse complète lancée ; mises à jour Windows à jour ; état du « chiffrement de l'appareil » (`manage-bde -status C:` en administrateur, ou Paramètres → Confidentialité et sécurité) ; comptes locaux (`Get-LocalGroupMember Administrators`) — recommander un compte quotidien sans droits d'administrateur, décision à Nareg.
- [ ] **Step 6: Tests 1, avec témoins** : refaire l'étape 3 → zéro écart ; témoin : `ssh-keygen -y -P "" -f <clé>` **échoue** désormais (phrase de passe exigée).
- [ ] **Step 7: Rapport et commit.**

```bash
git add docs/securite/
git commit -m "docs(securite): étape 1, PC de développement audité"
```

### Task 3: Étape 2 — le jeton des runners jetables (décision écrite)

**Files:**
- Create: `docs/securite/2026-12-XX-jeton-runners.md`

- [ ] **Step 1: Lire la documentation actuelle** de GitHub (Context7 ou docs.github.com) : permission exigée par `POST /repos/{owner}/{repo}/actions/runners/generate-jitconfig` pour un jeton à grain fin et pour une GitHub App ; existence de la permission « Self-hosted runners » au niveau d'un dépôt personnel ou seulement d'une organisation.
- [ ] **Step 2: Mesure réelle** : créer avec Nareg un jeton à grain fin limité à ArmenianNews avec la plus petite permission annoncée, appeler l'API (`gh api -X POST …/generate-jitconfig` avec un nom et un label `essai`), noter le code HTTP, puis supprimer le runner créé (`gh api -X DELETE …/actions/runners/<id>`) et révoquer le jeton.
- [ ] **Step 3: Décision écrite** : soit « dépôt personnel suffisant, permission X », soit « passage en organisation nécessaire », avec la liste de ce que le passage toucherait (secrets et variables, Worker `hourly-trigger` et son `GH_TOKEN`, URL des workflows dans les scripts, GitHub App de la tâche 7). Le passage lui-même, s'il est nécessaire, est une tâche du plan 3.
- [ ] **Step 4: Commit.**

```bash
git add docs/securite/
git commit -m "docs(securite): étape 2, droits du jeton des runners jetables"
```

### Task 4: Liste blanche des chemins du robot

**Files:**
- Create: `scripts/lib/robot-paths.mjs`
- Test: `test/robot-paths.test.mjs`

**Interfaces:**
- Produces:
  - `ROBOT_ALLOW: Record<string, string[]>` — dossier (avec `/` final) → extensions permises (minuscules, avec point), valeurs de « Global Constraints ».
  - `CULTURE_ALLOW: Record<string, string[]>` — `{ 'src/data/culture/': ['.json', '.md', '.webp', '.jpg', '.jpeg', '.png'] }`.
  - `checkPaths(changes: Array<{ status: 'A'|'M'|'D'|'R'|'C'|'T', path: string, from?: string }>, allow = ROBOT_ALLOW): { ok: boolean, refused: string[] }` — `refused` liste les chemins fautifs, triés.

- [ ] **Step 1: Écrire les tests**, en tête le commentaire d'invariant (convention du dépôt) :

```js
import { checkPaths, ROBOT_ALLOW, CULTURE_ALLOW } from '../scripts/lib/robot-paths.mjs'
test('données permises', () => {
  assert.deepEqual(checkPaths([{ status: 'M', path: 'src/data/news.json' }, { status: 'A', path: 'public/cc/a.webp' }, { status: 'A', path: 'public/da/b.JPG' }]), { ok: true, refused: [] })
})
test('code refusé', () => {
  assert.deepEqual(checkPaths([{ status: 'M', path: 'scripts/scrape.mjs' }, { status: 'M', path: '.github/workflows/hourly.yml' }]).refused, ['.github/workflows/hourly.yml', 'scripts/scrape.mjs'])
})
test('public/cc/x.html refusé (servi sous le domaine)', () => {
  assert.equal(checkPaths([{ status: 'A', path: 'public/cc/x.html' }]).ok, false)
})
test('src/data/x.js refusé', () => { assert.equal(checkPaths([{ status: 'A', path: 'src/data/x.js' }]).ok, false) })
test('suppression permise sous un dossier de données', () => { assert.equal(checkPaths([{ status: 'D', path: 'src/data/old.bin' }]).ok, true) })
test('renommage : les deux chemins comptent', () => {
  assert.equal(checkPaths([{ status: 'R', from: 'scripts/a.mjs', path: 'src/data/a.json' }]).ok, false)
})
test('traversée et préfixe trompeur refusés', () => {
  assert.equal(checkPaths([{ status: 'A', path: 'src/data/../../scripts/x.json' }]).ok, false)
  assert.equal(checkPaths([{ status: 'A', path: 'src/database/x.json' }]).ok, false)
})
test('culture : hors de src/data/culture refusé', () => {
  assert.equal(checkPaths([{ status: 'M', path: 'src/data/news.json' }], CULTURE_ALLOW).ok, false)
})
```

- [ ] **Step 2: Lancer** `node --test test/robot-paths.test.mjs` → FAIL (module absent).
- [ ] **Step 3: Implémenter** `checkPaths` dans `scripts/lib/robot-paths.mjs` : un chemin contenant un segment `..` ou commençant par `/` est refusé ; dossier = plus long préfixe de `allow` ; extension comparée en minuscules ; pour `R`/`C`, `from` est contrôlé comme une suppression.
- [ ] **Step 4: Lancer** `node --test test/robot-paths.test.mjs` → PASS.
- [ ] **Step 5: Commit.**

```bash
git add scripts/lib/robot-paths.mjs test/robot-paths.test.mjs
git commit -m "feat(robot): liste blanche des chemins que le robot peut faire entrer dans main"
```

### Task 5: La promotion des branches du robot

**Files:**
- Create: `scripts/robot-promote.mjs` (module + CLI)
- Test: `test/robot-promote.test.mjs`

**Interfaces:**
- Consumes: `checkPaths`, `ROBOT_ALLOW` (tâche 4).
- Produces: `promote({ cwd: string, remote = 'origin', main = 'main', prefix = 'robot-data/' }): Promise<Array<{ branch: string, result: 'merged' | 'refused' | 'conflict', refused?: string[] }>>`. CLI : `node scripts/robot-promote.mjs` (dans un clone de `main`, remote authentifié) ; écrit le tableau en JSON sur la sortie standard ; code de sortie 0 même en cas de refus (le workflow lit le JSON pour l'alerte).

- [ ] **Step 1: Écrire les tests**, sur des dépôts git temporaires (`mkdtemp`, un dépôt nu servant de remote, deux clones : « robot » et « promoteur » ; aucun réseau). Cas :
  - `une branche de données est fusionnée puis supprimée` : `result: 'merged'`, le commit du robot est ancêtre de `origin/main`, la branche n'existe plus sur le remote.
  - `une branche qui touche scripts/ est refusée` : `result: 'refused'`, `refused: ['scripts/x.mjs']`, `main` inchangé, branche supprimée, étiquette `robot-refuse/<suite>` présente sur le remote et pointant sur l'ancienne tête de branche.
  - `fusion qui altère un script refusée` : le robot fusionne `main` dans sa branche avec `--no-commit`, modifie `scripts/x.mjs`, valide → refusée.
  - `main avancé entre-temps (commit humain sur README) : fusion sans conflit, merged`.
  - `conflit sur un même JSON : conflict, main inchangé, branche gardée pour le passage suivant`.
  - `un seul passage promeut trois branches, de la plus ancienne à la plus récente` (date du commit de tête).
- [ ] **Step 2: Lancer** `node --test test/robot-promote.test.mjs` → FAIL.
- [ ] **Step 3: Implémenter `promote`.** Pour chaque branche `refs/remotes/<remote>/<prefix>*` (triées par date du commit de tête) : `git checkout -B <main> <remote>/<main>` ; `git merge --no-ff --no-commit <branche>` (conflit → `git merge --abort`, `conflict`) ; changements = `git diff --cached --name-status -M <remote>/<main>` analysés vers le format de `checkPaths` ; refus → `git merge --abort`, étiquette `robot-refuse/…` poussée, branche supprimée ; sinon `git commit --no-edit`, `git push <remote> HEAD:<main>`, branche supprimée. Messages de fusion : `robot: <branche>`. Jamais de `--force`.
- [ ] **Step 4: Lancer** `node --test test/robot-promote.test.mjs` → PASS.
- [ ] **Step 5: Commit.**

```bash
git add scripts/robot-promote.mjs test/robot-promote.test.mjs
git commit -m "feat(robot): promotion vérifiée des branches robot-data vers main"
```

### Task 6: Le robot pousse sur sa branche et attend

**Files:**
- Create: `scripts/robot-push.mjs` (module + CLI)
- Test: `test/robot-push.test.mjs`

**Interfaces:**
- Consumes: `promote` (tâche 5), dans les tests seulement, pour jouer le promoteur.
- Produces: `robotPush({ cwd: string, remote = 'origin', main = 'main', branch: string, timeoutMs = 300000, pollMs = 5000 }): Promise<'promoted' | 'refused' | 'timeout'>` ; `branchName(env = process.env): string` → `robot-data/${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}-${GITHUB_JOB}-${Date.now()}`. CLI : `node scripts/robot-push.mjs` pousse `HEAD`, sort en 0 sur `promoted`, 1 sinon, avec une ligne `✗ robot-push: <résultat>` sur l'erreur standard.

- [ ] **Step 1: Écrire les tests** (dépôts temporaires, promoteur simulé par un `setInterval` qui appelle `promote`) :
  - `promoted quand la promotion fusionne` ;
  - `refused quand la branche disparaît sans que le commit soit sur main` ;
  - `timeout sans promoteur` (`timeoutMs: 300`, `pollMs: 50`) ;
  - `deux branches poussées ensemble arrivent toutes deux sur main` (deux `robotPush` concurrents, chacun `promoted`, les deux fichiers présents sur `main`).
  - `branchName` : préfixe `robot-data/`, contient run id, attempt et job.
- [ ] **Step 2: Lancer** `node --test test/robot-push.test.mjs` → FAIL.
- [ ] **Step 3: Implémenter `robotPush`** : `git push <remote> HEAD:refs/heads/<branch>` ; boucle : `git fetch <remote> <main>` ; `git merge-base --is-ancestor <sha> <remote>/<main>` → `promoted` ; `git ls-remote --heads <remote> <branch>` vide et non ancêtre → `refused` ; au-delà de `timeoutMs` → `timeout`.
- [ ] **Step 4: Lancer** `node --test test/robot-push.test.mjs` → PASS.
- [ ] **Step 5: Commit.**

```bash
git add scripts/robot-push.mjs test/robot-push.test.mjs
git commit -m "feat(robot): pousser sur une branche robot-data et attendre main"
```

### Task 7: Workflows — promotion, poussées du robot, gardes

**Files:**
- Create: `.github/workflows/robot-promote.yml`, `scripts/robot-paths-check.mjs` (CLI : chemins sur l’entrée standard, `--culture` pour `CULTURE_ALLOW`, sortie 1 et chemins refusés sur l’erreur standard)
- Modify: `.github/workflows/hourly.yml` (poussées des lignes ~98, ~669, ~698, ~767, ~797 ; `if:` des jobs `snapshot`, `social`, `youtube`), `.github/workflows/video.yml:127,145`, `.github/workflows/newsletter.yml:75-76,94-95`, `.github/workflows/articles-closed.yml:40`, `.github/workflows/articles-ideas.yml:93`, `.github/workflows/articles-merged.yml:120`, `.github/workflows/articles-publish.yml:193` (contrôle des chemins + jeton de l'App)
- Test: `test/runner-config.test.mjs`, `test/culture-workflows.test.mjs`

**Interfaces:**
- Consumes: CLI de `robot-promote.mjs` et `robot-push.mjs`, `checkPaths`/`CULTURE_ALLOW`.
- Produces: variable de dépôt `PROMOTION_APP_ID`, secret `PROMOTION_APP_KEY` (posés par Nareg à l'étape 1).

- [ ] **Step 1: Nareg crée la GitHub App** « armenieinfo-promotion » (Paramètres → Developer settings → GitHub Apps) : pas de webhook ; permissions de dépôt **Contents: Read and write**, **Pull requests: Read and write**, **Metadata: Read** ; installée sur ArmenianNews **seul**. Puis : `gh variable set PROMOTION_APP_ID --body <id>` et `gh secret set PROMOTION_APP_KEY < <fichier .pem>`, fichier ensuite supprimé. Claude vérifie seulement `gh secret list` / `gh variable list`.
- [ ] **Step 2: Écrire les tests** dans `test/runner-config.test.mjs` :
  - `les jobs du robot ne tournent que depuis main` : tout job dont `runs-on` vaut `EXPR` a un `if:` contenant `github.ref == 'refs/heads/main'`.
  - `le robot ne pousse jamais main lui-même` : dans les fichiers de `ROBOT`, aucune ligne `git push` ; les poussées passent par `node scripts/robot-push.mjs`.
  - `la promotion tourne chez GitHub et exécute le code de main` : `robot-promote.yml` a `runs-on: ubuntu-latest` (littéral), se déclenche sur `push` `branches: ['robot-data/**']` et `workflow_dispatch`, son checkout a `ref: main`, il utilise `actions/create-github-app-token` épinglé par SHA, et son groupe de concurrence n'annule pas (`cancel-in-progress: false`).
  - `PROMOTION_APP_KEY n'apparaît que dans les workflows sur ubuntu-latest`.
  Dans `test/culture-workflows.test.mjs` : `articles-publish contrôle les chemins avant de fusionner` (appel `scripts/robot-paths-check.mjs --culture` ou équivalent avant `gh pr merge`).
- [ ] **Step 3: Lancer** `node --test test/runner-config.test.mjs test/culture-workflows.test.mjs` → FAIL.
- [ ] **Step 4: Écrire `robot-promote.yml`** : jeton de l'App ; checkout `ref: main`, `fetch-depth: 0`, avec ce jeton ; `node scripts/robot-promote.mjs > $RUNNER_TEMP/promo.json` ; pour chaque `refused`, issue `[robot-refus]` assignée à `cobranian` (dédoublonnée, corps : branche, chemins refusés, étiquette) ; pour chaque `conflict`, avertissement au log seulement (repris au passage suivant). `permissions: contents: read, issues: write`.
- [ ] **Step 5: Remplacer les poussées du robot** : chaque `git pull --rebase … && git push …` devient `git pull --rebase origin main && node scripts/robot-push.mjs`, en gardant boucles et messages actuels ; ajouter `github.ref == 'refs/heads/main'` aux `if:` des jobs du robot (en conjonction avec les conditions existantes). Les workflows `articles-*` sur `ubuntu-latest` qui poussent `main` reçoivent le jeton de l'App (`actions/create-github-app-token`) pour leur checkout et `gh`. Dans `articles-publish.yml`, avant `gh pr merge`, refuser la fusion si les fichiers de la PR (`gh pr diff --name-only`) sortent de `CULTURE_ALLOW` (petit CLI `scripts/robot-paths-check.mjs --culture` lisant les chemins sur l'entrée standard), avec un commentaire sur la PR.
- [ ] **Step 6: Lancer** `npm test` et `npm run lint` → PASS, lint à 3 avertissements connus.
- [ ] **Step 7: Commit, PR, fusion par Nareg.** La fusion n'active rien de bloquant : tant que le ruleset n'est pas changé (tâche 8), `main` reste ouvert, et la promotion fonctionne déjà.

```bash
git add .github/workflows scripts test
git commit -m "feat(robot): le robot pousse sur robot-data, GitHub vérifie et fusionne"
```

- [ ] **Step 8: Vérification en production** (après fusion) : le run horaire suivant crée `robot-data/…`, `robot-promote` la fusionne, `main` reçoit l'instantané (`git log origin/main -3`), le déploiement est vert. Le job social suivant ne publie qu'après l'arrivée de son registre sur `main` (lire son log : `robot-push` → `promoted` avant l'envoi).

### Task 8: Fermer `main` à tous sauf l'App et Nareg, puis tests 2

**Files:**
- Create: `docs/securite/2026-12-XX-github.md`

- [ ] **Step 1: Vérifier** dans la documentation des rulesets que la règle « Restrict updates » et un acteur de contournement de type GitHub App sont disponibles sur un dépôt personnel. Si non : arrêter et revenir vers Nareg (repli : passage en organisation, plan 3).
- [ ] **Step 2: Modifier le ruleset « Protéger main »** (Nareg, ou `gh api -X PUT repos/cobranian/ArmenianNews/rulesets/<id>` relu avec lui) : règles `deletion`, `non_fast_forward`, **`update`** ; contournement : l'App « armenieinfo-promotion » (`always`) et le rôle administrateur du dépôt (pour les fusions de Nareg).
- [ ] **Step 2b: Ranger la clé de l'App dans un environnement** (revue finale, R18) : une fois l'App créée, `PROMOTION_APP_KEY` va dans un environnement GitHub (ex. « promotion ») dont les branches de déploiement sont limitées à `main` (dépôt public : la restriction s'applique), et **pas** dans les secrets du dépôt (sinon l'environnement ne protège rien) ; ajouter `environment: promotion` au job `promote` de `robot-promote.yml`. **Attention** : `articles-closed.yml`, `articles-merged.yml` et `articles-publish.yml` lisent aussi cette clé, sur `pull_request` (réf. `refs/pull/…`, refusée par un environnement limité à `main`) — trancher avec Nareg avant : une seconde App (ou clé) pour les articles, ou ces trois workflows gardent le `GITHUB_TOKEN`. Vérifier ensuite qu'un run lancé avec `--ref robot-data/…` n'obtient pas le secret.
- [ ] **Step 3: Tests 2, avec témoins** :
  - Depuis un run de `diag.yml` (job du robot, `GITHUB_TOKEN`) : `git push origin HEAD:main` d'un commit vide → **refusé**. Témoin : `robot-push` du même commit vers `robot-data/essai-…` → **promoted**.
  - Pousser sur `robot-data/essai-…` un commit qui ajoute `scripts/essai.mjs` → **refused**, issue `[robot-refus]` reçue sur le téléphone de Nareg, étiquette `robot-refuse/…` présente ; fermer l'issue et supprimer l'étiquette ensuite.
  - `gh workflow run hourly.yml --ref robot-data/essai-…` → les jobs du robot sont **sautés** (garde `refs/heads/main`).
  - Une PR `culture/essai` qui touche `scripts/` cochée « Faits vérifiés » → **non fusionnée**, commentaire posé.
- [ ] **Step 4: Rapport et commit** (par une PR, `main` étant désormais fermé au push direct).

### Task 9: Analyse des workflows et procédure de compromission

**Files:**
- Create: `.github/workflows/workflows-lint.yml`, `docs/hebergement-secours.md`
- Modify: `docs/superpowers/specs/2026-12-19-hebergement-securite-design.md` (coût en minutes, voir Step 4)
- Test: `test/runner-config.test.mjs`

- [ ] **Step 1: Test** `workflows-lint tourne sur les PR, chez GitHub` : déclencheur `pull_request` sur `.github/workflows/**`, `runs-on: ubuntu-latest`, `actionlint` et `zizmor` en versions épinglées (empreinte SHA-256 du binaire ou action épinglée par SHA). Lancer → FAIL ; écrire le workflow → PASS.
- [ ] **Step 2: Premier passage local** de `zizmor` et `actionlint` sur les workflows actuels ; corriger les alertes de sévérité haute (injections `${{ github.event… }}` dans des `run:`), documenter dans le rapport GitHub celles assumées. `npm test` → PASS.
- [ ] **Step 3: Écrire `docs/hebergement-secours.md`, page « Compromission suspectée »** : ordre de révocation (clés physiques et sessions des comptes critiques ; App « armenieinfo-promotion » : clé révoquée et régénérée ; secrets des réseaux sociaux, YouTube, Buttondown, Gemini, OpenRouter, R2, Firebase ×3 ; `GH_TOKEN` du Worker), où le faire, comment vérifier (`gh secret list`, dates), puis comment relire `main` depuis le dernier commit sûr (`git log --author` hors `robot:`), et qui prévenir. Les étapes VPS et mini-PC sont marquées « plan 2 / plan 3 ».
- [ ] **Step 4: Corriger la conception** : la branche de données coûte un run de promotion par poussée du robot, arrondi à la minute par GitHub, soit **~1 000 min/mois** et non 300–400 ; total estimé du dépôt privé ~1 300–1 500 min sur 2 000. À mesurer le premier mois (déjà prévu par la conception du 18).
- [ ] **Step 5: Commit, PR.**

```bash
git add .github/workflows/workflows-lint.yml docs/ test/runner-config.test.mjs
git commit -m "feat(securite): analyse des workflows et procédure de compromission"
```
