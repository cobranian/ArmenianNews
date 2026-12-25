# Calendrier de la migration d'hébergement (estimation du 20 décembre 2026)

Durées **estimées**, pas mesurées, à compter de l'arrivée du matériel (VPS
OVHcloud et mini-PC, prévus dès le 1er janvier 2027). L'ordre des étapes vient
de `docs/superpowers/specs/2026-12-19-hebergement-securite-design.md`.

**Total : 5 à 8 semaines entre l'arrivée du matériel et la bascule des DNS,
puis 2 à 4 semaines avec Firebase gardé en secours.** Le travail lui-même
tient en 2 à 3 semaines ; le reste est de l'attente, surtout le test
d'intrusion professionnel.

| Étape | Ce qui s'y fait | Durée estimée |
|---|---|---|
| VPS OVHcloud | Installation, durcissement, Caddy, parité avec Firebase, tests d'intrusion (ports, SSH, TLS, clé du robot) | 2 à 3 jours |
| Mini-PC | Hôte durci, réseau invité, Tailscale, image et VM jetables, tests d'évasion depuis une VM | 4 à 6 jours |
| Surveillance et indicateurs | Alertes avec témoins : page modifiée, connexion SSH, robot muet 3 h, chacune reçue sur le téléphone | 1 à 2 jours |
| GitHub | Transfert du dépôt et de l'App vers l'organisation, dépôt privé, runners branchés, revue de code des plans 2 et 3 | 2 à 3 jours |
| Essai en double | Le robot déploie sur Firebase et sur le VPS en parallèle (`DEPLOY_TARGET=both`) | 3 à 7 jours d'observation |
| Passage de relais | Un seul robot actif, répétition générale de tous les tests | 2 à 3 jours |
| Test professionnel | Devis, créneau du prestataire, test, rapport, corrections | 2 à 4 semaines, dont 2 à 4 jours de travail |
| Bascule DNS | Changement, sondes de production, propagation | 1 à 2 jours |
| Firebase en secours | Puis arrêt de l'hébergement | 2 à 4 semaines, sans travail |

## Repères

- Matériel arrivé la première semaine de janvier : tout installé et testé
  fin janvier, DNS en février (mi-février si le test professionnel est
  réservé tôt), arrêt de Firebase en mars.
- Présence de l'éditeur : une dizaine de séances d'une à deux heures
  (branchement et réseau de la box, comptes, saisie de secrets, validation
  des alertes sur le téléphone, fusions).
- Le test professionnel fixe le calendrier : demander les devis début
  janvier, avant la fin de l'installation.
- Les clés FIDO2 et l'exigence 2FA de l'organisation (tâche 1 du plan de
  décembre) passent avant le transfert du dépôt.
