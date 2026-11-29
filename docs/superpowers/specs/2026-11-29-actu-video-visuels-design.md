# L'actualité en vidéo — des images pour chaque sujet (conception)

Complète `2026-11-29-actualite-en-video-design.md` (la conception d'ensemble),
dont toutes les règles restent valables. Ce document ne change que la
section « Gabarits » : d'où viennent les images.

## Intention

La première vraie édition (29 nov. 2026) a montré que le journal illustré
marche pour un sujet arménien chiffré (carte, photos Commons) et sonne creux
pour tout le reste. Les législatives en Espagne, une étude sur les snacks,
des drones, une méthode de l'EPFL : aucun n'a de photo libre ni de lieu en
Arménie. Leurs scènes carte et photos se réduisaient alors à un nom dans un
cadre (« Espagne ») ou à une affiche presque vide.

Le but est que **chaque sujet, quel qu'il soit, ait des images dignes
d'un journal**, sans jamais tromper le spectateur sur ce qu'il voit, et
sans jamais prendre une image qu'on n'a pas le droit de prendre.

## Décisions de Nareg

- **Pas de photos des articles sources**, même créditées : c'est leur
  droit d'auteur, et la mention ne vaut pas licence (29 nov.).
- **Les photos officielles sous licence libre** (point 2) et le **visuel de
  repli A + B** (point 3) : « Utilise le point 2 et 3 ».
- **A + B** : graphisme (carte du monde, carte « d'après la source »,
  chiffres) sur une **banque de fonds illustrés par thème**, « suffisamment
  grande pour éviter les répétitions ».
- Essai jetable validé : « C'est bien » (législatives en Espagne refaites,
  branche `essai/visuels`, commit sur cette branche).
- **Budget : 60 $**, une fois, pour la banque de fonds.
- Claude ne génère pas d'images ; les banques libres de photos réelles
  (Pexels, Unsplash, Pixabay) et d'illustrations génériques (unDraw…) sont
  écartées. Les pictogrammes **Phosphor** (MIT) sont retenus.

## Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Aucune scène n'affiche plus un simple nom encadré ni un fond vide.
- Un sujet hors d'Arménie montre **où** il se passe par rapport à
  l'Arménie.
- Un spectateur régulier (10 vidéos par jour) ne remarque pas qu'un fond
  revient.
- Une vraie photo de l'événement apparaît quand une institution l'a
  publiée sous licence libre.

**Non-objectifs**
- Une image générée **par sujet** : ce serait fabriquer l'image d'un
  événement réel.
- Toute photo de presse ou d'agence, même créditée.
- Un fond photographique, même libre de droits.

**Anti-objectifs** (échec même si tout « marche »)
- Un fond pris pour une photo de l'événement. Les fonds sont donc
  **visiblement dessinés**.
- Une photo officielle d'un **autre** événement présentée comme celle-ci.
- Un drapeau, un monument identifiable ou un visage reconnaissable dans un
  fond : ils diraient quelque chose que le sujet ne dit pas.

## Contraintes mesurées

- **Génération** : gemini-3-pro-image, format 9:16, sortie 768 × 1376 en
  JPEG d'environ 700 ko. 4 images ont coûté environ 0,50 $ (≈ 0,125 $
  pièce). 360 images coûtent donc environ 45 $, sous le plafond de 60 $.
- **Flickr** : l'API `flickr.photos.search` filtre par `license` et
  `user_id` et rend la licence de chaque photo. La clé est gratuite pour un
  usage non commercial. Identifiants des licences : 4 CC BY 2.0,
  7 « no known copyright restrictions », 8 US Government Work, 9 CC0,
  10 Public Domain Mark, 11 CC BY 4.0.
- **Les sites du gouvernement arménien ne sont pas utilisables** :
  primeminister.am est en BY-ND (pas de modification, et une vidéo en est
  une), mfa.am interdit toute reproduction, gov.am n'affiche aucune
  licence, president.am est en BY-SA (contagieux, écarté). Vérifié le
  29 nov. 2026.
- **Service audiovisuel de l'UE** : CC BY 4.0, mais pas d'API. Il est hors
  de l'automatisation en v1.
- **Natural Earth 50m** (pays du monde) : 242 pays, 538 ko projetés.

## Approches considérées

| | Approche | Verdict |
|---|---|---|
| A | Graphisme pur (carte du monde, citation, chiffres) | Retenue, avec B. Sûre et gratuite, mais froide seule. |
| B | Banque de fonds illustrés par thème, générés une fois et validés | **Retenue avec A.** Elle donne la chaleur ; le risque de répétition se règle par la taille et la rotation. |
| C | Une image générée par sujet | Écartée : elle fabriquerait l'image d'un événement réel. |
| D | Photos libres réelles (Pexels, Unsplash) en fond | Écartée : on les prendrait pour des photos de l'événement. |
| E | Photos des articles sources, créditées | Écartée : droit d'auteur. |

## Conception

### Ordre de choix des images d'une scène

1. **Photo de l'événement** : Commons (déjà en place) ou Flickr officiel
   (ci-dessous). Seulement pour les scènes `photos`.
2. **Carte** : la carte d'Arménie (existante) si les lieux tombent dans sa
   fenêtre, sinon la **carte du monde « situer »**.
3. **Fond illustré** du thème du sujet, sous les scènes chiffre clé,
   bilan, comparaison et citation.

Les scènes carte et « situer » n'ont jamais de fond illustré : la carte est
l'image.

### 1. La banque de fonds illustrés

- **Thèmes, pas rubriques.** Les 9 rubriques du site sont trop larges : la
  météo, la santé et un drone tombent tous dans « société » ou « monde ».
  La fiche reçoit donc un champ `theme`, choisi par le modèle dans une liste
  fermée. Une valeur hors liste est refusée par `parseFiche`, comme un
  gabarit inconnu.
- **Les 12 thèmes et leur part** (~180 fonds au total). La part est une
  proposition : le constructeur l'ajuste sur la fréquence mesurée dans les
  fiches et les fils d'actualité, sans dépasser le budget.

  | Thème | Fonds |
  |---|---|
  | politique (institutions, gouvernement) | 20 |
  | diplomatie (rencontres, traités) | 20 |
  | sécurité (armée, frontière, police) | 20 |
  | société (vie quotidienne, éducation, justice) | 20 |
  | économie (commerce, finances, énergie, transports) | 15 |
  | culture (patrimoine, Église, arts) | 15 |
  | sport | 15 |
  | santé | 12 |
  | météo et nature | 12 |
  | sciences et technologie | 12 |
  | élections | 10 |
  | diaspora | 10 |

- **Style** : celui de l'essai validé, figé dans un seul prompt de style.
  - Illustration éditoriale façon sérigraphie ou papier découpé, grain de
    papier.
  - Palette basalte, abricot et crème.
  - Grand vide sombre au milieu et en bas.
  - Jamais photographique.
  - Ni texte, ni chiffre, ni logo, ni drapeau, ni monument identifiable, ni
    visage détaillé (silhouettes seulement).
- **Un motif par emplacement.** Chaque fond a sa propre description courte
  (« un hémicycle vu d'en haut », « une urne et une main »…), écrite une
  fois dans un fichier de motifs versionné. Deux fonds d'un même thème ne
  partagent pas le même motif.
- **Deux candidats par emplacement, plafond strict.**
  - Le script génère 2 images par motif.
  - Il compte ce qu'il dépense (nombre d'images × prix unitaire déclaré
    dans le code) et s'arrête net avant 60 $.
  - Il reprend là où il s'est arrêté : un candidat déjà présent sur disque
    n'est jamais regénéré.
- **Validation par Nareg sur son téléphone.**
  - Une page locale, servie sur le réseau de la maison, montre les deux
    candidats de chaque motif.
  - Un toucher garde l'un, les deux, ou aucun. Le choix est enregistré
    dans un fichier par un petit serveur local.
  - Seuls les fonds gardés entrent dans la banque.
  - Un motif sans fond gardé peut être regénéré, tant que le plafond le
    permet.
- **Rotation.**
  - Jamais deux fois le même fond dans une vidéo.
  - Jamais deux fois le même fond dans une même édition, toutes langues
    confondues. Les 7 langues d'un sujet partagent ses fonds : c'est la
    même vidéo traduite.
  - D'un jour à l'autre, on prend le fond le moins récemment utilisé du
    thème. La mémoire de rotation est un petit fichier tenu par la chaîne
    quotidienne.
- **Un thème à court de fonds** (édition avec beaucoup de sujets du même
  thème) emprunte au thème voisin déclaré dans la table, jamais un fond
  déjà vu dans la vidéo.
- **Rendu** :
  - léger travelling et zoom lent ;
  - voile sombre dégradé (valeurs de l'essai : 72 % en haut, 62 % au
    tiers, 85 % au milieu, 97 % en bas) ;
  - fondu enchaîné entre scènes.
- **Stockage** *(choix de Claude)*.
  - Les fonds sont recompressés pour la vidéo (720 px de large suffisent
    après mise à l'échelle) et ne sont pas versionnés dans git.
  - Ils sont archivés dans une release GitHub `actu-fonds-1`, comme les
    Reels dans `reels-1`.
  - Le manifeste de la banque (fichier, thème, motif, date de validation)
    est versionné.
- **Générique** : « Illustrations : générées par IA (Gemini) », à côté de
  « Voix de synthèse ».

### 2. La carte du monde « situer »

- Elle sert quand un lieu du sujet est **hors de la fenêtre de la carte
  d'Arménie**, au lieu de convertir la scène en photos (ce qui faisait
  refuser des sujets : la règle « accroche carte convertie en photos »
  disparaît).
- **Animation** :
  - la caméra part d'Erevan ;
  - elle s'ouvre jusqu'à englober Erevan et le lieu, avec un zoom
    géométrique ;
  - un arc se trace d'Erevan au lieu ;
  - le lieu apparaît, avec son nom dans la langue de la vidéo (libellés
    Wikidata, déjà dans la fiche) ;
  - le pays du lieu est éclairé.
- **Le pays éclairé vient du code ISO** (Wikidata P298, alpha-3), ajouté à
  l'enrichissement des lieux et confronté au code de Natural Earth. Un code
  absent ou inconnu ne fait rien éclairer, sans échec.
- **Plusieurs lieux à l'étranger** : la caméra les englobe tous, un arc
  par lieu, trois au plus.
- **Fond** : Natural Earth 50m, projeté une fois pour toutes dans un
  fichier versionné, comme `map.json`. Jamais au rendu.
- **Générique** : « Carte : Natural Earth · Wikidata », comme la carte
  d'Arménie.
- **Le gabarit peut aussi ouvrir le sujet**, au même titre que chiffre clé,
  comparaison et carte.

### 3. La carte « d'après la source »

- Un gabarit `quote` qui cite **un** fait :
  - le nom de la source en surtitre (« D'après News.am ») ;
  - le fait en grand, **dans la langue de la vidéo** ;
  - en dessous, l'extrait original exact (`quote` de la fiche, coupé à
    150 caractères au mot, suivi de « […] ») et sa langue (« Texte
    original · russe »).
- **Le texte en grand vient du script de la langue**, pas de la fiche
  française. Il passe les mêmes gardes que le reste du script (nombres
  appuyés par la fiche, alphabet de la langue).
- **Même langue** : si la langue de la source est celle de la vidéo,
  l'extrait original suffit et le texte en grand est omis.
- **Glyphe** : un guillemet dessiné en SVG. La police de titre rendait mal
  « « » à cette taille.

### 4. Les photos officielles (Flickr)

- **Liste blanche de comptes** officiels, dans le code, chacun avec son
  identifiant Flickr. Le constructeur dresse la liste : Parlement européen,
  Service européen pour l'action extérieure, Conseil de l'UE, ambassade des
  États-Unis à Erevan… Il vérifie à la main, avant de l'ajouter, les
  licences qu'emploie chaque compte.
- **Licences acceptées : 4, 7, 8, 9, 10, 11** et rien d'autre. NC, ND et SA
  sont exclues. La licence est relue au rendu.
- **Une photo n'est retenue que si c'est celle de l'événement** :
  - prise ou publiée dans les **3 jours** qui précèdent l'édition ;
  - **et** son titre ou sa description contient le nom d'un lieu ou d'une
    personne cités par les faits de la fiche.

  Sinon, rien. Le volume sera faible (surtout Arménie–UE et
  Arménie–États-Unis), et c'est voulu : une photo d'archive présentée
  comme celle du jour est un anti-objectif.
- **Crédit** sous la photo et au générique : compte, date de la photo,
  licence (« Photo : Parlement européen · 27 nov. 2026 · CC BY 4.0 »).
- **Clé** : secret `FLICKR_API_KEY`, non commerciale. **Nareg confirme**
  que le site n'a pas d'usage commercial au sens de Flickr ; sinon cette
  partie attend.
- **Panne** : Flickr en panne ou clé absente, la chaîne continue sans photo
  Flickr. Le signe au log est `✗ flickr`.

### 5. Les pictogrammes (Phosphor, MIT)

- Un pictogramme facultatif sur les scènes chiffre clé, bilan et
  comparaison : un thermomètre près d'une température, une urne près d'un
  score.
- Le modèle le choisit dans une **liste fermée** d'environ 60 noms. Un nom
  hors liste est simplement ignoré, sans échec.
- Les fichiers SVG sont copiés dans le dépôt avec la licence MIT. Aucune
  dépendance réseau au rendu.
- **Dernière tâche**, et reportable : si les fonds suffisent à l'œil de
  Nareg, on s'en passe.

### Corrections de la v1 qui entrent dans ce chantier

- **Le plantage `Photos.tsx:12`** : une scène `photos` sans `places`
  faisait planter le rendu de 4 sujets sur 7. Il faut normaliser `places`
  absent en tableau vide dans `parseFiche`, et le rendu doit tolérer un
  tableau vide.
- **Une scène `photos` sans aucune photo** devient une scène sur fond
  illustré, au lieu d'une affiche vide.

### Garde-fous ajoutés (bloquants, comme ceux de la v1)

- **Thème** hors liste : fiche refusée.
- **Fond** : un fond absent du manifeste, ou non validé par Nareg, n'est
  jamais rendu. Le sujet passe alors sans fond (voile sur basalte), avec la
  ligne `✗ fond` au log. Ce n'est pas un refus du sujet.
- **Photo Flickr** dont la licence relue n'est pas dans la liste : photo
  retirée.
- **Carte « situer »** dont le lieu n'a pas de coordonnées : scène
  convertie en citation si un fait s'y prête, sinon sujet refusé.

## Coût

- **Une fois** : 45 à 60 $ de génération de fonds, plafond strict à 60 $
  dans le script.
- **Récurrent** : rien de plus. Flickr, Natural Earth et Phosphor sont
  gratuits. Le stockage des fonds dans la release GitHub est gratuit.

## Précisions après relecture *(choix de Claude)*

- **Avant la validation de la banque**, le développement s'appuie sur les
  4 fonds « politique » de l'essai, inscrits dans un manifeste de test. Les
  tâches 3 à 5 dépendent du **format** du manifeste, pas de la banque
  validée.
- **Le thème s'ajoute à la rubrique, il ne la remplace pas.** Le prompt de
  la fiche demande `theme`. Une fiche **sans** thème (comme celles du
  29 nov.) le reçoit par une table rubrique → thème. Une fiche avec un
  thème **hors liste** est refusée.
- **Emprunt** :
  - un thème épuisé emprunte à ses voisins, dans l'ordre de la table (non
    symétrique) ;
  - tout épuisé, on reprend le fond le moins récemment utilisé qui n'est
    pas déjà dans la vidéo ;
  - si même cela échoue, on retombe sur le repli `✗ fond`.
- **Mémoire de rotation** : un fichier local ignoré par git, à côté des
  données de l'édition. Son passage en CI (commit ou cache) relève du
  plan 4 de la conception d'ensemble.
- **Accès aux fonds** :
  - un script les télécharge depuis la release dans un cache local s'ils
    manquent ;
  - le rendu exige qu'ils soient sur disque ;
  - le manifeste porte le nom de l'asset.
- **Citation** : chaque fait a toujours son `quote` (`parseFiche` l'exige
  déjà). Le texte en grand est un **nouveau champ du script**, `quoteText`,
  soumis aux gardes des nombres et de l'alphabet.
- **Poids** : le fond du monde projeté (~540 ko) et les SVG Phosphor
  entrent dans `video/`, versionnés.

## Ce qui reste au constructeur

- La liste exacte des motifs : environ 180 descriptions courtes, une par
  emplacement.
- La table des thèmes voisins pour l'emprunt.
- La liste des comptes Flickr et les mots qui servent au rapprochement
  photo ↔ fait.
- La liste des ~60 pictogrammes.
- L'emplacement de la mémoire de rotation.
- Le découpage des tâches, dans le cadre ci-dessous.

## Ordre de construction proposé

1. Le correctif du plantage `places`, et le thème dans la fiche.
2. Le script de génération et la page de validation. **Nareg valide la
   banque**, ce qui prend du temps de son côté et peut se faire en
   parallèle de la suite.
3. Le calque des fonds, avec la rotation.
4. La carte « situer » et le code ISO à l'enrichissement.
5. La carte « d'après la source ».
6. Flickr, une fois la clé obtenue.
7. Les pictogrammes, facultatifs.

Tout reste **en local** et en français seul, comme le plan 1. Les 7
langues (plan 2 de la conception d'ensemble) viennent après.
