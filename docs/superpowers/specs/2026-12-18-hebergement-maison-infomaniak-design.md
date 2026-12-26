# Hébergement : robot à la maison, site sur un VPS Infomaniak

Date : 18 décembre 2026 · Statut : conception, à approuver par Nareg

> **Révisée le 19 déc. 2026** par `2026-12-19-hebergement-securite-design.md` : VPS chez OVHcloud (VPS-1) au lieu d'Infomaniak, sécurité à chaque étape, VM jetables pour le robot, branche de données vérifiée.

## Intention

Nareg veut quitter Firebase Hosting et GitHub Actions pour quatre raisons, par
ordre d'importance :

1. **Le coût le plus bas possible.** Firebase est au forfait Blaze, facturé au Go
   au-delà de ~360 Mo/jour. L'arrivée de la musique (~43 000 pages statiques,
   ~1,7 Go pour 7 langues, plus le trafic qu'elle attirera) ferait d'une facture
   aujourd'hui nulle une facture imprévisible. Il veut un **prix fixe**.
2. **Garder le code privé** — scrapers, scripts, la « façon dont le site trouve
   l'information ». Aujourd'hui le dépôt est public parce que le robot consomme
   ~10 400 min d'Actions par mois, et un dépôt privé gratuit n'en a que 2 000
   (voir la note mémoire `depot-prive-projet`).
3. **La souveraineté suisse** — un plus, pas une condition, et jamais au prix
   d'une facture qui gonfle.
4. **Pouvoir faire tourner d'autres scripts et recherches** sans compter des
   minutes.

## Décisions prises par Nareg

- **Robot à la maison, site sur un petit VPS Infomaniak** (option « B »). Les
  options « tout sur un VPS » et « tout à la maison » ont été écartées (voir
  Approches).
- **Mini-PC acheté cette semaine** (semaine du 18 déc. 2026) : gamme Ryzen 7,
  8 cœurs, 32 Go, 1 To NVMe (type Beelink SER8 / Minisforum UM890 Pro), voire
  un modèle au-dessus.
- **Linux** installé par Nareg sur le mini-PC, guidé pas à pas ; tout le reste
  configuré par Claude via SSH.
- Nareg reste **responsable** du serveur. Claude n'existe que pendant les
  séances : le système doit donc se réparer seul ou alerter Nareg sur son
  téléphone, avec une procédure écrite à suivre.

## Révision du 18 décembre 2026 : runner auto-hébergé (décision de Nareg)

En lisant les workflows (~1 300 lignes de logique fine : reprises, registres,
alertes, annulations), réécrire le robot hors de GitHub aurait créé une
seconde définition vouée à diverger. **Décision : le mini-PC devient un
runner GitHub Actions auto-hébergé**, et le dépôt passe **en privé juste
avant** de le brancher (un runner auto-hébergé sur un dépôt public exécuterait
le code de n'importe quelle PR venue d'une copie). Les minutes d'un runner
auto-hébergé ne sont pas facturées, même en privé.

Ce qui change par rapport aux sections ci-dessous, qui restent valables pour
le reste :

- **Plus de minuteries systemd, de pipeline en Node, de mode `shadow` ni de
  file d'issues `robot`.** Les workflows restent les mêmes ; seul `runs-on`
  lit une variable de dépôt (`ROBOT_RUNNER`), ce qui permet de revenir aux
  machines de GitHub en une commande. Les workflows déclenchés par une PR ou
  un commentaire restent sur `ubuntu-latest`.
- **Un seul robot par construction** : GitHub confie chaque job à un seul
  runner. Le risque de doublons sur les réseaux disparaît.
- **Les secrets restent chiffrés chez GitHub**, transmis au runner pour la
  durée d'un job. La clé SSH vers le VPS devient un secret de plus.
- **Le déploiement** gagne une cible VPS à côté de Firebase, choisie par une
  variable (`DEPLOY_TARGET` : `firebase`, `both`, `vps`). Pendant la période
  d'essai : `both` (Firebase sert, le VPS reçoit la même chose et la parité
  est contrôlée).
- **Le Worker `hourly-trigger` est gardé** : le cron de GitHub saute toujours
  des passages, qu'importe le runner.
- **Deux runners sur le mini-PC**, pour qu'un rendu de Shorts ne bloque pas le
  passage horaire.
- **Ordre** : Reels sur R2 → dépôt privé → runner branché (les 2 000 minutes
  gratuites couvrent les quelques heures d'intervalle).

## Objectifs

- armenieinfo.ch et armenianews.org servis par un VPS Infomaniak en Suisse,
  à prix fixe, avec **les mêmes réponses HTTP qu'aujourd'hui** (codes, en-têtes,
  redirections, 404).
- Le snapshot horaire, le build, le prérendu, la capture, la publication sur les
  réseaux, IndexNow, la purge des salles, le rendu des Shorts, la lettre
  hebdomadaire et le tableau de bord tournent sur le mini-PC.
- Le dépôt `cobranian/ArmenianNews` passe en **privé**, et la consommation
  d'Actions restante tient **sous 2 000 min/mois avec marge** (cible ≤ 1 000).
- La musique (projet `armenianmusicapp`, branche `musique`) peut être mise en
  ligne sans facture au Go.

## Non-objectifs

- Remplacer Gemini, la Realtime Database Firebase des salles de jeu, Google
  Analytics, la Search Console ou YouTube. Ce sont des services, pas de
  l'hébergement ; ils restent.
- Toucher aux Workers Cloudflare des radios, d'ArmRadio, d'Asbarez et de
  now-playing : ils restent tels quels.
- Changer le site lui-même (code React, contenu, SEO).

## Anti-objectifs — échecs même si « ça marche »

- **Le site tombe parce que la maison tombe.** Une coupure de courant, de box
  ou du mini-PC ne doit que **figer** le site (plus de mise à jour), jamais le
  rendre injoignable.
- **Une régression SEO silencieuse.** Le CLAUDE.md documente des pièges qui
  reposent sur le comportement exact de Firebase : redirection d'une URL de
  dossier vers sa forme à slash final (`/radio` → 301 `/radio/`), absence de
  rewrite `**` (vrais 404, pas de soft 404), bloc `redirects` des slugs jumeaux
  et de `/fr/` du .org, en-têtes dupliqués par vitrine (CSP avec `media-src`
  des flux radio, HSTS). Le nouveau serveur doit les reproduire **à l'octet
  près**, prouvé par comparaison avec la production actuelle.
- **Des doublons sur les réseaux** pendant la migration : deux robots (GitHub et
  maison) qui publient en même temps sur Facebook, Instagram, Bluesky,
  Telegram, la lettre Buttondown, YouTube ou IndexNow.
- **La maison exposée à Internet.** Aucun port entrant ouvert chez Nareg.
- **Une fuite de secret** en passant du coffre GitHub à des fichiers sur disque.
- **Une panne muette** : le robot s'arrête et personne ne le sait pendant des
  jours.

## Contraintes

- Le mini-PC envoie, le VPS reçoit : **flux sortant uniquement** depuis la
  maison (SSH vers le VPS, HTTPS vers GitHub et les sources).
- Les sources qui refusent les IP de datacenter (Voice of Van, Asbarez…) ou
  défient la CI (California Courier, ArmRadio) verront désormais une **IP
  résidentielle suisse**. C'est probablement un gain ; les replis existants
  (Workers) restent en place.
- `firebase.json` reste dans le dépôt tant que Firebase sert de secours ; la
  configuration du VPS en est **dérivée** et ne doit pas diverger (même logique
  que le générateur unique des `hreflang`).
- Règles du dépôt à garder : actions épinglées par SHA, `main` protégé, jamais de
  déploiement lancé à la main depuis un poste avec un CLI connecté (note
  `jamais-executer-deploiement-local`).

## Approches considérées

| Option | Coût mensuel | Pour | Contre | Verdict |
|---|---|---|---|---|
| A. Tout sur un VPS Lite (2 vCPU / 4 Go) | ~7,20 CHF | Une seule machine, rien à la maison | Serveur tombé = site **et** robot tombés ; Chrome + Shorts à l'étroit dans 4 Go | Écartée |
| **B. Robot à la maison, site sur un petit VPS** | **~5,40 CHF + ~2–3 CHF d'électricité** | Le site survit à une panne de la maison ; puissance illimitée pour les scripts ; code jamais hors de chez Nareg et GitHub | Deux machines à tenir ; achat unique ~500 CHF | **Retenue** |
| C. Tout à la maison | ~2–3 CHF d'électricité | Le moins cher | Panne maison = site injoignable ; ports ouverts chez soi ; IP dynamique ; contrat FAI | Écartée |
| Hébergement web Infomaniak (~11 CHF) | ~11 CHF | Géré | Pas de Chrome possible (prérendu, captures, Shorts) | Écartée |
| Cloudflare Pages gratuit à la place du VPS | 0 CHF | Gratuit, CDN mondial | Plafond 20 000 fichiers (la musique le dépasse), pas suisse | Gardée comme **porte de sortie** : le VPS est interchangeable |

## Architecture retenue

```
 Maison (mini-PC Linux)                      Infomaniak (VPS Lite, Suisse)
 ───────────────────────                     ──────────────────────────────
 minuterie :23 chaque heure                   serveur web (HTTPS automatique)
   scrape → commit → push GitHub (privé)      ├─ armenieinfo.ch   → releases/ch/actuel
   build → check → prérendu → capture         └─ armenianews.org  → releases/org/actuel
   rsync SSH ─────────────────────────────▶   bascule atomique (lien symbolique),
   sonde la prod, IndexNow, réseaux,          3 versions gardées pour revenir en arrière
   purge des salles, résumés
 minuterie 5 min : main a bougé ? → build + déploiement (remplace le « push → deploy »)
 tâches planifiées : brouillon Culture 03:00, lettre lundi, tableau de bord 2×/jour,
                     rendu des Shorts
 ping « je suis vivant » à chaque passage ──▶ service de surveillance ──▶ téléphone de Nareg

 GitHub (dépôt privé) : code + données, PR Culture, commandes /corrige /ajoute /rejette
```

### Mini-PC (maison)

- Ubuntu Server 24.04 LTS (choix de Claude : la cible de Puppeteer et de
  Chrome la mieux testée), mises à jour de sécurité automatiques, redémarrage
  automatique de nuit si un noyau l'exige.
- BIOS : **redémarrage après coupure de courant** (réglé par Nareg).
- **Réseau invité de la box** (décision de Nareg, 18 déc.) : le mini-PC y est
  branché, isolé des ordinateurs et téléphones de la maison. Une dépendance npm
  piégée ne voit ainsi que la machine du robot. Disque non chiffré (le
  chiffrement bloquerait le redémarrage seul) : la procédure de secours liste
  les clés à révoquer en cas de vol.
- Un utilisateur système dédié, sans droits administrateur, fait tourner le
  robot. Les tâches sont des **minuteries systemd** (relance et journal
  intégrés), pas des crons.
- Le pipeline horaire reprend **les mêmes étapes, dans le même ordre**, que
  `hourly.yml` (dont `continue-on-error` sur le prérendu et la capture, et les
  issues `[prerender-down]` / `[sources-down]` via `gh`). Il est extrait en un
  script versionné dans le dépôt, que le workflow GitHub et la machine peuvent
  appeler, pour ne pas avoir deux définitions qui divergent.
- Les secrets passent du coffre GitHub à un fichier lisible par le seul
  utilisateur du robot, **saisis par Nareg**. Claude ne les lit jamais.
- Les profils Chrome connectés (Instagram, Facebook) y sont recréés par Nareg ;
  `ig-scrape` et `fb-scrape` deviennent automatisables s'il le souhaite plus tard
  (hors périmètre).

### VPS Infomaniak

- **VPS Lite 2 vCPU / 2 Go / 40 Go, ~5,40 CHF/mois** (engagement annuel). Le
  modèle 20 Go est trop juste : 3 versions gardées × 2 vitrines × (site + musique
  ~1,7 Go à terme).
- Serveur web **Caddy** (choix de Claude : HTTPS automatique, configuration
  courte). Sa configuration est **générée depuis `firebase.json`** par un script
  du dépôt — en-têtes, redirections, 404 par vitrine, slash final des dossiers.
- Accès SSH par clé uniquement. La clé du mini-PC est **restreinte au dépôt des
  fichiers** dans le dossier des versions (pas de shell). Pare-feu : 22, 80, 443.
- Le VPS ne contient aucun secret du robot : compromis, il ne livre que le site
  public.

### GitHub

- Dépôt **privé**. Restent sur Actions **uniquement les workflows déclenchés par
  un événement GitHub** : `articles-check`, `articles-closed`, `articles-ideas`,
  `articles-merged`, `articles-publish`, `articles-revise`,
  `articles-translate`. Les **planifiés** (`hourly`, `articles`,
  `articles-backfill`, `newsletter`, `social-check`) et les lourds (`video`)
  passent à la maison. `diag` et `social-test` restent en manuel.
- Consommation à mesurer le premier mois ; cible ≤ 1 000 min.
- Le Worker `hourly-trigger` est retiré une fois la maison en service (son
  jeton n'a plus d'usage).
- Pertes du passage en privé à compenser : le secret scanning et la push
  protection deviennent payants → un contrôle de secrets avant chaque commit
  du robot (ex. gitleaks) sur le mini-PC.

### Points tranchés après relecture (choix de Claude, à corriger si besoin)

- **Pousser sur `main` depuis la maison** : une **clé de déploiement SSH**
  propre au dépôt, en écriture, sans expiration (pas de jeton qui expire en
  silence comme `GH_TOKEN` du Worker). Le ruleset « Protéger main » lui accorde
  le contournement nécessaire, et garde l'interdiction de suppression et de
  force-push. Contrairement à `GITHUB_TOKEN`, ses push **déclenchent** les
  workflows : le déclencheur `push` de `hourly.yml` est donc retiré (le
  déploiement après un push est fait par la minuterie de 5 min de la maison),
  et aucun workflow restant ne doit écouter `push` sur `main`.
- **Les Reels (`REEL_BASE`, release `reels-1`, ~161 MP4)** deviennent
  illisibles pour Facebook et Instagram une fois le dépôt privé. Ils sont
  recopiés dans le bucket **Cloudflare R2** déjà utilisé (trafic sortant
  gratuit), `REEL_BASE` pointe dessus, et `video.yml` / `reels:add` y déposent
  les nouveaux. À faire **avant** l'étape 6.
- **Les workflows GitHub qui lancent du travail désormais fait à la maison**
  (`gh workflow run hourly.yml`, `video.yml -f slug=…`, `social-check.yml`,
  dans `articles-merged`, `articles-publish`, `articles`, `articles-translate`)
  sont réécrits pour **déposer une demande** : une issue marquée d'une
  étiquette dédiée (`robot`), que le mini-PC relève toutes les 5 min, exécute
  et ferme. La garde « auteur = OWNER ou `github-actions[bot]` » s'applique à
  ces demandes comme aux commandes `/corrige`.
- **La musique** est servie sous `/musique/` des deux vitrines et bâtie par ce
  pipeline (branche `musique`, catalogue récupéré du dépôt `armenianmusicapp`).
  Les versions gardées sur le VPS partagent les fichiers inchangés (liens
  physiques, `rsync --link-dest`) : trois versions ne coûtent pas trois fois
  1,7 Go.
- **Les 4 domaines de redirection** (`armenieinfo.fr/.com`, `armenianews.net`,
  `voiceofarmenia.com`) sont des « Redirections Web » du Manager Infomaniak,
  pas Firebase : la migration ne les touche pas.
- **`armenie-info.web.app`** (URL d'images du README, captures Don Narek) : le
  site Hosting Firebase n'est pas supprimé mais réduit à une redirection 301
  vers armenieinfo.ch, gratuite à ce volume.

### Surveillance et alertes

- **Disponibilité** : un service gratuit sonde les deux domaines toutes les
  5 min et alerte le téléphone de Nareg.
- **Fraîcheur** : le robot envoie un « je suis vivant » à un service de type
  *dead man's switch* à chaque passage ; plus de signal pendant 3 h → alerte.
- Les issues `[sources-down]`, `[prerender-down]` et le tableau de bord épinglé
  continuent de fonctionner (issues d'un dépôt privé : Nareg reste notifié).
- Une **procédure de secours** écrite (`docs/hebergement-secours.md`) : quoi
  faire pour chaque alerte, comment revenir à Firebase en changeant le DNS.

## Bascule sans coupure

Firebase reste en ligne et en service jusqu'à la fin.

1. **VPS en parallèle.** Le VPS reçoit le même `dist/` que Firebase, sous une
   adresse d'essai. Un script compare, pour une liste d'URL (les 105 pages,
   redirections, 404, slash final, cartes `lien*.html`, `/play/`, sitemaps,
   robots, fichier IndexNow), le code HTTP **et** les en-têtes du VPS à ceux de
   la production. Aucun écart toléré sans explication.
2. **Robot maison en ombre.** Le mini-PC fait tourner le pipeline complet
   **sans aucun effet de bord** : pas de commit, pas de réseaux, pas de lettre,
   pas d'IndexNow, pas de YouTube, pas de purge. Il déploie seulement vers le
   VPS d'essai. Plusieurs jours consécutifs sans échec avant d'aller plus loin.
3. **Passage de relais.** Dans une même séance : GitHub cesse (workflows
   planifiés désactivés, Worker `hourly-trigger` arrêté), puis le mini-PC prend
   la main **avec** effets de bord. Un seul robot actif à tout instant.
4. **DNS.** *Révisé le 26 déc. 2026 par `docs/hebergement-cloudflare.md` :
   les zones passent d'abord chez Cloudflare, et la bascule s'y fait (nuage
   gris, puis orange), plus dans le Manager Infomaniak.*
   Les deux zones sont déjà chez Infomaniak (vérifié le 18 déc.
   2026 : armenieinfo.ch sur `ns11/ns12.infomaniak.ch`, armenianews.org sur
   `nsany1/nsany2.infomaniak.com`). Aujourd'hui : un enregistrement A par apex
   (`199.36.158.100`, Firebase), aucun AAAA, `www` en alias de l'apex. La
   bascule se fait donc dans le Manager Infomaniak : TTL abaissé la veille,
   puis les deux A pointent sur l'IP du VPS (AAAA ajouté si le VPS a une IPv6),
   en gardant les TXT existants (vérifications Google). Les deux domaines pointent sur le VPS.
   Les en-têtes et codes sont re-vérifiés en production.
5. **Firebase en secours** 2 à 4 semaines (dernier `dist/` en ligne), puis
   suppression des sites Hosting. Le projet Firebase reste pour la base des
   salles.
6. **Dépôt privé** une fois la consommation d'Actions mesurée sous la cible.

## Coûts

| Poste | Aujourd'hui | Après |
|---|---|---|
| Hébergement | Firebase Blaze, ~0 aujourd'hui, au Go demain | VPS ~5,40 CHF/mois, fixe |
| Calcul du robot | GitHub Actions gratuit (dépôt public) | Électricité ~20–40 CHF/an |
| Matériel | — | Mini-PC ~500 CHF, une fois |
| Dépôt privé | Impossible sans payer | Gratuit |

## Ce que fait Nareg

Acheter le mini-PC ; commander le VPS (compte, paiement) ; installer Linux par
clé USB et régler le BIOS ; saisir les secrets ; reconnecter Instagram et
Facebook dans le Chrome du mini-PC ; changer les DNS ; installer l'application
d'alerte sur son téléphone.

## Laissé au constructeur

Le choix exact des services de surveillance gratuits, le format du fichier de
secrets, le découpage du script de pipeline, la liste d'URL de comparaison,
l'outil de détection de secrets, la façon de garder les trois versions sur le
VPS.
