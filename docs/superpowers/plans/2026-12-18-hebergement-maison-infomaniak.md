# Hébergement maison + VPS Infomaniak — plan d'exécution (révisé : runner auto-hébergé)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Les workflows du robot tournent sur un mini-PC à la maison (runner GitHub auto-hébergé), le site est servi par un VPS Lite Infomaniak, et le dépôt est privé.

**Architecture:** Les workflows ne changent pas de logique : leur `runs-on` lit la variable `ROBOT_RUNNER` (défaut `ubuntu-latest`). Le déploiement gagne une cible VPS choisie par `DEPLOY_TARGET` (`firebase` | `both` | `vps`) : `rsync` vers une nouvelle version sur le VPS, activée par un lien symbolique atomique ; Caddy sert les deux vitrines avec une configuration générée depuis `firebase.json`.

**Tech Stack:** Node 24, `node --test`, bash, GitHub Actions (runner auto-hébergé Linux x64), Caddy 2, rsync/SSH, Ubuntu Server 24.04 LTS, Cloudflare R2, `gh`.

**Spec:** `docs/superpowers/specs/2026-12-18-hebergement-maison-infomaniak-design.md` (lire d'abord la section « Révision du 18 décembre 2026 »).

## Global Constraints

- Les workflows déclenchés par `pull_request` ou `issue_comment` restent sur `ubuntu-latest`, jamais sur le runner de la maison.
- Le runner n'est branché qu'**après** le passage du dépôt en privé.
- Ordre : Reels sur R2 (tâche 4) → dépôt privé → runner (tâche 6).
- Retour arrière en une commande : `gh variable set ROBOT_RUNNER --body ubuntu-latest` et `DEPLOY_TARGET=firebase`.
- Aucun port entrant à la maison. Mini-PC sur le **réseau invité** de la box.
- Le VPS ne détient aucun secret. La clé SSH du robot (secret `VPS_SSH_KEY`) y est bornée à la commande forcée `robot-gate`.
- Réponses du VPS identiques à Firebase : codes, `Location`, en-têtes de `firebase.json`, 404 par vitrine, `/dossier` → **301** `/dossier/`.
- `firebase.json` reste la source. Le `Caddyfile` en est généré, jamais édité à la main.
- 3 versions gardées par vitrine sur le VPS, fichiers inchangés partagés (`rsync --link-dest`).
- VPS Lite 2 vCPU / 2 Go / 40 Go. Ubuntu Server 24.04 LTS sur le mini-PC. Deux runners (étiquette `maison`).
- Actions épinglées par SHA. Secrets saisis par Nareg, jamais lus par Claude.
- Firebase en secours 2 à 4 semaines après le DNS, puis `*.web.app` en 301.
- Jamais de `firebase deploy` lancé depuis un poste de travail.

## Review Focus

1. **`/radio` sans slash** : Caddy redirige par défaut en **308** ; il faut **301** et le même `Location` que Firebase. → test, tâche 1.
2. **Un workflow PR ou commentaire basculé par erreur sur le runner** de la maison. → test, tâche 5.
3. **Coupure pendant un rsync** : une version incomplète ne doit jamais devenir `current`. → test, tâche 3 (`robot-gate` refuse d'activer une version sans `index.html` ni `404.html`).
4. **Disque du VPS plein** : le déploiement échoue franchement, `current` ne bouge pas, l'élagage garde 3 versions. → test, tâche 3.
5. **Runner hors ligne** (maison sans courant) : les jobs attendent en silence. → alerte « robot muet » à 3 h, tâche 7.

---

## Phase 1 — Dans le dépôt (avant l'arrivée du mini-PC)

### Task 1: Caddyfile généré depuis firebase.json

**Files:**
- Create: `scripts/lib/caddy-config.mjs`, `scripts/caddy-gen.mjs`, `infra/vps/Caddyfile.acme`, `infra/vps/Caddyfile.internal` (générés, versionnés)
- Modify: `package.json` (script `caddy:gen`)
- Test: `test/caddy-config.test.mjs`

**Interfaces:**
- Produces: `caddyfileFrom(firebaseJson, { hosts: { [site]: { host: string, root: string } }, tls: 'acme'|'internal' }) -> string`. Racines : `/srv/site/ch/current`, `/srv/site/org/current`. `HOSTS` exporté : `armenie-info` → `armenieinfo.ch`, `armenia-news-org` → `armenianews.org`, chacun avec `www.` qui redirige en 301 vers l'apex. `internal` sert pendant l'essai (avant le DNS), `acme` ensuite.

- [ ] **Step 1: Écrire les tests**

```js
const cf = caddyfileFrom(fb, { hosts: HOSTS, tls: 'acme' })
test('chaque en-tête de chaque vitrine figure dans son bloc', ...)   // boucle sur fb.hosting[i].headers
test('CSP identique à firebase.json, octet pour octet', ...)
test('chaque redirect devient un redir 301 vers la même destination', ...)
test('dossier sans slash → 301, pas 308', () => assert.match(cf, /redir \S+ \{path\}\/ 301/))
test('404 par vitrine servie avec le code 404', () => assert.match(cf, /handle_errors[\s\S]*rewrite \* \/404\.html/))
test('fichiers cachés (ignore: **/.*) → 404', ...)
test('tls internal seulement en mode internal', ...)
test('les Caddyfile versionnés sont à jour', ...)
```

- [ ] **Step 2:** `node --test test/caddy-config.test.mjs` → FAIL (module absent).
- [ ] **Step 3:** Implémenter. Les `regex` de Firebase deviennent des matchers `path_regexp`, les `source` des matchers `path`. Slash final : matcher `file` de type dossier sans `/` final → `redir {path}/ 301`, avant `file_server`. Mesurer d'abord sur Firebase les réponses de `www.` et d'un dossier sans slash (`curl -sI`) : le Caddyfile reproduit ce qui est mesuré.
- [ ] **Step 4:** `npm run caddy:gen && node --test test/caddy-config.test.mjs` → PASS ; `npm test` vert.
- [ ] **Step 5:** Commit `infra: Caddyfile généré depuis firebase.json`.

### Task 2: Comparateur de parité Firebase ↔ VPS

**Files:**
- Create: `scripts/parity.mjs`, `scripts/lib/parity.mjs`
- Test: `test/parity.test.mjs`

**Interfaces:**
- Produces: `parityUrls(siteId) -> string[]` (chemins tirés de `sites.config.js` pour toutes les langues × vues, rubriques Actualités, `lien*.html`, `/play/echecs/`, `/sitemap.xml`, `/robots.txt`, fichier de clé IndexNow, `/og-image*.jpg`, chaque source de `redirects`, une URL inexistante, chaque vue sans slash final, `/musique/` si présent) ; `compareResponses(a, b) -> string[]` (écarts sur code, `Location`, en-têtes de `firebase.json`). CLI `node scripts/parity.mjs --site ch|org --vps <ip> [--insecure]` : interroge la production normalement et le VPS par `--resolve`, sort en 1 au premier écart.

- [ ] **Step 1:** Tests : `parityUrls('org')` contient `/radio/` et sa forme sans slash, une URL 404 et chaque source de redirection ; `compareResponses` signale un `Location` différent à code égal et ignore `date`, `etag`, `age`, `server`, `alt-svc`, `x-*` de cache.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS ; `npm test` vert.
- [ ] **Step 5:** Commit `infra: comparateur de parité Firebase/VPS`.

### Task 3: Déploiement vers le VPS

**Files:**
- Create: `scripts/deploy-vps.mjs`, `scripts/lib/releases.mjs`, `infra/vps/robot-gate.sh`
- Test: `test/releases.test.mjs`

**Interfaces:**
- Produces: `releaseName(date) -> 'AAAAMMJJ-HHMMSS'` (UTC) ; `toPrune(existing: string[], current: string, keep = 3) -> string[]`. Le VPS n'a pas Node : `robot-gate.sh` valide en bash, et `ROBOT_GATE_PARSE=1 robot-gate.sh` lit `SSH_ORIGINAL_COMMAND`, imprime `kind site [release]` et sort sans rien exécuter (0 si accepté, 1 sinon) — c'est ce que le test appelle, sous `bash`.
- `deploy-vps.mjs --site ch|org` : lit `VPS_HOST` et la clé de `VPS_SSH_KEY` (fichier temporaire 0600) ; `rsync -a --delete --link-dest=../current dist/<site>/ robot@VPS:<release>/` ; puis `ssh … activate <site> <release>` ; puis `prune <site>`. Toute erreur arrête avant l'activation et sort en 1.
- `robot-gate.sh` accepte seulement : `rsync --server …` (via `rrsync /srv/site/<site>/incoming`), `activate <ch|org> <release>` (refuse si `<release>/index.html` ou `<release>/404.html` manque ; bascule par `ln -sfn` puis `mv -T`), `prune <ch|org>`. Tout le reste : refus, code 1.

- [ ] **Step 1:** Tests : `toPrune` garde les 3 plus récentes et jamais `current` ; `releaseName` en UTC ; grammaire de la porte : `activate ch 20261218-120000` accepté, `activate ch ../x`, `activate xx 2026…`, `rm -rf /`, `activate ch 2026…; ls` refusés.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS ; `npm test` vert.
- [ ] **Step 5:** Commit `infra: déploiement vers le VPS par versions et lien atomique`.

### Task 4: Reels sur Cloudflare R2

**Files:**
- Create: `scripts/reels-to-r2.mjs`
- Modify: `scripts/lib/social.mjs:189` (`REEL_BASE = 'https://pub-ba8640b1997b4284bc49adf922c5b398.r2.dev/reels/'`), `scripts/lib/reels-add.mjs`, `scripts/video-publish.mjs` (dépôt dans R2 au lieu de la release), `.github/workflows/video.yml` (secrets R2 au lieu du jeton de release), commentaires de `scripts/lib/social-send.mjs:170` et `scripts/lib/youtube-send.mjs`
- Test: `test/social-reels-send.test.mjs` (nouvelle base acceptée, ancienne release refusée)

- [ ] **Step 1:** Adapter le test → FAIL.
- [ ] **Step 2:** Changer `REEL_BASE` et les scripts → PASS ; `npm test` vert.
- [ ] **Step 3:** Nareg lance `node scripts/reels-to-r2.mjs` avec les identifiants R2 déjà utilisés pour `actu-videos`. Vérification : `HEAD` 200 et même taille pour **chaque** `asset` de `src/data/reels.json`.
- [ ] **Step 4:** Commit, PR `reels: vidéos servies depuis R2`, fusion **avant** le passage en privé. La release `reels-1` reste en place.

### Task 5: Workflows prêts pour le runner et la cible VPS

**Files:**
- Modify: `.github/workflows/hourly.yml` (jobs `snapshot`, `social`, `youtube`), `video.yml`, `articles.yml`, `articles-backfill.yml`, `newsletter.yml`, `social-check.yml`, `social-test.yml`, `diag.yml` : `runs-on: ${{ vars.ROBOT_RUNNER || 'ubuntu-latest' }}`. `hourly.yml` : l'étape de déploiement lit `DEPLOY_TARGET` (`firebase` par défaut) ; une étape « Déployer sur le VPS » (`node scripts/deploy-vps.mjs --site ch` puis `org`, secrets `VPS_SSH_KEY`, `VPS_HOST`) court si `both` ou `vps`, la boucle Firebase si `firebase` ou `both`. Une étape finale `if: always()` envoie le signal « vivant » (`HC_PING_URL`, `/fail` si le job a échoué ; sans secret, l'étape ne fait rien).
- Test: `test/runner-config.test.mjs`

- [ ] **Step 1:** Tests : chaque workflow déclenché **uniquement** par `pull_request`, `pull_request_target` ou `issue_comment` a `runs-on: ubuntu-latest` en dur (Review Focus 2) ; chaque workflow listé ci-dessus a l'expression `ROBOT_RUNNER` ; `hourly.yml` contient les deux cibles conditionnées par `DEPLOY_TARGET` ; le défaut, sans variable, reste `firebase` (le comportement d'aujourd'hui).
- [ ] **Step 2:** FAIL. **Step 3:** Modifier les workflows. **Step 4:** PASS ; `npm test` et `npm run lint` verts.
- [ ] **Step 5:** Commit, PR `ci: runs-on et cible de déploiement pilotés par variables`. Fusionnable tout de suite : sans variable, rien ne change en production. Vérifier le premier run horaire qui suit (succès, déploiement Firebase).

## Phase 2 — Les machines (à l'arrivée du mini-PC)

### Task 6: VPS et mini-PC

**Files:**
- Create: `infra/vps/setup.sh`, `infra/vps/README.md`, `infra/home/setup.sh`, `infra/home/README.md`

- [ ] **Step 1 (VPS):** Nareg commande le VPS Lite 2 vCPU / 2 Go / 40 Go (Ubuntu 24.04), y dépose sa clé SSH et transmet l'IP. `infra/vps/setup.sh` (relançable) : mises à jour automatiques, `ufw` (22, 80, 443), SSH par clé seulement, Caddy officiel avec `Caddyfile.internal`, vérifié par `caddy validate` avant tout rechargement (syntaxe jamais validée hors du VPS), utilisateur `robot` à commande forcée `robot-gate.sh`, `/srv/site/{ch,org}/{releases,current}`, `rsync` installé. Nareg crée les secrets `VPS_HOST`, `VPS_SSH_KEY` et `VPS_KNOWN_HOSTS` (`ssh-keyscan` du VPS) (clé générée sur le VPS, publique dans `authorized_keys` de `robot`).
- [ ] **Step 2 (mini-PC):** Nareg installe Ubuntu Server 24.04 par clé USB (guidé), règle le BIOS sur « Power On after AC loss », branche le mini-PC sur le **réseau invité**. L'administration à distance passe par Tailscale (connexion sortante, aucun port ouvert) : vérifier que le PC de Nareg atteint le mini-PC par Tailscale, et que le mini-PC **n'atteint pas** le PC de Nareg par le réseau local.
- [ ] **Step 3 (mini-PC):** `infra/home/setup.sh` : mises à jour automatiques avec redémarrage à 04:10 UTC hors de `:23`, paquets que les images GitHub fournissent et que les workflows supposent (`git`, `gh`, `jq`, `rsync`, `curl`, `ffmpeg`, `python3`, bibliothèques de Chrome), utilisateur `runner` sans sudo.
- [ ] **Step 4:** Commit `infra: installation du VPS et du mini-PC`.

## Phase 3 — La bascule

### Task 7: Dépôt privé, runner, essai de 3 jours

**Files:**
- Create: `docs/hebergement-secours.md`
- Modify: `CLAUDE.md` (section Déploiement : où tourne quoi, `ROBOT_RUNNER`, `DEPLOY_TARGET`, retour arrière), `scripts/lib/publication-check.mjs` (`DEADLINES` : fin d'engagement du VPS)

- [ ] **Step 1:** Vérifier : tâche 4 en production (un Reel publié depuis R2), tâche 5 fusionnée.
- [ ] **Step 2:** Nareg passe `cobranian/ArmenianNews` en **privé**. Vérifier dans le run horaire suivant que tout passe encore sur `ubuntu-latest`.
- [ ] **Step 3:** Installer **deux** runners (services systemd, utilisateur `runner`, étiquette `maison`) avec le jeton d'enregistrement que Nareg copie depuis les réglages du dépôt. `gh variable set ROBOT_RUNNER --body maison` et `gh variable set DEPLOY_TARGET --body both`.
- [ ] **Step 4:** Nareg crée la sonde de disponibilité (5 min, deux domaines) et le *dead man's switch* (3 h), application sur son téléphone, secret `HC_PING_URL`.
- [ ] **Step 5:** Essai de **3 jours** : chaque run de `hourly.yml` vert sur `maison`, un rendu `video.yml` terminé, `node scripts/parity.mjs --site ch --vps <ip> --insecure` et `--site org` à 0 écart chaque jour, consommation d'Actions du mois en cours visible dans les réglages. Couper une fois le courant du mini-PC : les runners reviennent seuls, et l'alerte « robot muet » part si la coupure dépasse 3 h.
- [ ] **Step 6:** Écrire `docs/hebergement-secours.md` : retour arrière par variables ; revenir à la version précédente du site (`activate <site> <avant>`) ; clés à révoquer si le mini-PC est volé (secrets du dépôt restent chez GitHub : retirer les runners, régénérer `VPS_SSH_KEY`, révoquer la session Tailscale et les profils Chrome connectés). Commit et PR.

### Task 8: DNS

- [ ] **Step 1:** La veille : TTL des A de `armenieinfo.ch` et `armenianews.org` à 300 s dans le Manager Infomaniak (Nareg).
- [ ] **Step 2:** Le jour J : Caddy passe sur `Caddyfile.acme` ; les deux A → IP du VPS (AAAA si le VPS en a une) ; TXT conservés.
- [ ] **Step 3:** Après propagation : certificats obtenus ; parité en HTTPS contre `armenie-info.web.app` et `armenia-news-org.web.app` → 0 écart ; l'étape de sonde de `hourly.yml` passe.
- [ ] **Step 4:** `DEPLOY_TARGET=both` reste 2 à 4 semaines (Firebase à jour en secours). TTL remis à 3600 s.

### Task 9: Fin de Firebase Hosting

- [ ] **Step 1:** Après 2 à 4 semaines sans retour : `DEPLOY_TARGET=vps`, puis un dernier déploiement Firebase par la CI qui réduit `*.web.app` à une 301 vers le domaine.
- [ ] **Step 2:** Mettre à jour les notes mémoire `depot-prive-projet`, `hebergement-maison-vps` et `securite-github-2026-11-01`.
