# Étape 2 — le jeton des runners jetables (19 décembre 2026)

Question : quel est le plus petit droit dont le mini-PC aura besoin pour
enregistrer une machine jetable (runner « just-in-time ») sur ArmenianNews,
et ce droit est-il acceptable si le mini-PC est pris ?

## Documentation (docs.github.com, lue le 19 déc. 2026)

| Point d'accès | Jeton à grain fin | GitHub App |
|---|---|---|
| `POST /repos/{owner}/{repo}/actions/runners/generate-jitconfig` | dépôt : **Administration** (écriture) | idem |
| `DELETE /repos/{owner}/{repo}/actions/runners/{id}` | dépôt : **Administration** (écriture) | idem |
| `POST /orgs/{org}/actions/runners/generate-jitconfig` | organisation : **Self-hosted runners** (écriture) | idem |

Aucune permission de dépôt plus étroite que « Administration » ne permet
d'enregistrer un runner. La permission « Self-hosted runners » n'existe qu'au
niveau d'une organisation.

## Mesure réelle

Un jeton à grain fin `essai-runner`, limité à `cobranian/ArmenianNews`,
expiration 7 jours, créé dans la séance (valeur jamais vue par Claude : lue
depuis un fichier local, effacé ensuite).

| Essai | Permissions du jeton | Résultat |
|---|---|---|
| 1 | Actions (écriture) + Metadata (lecture) | **HTTP 403** « Resource not accessible by personal access token » |
| 2 | + Administration (écriture) | **HTTP 201**, runner n° 21 créé (libellé `essai`) |
| nettoyage | — | runner 21 supprimé (HTTP 204) ; `actions/runners` : 0 runner ; jeton supprimé sur GitHub (le jeton `hourly-trigger` est intact) |

## Décision

**Le dépôt personnel ne suffit pas.** La seule permission qui marche,
« Administration » en écriture, couvre aussi (selon GitHub : « Repository
creation, deletion, settings, teams, and collaborators ») les rulesets, les
réglages et la suppression du dépôt. Posée sur le mini-PC, elle permettrait à
un intrus de défaire la protection de `main` construite au plan 1 — le
scénario que la conception cherche à empêcher.

**Passage d'ArmenianNews dans une organisation GitHub gratuite**, dont la
permission « Self-hosted runners » ne sert qu'à enregistrer et retirer des
runners. Le passage est une tâche du plan 3 (janvier 2027, mini-PC) ; rien
n'est changé avant.

## Ce que le passage touchera (inventaire du 19 déc. 2026)

- **Secrets et variables d'Actions** du dépôt (`gh secret list`,
  `gh variable list`) : vérifier après le transfert qu'ils sont tous là, et
  le ruleset de `main`.
- **Worker `hourly-trigger`** (`proxy/hourly-trigger-worker.js`,
  `proxy/wrangler-trigger.toml`) : l'URL du dépôt et son jeton `GH_TOKEN`
  (jeton à grain fin du compte personnel, à recréer côté organisation).
- **URL écrites en dur** `cobranian/ArmenianNews` : `scripts/publication-check.mjs`,
  `scripts/lib/publication-check.mjs`, `scripts/reels-to-r2.mjs`, et les
  workflows `articles-*.yml`, `hourly.yml`, `newsletter.yml`,
  `robot-promote.yml`, `social-check.yml`, `video.yml` (GitHub redirige
  l'ancienne URL, mais ne pas s'y fier : les mettre à jour).
- **Gardes `OWNER`** des workflows `articles-*` (`author_association`) : dans
  une organisation, Nareg devient `MEMBER` ou `OWNER` selon son rôle — à
  vérifier, sinon `/corrige` et « Faits vérifiés » cessent de marcher.
- **GitHub App `armenieinfo-promotion`** (tâche 7.1) : la créer directement
  sous l'organisation si le passage est décidé avant sa création.
- Dependabot, Pages de réglages, notifications : à revoir après le transfert.
