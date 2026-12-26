# Hébergement : secours et compromission

Conception : `docs/superpowers/specs/2026-12-19-hebergement-securite-design.md`.

## Compromission suspectée

À lire dès qu'un signe inquiète : une publication que personne n'a faite, un
fichier du site modifié, un jeton ou une clé qui s'est affiché quelque part, un
appareil perdu ou ouvert par un inconnu, une alerte `[robot-refus]`.

**Règle : on révoque d'abord, on enquête ensuite.** Une clé révoquée à tort se
recrée en dix minutes ; une clé valide dans les mains d'autrui publie sous le
nom du site. Claude ne voit jamais une valeur : Nareg saisit, Claude vérifie le
résultat (`gh secret set` lit un fichier ou l'entrée standard, jamais un
argument visible).

### 1. Couper l'accès (dans cet ordre)

1. **Comptes critiques** (GitHub, Google/Firebase, Cloudflare, OVHcloud,
   messagerie) : fermer toutes les sessions ouvertes, retirer les appareils
   inconnus, **contrôler les clés physiques et les clés d'accès enregistrées**
   (retirer toute clé qui n'est pas dans la poche de Nareg), puis changer le
   mot de passe. Où : réglages de sécurité de chaque compte.
2. **App GitHub « armenieinfo-promotion »** : c'est elle qui fusionne les
   données du robot dans `main`. Réglages du compte → Developer settings →
   GitHub Apps → armenieinfo-promotion → *Private keys* : **révoquer la clé,
   en générer une nouvelle**, la poser dans le secret `PROMOTION_APP_KEY`.
   Avant la création de l'App, le jeton `GITHUB_TOKEN` fait ce travail : rien
   à révoquer, mais les droits du dépôt se contrôlent (étape 2).
3. **Secrets des services** (dépôt → Settings → Secrets and variables →
   Actions) : réseaux sociaux (Facebook/Instagram, Bluesky, Telegram, LinkedIn,
   WhatsApp), YouTube (jetons par langue), Buttondown (une clé par compte),
   Gemini, OpenRouter, Cloudflare R2 (`CLOUDFLARE_R2_TOKEN`), Firebase **×3**
   (`FIREBASE_SERVICE_ACCOUNT_CH`, `_ORG`, `_PURGE` : supprimer la clé côté
   Google Cloud, pas seulement le secret), `HC_PING_URL`.
   Pour chacun : révoquer **chez le fournisseur**, recréer, puis
   `gh secret set NOM < fichier` (jamais en argument).
4. **`GH_TOKEN` du Worker `hourly-trigger`** (Cloudflare → Workers) : révoquer
   le jeton à grain fin côté GitHub, en créer un (Actions : Read and write, ce
   seul dépôt), le saisir dans le Worker.
5. **Runner `maison` et VPS** — *plan 2 / plan 3* : retirer le runner
   (Settings → Actions → Runners), éteindre le mini-PC, changer les clés SSH
   du VPS et la clé `VPS_SSH_KEY`. Étapes à détailler quand ces plans existent.

### 2. Vérifier que tout est bien coupé

- `gh secret list` : chaque secret touché porte une date de mise à jour
  **postérieure** à l'incident ; un secret ancien est un secret non renouvelé.
- `gh api repos/cobranian/ArmenianNews/keys` et la liste des *deploy keys*,
  des GitHub Apps installées, des jetons personnels : rien d'inconnu.
- Chez chaque fournisseur, la liste des jetons/clés actifs ne doit montrer que
  les nouveaux.
- `gh run list --limit 30` : aucun run que Nareg ne reconnaît pas ; annuler
  les runs en cours suspects.

### 3. Relire `main` depuis le dernier commit sûr

Les commits du robot sont tous préfixés `robot:` ou `data:` ; tout le reste
vient de Nareg ou de ses PR.

```bash
git fetch origin
git log origin/main --format='%h %an %ad %s' --date=short \
  | grep -v ' robot: \| data: ' | head -50
git log origin/main --author=cobranian --format='%h %ad %s' --date=short | head -20
```

Repérer le dernier commit que Nareg reconnaît, puis relire tout ce qui suit :

```bash
git diff <dernier-sûr> origin/main -- .github scripts infra proxy firebase.json package.json package-lock.json
```

Le robot ne doit avoir touché que `src/data/`, `public/cc/`, `public/da/`. Tout
écart ailleurs est la preuve. **`main` ne se force jamais et ne se supprime
jamais** : on corrige par une PR (ou un `git revert`) qui retire le contenu
piégé, après quoi on redéploie par `workflow_dispatch` de `hourly.yml`.

### 4. Conserver les preuves (ne rien effacer)

- Les **étiquettes `robot-refuse/*`** : chacune pointe le commit exact que la
  promotion a refusé. Ne pas les supprimer avant la fin de l'enquête.
- Les **issues `[robot-refus]`** (même fermées) : date et motif de chaque refus.
- Les branches `robot-data/*` en attente, les journaux des runs
  (`gh run view <id> --log`), les journaux de l'App (Settings → Advanced →
  Recent deliveries) et les journaux d'audit GitHub / Google / Cloudflare.
- Exporter ces éléments avant toute purge.

### 5. Qui prévenir

- **Nareg** (alerte `[robot-refus]` sur l'application GitHub, Android).
- Les **plateformes dont une clé a fui** (Meta, Google/YouTube, Buttondown…) si
  une publication a eu lieu, pour signalement et restauration.
- Les **lecteurs**, si une page fausse a été servie : message sur les réseaux
  et correction datée sur le site.
- L'hébergeur (OVHcloud, Google) si l'intrusion touche leur plateforme.

### 6. Reprise

Une fois les clés neuves en place : un run manuel de `hourly.yml`, puis
contrôler le site servi (accueil, `/radio/`, `/hy/`) et la sonde de production.
Écrire un rapport daté dans `docs/securite/AAAA-MM-JJ-<étape>.md`, **sans aucun
secret**.

## Pannes du proxy Cloudflare

Une fois le site derrière Cloudflare (526, 521, 522, lecteurs bloqués par un
défi, retour à Firebase) : tableau « Secours » de
`docs/hebergement-cloudflare.md`. Premier geste tant que l'origine n'est pas
fermée : repasser l'enregistrement en nuage gris.
