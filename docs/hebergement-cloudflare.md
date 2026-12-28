# Cloudflare devant le site : guide et place dans la migration

Écrit le 26 décembre 2026. Reprend la consigne
`docs/securite/2026-12-25-cloudflare-antibot.md` après vérification, et
l'inscrit dans la migration décrite par
`docs/superpowers/specs/2026-12-19-hebergement-securite-design.md`.

## Ce que la vérification a changé

Trois points de la consigne du 25 ne tiennent pas tels quels.

1. **Pas de nuage orange devant Firebase.** Firebase renouvelle son certificat
   en vérifiant que les enregistrements A pointent chez lui ; derrière le
   proxy ils pointent chez Cloudflare. Firebase ne documente pas ce montage et
   son équipe le déconseille. Le certificat finirait par expirer, et en
   « Full (strict) » le site répondrait alors 526. Le proxy s'active donc
   **à la bascule vers le VPS**, où le certificat est le nôtre.
2. **Pas de Bot Fight Mode.** Sur l'offre gratuite il ne s'exempte pas (aucune
   règle « Skip » n'a d'effet sur lui), il insère un script dans chaque page
   HTML, que notre CSP (`script-src 'self'`) bloque, et la documentation ne
   garantit ni le passage des sondes de `hourly.yml` (lancées depuis un centre
   de données) ni celui des robots d'aperçu (WhatsApp, Telegram, LinkedIn,
   Bluesky). La protection passe par deux règles ciblées sur les données de la
   musique, qui ne touchent rien d'autre.
3. **La limitation de débit gratuite compte sur 10 secondes**, pas sur une
   minute, et sanctionne 10 secondes. Elle freine une boucle, pas un
   aspirateur patient.

La page Musique n'est pas en ligne aujourd'hui (`/music/search.json` répond
404) : rien ne presse avant la bascule.

## État mesuré le 26 décembre 2026

| | armenieinfo.ch | armenianews.org |
|---|---|---|
| Serveurs de noms | `ns11` / `ns12.infomaniak.ch` | `nsany1` / `nsany2.infomaniak.com` |
| **DNSSEC** | **actif** (DS 7143) | **actif** (DS 13855) |
| A (apex) | `199.36.158.100` (Firebase) | `199.36.158.100` |
| AAAA, CAA | aucun | aucun |
| `www` | CNAME vers l'apex | CNAME vers `armenia-news-org.web.app` |
| MX | `mta-gw.infomaniak.ch` (5) | idem |
| TXT (apex) | `hosting-site=armenie-info`, SPF Infomaniak, `google-site-verification`, un jeton nu | `hosting-site=armenia-news-org`, SPF Infomaniak, `google-site-verification` |
| `_dmarc` | `v=DMARC1; p=reject` | idem |
| `autoconfig` | CNAME vers `infomaniak.com` | idem |
| DKIM | `_domainkey` **délégué** (NS) à `ns11` / `ns12.infomaniak.ch` | délégué à `nsany1` / `nsany2.infomaniak.com` |
| `autodiscover` | CNAME vers `infomaniak.com` | idem |
| `_atproto` (Bluesky) | TXT sur `_atproto`, `_atproto.de`, `_atproto.it` | TXT sur `_atproto`, `_atproto.es`, `_atproto.hy`, `_atproto.ru` |
| SRV courrier | `_imap`, `_imaps`, `_pop3`, `_pop3s`, `_submission`, `_submissions` (`._tcp`) vers `mail.infomaniak.com` | idem |

Les lignes à partir de DKIM ont été lues dans le Manager (Zone DNS, vue
avancée) : rien ne les montre de l'extérieur. Chaque zone compte **21
enregistrements hors SOA et NS de l'apex** (le .ch a un jeton nu de plus, le
.org un `_atproto` de plus) ; c'est le compte à retrouver dans Cloudflare.

**Trois enregistrements que l'import de Cloudflare ne devinera pas :**

- les `_atproto` : sans eux, les comptes Bluesky perdent leur nom de domaine
  et la publication automatique vers Bluesky échoue ;
- la délégation `_domainkey` : deux enregistrements **NS** à recréer tels
  quels (les clés DKIM restent servies par Infomaniak) ;
- les SRV.

**DNSSEC éteint sur armenianews.org le 26 décembre 2026 à 11 h 40, sur
armenieinfo.ch le 27 seulement** (Manager → tableau de bord du domaine →
Options). L'extinction du .ch faite le 26 n'avait pas tenu : l'interrupteur
était resté sur « Activé » et le DS au registre. Recharger la page après avoir
basculé l'interrupteur, et contrôler le DS le lendemain. Les serveurs de noms,
eux, changent un domaine après l'autre.

## Journal

**27 décembre 2026, armenianews.org.** Zone ajoutée à Cloudflare, 21
enregistrements en nuage gris, réglages posés. L'import avait oublié les
`_atproto` des sous-domaines (`es`, `hy`, `ru`) et le SRV
`_submissions._tcp`, et mis l'apex et les trois CNAME en nuage orange.
Serveurs de noms changés chez Infomaniak vers 11 h pour
`henry.ns.cloudflare.com` et `ryleigh.ns.cloudflare.com`.

Étape 7 vérifiée le même jour : le registre .org a publié les nouveaux
serveurs en une à deux heures, la zone est « Active », le site répond dans
ses langues, un courriel envoyé à `contact@armenianews.org` arrive (l'adresse
redirige vers une boîte externe ; aucun envoi ne part du domaine, donc pas de
test DKIM en envoi), Firebase affiche l'apex et `www` « Connected », Search
Console garde sa propriété.

Étape 8 à moitié faite : DNSSEC est activé dans Cloudflare, qui signe la zone
et attend le DS. **Le DS ne se saisit chez Infomaniak qu'une fois les
résolveurs publics passés sur les nouveaux serveurs de noms.** Deux heures
après la bascule, Google et Quad9 répondaient encore les anciens, que ces
serveurs continuent d'annoncer eux-mêmes ; un DS publié à ce moment-là ferait
rejeter le domaine par ces résolveurs, les anciens serveurs ne signant rien.
Contrôle avant de saisir le DS :
```bash
nslookup -type=NS armenianews.org 8.8.8.8
nslookup -type=NS armenianews.org 9.9.9.9
```

Le contrôle a passé vers 13 h 35 sur neuf résolveurs publics, et le DS a été
saisi dans la foulée (fiche du domaine → Options → DNSSEC : clé `2371`,
algorithme 13, type de hash 2, l'empreinte donnée par Cloudflare). La valeur
se recoupe sans le tableau de bord, par l'enregistrement CDS que Cloudflare
publie :
```bash
curl -s -H 'accept: application/dns-json' 'https://dns.google/resolve?name=armenianews.org&type=CDS'
```
Le registre .org a publié le DS en dix minutes environ. Reste à confirmer la
validation : `"AD":true` dans la réponse de
`https://dns.google/resolve?name=armenianews.org&type=A`. Elle ne vient qu'une
fois expiré le cache de l'ancienne absence de DS, une heure au plus. À
14 h 20, Cloudflare affichait « protected with DNSSEC » et son résolveur
validait ; Google pas encore. À 16 h 23, Google validait aussi : la phase A
est terminée pour le .org.

**27 décembre 2026, armenieinfo.ch.** DS disparu du registre le matin. Zone
ajoutée à Cloudflare vers 13 h 40, sur les mêmes serveurs que le .org
(`henry` et `ryleigh.ns.cloudflare.com`), 21 enregistrements en nuage gris,
réglages posés. L'import avait oublié `_atproto.de`, `_atproto.it` et le SRV
`_submissions._tcp`, et mis l'apex et les trois CNAME en nuage orange : les
mêmes oublis que sur le .org. Pas de piège DKIM ici, l'anycast étant déjà
désactivé et la délégation `_domainkey` déjà sur `ns11` / `ns12`. Serveurs de
noms changés chez Infomaniak vers 13 h 48, sans attendre le jour de marge
prévu à l'étape 3.

Étape 7 vérifiée à 14 h 20 : le registre .ch a publié les nouveaux serveurs en
une demi-heure, la zone est « Active », le site répond dans ses langues, un
courriel envoyé à `contact@armenieinfo.ch` arrive, Firebase affiche l'apex et
`www` « Connected », Search Console garde sa propriété, la mesure automatique
est désactivée.

Étape 8 lancée : DNSSEC activé dans Cloudflare à 14 h 25, en attente. Rien
n'est saisi chez Infomaniak : SWITCH doit lire le CDS et publier le DS après
environ trois jours, soit vers le 30 ou le 31 décembre. Contrôle :
```bash
curl -s -H 'accept: application/dns-json' 'https://cloudflare-dns.com/dns-query?name=armenieinfo.ch&type=DS'
```
Si rien n'est publié au bout d'une semaine, saisir le DS à la main dans le
Manager, comme pour le .org.

À 16 h 23, les résolveurs publics répondaient tous les serveurs Cloudflare et
le CDS était publié (clé `2371`, algorithme 13, type de hash 2) ; le DS n'était
pas encore au registre, comme attendu.

**28 décembre 2026.** Le DS d'armenieinfo.ch est au registre dès le matin,
identique au CDS : SWITCH l'a posé en moins d'un jour, sans attendre les trois
jours annoncés. Google et Cloudflare valident la signature des deux domaines
(`"AD":true`), les deux sites répondent. La phase A est terminée ; la suite
est la phase B, à la bascule vers le VPS.

Le même jour, armenieinfo.ch a été renouvelé pour cinq ans chez Infomaniak :
il expire le 10 juillet 2036, le même mois qu'armenianews.org. Le
renouvellement se fait dans le Manager (fiche du domaine → Gérer → Renouveler)
et ne touche ni aux serveurs de noms ni à DNSSEC.

Deux contrôles qui épargnent une relecture à l'œil. Après l'import,
interroger un serveur Cloudflare sur chaque nom du relevé avant que la zone
serve :
```bash
nslookup -type=TXT _atproto.de.armenieinfo.ch henry.ns.cloudflare.com
```
Et la mesure automatique (Speed → Settings, RUM) ne se règle pas tant que la
zone est « pending » : la contrôler après l'activation.

## Phase A : les zones passent chez Cloudflare, nuage gris

Aucun changement pour le lecteur : Cloudflare ne fait que répondre au DNS.
Infomaniak reste le bureau d'enregistrement. À faire un jour où l'on peut
surveiller, un domaine après l'autre, **armenianews.org d'abord** (moins de
lecteurs).

1. **Relever la zone dans le Manager Infomaniak** (Domaines → le domaine →
   Zone DNS) : la liste complète, DKIM compris. C'est la référence.
2. **Désactiver DNSSEC chez Infomaniak** (tableau de bord du domaine). Sans
   cela, le changement de serveurs de noms rend le domaine injoignable : les
   résolveurs refuseraient des réponses que l'ancienne clé ne signe plus.
3. **Attendre que le DS ait disparu**, puis encore une journée. Contrôle (la
   réponse ne doit plus contenir `Answer`) :
   ```bash
   curl -s -H 'accept: application/dns-json' 'https://cloudflare-dns.com/dns-query?name=armenianews.org&type=DS'
   ```
4. **Ajouter le domaine dans Cloudflare** (offre gratuite). Sur l'écran
   d'ajout, décocher « Bot Preference Sync » (il réécrit le début de
   `robots.txt`) et « Share site and page insights ». Comparer la zone
   importée au relevé de l'étape 1, ligne à ligne : l'import ne devine pas les
   sélecteurs DKIM, et il met d'office l'apex et les CNAME en nuage orange.
   Tous les enregistrements en **« DNS only »** (nuage gris), courrier compris.
5. **Régler la zone avant qu'elle serve** (voir « Réglages »).
6. **Changer les serveurs de noms chez Infomaniak** (Domaines → Serveurs DNS →
   Modifier → serveurs personnalisés) pour les deux noms donnés par Cloudflare.

   **Si « DNS Fast Anycast » est activé sur le domaine, le Manager exige de le
   désactiver d'abord, et cela déplace les clés DKIM.** La zone et la
   sous-zone `_domainkey` quittent alors `nsany1` / `nsany2.infomaniak.com`
   pour `ns11` / `ns12.infomaniak.ch`. La délégation `_domainkey` recopiée
   dans Cloudflare pointe encore sur les anciens : la corriger **avant** de
   saisir les serveurs Cloudflare, sinon les courriels du domaine échouent en
   DKIM et `p=reject` les fait refuser. Contrôle :
   ```bash
   nslookup -type=SOA _domainkey.armenianews.org ns11.infomaniak.ch
   ```
   L'option se réactive sans frais pendant la période déjà payée.
7. **Vérifier** : la zone passe « Active » ; le site répond dans toutes ses
   langues ; un courriel envoyé à une adresse du domaine arrive, un courriel
   envoyé depuis elle n'est pas classé indésirable ; la console Firebase
   affiche toujours le domaine « Connecté » ; Search Console garde sa
   propriété.
8. **Rallumer DNSSEC** dans Cloudflare (DNS → Settings). Le .ch : SWITCH lit
   l'enregistrement CDS et publie le DS seul, après trois jours stables.
   Le .org : recopier le DS donné par Cloudflare dans le Manager Infomaniak,
   pas avant que les résolveurs publics aient quitté les anciens serveurs de
   noms (voir le journal).

Retour arrière : remettre les serveurs de noms d'Infomaniak (la zone y est
restée), DNSSEC éteint. Si l'anycast a été coupé, ce sont `ns11` / `ns12` qui
reviennent, pas `nsany1` / `nsany2`.

## Réglages de chaque zone

À poser en phase A, pour qu'ils soient en place le jour du nuage orange.

| Réglage | Valeur | Pourquoi |
|---|---|---|
| SSL/TLS | **Full (strict)** | Sinon boucle de redirection ou origine non vérifiée |
| **Email Address Obfuscation** | **désactivé** | Activé d'office. Il réécrit les `mailto:` du pied de page et de la page À propos : le HTML ne correspond plus à ce que React attend, l'hydratation des 105 pages est refaite en entier, sans une erreur |
| **Web Analytics, installation automatique** | **désactivée** | Activée d'office sur une zone proxifiée : elle doublerait le beacon que `site-meta.mjs` pose avec le jeton de chaque vitrine |
| Rocket Loader | désactivé | Réécrit les balises `<script>` ; `ga-init.js` doit rester un script classique et synchrone |
| Bot Fight Mode | désactivé | Voir plus haut |
| Browser Cache TTL | **Respect Existing Headers** | La valeur d'office (4 h) remplace tout `max-age` plus court de l'origine |
| Always Use HTTPS | activé | |
| Compte Cloudflare | second facteur par clé physique | Il tient désormais le DNS : qui le tient détourne le site |

Le cache d'office convient : Cloudflare ne met en cache ni le HTML ni le JSON,
seulement les extensions statiques, selon le `Cache-Control` de l'origine.
Aucune règle « Cache Everything ».

## Phase B : nuage orange, à la bascule vers le VPS

Remplace l'étape « DNS » de la bascule (conception du 18, point 4). Le
changement se fait dans Cloudflare et non plus dans le Manager Infomaniak.

1. **A vers l'IP du VPS, nuage gris.** `setup.sh acme` : Caddy obtient ses
   certificats Let's Encrypt en direct, comme prévu.
2. **Sondes de production** (celles de `hourly.yml`) sur l'origine nue.
3. **Nuage orange** sur l'apex et `www`. Un enregistrement proxifié change en
   quelques secondes : la bascule et son retour ne dépendent plus d'une
   propagation.
4. **Sondes à nouveau**, puis les contrôles propres au proxy :
   - l'instantané horaire suivant est visible sans attendre ;
   - `npm run hydration-check` contre la production : aucun écart ;
   - un aperçu WhatsApp et un aperçu Telegram d'une URL à clé neuve (`?v=…`) ;
   - le beacon Web Analytics apparaît une seule fois par page ;
   - le fil RSS et le sitemap se lisent depuis la CI.
5. **Règles de la musique**, quand la page est en ligne (chemin réel des
   données à relever ce jour-là, la consigne du 25 suppose `/music/*.json`) :
   - limitation de débit (la seule de l'offre gratuite) : plus de N requêtes
     par 10 s et par IP sur les données → *Managed Challenge* ;
   - règle WAF : données demandées sans `Referer` du domaine et hors robots
     vérifiés (`not cf.client.bot`) → *Managed Challenge*. À activer en
     surveillant les événements de sécurité une semaine.

### Ce que le proxy change sur le VPS

À traiter à l'étape 4 (installation du VPS), pas le jour de la bascule.

- **L'adresse du lecteur.** Derrière le proxy, Caddy ne voit que des adresses
  Cloudflare. `caddy:gen` doit écrire le bloc global
  `servers { trusted_proxies static <plages Cloudflare> ; client_ip_headers CF-Connecting-IP }`
  (plages : `https://www.cloudflare.com/ips-v4` et `ips-v6`).
- **CrowdSec.** Sans cette adresse, il bannirait des adresses Cloudflare,
  donc tous les lecteurs à la fois. Et son « bouncer » pare-feu ne peut pas
  bannir un lecteur web (les paquets viennent de Cloudflare) : il reste utile
  pour SSH. Le web se défend dans Cloudflare.
- **Le renouvellement du certificat.** Derrière le proxy, le défi TLS-ALPN
  est impossible et le défi HTTP-01 est donné pour incertain. À **mesurer** à
  l'étape 4 sur l'adresse d'essai mise en nuage orange : forcer un
  renouvellement. S'il échoue : certificat « Origin CA » de Cloudflare
  (15 ans, valable seulement derrière le proxy). Pas de défi DNS : il
  demanderait un jeton Cloudflare sur le VPS, qui ne doit porter aucun secret.
  Dans tous les cas, la sonde externe alerte quand un certificat a moins de
  21 jours.
- **Fermer l'origine** (après deux semaines sans incident) : 80 et 443
  ouverts aux seules plages Cloudflare, dans le pare-feu OVHcloud et dans
  `nftables`, plus « Authenticated Origin Pulls » (gratuit) : la liste
  d'adresses seule ne prouve pas que la requête vient de notre zone. Tant que
  ce n'est pas fait, qui connaît l'IP du VPS contourne Cloudflare.
- **`VPS_HOST` reste une adresse IP.** Aucun enregistrement DNS en nuage gris
  ne doit pointer sur le VPS : il révélerait l'origine. SSH ne passe pas par
  le proxy.
- **Fichiers sans `Cache-Control`.** Le Caddyfile n'en pose que sur le HTML,
  `assets/`, `fonts/` et `play/`. Les autres fichiers statiques (images de
  `public/`, `theme-init.js`, `ga-init.js`) seraient gardés 2 h par Cloudflare.
  À trancher dans le script de parité : leur donner l'en-tête du HTML.

### Ce que le proxy règle

- **Latence** (décision reportée de la conception du 19) : la connexion TLS
  se termine près du lecteur et les fichiers statiques sont servis depuis le
  relais le plus proche, sans facture. Le HTML vient toujours de Strasbourg.
- **Anti-DDoS** devant celui d'OVHcloud, et l'IP du VPS n'est plus publique.

## Secours

| Signe | Cause probable | Geste |
|---|---|---|
| 526 | Certificat de l'origine expiré ou invalide | Nuage gris (si l'origine n'est pas encore fermée), relancer Caddy, puis nuage orange |
| 521 / 522 | VPS éteint, ou pare-feu qui refuse Cloudflare | Vérifier le VPS ; les plages Cloudflare ont pu changer |
| Lecteurs bloqués par un défi | Règle trop large | Security → Events, désactiver la règle |
| Attaque | | « Under Attack Mode », le temps de l'attaque seulement (il défie aussi Googlebot) |
| Retour à Firebase | | A vers `199.36.158.100`, **nuage gris** |

**Le secours Firebase a une date de péremption.** Dès que les A ne pointent
plus sur Firebase, son certificat n'est plus renouvelé (90 jours au plus, date
inconnue à l'avance). Le jour de la bascule, noter sa date d'expiration :
```bash
echo | openssl s_client -connect 199.36.158.100:443 -servername armenieinfo.ch 2>/dev/null | openssl x509 -noout -enddate
```
Passé cette date, revenir à Firebase demande d'attendre un nouveau certificat.
Cela vaut avec ou sans Cloudflare.
