# Cloudflare devant le site : antibot + anti-aspiration

> Consigne préparée le 2026-12-25 depuis la session **app musique**, à exécuter
> depuis une session ouverte dans `Armenie-Info/ArmenianNews`.

> **Révisée le 26 décembre 2026** par `docs/hebergement-cloudflare.md`, qui
> fait foi : pas de nuage orange devant Firebase (étapes 2 à 4 reportées à la
> bascule vers le VPS), pas de Bot Fight Mode (étape 5 abandonnée), limitation
> de débit comptée sur 10 secondes (étape 6).

## Pourquoi, et la limite à garder en tête

Objectif : mettre les domaines derrière Cloudflare pour obtenir un **antibot** et
une **limitation de débit** contre l'aspiration automatisée en masse (p. ex.
quelqu'un qui télécharge d'un coup `search.json` de la page Musique).

**Limite honnête :** ça ne freine que le scraping automatisé. Ça n'arrête **pas**
un humain qui fait copier-coller. La vraie protection contre « copie +
monétisation ailleurs » reste la mention ©, les entrées-témoins (filigrane) et le
signalement DMCA / coupure de la régie pub du site pirate. L'antibot est un
**complément**, pas la protection principale.

## Contexte à relire dans le CLAUDE.md avant de toucher à quoi que ce soit

- `armenieinfo.ch` et `armenianews.org` pointent aujourd'hui **directement sur
  Firebase Hosting, non proxifiés par Cloudflare** (d'où la mesure par beacon Web
  Analytics). Firebase Hosting n'a ni WAF, ni blocage d'IP : c'est pour ça qu'il
  faut Cloudflare devant.
- Un compte Cloudflare existe déjà (Worker `hourly-trigger`).
- Le bloc `headers` de `firebase.json` est **dupliqué** entre les cibles
  `.ch`/`.org` : toute modif d'en-tête se fait **des deux côtés**.
- Le site se reconstruit **toutes les heures** : le cache ne doit **jamais** figer
  le contenu.

## Partage des rôles

- **Ce que Claude peut faire en code :** vérifier/ajouter les `Cache-Control`
  adaptés (actifs hashés = cache long ; HTML et `/*.json` = cache court, pour que
  l'instantané horaire se propage) ; ajuster `robots.txt` (sans jamais interdire
  les pages à indexer) ; documenter la config dans le README.
- **Ce que l'auteur fait dans le tableau de bord Cloudflare (Claude guide pas à
  pas) :** la migration DNS et les règles de sécurité. Claude n'a pas accès au
  compte Cloudflare.

## Étapes, dans l'ordre, chacune vérifiée avant la suivante

1. **Passer la zone sur Cloudflare** (si le DNS n'y est pas déjà) : ajouter le
   domaine, recopier **tous** les enregistrements Firebase (A/AAAA + TXT de
   vérification), puis basculer les nameservers. **À faire à un moment où on peut
   surveiller le site** — une erreur ici peut le rendre injoignable.
2. **Enregistrements Firebase en « Proxied » (nuage orange).** Garder les TXT de
   vérification Firebase intacts.
3. **SSL/TLS = Full (strict)** — sinon boucle de redirection ou certificat cassé
   entre Cloudflare et Firebase.
4. **Vérifier** que le site répond normalement sur les deux domaines et toutes les
   langues, puis que Firebase ne signale pas son certificat comme « à configurer ».
5. **Bot Fight Mode : ON** (offre gratuite). Vérifier que les **robots vérifiés**
   (Googlebot, Bingbot) restent **autorisés** — vital pour le SEO. (Le « Super Bot
   Fight Mode », plus fin, demande l'offre Pro — à envisager seulement si
   l'aspiration devient un vrai problème.)
6. **Une règle de limitation de débit** (1 règle sur l'offre gratuite) ciblée sur
   l'aspiration : sur le chemin des données lourdes (`/music/*.json`, surtout
   `search.json`), p. ex. au-delà de ~30 requêtes/minute par IP → *challenge* (pas
   blocage sec, pour ne pas punir un vrai lecteur qui recharge).
7. **(Option, règle WAF gratuite)** *challenge* des requêtes directes vers
   `/music/*.json` **sans Referer same-origin et hors robots vérifiés** : l'app
   charge ces JSON avec un Referer du domaine, un scraper qui tape l'URL nue
   souvent non. Heuristique imparfaite — activer en surveillant qu'aucun vrai
   usage ne casse.
8. **Cache :** règle Cloudflare qui **respecte l'origine** pour le HTML et les
   `/*.json` (sinon l'instantané horaire se fige derrière Cloudflare). Les actifs
   hashés peuvent se cacher longtemps.
9. **Après coup :** re-vérifier le beacon Web Analytics et le Worker
   `hourly-trigger` ; une fois proxifié, l'analytics de zone devient possible
   (ménage éventuel).

## À ne pas faire

- Bloquer sèchement par pays/IP (on toucherait de vrais lecteurs de la diaspora).
- Interdire dans `robots.txt` des pages qu'on veut voir indexées.
- Activer un challenge global sur tout le site (il tomberait sur Googlebot et les
  visiteurs).

## Critère de réussite

Le site répond partout, Googlebot/Bingbot passent, l'instantané horaire se met à
jour visiblement, et un script qui tente de télécharger `search.json` en boucle se
fait *challenger*.

## Lien avec l'app musique (fait le 2026-12-25)

Côté `armenianmusicapp` (dépôt `armenian-music`, commit `1b97f90`) : licence
« tous droits réservés », crédit © au pied de page (7 langues), signature
invisible `"©"` dans `index.json`, et 3 entrées-témoins dans `redir` (liste
tenue hors de ce dépôt, qui est public). La partie site reprend le même esprit, sur le **contenu propre**
(brèves, Culture, traductions, descriptions), jamais sur les titres/photos de
presse tiers.
