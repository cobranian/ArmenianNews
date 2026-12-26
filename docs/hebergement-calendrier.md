# Calendrier de la migration d'hébergement (estimation du 20 décembre 2026)

Durées **estimées**, pas mesurées, à compter de l'arrivée du matériel (VPS
OVHcloud et mini-PC, prévus dès le 1er janvier 2027). L'ordre des étapes vient
de `docs/superpowers/specs/2026-12-19-hebergement-securite-design.md`.

**Total : 3 à 5 semaines entre l'arrivée du matériel et la bascule des DNS,
puis 2 à 4 semaines avec Firebase gardé en secours.** Le travail lui-même
tient en 2 à 3 semaines ; le reste est de l'observation (essai en double).

**Décision du 20 décembre 2026 : pas de test d'intrusion par un
professionnel.** Les tests se font avec des outils, listés plus bas. Limite
assumée : un outil enchaîne moins bien qu'un humain plusieurs petites
faiblesses de logique en une seule attaque.

| Étape | Ce qui s'y fait | Durée estimée |
|---|---|---|
| Outils sur le dépôt | Claude Security, Gitleaks, Semgrep, zizmor ; corrections | 1 à 2 jours, sans attendre le matériel (dès le 21 décembre) |
| Zones DNS chez Cloudflare | DNSSEC éteint, attente, zones recopiées en nuage gris, serveurs de noms changés, DNSSEC rallumé (`docs/hebergement-cloudflare.md`, phase A) | 2 séances courtes, 4 à 6 jours d'attente, sans attendre le matériel |
| VPS OVHcloud | Installation, durcissement (Lynis, CrowdSec), Caddy (adresse réelle du lecteur derrière Cloudflare, renouvellement du certificat mesuré), parité avec Firebase, tests d'intrusion (ports, SSH, TLS, clé du robot) | 2 à 3 jours |
| Mini-PC | Hôte durci, réseau invité, Tailscale, image et VM jetables, tests d'évasion depuis une VM | 4 à 6 jours |
| Surveillance et indicateurs | Alertes avec témoins : page modifiée, connexion SSH, robot muet 3 h, chacune reçue sur le téléphone | 1 à 2 jours |
| GitHub | Transfert du dépôt et de l'App vers l'organisation, dépôt privé, runners branchés, revue de code des plans 2 et 3 | 2 à 3 jours |
| Essai en double | Le robot déploie sur Firebase et sur le VPS en parallèle (`DEPLOY_TARGET=both`) | 3 à 7 jours d'observation |
| Passage de relais | Un seul robot actif, répétition générale de tous les tests | 2 à 3 jours |
| Tests par outils | OWASP ZAP, Nuclei, Strix (et Shannon, qui lit le code) contre le VPS ; testssl.sh, Mozilla Observatory, Censys pour la vue de l'extérieur ; corrections | 3 à 5 jours |
| Bascule DNS | Dans Cloudflare : A vers le VPS en nuage gris, sondes, nuage orange, contrôles du proxy (phase B) ; origine fermée deux semaines plus tard | 1 à 2 jours |
| Firebase en secours | Puis arrêt de l'hébergement | 2 à 4 semaines, sans travail |

## Outils retenus

| Famille | Outil | Rôle |
|---|---|---|
| Revue de code | Claude Security | Scan du dépôt, correctifs proposés |
| Secrets dans l'historique git | Gitleaks (ou TruffleHog) | Clés et jetons oubliés dans les commits |
| Analyse statique | Semgrep (ou Opengrep) | Règles sur les scripts et les Workers |
| Workflows GitHub Actions | zizmor | Audit des fichiers de workflow |
| Dépendances | Dependabot (déjà actif) | Failles des paquets |
| Audit du serveur | Lynis, puis OpenSCAP | Note de durcissement du VPS et du mini-PC |
| Blocage des attaquants | CrowdSec et son « bouncer » pare-feu | Bannit les IP ; sans le bouncer il ne bannit rien |
| Scanner web | OWASP ZAP, Nuclei | Failles connues et mauvaises configurations |
| Pentest autonome par IA | Strix, Shannon | Attaque, avec preuve pour chaque faille |
| Vue de l'extérieur | Censys, testssl.sh, Mozilla Observatory | Ce qu'Internet voit, TLS, en-têtes |

## Repères

- Matériel arrivé la première semaine de janvier : tout installé et testé
  fin janvier, DNS début février, arrêt de Firebase fin février ou en mars.
- Présence de l'éditeur : une dizaine de séances d'une à deux heures
  (branchement et réseau de la box, comptes, saisie de secrets, validation
  des alertes sur le téléphone, fusions).
- Les clés FIDO2 et l'exigence 2FA de l'organisation (tâche 1 du plan de
  décembre) passent avant le transfert du dépôt.
- Alertes sur le téléphone : l'alerte `[robot-refus]` est bien émise par
  GitHub (essais des 20 décembre, issues #325 et #330), mais sa réception
  sur le téléphone de l'éditeur n'est pas encore confirmée.
