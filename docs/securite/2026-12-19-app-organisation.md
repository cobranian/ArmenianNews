# Organisation GitHub et App de promotion (19 décembre 2026)

Suite de l'étape 2 (`2026-12-19-jeton-runners.md`) et étape 1 de la tâche 7
du plan sécurité 1. Aucun secret dans ce rapport.

## Organisation `armenieinfo`

- Créée le 19 déc. 2026 (plan gratuit), propriétaire : Nareg (`cobranian`).
- Durcie à la création : droits de base des membres **aucun**
  (`default_repository_permission: none`), les membres ne créent pas de
  dépôts. GitHub refuse l'option « dépôts privés seulement » au plan gratuit.
- **Le dépôt ArmenianNews n'est pas transféré** : le transfert est prévu en
  janvier 2027 avec le mini-PC (inventaire dans `2026-12-19-jeton-runners.md`).
- À faire à la séance des comptes (tâche 1) : exiger la double
  authentification des membres de l'organisation.

## App `armenieinfo-promotion`

- Une App **privée** de l'organisation ne peut s'installer que sur les dépôts
  de l'organisation : tant qu'ArmenianNews est sur le compte personnel, l'App
  est créée **sous le compte personnel** et sa propriété sera transférée à
  l'organisation en même temps que le dépôt.
- Permissions de dépôt : Contents (lecture/écriture), Pull requests
  (lecture/écriture), Metadata (lecture, imposée). Aucune permission
  d'organisation ni de compte. Webhook désactivé. Installable sur ce compte
  seulement, installée sur `cobranian/ArmenianNews` **seul**.
- Identifiant public (Client ID) dans la variable de dépôt `PROMOTION_APP_ID`
  (les workflows le passent à `actions/create-github-app-token` en
  `client-id`).
- Clé privée : générée et posée par Nareg dans le secret `PROMOTION_APP_KEY`
  depuis sa console (`gh secret set`, entrée standard), fichier `.pem`
  supprimé ensuite. Claude ne l'a jamais vue.

## Vérification

| Contrôle | Résultat |
|---|---|
| `gh secret list` | `PROMOTION_APP_KEY` présent (19 déc. 22:50 UTC) |
| `.pem` dans Téléchargements | absent |
| `gh variable list` | `PROMOTION_APP_ID` présent |
| `robot-promote.yml` lancé à la main (run 50550130357) | **vert**, étape « Jeton de l'App de promotion » réussie |

## Suite (tâche 8)

`main` n'est pas encore fermé : le ruleset reste inchangé jusqu'à la tâche 8.
Décision à prendre avec Nareg avant : la clé de l'App sert aussi aux
workflows `articles-*` sur `pull_request` ; la ranger dans un environnement
limité à `main` les bloquerait (seconde App pour les articles, ou articles
sur `GITHUB_TOKEN` et fusion à la main).
