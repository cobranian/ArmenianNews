# Hébergement : la sécurité à chaque étape, VPS chez OVHcloud

Date : 19 décembre 2026 · Statut : conception, à approuver par Nareg

Révise `2026-12-18-hebergement-maison-infomaniak-design.md` (« la conception
du 18 ») sur deux points : le **fournisseur du VPS** et la **sécurité**, qui
devient une porte à franchir à chaque étape au lieu d'une liste de bonnes
pratiques. Tout ce que ce document ne contredit pas reste valable.

## Intention

Nareg garde le plan du 18 (robot sur un mini-PC à la maison, site sur un petit
VPS, Firebase en secours puis arrêté). Il ajoute une exigence : **qu'une
personne ne puisse pas prendre le contrôle du mini-PC**, et plus largement de la
chaîne qui publie Arménie Info.

**La menace, dite par Nareg (19 déc.)** : les deux — attaques automatiques au
hasard, et **surtout quelqu'un qui vise Arménie Info** pour ce que le site
publie. Le contexte la rend réelle : quatre comptes Instagram du site piratés en
novembre 2026, et des logiciels espions visant des journalistes et la société
civile arméniens documentés (Access Now, Citizen Lab, 2023).

**Ce qu'un attaquant ciblé chercherait** : publier de faux contenus sous la
marque (site, réseaux, lettre, YouTube), faire tomber le site, espionner. **Par
où il passerait d'abord** : pas le mini-PC de front, mais Nareg — ses comptes
(hameçonnage), son PC de développement, son téléphone. Qui écrit dans le dépôt
GitHub commande le mini-PC, puisque le mini-PC exécute ce que contient le dépôt.

## Décisions de Nareg (19 déc. 2026)

- **VPS : OVHcloud VPS-1** (gamme 2027 : 2 vCPU, 4 Go, 40 Go NVMe, ~4,49 € HT
  par mois, sans engagement), à la place du VPS Lite Infomaniak. Chiffres lus
  chez des comparateurs, à confirmer à la commande.
- **Le mini-PC est gardé** (GMKtec M5 Ultra, achat le 1er janvier 2027). Le
  « tout sur un VPS-2 » a été écarté : secrets et sessions exposés sur la
  machine qui répond à Internet, adresse de datacenter refusée par plusieurs
  sources, une panne qui fait tout tomber.
- **Tests d'intrusion** : faits par Claude **à chaque étape**, puis **un test
  par un professionnel indépendant avant la bascule des DNS**.
- **Une machine neuve à chaque passage** (approche B ci-dessous) pour le robot.
- **Comptes** : passage aux clés physiques (étape 0). Nareg a un **Android**.
  Aujourd'hui : mot de passe + code TOTP, **les deux dans le même KeePass**
  (trois copies : PC de développement, Proton, clé USB) — donc en pratique un
  seul facteur.

## Objectifs

1. Une prise de contrôle d'un passage du robot **ne survit pas** au passage.
2. Le mini-PC lui-même **n'exécute jamais** le code du dépôt et ne garde aucun
   secret du robot.
3. Les comptes qui commandent la chaîne (Google, GitHub, Infomaniak, OVHcloud,
   Cloudflare, Meta) **résistent à l'hameçonnage**.
4. Toute modification non voulue du site servi **se voit en minutes**, sur le
   téléphone de Nareg.
5. Chaque étape a sa **porte** : durcissement fait, tests de Claude passés,
   résultat écrit. On ne passe pas à l'étape suivante sans elle.
6. Remettre tout en état tient en **une séance**, sur une procédure écrite.

## Non-objectifs

- Protéger contre un attaquant qui a la main physique sur le mini-PC pendant
  longtemps : la réponse est la révocation des clés (procédure de secours).
- Un relais mondial (CDN) dès maintenant : décidé plus tard sur les chiffres
  (voir Latence).
- Découper les workflows par niveau de risque (approche C) : remis à plus tard,
  selon le rapport du test professionnel.
- Automatiser `ig-scrape` / `fb-scrape` : ils restent manuels, sur le PC de
  Nareg. Les profils Chrome connectés n'entrent donc **jamais** dans le robot.

## Anti-objectifs — échecs même si « ça marche »

- **Un faux sentiment de sécurité** : des tests qui passent parce qu'ils ne
  testent rien. Chaque test a un **témoin** qui prouve qu'il peut échouer
  (ex. : la sonde d'intégrité doit sonner sur une page modifiée exprès).
- **Un secret qui se retrouve sur un disque** du mini-PC hors de la machine
  jetable, ou dans un journal.
- **Une sécurité qui casse la publication en silence** (pare-feu trop serré qui
  coupe une source, sans `✗` au log).
- **Un accès verrouillé pour Nareg lui-même** : clé perdue sans secours,
  codes de récupération introuvables.
- Tous les anti-objectifs de la conception du 18 restent (maison exposée,
  doublons sur les réseaux, panne muette, régression SEO).

## Contraintes

- Tests d'intrusion **uniquement sur les machines et comptes de Nareg**, avec
  son accord à chaque étape. Jamais sur l'infrastructure d'OVHcloud,
  d'Infomaniak ou de GitHub au-delà de nos propres ressources.
- Claude ne voit **jamais** un mot de passe, un code ou une clé privée : Nareg
  saisit, Claude vérifie le résultat.
- Règles du dépôt inchangées : actions épinglées par SHA, `main` protégé,
  jamais de déploiement lancé à la main depuis un poste connecté.
- Les achats (mini-PC, VPS) restent en **2027** (fiscalité). L'étape 0 et
  l'audit du PC se font **avant**, en décembre.

## Approches considérées (pour le robot)

| | Principe | Pour | Contre | Verdict |
|---|---|---|---|---|
| A. Mini-PC durci, runner permanent | Compte sans droits, Chrome en bac à sable, surveillance des fichiers | Simple, caches chauds | Une intrusion **reste installée** et voit les secrets des passages suivants ; on compte sur la détection | Écartée |
| **B. Une machine neuve à chaque passage** | Le mini-PC crée une petite VM depuis une image propre, le runner y fait **un seul** job, la VM est détruite | L'intrusion meurt avec le passage ; l'hôte n'exécute jamais le code du dépôt | Mise en place plus longue ; ~1–2 min de démarrage par passage ; jeton GitHub de création de runners sur l'hôte | **Retenue par Nareg** |
| C. B + clés séparées par niveau de risque | Passages qui lisent Internet sans aucune clé de publication | Même Chrome compromis ne publie rien | Découper ~1 300 lignes de workflows délicats | Plus tard, si le test pro le demande |

## Architecture de sécurité, couche par couche

### Étape 0 — Les comptes de Nareg

- **Deux clés physiques FIDO2 avec NFC** (fonctionnent avec Android) : une sur
  Nareg, une de secours rangée ailleurs. ~50–60 CHF pièce, à vérifier.
- **Comptes critiques**, dans cet ordre : Google (avec le **Programme Protection
  Avancée**), GitHub, Infomaniak (domaines et DNS : qui les tient détourne le
  site, quel que soit le serveur), OVHcloud, Cloudflare, Meta. Second facteur =
  les deux clés. Leurs codes TOTP **quittent le KeePass** (désactivés là où la
  clé suffit). Pas de SMS de secours. Codes de récupération **imprimés**, rangés
  avec la clé de secours. Sessions actives et applications tierces autorisées
  revues et purgées.
- **Comptes secondaires** (Buttondown, Bluesky, Telegram, Tailscale s'il a son
  propre compte, etc.) : codes TOTP déplacés du KeePass vers une application
  Android (Aegis). Mot de passe sur le PC, code sur le téléphone.
- Le KeePass garde ses trois copies et ne contient plus que des mots de passe.
- Si un service n'accepte pas les clés physiques (Infomaniak, OVHcloud : à
  vérifier), son code TOTP va dans Aegis, jamais dans le KeePass.

### Étape 1 — Le PC de développement (Windows 11 Famille)

Deuxième cible la plus précieuse : il tient le KeePass et des accès connectés
(GitHub, Firebase, Wrangler, clés SSH). Audit par Claude, corrections avec
Nareg :

- logiciels lancés au démarrage, tâches planifiées, services inconnus ;
- extensions des navigateurs (une extension malveillante lit tout) ;
- accès en clair sur le disque : `~/.ssh`, jetons Firebase / Wrangler / `gh`,
  fichiers `.env` des projets, historique du terminal ;
- Defender (analyse complète), mises à jour Windows, chiffrement de
  l'appareil (Windows Famille : « chiffrement de l'appareil » si le matériel le
  permet) ;
- comptes Windows : Nareg utilise un compte **sans** droits d'administrateur au
  quotidien si possible ;
- les clés SSH reçoivent une phrase de passe ; les accès CLI devenus inutiles
  sont déconnectés.

### Étape 2 — GitHub

- Dépôt rendu **privé** avant de brancher les runners (décision du 18).
- Le ruleset de `main` garde ses protections ; la clé de déploiement du robot
  ne contourne que ce qui est nécessaire (conception du 18).
- **Le jeton qui crée les runners jetables** : l'API « JIT runner config » sur
  un dépôt personnel demande probablement la permission **Administration** du
  dépôt — trop large pour une machine à la maison. **À vérifier** avant la
  construction. Si c'est le cas : déplacer le dépôt dans une **organisation
  GitHub gratuite**, où une GitHub App peut ne recevoir que la permission
  « Self-hosted runners ». Le déplacement se teste d'abord (secrets,
  variables, Worker `hourly-trigger`, intégrations, URL redirigées).
- Seuls les workflows planifiés et lourds vont sur les runners `maison` ;
  ceux déclenchés par une PR ou un commentaire restent sur `ubuntu-latest`
  (conception du 18). Un contrôle automatique (test du dépôt) échoue si un
  workflow déclenché par `pull_request`, `issue_comment` ou `issues` vise le
  label `maison`.
- Analyse des workflows par `actionlint` et `zizmor` (injections de
  `${{ github.event... }}` dans des `run:`).

### Étape 3 — Le mini-PC

**L'hôte** (Ubuntu Server 24.04 LTS) ne fait que trois choses : créer et
détruire les VM, tenir le jeton de création de runners, être administré par
Tailscale.

- Mises à jour automatiques, redémarrage de nuit si le noyau l'exige.
- Aucun port entrant ; SSH écoute **uniquement** sur l'interface Tailscale ;
  ACL Tailscale : seul le PC de Nareg y accède.
- BIOS : mot de passe administrateur, démarrage USB désactivé, Secure Boot,
  redémarrage après coupure (conception du 18).
- Réseau invité de la box (conception du 18).
- Disque : chiffrement lié au TPM à évaluer (doit permettre le redémarrage
  seul) ; sinon non chiffré, et la procédure de secours révoque le jeton de
  runners en cas de vol.
- Surveillance de l'intégrité de l'hôte (AIDE ou équivalent) avec alerte.

**Les machines jetables** :

- Des **VM** (pas des conteneurs : noyau séparé), gérées par Incus (choix de
  Claude, à confirmer par le constructeur).
- Une **image de base** construite et versionnée depuis le dépôt (Ubuntu,
  Node, Chrome, ffmpeg, runner GitHub), reconstruite chaque semaine pour les
  mises à jour ; l'image est figée, jamais modifiée par un passage.
- Chaque VM reçoit un runner **éphémère** (un seul job), puis est détruite.
  Deux VM au plus en même temps (deux runners, conception du 18), ~8 Go chacune
  — le mini-PC choisi (GMKtec M5 Ultra) a **32 Go**, l'hôte en garde le reste.
- **Qui fait changer l'image** : sa recette vit dans `infra/home/` du dépôt.
  Le robot ne peut pas y écrire (voir « Ce que le robot peut pousser ») ; un
  changement de recette passe donc par une PR de Nareg. La reconstruction
  hebdomadaire se fait **dans une VM de construction**, jamais sur l'hôte, à
  partir du dernier commit de `main` qui a touché `infra/home/` ; tout
  changement de recette déclenche une alerte téléphone.
- **Réseau des VM** : accès à Internet seulement. Interdits : l'hôte (hors le
  strict nécessaire au démarrage), le réseau de la maison et la box, l'API
  d'Incus, Tailscale.
- **Caches gardés entre passages** (npm, ressources vidéo) : sur un volume à
  part. npm vérifie chaque paquet contre les empreintes du `package-lock` ; les
  autres caches sont contrôlés par empreinte ou montés en lecture seule. Un
  cache qui ne peut pas être vérifié n'est pas partagé.
- Les secrets n'existent que **dans la VM, le temps du job** (fournis par
  GitHub au runner). Rien n'est écrit sur l'hôte.

### Ce que le robot peut pousser

Un passage compromis ne survit pas dans la VM, mais il pourrait survivre **par
le dépôt** : le robot a le droit d'écrire sur `main`, il pourrait y glisser un
workflow ou un script que le passage suivant exécuterait. Aujourd'hui, tout ce
que le robot pousse est sous `src/data/`, `public/cc/` et `public/da/`
(lignes `git add` de `hourly.yml`, `video.yml`, `newsletter.yml`).

**Décision de Nareg (19 déc.) : une branche de données vérifiée par GitHub.**
Options écartées : une règle de chemins GitHub (existence incertaine sur un
dépôt privé gratuit) et une simple alerte (détection après coup).

- Le robot **ne peut plus écrire sur `main`** : il n'est dans aucune liste de
  contournement du ruleset. Il pousse ses commits sur une branche dédiée
  (`robot-data/<…>`).
- Un workflow sur **`ubuntu-latest`** (jamais sur `maison`), `robot-promote.yml`,
  vérifie que le diff avec `main` ne touche **que** `src/data/`, `public/cc/` et
  `public/da/` (et par extension), puis porte ces commits sur `main`. Tout autre
  chemin → refus, rien n'est fusionné, alerte téléphone et issue.
- **Décisions prises à l'implémentation.** (1) Un push fait avec `GITHUB_TOKEN`
  ne déclenche aucun workflow : ce n'est donc pas le push qui lance la
  promotion, c'est `scripts/robot-push.mjs` qui la **lance lui-même** par
  `workflow_dispatch` (déclencheur unique de `robot-promote.yml`, gardé sur
  `main` : un run lancé depuis `robot-data/**` exécuterait le YAML de cette
  branche). (2) Il attend la fin de la promotion **600 s par défaut**
  (`ROBOT_PUSH_TIMEOUT_MS`), pour que le registre social soit sur `main` avant
  l'envoi. (3) Toute identité du robot **autre que `GITHUB_TOKEN`** rouvrirait
  le trou « YAML venu d'une branche du robot » : un push fait avec un autre
  jeton déclencherait les workflows de cette branche. Seule la promotion, qui
  exécute le code de `main`, peut utiliser l'App « armenieinfo-promotion »
  (facultative tant qu'elle n'existe pas : repli sur `GITHUB_TOKEN`).
- Conséquences : la recette des VM (`infra/home/`), les workflows et les
  scripts ne changent que par une PR de Nareg. `hourly.yml` ignore les commits
  de promotion (`robot: …`) pour ne pas se relancer en boucle.
- Coût : la branche de données coûte **un run de promotion par poussée du
  robot**, arrondi à la minute par GitHub : **~1 000 min/mois** (et non 300–400).
  Total estimé du dépôt privé : **~1 300–1 500 min sur 2 000**. À mesurer le
  premier mois (déjà prévu par la conception du 18) ; `main` reçoit
  l'instantané ~1 min après le déploiement (le passage déploie depuis sa propre
  copie, comme aujourd'hui).
- **Laissé au constructeur, à vérifier** : quelle identité porte les commits
  sur `main` malgré le ruleset (GitHub Actions ou une GitHub App en
  contournement, la seule) ; comment porter les commits quand `main` a avancé
  entre-temps (fusion d'une PR) — jamais de force-push ; un test qui échoue si
  un workflow `maison` pousse ailleurs que sur `robot-data`.

### Les salles de jeu (échecs, backgammon)

Restent chez Google : Realtime Database du projet Firebase `armenie-info`
(conception du 18). Seul l'**hébergement** des pages part chez OVHcloud ; les
jeux, copiés dans `public/play/`, sont servis par le VPS et parlent toujours à
la base Google. La purge horaire des salles tourne sur le runner `maison` avec
sa clé à part (`FIREBASE_SERVICE_ACCOUNT_PURGE`). Deux ajouts :

- **Facture** : la base est au forfait Blaze, sans plafond. Une **alerte de
  budget** Google Cloud (quelques CHF) prévient Nareg ; elle n'arrête rien
  d'elle-même. Couper la facturation automatiquement au-delà d'un seuil est
  possible mais couperait aussi la base : à décider si l'alerte sonne un jour.
- **Tests** : les règles de la base (déployées le 5 déc.) entrent dans les tests
  de l'étape 4 : lire ou écrire hors d'une salle, écrire une salle géante →
  refusé ; créer des salles en rafale → mesurer ce que cela coûterait (les
  règles ne savent pas limiter un débit).

### Étape 4 — Le VPS OVHcloud

- Lieu : **Strasbourg** si le VPS-1 y est proposé, sinon Francfort (proximité
  de la Suisse). Un seul lieu (voir Latence).
- Ubuntu 24.04 ; `infra/vps/setup.sh` reste valable (Caddy, versions
  scellées, `robot-gate`, clé du robot limitée au dépôt des fichiers) ; les
  textes « Infomaniak » sont mis à jour.
- Connexion d'administration : SSH par clé seulement (clé du PC de Nareg avec
  phrase de passe), pas de mot de passe, pas de `root` direct.
- Pare-feu **deux fois** : celui d'OVHcloud en amont (22, 80, 443) et `nftables`
  sur la machine. SSH d'administration limité si possible (Tailscale sur le
  VPS, ou liste d'adresses).
- Anti-DDoS d'OVHcloud (inclus). Protection contre les essais de mots de passe
  (fail2ban ou CrowdSec, au choix du constructeur).
- Le VPS ne contient aucun secret du robot (conception du 18).
- **Cloudflare devant le VPS** (ajout du 26 déc. 2026,
  `docs/hebergement-cloudflare.md`) : adresse réelle du lecteur dans Caddy et
  CrowdSec, renouvellement du certificat mesuré derrière le proxy sur
  l'adresse d'essai, puis origine fermée aux seules plages Cloudflare. Entre
  dans les tests de l'étape 4.

### Étape 5 — Surveillance et alertes

S'ajoute à ce que prévoit la conception du 18 (disponibilité, « je suis
vivant », issues `[sources-down]`) :

- **Sonde d'intégrité externe** : toutes les 5 minutes, depuis un service hors
  de la maison et hors du VPS, compare un échantillon de pages servies à
  l'empreinte de la version attendue (publiée par le robot à chaque
  déploiement). Écart → alerte téléphone. **Témoin** : une page modifiée exprès
  sur le VPS doit déclencher l'alerte. *Choix de Claude* : elle protège contre
  une altération **du VPS**. Un robot compromis publierait aussi la mauvaise
  empreinte ; ce cas-là est couvert par la limite de ce que le robot peut
  pousser et par l'alerte sur ses commits, pas par la sonde.
- Alerte sur **connexion SSH d'administration** au VPS et au mini-PC.
- Alerte sur **modification de fichier système** de l'hôte du mini-PC.
- Alertes des comptes critiques (Google, GitHub) vers une adresse lue sur le
  téléphone.

### Procédure de secours

`docs/hebergement-secours.md` (prévu le 18) gagne une page **« compromission
suspectée »** : quelles clés révoquer et dans quel ordre (clé de déploiement
GitHub, jeton de runners, clé SSH du VPS, clés des réseaux sociaux, YouTube,
Buttondown, R2), comment revenir à Firebase, comment réinstaller le mini-PC
depuis zéro, qui prévenir.

## Tests d'intrusion

### Ceux de Claude, à chaque étape (la porte)

Chaque test est écrit avec son **témoin** (le cas qui doit échouer). Le
résultat est consigné dans `docs/securite/AAAA-MM-JJ-<étape>.md`.

| Étape | Ce que Claude tente |
|---|---|
| 0. Comptes | Connexion à chaque compte critique depuis un navigateur privé : refusée sans la clé ; aucun SMS de secours ; sessions et applications tierces purgées |
| 1. PC de dev | Recherche d'accès en clair sur le disque ; inventaire démarrage / extensions ; Defender ; vérifier que les clés SSH demandent une phrase de passe |
| 2. GitHub | Faire tourner un job sur le runner `maison` depuis une PR, une issue, un commentaire : impossible ; depuis une VM du robot, pousser sur `main`, et pousser sur `robot-data` un fichier hors des trois dossiers → refusé et alerte reçue ; `zizmor` / `actionlint` sans alerte ; la clé de déploiement ne peut ni supprimer `main` ni forcer un push |
| 3. Mini-PC | Balayage des ports depuis Internet (adresse de la box) et depuis le réseau invité : rien d'ouvert. **Depuis une VM** : joindre l'hôte, la box, le réseau de la maison, l'API d'Incus, Tailscale → refusé. Laisser un fichier piégé dans une VM → absent de la suivante. Empoisonner le cache npm → refusé par l'empreinte. Sortir du compte robot vers l'administrateur. Lynis sur l'hôte |
| 4. VPS | Balayage TCP et UDP complet ; audit SSH (`ssh-audit`) et TLS (`testssl.sh`) ; avec la clé du robot : obtenir un shell, écrire hors du dossier des versions, suivre un lien symbolique, remplacer une version servie → tout refusé ; traversée de chemins et fichiers cachés par Caddy ; redirections ouvertes (déjà dans `infra/vps/README.md`) ; Lynis |
| 5. Surveillance | Témoins : page modifiée, connexion SSH, fichier système touché, robot muet 3 h → chaque alerte arrive sur le téléphone |
| Avant le test pro | Répétition générale de toutes les portes |

### Celui d'un professionnel, avant la bascule des DNS

- Un prestataire indépendant, choisi sur devis (ordre de grandeur 1 000 à
  3 000 CHF, à confirmer). Périmètre proposé : le VPS et le site depuis
  Internet, le mini-PC depuis Internet et depuis le réseau invité, le dépôt et
  ses workflows (revue), la procédure de compromission.
- Il reçoit ce document et les rapports de Claude.
- Les failles graves sont corrigées **avant** les DNS ; le reste est daté.

## Ordre des étapes (remplace « Bascule sans coupure » du 18 pour l'ordre)

| # | Quand | Étape | Porte |
|---|---|---|---|
| 0 | décembre 2026 | Clés physiques, comptes critiques et secondaires | tests 0 |
| 1 | décembre 2026 | Audit et nettoyage du PC de développement | tests 1 |
| 2 | décembre / janvier | Vérifier le jeton de runners ; si besoin, essai du passage en organisation | décision écrite |
| 3 | dès le 1er janvier 2027 | Commande du VPS OVHcloud, achat du mini-PC | — |
| 4 | janvier | VPS installé et durci, parité avec Firebase | tests 4 |
| 5 | janvier | Mini-PC : hôte durci, image, VM jetables | tests 3 |
| 6 | janvier | Surveillance et alertes en place | tests 5 |
| 7 | janvier | Dépôt privé, runners branchés, essai `DEPLOY_TARGET=both` plusieurs jours | tests 2 |
| 8 | janvier / février | Passage de relais (un seul robot actif) | répétition générale |
| 9 | février | **Test professionnel**, corrections | rapport accepté |
| 3 bis | janvier | Zones DNS chez Cloudflare, nuage gris (`docs/hebergement-cloudflare.md`, phase A) | site, courrier, DNSSEC rallumé |
| 10 | février | Bascule DNS dans Cloudflare : nuage gris, puis orange (phase B) | sondes de production, contrôles du proxy |
| 11 | + 2 à 4 semaines | Firebase en secours, puis arrêt de l'hébergement | — |

## Latence

Un VPS vit dans un seul lieu. Depuis Strasbourg : ~10–20 ms pour la Suisse et
la France, ~60–80 ms pour Erevan, ~100–200 ms pour les Amériques. Firebase sert
aujourd'hui depuis des relais mondiaux : la diaspora lointaine perdra quelques
dixièmes de seconde au premier chargement. **Décision reportée** : Nareg lit la
part des lecteurs hors d'Europe dans Google Analytics ; si elle est forte, on
ajoute un CDN **à crédit prépayé** (facture plafonnée, objectif du 18).
*26 déc. 2026 : le proxy Cloudflare gratuit de la phase B répond à ce point
pour les fichiers statiques ; à mesurer après la bascule.*

## Coûts ajoutés

| Poste | Montant |
|---|---|
| VPS OVHcloud VPS-1 | ~4,49 € HT/mois (au lieu de 5,40 CHF chez Infomaniak) |
| Deux clés physiques | ~100–120 CHF, une fois |
| Test d'intrusion professionnel | ~1 000–3 000 CHF, une fois (devis) |
| Organisation GitHub | 0 (offre gratuite), si nécessaire |

## Ce que fait Nareg

Acheter les deux clés ; enrôler chaque compte (guidé) ; imprimer et ranger les
codes de récupération ; installer Aegis ; commander le VPS et le mini-PC en
janvier ; régler le BIOS ; installer Linux ; recevoir les alertes sur Android ;
choisir le prestataire du test professionnel ; lire le rapport.

## Laissé au constructeur

L'outil de virtualisation exact (Incus proposé) et la façon de construire
l'image ; fail2ban ou CrowdSec ; AIDE ou équivalent ; le service de la sonde
d'intégrité et le format de l'empreinte publiée ; le service d'alerte
téléphone ; la forme des rapports de test ; le chiffrement du disque de l'hôte
s'il reste compatible avec le redémarrage seul.
