# L'actualité en vidéo — conception

29 novembre 2026. Conçu avec Nareg après trois prototypes rendus en local
(worktree `ArmenianNews-actu-video`, branche jetable `essai/actu-video`).

## Intention

Faire **rester les visiteurs plus longtemps** sur armenieinfo.ch et
armenianews.org avec des vidéos d'actualité courtes, **faites maison et
hébergées hors de YouTube** (pas de limite d'envoi, pas d'audit d'API,
pas de sortie du site). Modèle : « L'actualité en vidéo » de la RTS et
bbc.com/video — vertical, rythmé, lisible sans le son.

Le succès se mesure sur le site : nombre de lectures, part des vidéos vues
jusqu'au bout, vidéos enchaînées par session, temps passé.

## Décisions de Nareg

- **Format : le prototype 1, « journal illustré », SANS visage.** Voix de
  synthèse, sous-titres mot à mot, carte, chiffres animés, photos libres,
  en-tête de marque, barre de progression segmentée, générique des sources.
  Référence vivante : `video/src/actu/ActuVideo.tsx` (variante `illustre`)
  et `out/actu/1-journal-illustre.mp4` du worktree d'essai.
- La présentatrice dessinée est **refusée**. La présentatrice réaliste
  (visage fictif Gemini + SadTalker, 16 min de calcul local pour 51 s) est
  **écartée pour cette version** : à retester plus tard, peut-être sur une
  machine plus puissante.
- **Publication automatique**, sans relecture, avec **retrait d'un clic**.
- **Sept langues** (fr, de, it, en, es, hy, ru), **environ 10 vidéos par
  jour et par langue**.
- **Budget accepté : 25 à 50 $ par mois** (essentiellement la voix).
- Thèmes **mêlés** (politique, société, économie, sport, santé…).
- La partie « découvertes valables dans un mois » est assurée par les
  **vidéos Culture existantes** : le lecteur enchaîne sur elles après les
  nouvelles du jour. On ne produit pas de second type de vidéo.

## Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Chaque jour, une édition d'environ 10 sujets, rendue dans les 7 langues
  et lisible sur l'accueil de chaque langue.
- Zéro intervention humaine en régime normal ; une panne se voit
  (log `✗ actu-video`, ligne dans le tableau de bord épinglé #128 et dans
  `[sources-down]`).

**Non-objectifs (v1)**
- Présentateur, avatar, visage.
- Vidéo en direct ou rushs d'agences (aucune source libre de droits
  trouvée ; les directs des télés arméniennes sont protégés).
- Envoi de ces vidéos sur YouTube ou les réseaux sociaux (possible plus
  tard : le MP4 existe).
- Sujets différents selon la langue : l'édition est la même partout.

**Anti-objectifs — ce qui serait un échec même si « ça marche »**
- Une vidéo qui affirme un fait, un chiffre ou un nom **absent des
  sources**. C'est la règle des Shorts Culture, transposée : en cas de
  doute, le sujet tombe.
- Une image générée par IA, une photo de source de presse (droits), une
  musique du commerce (Content ID).
- Une vidéo **muette, figée ou tronquée** publiée sans que personne ne le
  sache.
- Un site alourdi : les MP4 ne passent **jamais** par le bundle ni par
  `dist/`.

## Contraintes mesurées

- **Voix** : Gemini TTS, **une seule requête par vidéo** (texte entier,
  consigne de style « présentateur de JT »). Tarif : 9 $ par million de
  jetons audio jusqu'au 31 déc. 2026, 18 $ ensuite ; 25 jetons par seconde.
  Une vidéo de 50 s ≈ 0,02 $. 70 par jour ≈ 25 à 47 $ par mois.
- **Quota voix** : 100 requêtes par jour et par modèle (`gemini-3.8-flash-tts`,
  secours `gemini-3.8-flash-lite-tts`, quota séparé). Les Shorts Culture en
  consomment jusqu'à 56 les jours de sujet (`video/scripts/voice.mjs`).
  70 + 56 dépasse un seul modèle : la charge doit être **répartie** entre
  les deux modèles, et les Shorts gardent la priorité (ils ont un registre
  de publication). Shorts et vidéos d'actualité partagent la même clé
  (`secrets.GEMINI_API_KEY`), donc les mêmes quotas. Une demande de hausse
  de quota est à faire en parallèle.
- **Résumés disponibles par langue** (28 nov.) : fr 16, en 33, de 30, it 30,
  es 8, hy 87, ru 87. On ne peut donc pas tirer 10 sujets de chaque langue :
  d'où l'édition commune (ci-dessous).
- **Minutage des sous-titres** :
  - fr, ru (et a priori en, de, it, es) : whisper.cpp local, modèle `small`,
    ~13 s par vidéo sur un PC portable, puis alignement **caractère par
    caractère** du texte du script sur les jetons (le texte affiché est
    toujours celui du script, jamais la transcription).
  - **hy : Whisper est inutilisable** (il coupe les lettres arméniennes en
    octets illisibles et boucle sur des répétitions). Méthode de repli,
    valable pour toute langue : pauses de la voix (`silencedetect`) ↔ fins
    de phrase, mots répartis selon leur longueur. Erreur mesurée contre
    Whisper en fr/ru : **médiane 0,2 s, 90 % sous 0,5 s** — trop pour
    surligner le mot prononcé, assez pour afficher la phrase. **En arménien,
    sous-titres par groupe de mots, sans surlignage.**
  - Piège : sous Windows, `@remotion/install-whisper-cpp` 1.7.6 attend
    l'exécutable dans `build/bin/`, l'archive le pose dans `Release/`.
- **Poids** : 2,4 Mo pour 54 s en 720×1280 (H.264 crf 28, AAC 96k). 70 par
  jour, 7 jours gardés ≈ 1,2 Go.
- **Hébergement** : Firebase Hosting gratuit sert ~360 Mo/jour (≈ 150
  lectures) : exclu. **Cloudflare R2** (Nareg a déjà un compte Cloudflare
  pour ses Workers) : 10 Go gratuits, sortie non facturée. Nareg doit
  créer le bucket et un jeton d'accès (Cloudflare demande une carte pour
  activer R2).
- **CSP** : `media-src` (et `img-src` pour les affiches) de `firebase.json`
  doit recevoir l'hôte des vidéos, **dans les deux blocs `headers`** (piège
  documenté : la prévisualisation ne bloque pas, la production si).
- **Dépôt public** : le rendu en GitHub Actions est gratuit tant que le
  dépôt reste public. S'il devenait privé (piste en suspens), ~10 000 min
  par mois deviendraient payantes.
- **Photos** : Wikimedia Commons uniquement, auteur et licence **à
  l'écran** ; les collages au crédit flou (« See above ») sont écartés.
  User-Agent : `WIKI_UA` du dépôt (sans lui, Wikidata coupe).
- **Arménien** : la marque affichée est « Արմենիա Ինֆո » (règle de
  `STRINGS.hy['site.title']`) ; orthographe réformée, point « ։ ».

## Approches considérées

1. **Une vidéo par langue tirée des résumés de cette langue.** Simple,
   mais impossible en es (8 résumés par jour), et les éditions
   diverge­raient sans raison. Écartée.
2. **Édition commune, texte écrit dans chaque langue (retenue).** Les
   sujets sont choisis une fois parmi toutes les sources ; un plan de
   scènes neutre (chiffres, lieux, photos) est commun ; seul le texte dit
   et les libellés changent par langue.
3. **Vidéo maîtresse en français, doublée.** Une seule mise en scène, mais
   le texte affiché (titres, carte) resterait français sous une voix
   russe — c'est ce que montre le test hy/ru, et ce n'est pas publiable.
   Écartée.

## Conception

### Chaîne quotidienne

```
résumés du jour (src/data/article-resumes/AAAA-MM-JJ.json, toutes langues)
  → choix des ~10 sujets (regroupement des articles d'un même fait, toutes sources)
  → par sujet : FICHE neutre (faits sourcés, chiffres, lieux, gabarit, photos)
  → par sujet × langue : TEXTE dit + libellés (LLM), contrôlés contre la fiche
  → voix (1 requête TTS) → minutage (Whisper, ou pauses en hy)
  → rendu Remotion 720×1280 → envoi R2 → manifeste src/data/actu-videos.json
```

- **Cadence** : trois passages par jour (heures d'Erevan, par exemple 9 h,
  14 h, 19 h), chacun ajoutant 3 ou 4 sujets — l'édition reste fraîche.
  Les heures exactes sont laissées au constructeur, hors de la fenêtre
  :20–:35 où tombe le passage horaire (un push l'annulerait).
- **Choix des sujets** : un fait couvert par plusieurs sources passe en
  tête ; au plus 3 sujets par rubrique dans l'édition ; jamais deux fois
  le même fait dans la journée. Un sujet sans au moins **3 faits chiffrés
  ou localisables** ne se prête pas au format : écarté.
- **Ce qui fait foi : les résumés déjà publiés** (`article-resumes`), plus
  le titre de l'article — pas le texte intégral des articles. C'est ce que
  Nareg a accepté en validant la publication automatique (« les faits
  viennent de résumés déjà publiés sur le site »). Aller chercher le texte
  intégral de ~15 sources (pare-feux, Cloudflare) serait un chantier à
  part ; non retenu en v1. *(Choix de Claude, à confirmer.)*
- **La fiche** (JSON, une par sujet) : liste de faits, chacun avec sa
  phrase-source (une phrase de résumé) et l'URL de l'article ; les chiffres ; les lieux
  (Q-id Wikidata → coordonnées) ; le gabarit de chaque scène ; les photos
  Commons retenues. C'est elle qui sert de référence aux contrôles.
- **Le texte par langue** : 8 à 10 phrases, ~50 s, écrites pour l'oreille,
  dans la langue de la page. Pour de et it, langues **sans relecture**
  ailleurs sur le site, même régime : contrôles automatiques seulement.

### Garde-fous (tous bloquants : le sujet × langue tombe, les autres partent)

- **Chiffres** : chaque nombre du texte (dit ou affiché) figure dans la
  fiche. Les chiffres étant les mêmes dans toutes les langues, le contrôle
  est mécanique. C'est la faute déjà vue sur les traductions de Shorts hy.
- **Noms propres** : chaque lieu et chaque organisation affichés viennent
  de la fiche (libellés Wikidata de la langue quand ils existent).
- **Alphabet** : la garde des brèves et des Culture
  (`translationScriptProblem`, 10 %) s'applique au texte hy et ru.
- **Durée** : 35 à 75 s ; sinon refus.
- **Voix** : le fichier audio existe et dure à ± 15 % de l'estimation par
  le nombre de caractères (une voix tronquée ou bégayante est refusée).
- **Rendu** : contrôle du MP4 (durée, piste audio présente, niveau sonore
  moyen > −30 dB) avant l'envoi.
- Chaque refus écrit `✗ actu-video/<lang> : <raison>` au log, et le
  tableau de bord épinglé en fait la somme.

### Gabarits

4 ou 5 scènes réutilisables, extraites du prototype et paramétrées par la
fiche :

- **Chiffre clé** (compteur géant + libellé) — l'accroche de la plupart
  des sujets.
- **Carte** (Arménie, lieux du sujet qui apparaissent, zoom, bulles
  proportionnelles) — fond Natural Earth 10m, lac Sevan, coordonnées
  Wikidata.
- **Photos** (1 à 4 cartes Commons, crédits sous chaque photo).
- **Bilan** (2 ou 3 cartes de chiffres, comme « 3 signalements / 1 cas »).
- **Comparaison** (deux valeurs qui s'opposent, comme 49 000 contre 73).

Les gabarits sont **choisis par la fiche**, jamais dessinés à la main. Un
sujet hors Arménie (diaspora, monde) prend la carte du pays concerné ou
s'en passe. Le constructeur décide du découpage exact et peut fusionner
ou ajouter un gabarit si les sujets réels le demandent.

Constants : en-tête de marque de la vitrine (Arménie Info / Armenia News /
Արմենիա Ինֆո), barre de progression segmentée, titre de scène en bas,
sous-titres, générique (sources, carte, photos, musique, « voix de
synthèse »), musique libre déjà vérifiée (`video/src/shorts/music.json`,
jamais une piste Content ID).

### Hébergement et manifeste

- MP4 720×1280 + affiche JPEG (première image utile) sur R2, sous
  `actu/<AAAA-MM-JJ>/<id>-<lang>.mp4`.
- `src/data/actu-videos.json` (généré, commité par le job) : par vidéo
  `id`, `lang`, `date`, `rubrique`, `title`, `duration`, `src`, `poster`,
  `sources[]`. Les entrées de plus de **7 jours** sont purgées du manifeste
  et de R2.
- Le manifeste doit être dans le `git add` du workflow qui l'écrit
  (sinon : vidéos refaites à chaque passage — piège déjà payé par les
  résumés).

### Sur le site

- Bandeau **« L'actualité en vidéo »** sous « À la une » du nouvel accueil
  (PR #239), mêmes cartes 9:16 que « La culture en vidéo », vidéos de
  **moins de 48 h**, la plus récente en tête, dans la langue de la page.
- Le **lecteur plein écran existant** (`VideoPlayer.jsx`) apprend à lire
  un MP4 (`<video playsinline>`) en plus de YouTube. Après la dernière
  nouvelle, il **enchaîne sur les vidéos Culture** de la langue.
- Pas de lecture automatique sur la page elle-même (données mobiles,
  radio) : la lecture démarre au clic, puis s'enchaîne.
- Mesure GA4 : début de lecture, fin de lecture, enchaînement (événements
  personnalisés, sous le consentement déjà en place).
- Les vidéos ne sont pas prérendues (MP4 externes) ; le bandeau, si :
  titre, affiche, durée — il suit les règles d'hydratation existantes.
- **Pas d'adresse propre ni de balisage `VideoObject` en v1** *(choix de
  Claude)* : une vidéo vit 7 jours, puis est purgée. Des pages par vidéo
  produiraient des 404 et des sitemaps périmés chaque semaine, sur un site
  dont le SEO est soigné. À reconsidérer si les vidéos deviennent
  durables.

### Retrait d'un clic *(choix de Claude)*

- **Un clic retire un SUJET dans les 7 langues** : une erreur de fait vient
  de la fiche, donc elle est partagée par toutes les langues.
- **Issue épinglée à part**, « [actu-video] Retraits » — pas le tableau de
  bord #128, que `social-check.yml` réécrit deux fois par jour (les cases
  cochées seraient effacées) et qui grossirait de 70 lignes par jour. Une
  case par sujet, sujets des dernières 48 h seulement (≈ 20 cases).
- Cocher déclenche un workflow (`issues: edited`) qui retire le sujet du
  manifeste, supprime ses MP4 de R2 et rebâtit. Sur une édition de corps,
  l'auteur de l'issue ne prouve rien : la garde porte sur **`sender`**
  (le propriétaire du dépôt), et l'issue doit avoir été ouverte par
  `github-actions[bot]`.

## Ce qui reste au constructeur

- Le découpage du code (nouveau paquet ou extension de `video/`), le
  regroupement des articles en sujets, le modèle qui écrit les fiches et
  les textes (Gemini ou OpenRouter, en respectant les quotas), le nombre
  exact de gabarits.
- La répartition des rendus en jobs parallèles (par langue, par exemple)
  dans GitHub Actions.
- La façon de servir R2 (domaine personnalisé ou Worker) — à valider avec
  Nareg puisqu'elle touche son compte Cloudflare.

## Ordre de construction proposé

1. Une langue (fr), un passage par jour, publication **en local
   seulement** : Nareg juge une vraie édition sur son téléphone.
2. Les 7 langues, toujours en local.
3. R2, manifeste, bandeau et lecteur — après la fusion de la PR #239.
4. Automatisation en CI, tableau de bord, retrait d'un clic.
