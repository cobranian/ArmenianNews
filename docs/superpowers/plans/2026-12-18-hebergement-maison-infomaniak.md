# Hébergement maison + VPS Infomaniak — plan d'exécution

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Le robot horaire tourne sur un mini-PC à la maison, le site est servi par un VPS Lite Infomaniak, et le dépôt peut passer en privé sans dépasser les minutes gratuites d'Actions.

**Architecture:** Le pipeline de `hourly.yml` devient une liste d'étapes déclarée en Node (`scripts/robot/`), exécutée par des minuteries systemd sur le mini-PC, en mode `shadow` (sans effet de bord) puis `live`. Le site part par `rsync` vers le VPS, dans une nouvelle version activée par un lien symbolique ; Caddy sert les deux vitrines avec une configuration générée depuis `firebase.json`. Les workflows GitHub restants déposent des demandes (issues étiquetées `robot`) que le mini-PC relève.

**Tech Stack:** Node (version du dépôt), `node --test`, bash, systemd, Caddy 2, rsync/SSH, Ubuntu Server 24.04 LTS, Cloudflare R2, `gh` CLI, gitleaks.

**Spec:** `docs/superpowers/specs/2026-12-18-hebergement-maison-infomaniak-design.md`

## Global Constraints

- Un seul robot actif à tout instant : GitHub **ou** la maison, jamais les deux avec effets de bord.
- Mode `shadow` : aucun commit, réseaux, lettre, IndexNow, Google sitemaps, YouTube, purge des salles, issue GitHub. Déploiement vers le VPS seulement.
- Aucun port entrant à la maison ; la maison n'initie que des connexions sortantes.
- Mini-PC branché sur le **réseau invité** de la box, isolé du reste de la maison.
- Le VPS ne détient aucun secret du robot. La clé SSH du mini-PC y est bornée à une commande forcée (`robot-gate`).
- Réponses du VPS identiques à Firebase : codes, `Location`, en-têtes de `firebase.json`, 404 par vitrine, `/dossier` → **301** `/dossier/`.
- `firebase.json` reste la source ; le `Caddyfile` en est généré, jamais édité à la main.
- 3 versions gardées par vitrine sur le VPS, fichiers inchangés partagés (`rsync --link-dest`).
- VPS Lite 2 vCPU / 2 Go / 40 Go. Ubuntu Server 24.04 LTS sur le mini-PC.
- Minuteries : horaire à `:23`, veille de `main` et des demandes toutes les 5 min, Culture 03:00 UTC, lettre lundi 05:50 UTC, tableau de bord 02:17 et 14:17 UTC (mêmes horaires que les workflows actuels).
- Alerte « robot muet » après 3 h sans signal ; sonde de disponibilité toutes les 5 min.
- Actions épinglées par SHA (règle du dépôt) ; secrets saisis par Nareg, jamais lus par Claude.
- Firebase Hosting reste en secours 2 à 4 semaines après le DNS ; `armenie-info.web.app` devient ensuite une 301 vers `https://armenieinfo.ch`.
- Jamais de `firebase deploy` lancé depuis un poste de travail (note `jamais-executer-deploiement-local`).

## Review Focus

1. **`/radio` sans slash** sur le VPS : Caddy redirige par défaut en **308** ; il faut **301** et le même `Location` que Firebase (relatif). → test dans la tâche 2.
2. **Deux robots actifs** pendant le passage de relais (doublons sur Facebook, Instagram, Buttondown) : le mode `live` doit refuser de démarrer tant que `hourly.yml` porte encore un `schedule`. → test dans la tâche 1.
3. **Coupure pendant un rsync** (courant, box) : une version incomplète ne doit jamais devenir `current`. → test dans la tâche 5.
4. **Demande `robot` contrefaite** par un inconnu tant que le dépôt est public : ignorée, jamais exécutée. → test dans la tâche 4.
5. **Disque du VPS plein** : le déploiement échoue franchement et `current` reste l'ancienne version ; l'élagage garde 3 versions. → test dans la tâche 5.

---

## Phase 1 — Dans le dépôt (avant l'arrivée du mini-PC)

### Task 1: Le pipeline horaire déclaré en Node

**Files:**
- Create: `scripts/robot/steps.mjs`, `scripts/robot/run.mjs`
- Test: `test/robot-steps.test.mjs`

**Interfaces:**
- Produces: `hourlySteps({ mode: 'shadow'|'live', trigger: 'schedule'|'push' }) -> Step[]` avec `Step = { id: string, cmd: string, sideEffect: boolean, continueOnError: boolean, onlyScheduled: boolean }` ; `assertSingleRobot(hourlyYmlText: string) -> void` (lance si le texte contient un déclencheur `schedule:`) ; CLI `node scripts/robot/run.mjs hourly --mode shadow|live [--trigger push]` qui exécute les étapes, écrit un journal par passage dans `~/robot/logs/`, et sort en 1 si une étape non `continueOnError` échoue.
- Le déploiement Firebase est remplacé par l'étape `deploy-vps` (tâche 5) ; les étapes `social`, `youtube` reprennent les jobs du même nom de `hourly.yml`.
- Produces aussi : `jobSteps(job: 'video'|'culture'|'newsletter'|'dashboard', { mode, args }) -> Step[]`, qui reprend les étapes de `video.yml`, `articles.yml`, `newsletter.yml` et `social-check.yml`, avec les mêmes marques `sideEffect`. CLI : `run.mjs <job> --mode … [--slug …]`. Test : en `shadow`, aucune étape `sideEffect` pour chacun des quatre jobs.

- [ ] **Step 1: Écrire les tests**

```js
test('ordre identique à hourly.yml', () => {
  assert.deepEqual(hourlySteps({ mode: 'live', trigger: 'schedule' }).map(s => s.id),
    ['test','scrape','commit','build','check','screenshot','purge','health','prerender',
     'indexnow-save','deploy-vps','probe','indexnow-submit','gsc-sitemaps','social','youtube','heartbeat'])
})
test('shadow : aucune étape à effet de bord', () => {
  assert.ok(hourlySteps({ mode: 'shadow', trigger: 'schedule' }).every(s => !s.sideEffect))
  assert.ok(hourlySteps({ mode: 'shadow', trigger: 'schedule' }).some(s => s.id === 'deploy-vps'))
})
test('push : ni scrape, ni commit, ni purge, ni santé', () => {
  const ids = hourlySteps({ mode: 'live', trigger: 'push' }).map(s => s.id)
  for (const x of ['scrape','commit','purge','health']) assert.ok(!ids.includes(x))
})
test('prérendu et capture en continue-on-error', () => {
  const s = Object.fromEntries(hourlySteps({ mode: 'live', trigger: 'schedule' }).map(x => [x.id, x]))
  assert.equal(s.prerender.continueOnError, true); assert.equal(s.screenshot.continueOnError, true)
})
test('live refusé tant que hourly.yml est planifié', () => {
  assert.throws(() => assertSingleRobot("on:\n  schedule:\n    - cron: '23 * * * *'\n"))
  assert.doesNotThrow(() => assertSingleRobot("on:\n  workflow_dispatch:\n"))
})
```

- [ ] **Step 2:** `node --test test/robot-steps.test.mjs` → FAIL (module absent).
- [ ] **Step 3:** Implémenter `steps.mjs` (les `cmd` reprennent les commandes de `hourly.yml`, les alertes `[prerender-down]` et `[sources-down]` comprises, marquées `sideEffect`) et `run.mjs` (en `live`, appelle `assertSingleRobot` sur `.github/workflows/hourly.yml` avant toute étape ; `heartbeat` fait un `GET` sur `$HC_PING_URL`, ou `$HC_PING_URL/fail` si une étape a échoué).
- [ ] **Step 4:** `node --test test/robot-steps.test.mjs` → PASS ; `npm test` et `npm run lint` restent verts.
- [ ] **Step 5:** Commit `robot: pipeline horaire déclaré en Node (shadow/live)`.

### Task 2: Caddyfile généré depuis firebase.json

**Files:**
- Create: `scripts/lib/caddy-config.mjs`, `scripts/caddy-gen.mjs`, `infra/vps/Caddyfile` (généré, versionné)
- Modify: `package.json` (script `caddy:gen`)
- Test: `test/caddy-config.test.mjs`

**Interfaces:**
- Produces: `caddyfileFrom(firebaseJson, hosts: { [site]: { host: string, root: string } }) -> string`. Racines : `/srv/site/ch/current`, `/srv/site/org/current`. Hôtes : `armenieinfo.ch` + `www.armenieinfo.ch`, `armenianews.org` + `www.armenianews.org`.

- [ ] **Step 1: Écrire les tests**

```js
const cf = caddyfileFrom(require('../firebase.json'), HOSTS)
test('chaque en-tête de chaque vitrine figure dans son bloc', ...)   // boucle sur firebase.json.hosting[i].headers
test('CSP identique à firebase.json, octet pour octet', ...)
test('chaque redirect devient un redir 301 vers la même destination', ...)
test('dossier sans slash → 301, pas 308', () => assert.match(cf, /redir .*\{path\}\/ 301/))
test('404 par vitrine servie avec le code 404', () => assert.match(cf, /handle_errors[\s\S]*rewrite \* \/404\.html/))
test('fichiers cachés (ignore: **/.*) → 404', ...)
test('le Caddyfile versionné est à jour', () => assert.equal(readFileSync('infra/vps/Caddyfile','utf8'), cf))
```

- [ ] **Step 2:** Lancer le test → FAIL.
- [ ] **Step 3:** Implémenter. Les `regex` de Firebase deviennent des matchers `path_regexp` ; `source` glob devient un matcher `path`. Slash final : un matcher `file` de type dossier sans `/` final → `redir {path}/ 301`, placé **avant** `file_server`. `www.` → 301 vers l'apex, comme aujourd'hui (à mesurer sur Firebase avant de l'écrire).
- [ ] **Step 4:** `npm run caddy:gen && node --test test/caddy-config.test.mjs` → PASS. Ajouter à `test/deploy-config.test.mjs` : le Caddyfile versionné correspond à `firebase.json` (une CSP modifiée d'un seul côté fait échouer `npm test`).
- [ ] **Step 5:** Commit `infra: Caddyfile généré depuis firebase.json`.

### Task 3: Comparateur de parité Firebase ↔ VPS

**Files:**
- Create: `scripts/parity.mjs`, `scripts/lib/parity.mjs`
- Test: `test/parity.test.mjs`

**Interfaces:**
- Produces: `parityUrls(siteId) -> string[]` (chemins tirés de `pathFor` pour les 7 langues × vues, rubriques Actualités, `lien*.html`, `/play/`, `/sitemap.xml`, `/robots.txt`, fichier de clé IndexNow, `/og-image*.jpg`, chaque source de `redirects`, une URL inexistante, chaque vue sans slash final, `/musique/` si présent) ; `compareResponses(a, b) -> string[]` (écarts sur code, `Location`, et en-têtes de `firebase.json`) ; CLI `node scripts/parity.mjs --site ch --vps <ip>` qui interroge la prod normalement et le VPS avec `curl --resolve`, sort en 1 au premier écart non listé dans `--allow`.

- [ ] **Step 1:** Tests : `parityUrls('org')` contient `/radio` **et** `/radio/`, une URL de 404, chaque source de redirection ; `compareResponses` signale un `Location` différent à code égal, ignore `date`, `etag`, `age`, `x-served-by`, `x-cache*`, `server`, `alt-svc`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** Commit `infra: comparateur de parité Firebase/VPS`.

### Task 4: Demandes au robot par issues étiquetées

**Files:**
- Create: `scripts/robot/request.mjs`, `scripts/robot/requests.mjs`
- Modify: `.github/workflows/articles-merged.yml`, `articles-publish.yml`, `articles.yml`, `articles-translate.yml` (chaque `gh workflow run hourly.yml|video.yml|social-check.yml` devient `node scripts/robot/request.mjs <job> [k=v…]`)
- Test: `test/robot-requests.test.mjs`

**Interfaces:**
- Produces: `parseRequest(issue: { title, author, labels }) -> { job, args } | null` ; jobs permis : `hourly`, `video` (arg `slug`, `[a-z0-9-]+` seulement), `social-check` ; auteurs permis : `github-actions[bot]`, `cobranian`. Titre : `[robot] <job> k=v`. `node scripts/robot/requests.mjs poll` (mini-PC) : liste les issues ouvertes étiquetées `robot`, exécute chaque demande valide **une fois**, commente le résultat et ferme ; ferme sans exécuter une demande refusée, avec la raison.

- [ ] **Step 1:** Tests : demande valide → `{job:'video', args:{slug:'x'}}` ; auteur inconnu → `null` ; job inconnu → `null` ; `slug=../x` ou `slug=$(…)` → `null` ; étiquette absente → `null`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter ; `test/social.test.mjs` et les tests des workflows Culture restent verts. **Step 4:** PASS.
- [ ] **Step 5:** Commit `robot: demandes par issues étiquetées à la place de gh workflow run`. **Ne pas fusionner avant la tâche 9** : sinon les demandes n'ont plus personne pour les exécuter.

### Task 5: Déploiement vers le VPS

**Files:**
- Create: `scripts/robot/deploy-vps.mjs`, `scripts/lib/releases.mjs`, `infra/vps/robot-gate.sh`
- Test: `test/releases.test.mjs`

**Interfaces:**
- Consumes: étape `deploy-vps` de la tâche 1.
- Produces: `releaseName(date) -> 'AAAAMMJJ-HHMMSS'` ; `toPrune(existing: string[], current: string, keep = 3) -> string[]` (jamais `current`, jamais les `keep` plus récentes). `deploy-vps.mjs --site ch|org` : `rsync -a --delete --link-dest=../current dist/<site>/ robot@vps:<release>/` vers `incoming/`, puis `ssh robot@vps activate <site> <release>`, puis `prune <site>`. Une étape qui échoue arrête tout, avant l'activation.
- `robot-gate.sh` (commande forcée de `authorized_keys`) n'accepte que trois formes : `rsync --server …` confiné à `/srv/site/<site>/incoming/` (via `rrsync`), `activate <ch|org> <release>` (vérifie que `<release>/index.html` et `<release>/404.html` existent, puis `ln -sfn` + `mv -T` atomique) et `prune <ch|org>`. Tout le reste : refus, code 1.

- [ ] **Step 1:** Tests de `toPrune` (garde 3, ne touche jamais `current` même si ancienne) et de `releaseName`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** Commit `robot: déploiement vers le VPS par versions et lien atomique`.

### Task 6: Reels sur Cloudflare R2

**Files:**
- Create: `scripts/reels-to-r2.mjs`
- Modify: `scripts/lib/social.mjs:189` (`REEL_BASE = 'https://pub-ba8640b1997b4284bc49adf922c5b398.r2.dev/reels/'`), `scripts/lib/reels-add.mjs`, `.github/workflows/video.yml` (dépôt du MP4 dans R2 au lieu de la release), commentaires de `social-send.mjs:170`
- Test: `test/social-reels-send.test.mjs` (nouvelle base acceptée, ancienne release refusée)

- [ ] **Step 1:** Adapter le test → FAIL.
- [ ] **Step 2:** Changer `REEL_BASE` et les deux scripts → PASS ; `npm test` vert.
- [ ] **Step 3:** Nareg lance `node scripts/reels-to-r2.mjs` (télécharge chaque asset de `reels-1`, l'envoie dans R2 sous `reels/` avec les identifiants R2 déjà utilisés par `actu-videos`). Vérification : `HEAD` 200 et même taille pour **chaque** `asset` de `src/data/reels.json`.
- [ ] **Step 4:** Commit et PR `reels: vidéos servies depuis R2`. Fusion **avant** le passage en privé (tâche 12). La release `reels-1` est gardée jusque-là.

## Phase 2 — Les machines (à l'arrivée du mini-PC)

### Task 7: Le VPS

**Files:**
- Create: `infra/vps/setup.sh`, `infra/vps/README.md`

- [ ] **Step 1:** Nareg commande le VPS Lite 2 vCPU / 2 Go / 40 Go (Ubuntu 24.04) et transmet l'IP ; il dépose sa clé SSH publique à la commande.
- [ ] **Step 2:** `setup.sh` (relançable sans dégât) : mises à jour automatiques, `ufw` (22, 80, 443), SSH par clé seulement, Caddy officiel, utilisateur `robot` à commande forcée `robot-gate.sh`, arborescence `/srv/site/{ch,org}/{incoming,current}`.
- [ ] **Step 3:** Premier déploiement manuel du `dist/` actuel avec `deploy-vps.mjs`, puis `node scripts/parity.mjs --site ch --vps <ip>` et `--site org`. Le certificat n'existe pas encore pour les vrais domaines : la parité tourne en HTTP sur l'IP, puis en HTTPS après le DNS (tâche 11). Attendu : 0 écart.
- [ ] **Step 4:** Commit `infra: installation du VPS`.

### Task 8: Le mini-PC

**Files:**
- Create: `infra/home/setup.sh`, `infra/home/systemd/robot-hourly.{service,timer}`, `robot-watch.{service,timer}`, `robot-culture.{service,timer}`, `robot-newsletter.{service,timer}`, `robot-dashboard.{service,timer}`, `infra/home/README.md`
- Test: `test/robot-timers.test.mjs`

- [ ] **Step 1:** Test : chaque `OnCalendar` correspond au `cron` du workflow qu'il remplace (`hourly` `*:23`, `articles` 03:00 UTC, `newsletter` lundi 05:50 UTC, `social-check` 02:17 et 14:17 UTC), avec `Persistent=true` ; `robot-watch` toutes les 5 min. Lancer → FAIL, écrire les unités → PASS.
- [ ] **Step 2:** Nareg installe Ubuntu Server 24.04 par clé USB (guidé écran par écran), règle le BIOS sur « Power On after AC loss », branche le mini-PC sur le **réseau invité** de la box, active SSH et transmet l'IP locale. Vérification : depuis le mini-PC, `ping` vers le PC de Nareg échoue ; l'administration se fait par une clé SSH depuis le PC… si la box l'isole aussi dans ce sens, l'accès passe par un `tailscale`-like sortant ou un câble temporaire — à trancher avec la box réelle.
- [ ] **Step 3:** `setup.sh` : mises à jour automatiques avec redémarrage à 04:10, Node du dépôt, Chrome stable, ffmpeg, Python, `gh`, gitleaks (crochet `pre-commit` du clone du robot), utilisateur `robot`, clé de déploiement GitHub en écriture (ajoutée par Nareg, contournement du ruleset accordé à cette clé seule), clé SSH vers le VPS, fichier de secrets `~robot/.config/robot.env` en `0600`, **rempli par Nareg**, unités systemd installées **en mode shadow**.
- [ ] **Step 4:** `robot-watch` : si `origin/main` a bougé → `run.mjs hourly --trigger push` ; puis `requests.mjs poll` (en shadow : journalise sans exécuter).
- [ ] **Step 5:** Nareg reconnecte Instagram et Facebook dans le profil Chrome du robot.
- [ ] **Step 6:** Commit `infra: installation du mini-PC (shadow)`.

### Task 9: Surveillance, secours, ombre

**Files:**
- Create: `docs/hebergement-secours.md`

- [ ] **Step 1:** Nareg crée deux comptes gratuits (une sonde de disponibilité sur les deux domaines toutes les 5 min, et un *dead man's switch* à 3 h) avec l'application sur son téléphone ; l'URL de ping va dans `robot.env` (`HC_PING_URL`).
- [ ] **Step 2:** `docs/hebergement-secours.md` : la liste des clés à révoquer si le mini-PC est volé ; pour chaque alerte, quoi regarder (`journalctl -u robot-hourly`, `~/robot/logs/`) ; revenir à la version précédente (`activate <site> <avant>`) ; revenir à Firebase (DNS A → `199.36.158.100`, réactiver `schedule` de `hourly.yml`).
- [ ] **Step 3:** Ombre : **3 jours consécutifs** (72 passages) sans échec non toléré, et une parité à 0 écart chaque jour. Couper le courant du mini-PC une fois : il doit repartir seul et rattraper le passage manqué (`Persistent=true`).
- [ ] **Step 4:** Commit `docs: procédure de secours de l'hébergement`.

## Phase 3 — La bascule

### Task 10: Passage de relais GitHub → maison

**Files:**
- Modify: `.github/workflows/hourly.yml` (retirer `schedule` et `push` ; garder `workflow_dispatch` comme secours), `articles.yml`, `articles-backfill.yml`, `newsletter.yml`, `social-check.yml` (retirer `schedule`), `test/deploy-config.test.mjs`, section Déploiement du `CLAUDE.md` (courte : où tourne quoi, piège des deux robots)

- [ ] **Step 1:** Fusionner la PR des tâches 4 et 10 ensemble.
- [ ] **Step 2:** Arrêter le Worker `hourly-trigger` (`wrangler` avec `proxy/wrangler-trigger.toml`, retrait du cron) et vérifier qu'aucun run planifié ne démarre pendant 2 h (`gh run list --workflow=hourly.yml`).
- [ ] **Step 3:** Passer les unités en `--mode live` ; le premier passage doit franchir `assertSingleRobot`, committer un snapshot, publier sur les réseaux sans doublon (comparer `social-posted.json` avant/après).
- [ ] **Step 4:** Commit `deploy: le robot horaire passe à la maison`.

### Task 11: DNS

- [ ] **Step 1:** La veille : TTL des A de `armenieinfo.ch` et `armenianews.org` à 300 s dans le Manager Infomaniak (Nareg).
- [ ] **Step 2:** Le jour J : les deux A → IP du VPS (et AAAA si le VPS en a une) ; TXT conservés.
- [ ] **Step 3:** Après propagation : Caddy obtient les certificats ; `node scripts/parity.mjs` en HTTPS sur les vrais domaines contre une copie Firebase servie par `armenie-info.web.app` → 0 écart ; l'étape `probe` du pipeline passe.
- [ ] **Step 4:** Remettre le TTL à 3600 s.

### Task 12: Dépôt privé et fin de Firebase Hosting

- [ ] **Step 1:** Après 2 à 4 semaines sans retour à Firebase : `armenie-info.web.app` et `armenia-news-org.web.app` réduits à une page 301 vers leur domaine (dernier `firebase deploy` par la CI, jamais en local).
- [ ] **Step 2:** Vérifier que la tâche 6 est en production et que les Reels publiés depuis viennent de R2.
- [ ] **Step 3:** Passer `cobranian/ArmenianNews` en privé (Nareg). Après un mois, mesurer les minutes d'Actions : cible ≤ 1 000.
- [ ] **Step 4:** Mettre à jour les notes mémoire `depot-prive-projet` et `declencheur-horaire-worker`.
