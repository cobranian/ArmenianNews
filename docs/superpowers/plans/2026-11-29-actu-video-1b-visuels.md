# L'actualité en vidéo — des images pour chaque sujet : plan d'exécution

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** chaque sujet a des images. Ce plan pose :
- une banque de fonds illustrés par thème, générée une fois puis validée par Nareg ;
- une carte du monde « situer » ;
- une carte « d'après la source » ;
- des photos Flickr officielles, si la clé existe.

Il corrige aussi le plantage `places`.

**Architecture :** tout se décide côté Node, au moment de l'édition. La fiche reçoit :
- `theme` ;
- les scènes `locator` et `quote` ;
- `backdrops` : un fichier, ou `null`, par scène.

Le rendu Remotion se contente d'afficher ce que porte la fiche. La banque a deux parties :
- des fichiers ignorés par git, sous `video/public/actu-backdrops/` ;
- un manifeste versionné, `video/src/actu/backdrops.json`.

La génération, la validation et la publication sont des scripts locaux.

**Tech Stack :** Node 22 (ESM, `node --test`), Remotion 4.0.540 (`video/`), Gemini (`gemini-3-pro-image`, generateContent), Wikidata, Natural Earth 50m, API Flickr REST.

**Spec :** `docs/superpowers/specs/2026-11-29-actu-video-visuels-design.md`. Elle complète `docs/superpowers/specs/2026-11-29-actualite-en-video-design.md`.

**Worktree :** `C:/Users/nareg/Documents/Claude code/ArmenianNews-actu-video-v1`, branche `actu-video`. Le prototype jetable est sur la branche `essai/visuels`. On peut en lire les fichiers avec `git show essai/visuels:<chemin>`, sans fusionner la branche.

## Global Constraints

- Français seul, et en local seulement. Jamais de push, de PR, de déploiement ni d'envoi vers une release : ces commandes sont imprimées pour Nareg, jamais lancées.
- Les tests ne touchent jamais le réseau : `fetch` est injecté.
- Racine : `npm test`. Vidéo : `npm --prefix video test`. Ce dernier réécrit `video/src/shorts/music.json` : lancer `git checkout video/src/shorts/music.json` après. L'échec « SUGGESTED… » de `video/test/music.test.mjs` est connu, il existe déjà sur main et n'est pas à corriger ici.
- Commentaires et messages en français, avec leurs accents. Les signes de panne au log s'écrivent `✗ <nom>` (`✗ fond`, `✗ flickr`).
- Ne jamais afficher une clé d'API. `GEMINI_API_KEY` et `FLICKR_API_KEY` sont lues dans `.env` à la racine du worktree.
- Thèmes, liste fermée et dans cet ordre : `politique, diplomatie, securite, societe, economie, culture, sport, sante, meteo, sciences, elections, diaspora`.
- Parts de la banque : politique 20, diplomatie 20, securite 20, societe 20, economie 15, culture 15, sport 15, sante 12, meteo 12, sciences 12, elections 10, diaspora 10. Total 181.
- Génération :
  - `PRICE_USD = 0.135` par image, `CAP_USD = 60`, 2 candidats par motif ;
  - format 9:16 ;
  - modèle `gemini-3-pro-image` ;
  - prompt = motif + `\n` + STYLE ;
  - STYLE, mot pour mot :
    `Vertical 9:16 editorial illustration for a news video background. Style: flat screen-printed risograph / paper-cut look, visible paper grain, limited palette of deep warm charcoal (#100f0d, #1f1a14) with apricot orange (#f2a93b) and muted cream accents, soft shapes, generous empty dark space in the middle and lower half (text will be placed over it). Clearly an ILLUSTRATION, never photographic. No text, no letters, no numbers, no logos, no flags, no identifiable real buildings or monuments, no recognizable real people, no faces with detail (people only as simple silhouettes if any).`
- Voile des fonds (valeurs de l'essai) : `linear-gradient(rgba(16,15,13,0.72), rgba(16,15,13,0.62) 30%, rgba(16,15,13,0.85) 58%, rgba(16,15,13,0.97))`.
- Licences Flickr acceptées : `4, 7, 8, 9, 10, 11`, rien d'autre. Fenêtre de date : la photo est prise ou publiée dans les 3 jours qui précèdent la date de l'édition, ou le jour même.
- Ligne du générique : `Illustrations : générées par IA (Gemini)`. Carte : `Carte : Natural Earth · Wikidata`.

## Review Focus

1. **Une scène sans `places`, ou dont `places` n'est pas un tableau**, ne fait planter ni l'édition ni le rendu (cas réel du 29 nov. : 4 sujets sur 7). Tâche 1.
2. **Une banque trop petite.** Exemple : un thème a 1 fond et le sujet a 4 scènes à illustrer. Aucun fond n'apparaît deux fois dans la vidéo ; on emprunte aux voisins, puis on met `null`. Tâche 3.
3. **La génération interrompue puis relancée** ne regénère jamais un candidat déjà sur disque, et ne dépasse jamais 60 $ en comptant ce qui a déjà été dépensé. Tâche 2.
4. **Un fond référencé par la fiche mais absent du disque** au rendu : la vidéo sort sans calque de fond, sans planter, avec `✗ fond` au log. Tâche 3.
5. **Un lieu très lointain** (Los Angeles, Buenos Aires, Sydney) ou trois lieux à l'étranger : la carte « situer » les montre tous, avec Erevan, sans sortir du cadre. Tâche 4.

---

### Task 1 : thème dans la fiche, et `places` toujours un tableau

**Files :**
- Modify : `scripts/lib/actu-fiche.mjs`, `video/src/actu/templates/Photos.tsx`, `video/src/actu/data.ts`
- Test : `test/actu-fiche.test.mjs`

**Interfaces :**
- Produces :
  - `THEMES` : tableau de 12 identifiants, l'ordre des Global Constraints ;
  - `RUBRIC_THEME` : objet rubrique → thème, `{ armenie: 'societe', politique: 'politique', economie: 'economie', monde: 'diplomatie', societe: 'societe', diaspora: 'diaspora', culture: 'culture', sports: 'sport', opinion: 'politique' }` ;
  - `themeOf(fiche) → string` : `fiche.theme` s'il est dans `THEMES`, sinon `RUBRIC_THEME[fiche.rubric]`, sinon `'societe'`.
- La fiche rendue par `parseFiche` porte `theme`. Chaque scène qui a `places` en a un tableau de chaînes.

- [ ] **Step 1 : écrire les tests qui échouent** dans `test/actu-fiche.test.mjs`.
  - `parseFiche` d'une réponse valide avec `"theme": "meteo"` → `fiche.theme === 'meteo'`.
  - Avec `"theme": "astrologie"` → `fiche === null`, et un problème contient `thème inconnu`.
  - Sans `theme`, pour un topic de rubrique `sports` → `fiche.theme === 'sport'`.
  - Une scène `photos` sans `places` → la fiche passe et `scene.places` vaut `[]`.
  - Une scène `photos` avec `places: "Erevan"` (une chaîne) → un problème contient `places doit être une liste`.
  - `themeOf({ rubric: 'inconnue' }) === 'societe'` et `themeOf({ theme: 'sport', rubric: 'politique' }) === 'sport'`.
- [ ] **Step 2 :** `npm test` → ces tests échouent.
- [ ] **Step 3 : implémenter.**
  - `fichePrompt` ajoute une règle : « `theme` : un seul parmi <THEMES joints par ', '> : le thème visuel du sujet ». L'EXEMPLE porte `theme: 'politique'`.
  - `parseFiche` contrôle le thème et normalise `places` : absent sur une scène `map`/`photos` → `[]`, non-tableau → problème.
  - `scenePhotos` (`Photos.tsx`) accepte `places` `undefined` (`places ?? []`).
  - `Fiche` (`data.ts`) gagne `theme?: string`.
- [ ] **Step 4 :** `npm test` → tout passe. `npx tsc --noEmit -p video` → aucune erreur.
- [ ] **Step 5 :** commit `feat(actu): thème visuel dans la fiche, places toujours une liste`.

### Task 2 : la banque — motifs, génération plafonnée, page de validation, publication

**Files :**
- Create :
  - `video/backdrops/motifs.json` (versionné) ;
  - `video/scripts/backdrops-lib.mjs` (logique pure) ;
  - `video/scripts/backdrops-generate.mjs`, `video/scripts/backdrops-review.mjs`, `video/scripts/backdrops-publish.mjs`, `video/scripts/backdrops-fetch.mjs` ;
  - `video/test/backdrops.test.mjs`.
- Modify : `.gitignore`, qui gagne `video/backdrops/candidates/`, `video/backdrops/choices.json`, `video/backdrops/spend.json` et `video/public/actu-backdrops/`.

**Interfaces :**
- Produces :
  - **`motifs.json`** : `{ "<theme>": [{ "id": "<theme>-NN", "motif": "<phrase anglaise>" }] }`. Les 12 thèmes, avec exactement les parts des Global Constraints.
    - Un motif est une scène concrète et générique, sans lieu réel identifiable ni drapeau.
    - Deux motifs d'un thème diffèrent par le sujet montré, pas seulement par l'angle.
    - Les 4 motifs « politique » de l'essai en sont les 4 premiers :
      - `A semicircular parliament hemicycle seen from above, rows of empty seats forming arcs.`
      - `A ballot box with a hand dropping a folded paper ballot, simple geometric shapes.`
      - `A classical government building with columns at dusk, a few lit windows.`
      - `A long negotiation table with microphones and empty chairs, seen in perspective.`
  - **Fonctions de `backdrops-lib.mjs`** :
    - `STYLE` (verbatim), `PRICE_USD`, `CAP_USD`, `CANDIDATES = 2` ;
    - `candidateName(id, k) → '<id>-a.jpeg' | '<id>-b.jpeg'` ;
    - `plannedJobs(motifs, existingNames: Set<string>) → [{ theme, id, motif, name }]`, sans les candidats déjà présents ;
    - `affordable(spentUsd, price = PRICE_USD, cap = CAP_USD) → nombre d'images encore permises` (entier, ≥ 0) ;
    - `keptFiles(choices) → [{ theme, id, name }]`.
  - **`choices.json`** : `{ "<name>": true | false }`.
  - **Manifeste `video/src/actu/backdrops.json`** (versionné) : `[{ "file": "actu-backdrops/<theme>/<id>-<a|b>.jpg", "theme", "id", "motif", "validated": "AAAA-MM-JJ" }]`.

- [ ] **Step 1 : écrire les tests qui échouent** dans `video/test/backdrops.test.mjs`.
  - `motifs.json` a les 12 thèmes, les parts exactes, des `id` uniques, et aucun motif en double.
  - `plannedJobs` sur 2 motifs, avec `politique-01-a.jpeg` déjà présent → 3 jobs, et pas celui-là.
  - `affordable(0) === 444`, `affordable(59.9) === 0`, `affordable(45) === 111`.
  - `keptFiles({ 'politique-01-a.jpeg': true, 'politique-01-b.jpeg': false })` → un seul élément, de thème `politique`.
- [ ] **Step 2 :** `npm --prefix video test` → échec.
- [ ] **Step 3 : implémenter la logique pure et `motifs.json`** (181 motifs).
- [ ] **Step 4 : `backdrops-generate.mjs [--theme t] [--max n] [--dry]`.**
  - Il lit `spend.json` (`{ usd, images }`, 0 s'il est absent) et appelle `plannedJobs` sur les fichiers de `video/backdrops/candidates/<theme>/`.
  - Il borne le nombre d'images par `affordable` et par `--max`, avec 4 appels en parallèle au plus.
  - Il incrémente `spend.json` **après chaque image écrite**.
  - Une réponse sans image vaut `✗ <name>` et n'est pas comptée.
  - `--dry` imprime le nombre d'images et le coût, sans appel.
  - L'appel est celui de l'essai (`git show essai/visuels:video/spike-visuels/backdrops.mjs`).
- [ ] **Step 5 : `backdrops-review.mjs [--port 4177]`.**
  - Serveur `node:http` sur `0.0.0.0`.
  - `GET /` sert une page mobile : pour chaque motif, ses candidats côte à côte avec le texte du motif. Un toucher bascule entre gardé, écarté et non jugé, avec un compteur par thème.
  - `GET /c/<theme>/<name>` sert l'image.
  - `POST /choice` (JSON `{ name, keep }`) écrit `choices.json`. `keep: null` retire l'entrée.
  - Aucune écriture hors de `video/backdrops/`.
- [ ] **Step 6 : `backdrops-publish.mjs`.**
  - Pour chaque fichier gardé : recompression ffmpeg en 720 px de large, JPEG `-q:v 4`, vers `video/public/actu-backdrops/<theme>/<id>-<a|b>.jpg`.
  - Il réécrit le manifeste, avec `validated` = date du jour pour une nouvelle entrée et la date d'origine sinon.
  - Il **imprime** la commande `gh release upload actu-fonds-1 <fichiers> --clobber` pour Nareg, sans la lancer.
- [ ] **Step 7 : `backdrops-fetch.mjs`.** Pour chaque entrée du manifeste absente sur disque, il télécharge l'asset du même nom de base depuis `https://github.com/cobranian/ArmenianNews/releases/download/actu-fonds-1/<base>`. `fetch` est injectable, et un échec donne `✗ fond <base>` sans arrêter la suite.
- [ ] **Step 8 :** `npm --prefix video test` → passe (sauf l'échec connu). `node video/scripts/backdrops-generate.mjs --dry` imprime 362 images pour environ 48,87 $.
- [ ] **Step 9 :** commit `feat(actu): banque de fonds — motifs, génération plafonnée, validation, publication`.

> **Après cette tâche, le contrôleur** (pas l'implémenteur) lance la génération réelle : `node video/scripts/backdrops-generate.mjs`. Il démarre la page de validation et prévient Nareg. La validation avance en parallèle des tâches 3 à 5.

### Task 3 : attribution des fonds, rotation, calque au rendu

**Files :**
- Create :
  - `scripts/lib/actu-backdrops.mjs`, `test/actu-backdrops.test.mjs` ;
  - `video/src/actu/Backdrop.tsx` (repris de `essai/visuels`) ;
  - `video/public/actu-fixtures/backdrops/politique/` (les 4 JPEG de l'essai, recompressés en 720 px) ;
  - `video/public/actu-fixtures/backdrops.json`.
- Modify : `scripts/actu-edition.mjs`, `video/src/actu/ActuSujet.tsx`, `video/src/actu/Frame.tsx` (`creditLines`), `video/src/actu/templates/Photos.tsx`, `video/src/actu/data.ts`, `video/scripts/actu-render.mjs`, `video/scripts/actu-check.mjs`.

**Interfaces :**
- Consumes : `themeOf` (Task 1), et le format du manifeste (Task 2).
- Produces :
  - `NEIGHBOURS` (`actu-backdrops.mjs`) : thème → liste ordonnée de thèmes voisins, qui couvre les 12 thèmes.
  - `wantsBackdrop(scene, photoCount) → bool` : vrai pour `keyNumber`, `tally`, `compare` et `quote`, et pour `photos` quand `photoCount === 0`. Faux pour `map` et `locator`.
  - `pickBackdrops({ scenes, photoCounts, theme, bank, usage, taken }) → (string|null)[]`, une entrée par scène.
    - `bank` est le manifeste ; `usage` est `{ "<file>": "AAAA-MM-JJ" }`, la dernière date d'usage ; `taken` est le `Set` des fichiers déjà pris dans l'édition.
    - Ordre de choix : les fonds du thème, du moins récemment utilisé au plus récent (jamais utilisé d'abord, puis par `file` pour départager), en excluant `taken` et ce qui est déjà choisi pour cette vidéo. Puis les voisins, dans l'ordre. Puis n'importe quel fond de la banque hors de cette vidéo. Sinon `null`.
  - `recordUsage(usage, files, date) → nouvel usage`.
  - Champ de fiche `backdrops: (string|null)[]`, chemins relatifs à `video/public/`.
  - Prop de rendu `noBackdrops?: boolean` dans `ActuProps`.

- [ ] **Step 1 : écrire les tests qui échouent** dans `test/actu-backdrops.test.mjs`.
  - Thème à 4 fonds, 4 scènes `keyNumber` → 4 fonds distincts.
  - Thème à 1 fond, 3 scènes → 1 fond du thème, puis 2 fonds du premier voisin, et aucun doublon.
  - Banque totale de 2 fonds, 3 scènes → la 3e vaut `null`.
  - Les scènes `map`/`locator` valent toujours `null` ; `photos` avec 2 photos vaut `null`, avec 0 photo un fond.
  - Un fond dans `taken` n'est jamais choisi si un autre existe.
  - Avec `usage = { A: '2026-11-28', B: '2026-11-01' }` et C jamais utilisé, l'ordre est C, B, A.
  - `recordUsage` écrase la date.
  - `NEIGHBOURS` couvre les 12 thèmes, et seulement des thèmes connus.
- [ ] **Step 2 :** `npm test` → échec.
- [ ] **Step 3 : implémenter `actu-backdrops.mjs`.**
- [ ] **Step 4 : brancher dans `actu-edition.mjs`, après les photos.**
  - Banque : `video/src/actu/backdrops.json`. Si elle est absente ou vide, `video/public/actu-fixtures/backdrops.json` quand `--fixture-backdrops` est passé. Sinon, aucun fond et `✗ fond : banque vide` au log, une fois.
  - Usage : `video/public/actu-data/backdrops-usage.json`, lu au début de l'édition et écrit à la fin.
  - `taken` regroupe les fonds de cette exécution et ceux des `fiche.json` déjà écrits pour la date.
  - La fiche écrite porte `theme` et `backdrops`.
- [ ] **Step 5 : rendu.**
  - `Backdrop.tsx` prend `files: (string|null)[]`, `starts` et `ends`. Il rend une couche par scène où `files[i]` existe, avec le voile des Global Constraints, et le travelling et le fondu de l'essai.
  - `ActuSujet` le rend sous les scènes quand `fiche.backdrops` existe et que `!props.noBackdrops`.
  - `Photos` ne rend rien quand la scène n'a aucune photo et que la fiche lui donne un fond.
  - `creditLines` ajoute la ligne `Illustrations : générées par IA (Gemini)` si un fond est utilisé.
- [ ] **Step 6 : garde au rendu.**
  - `missingBackdrops(fiche, publicDir) → string[]`, dans `actu-check.mjs` : les fichiers de `fiche.backdrops` absents sur disque.
  - `actu-render.mjs` passe `noBackdrops: true` quand la liste n'est pas vide, et imprime `✗ fond <clé> : <n> fichier(s) absent(s)`. Le sujet n'est **pas** refusé.
  - Un test dans `video/test/actu-check.test.mjs` couvre `missingBackdrops`.
- [ ] **Step 7 : vérification réelle.** Copier la fiche du 29 nov. « legislatives-anticipees-en-espagne » dans `video/public/actu-data/essai-t3/espagne/`, y poser `backdrops` (4 fonds de la fixture, `null` en scène 3), puis rendre une image fixe à la frame 300 avec `npx remotion still`. Le fond est visible derrière la comparaison.
- [ ] **Step 8 :** `npm test` et `npm --prefix video test` passent. `npx tsc --noEmit -p video` est propre. Commit `feat(actu): fonds illustrés par thème, rotation et calque au rendu`.

### Task 4 : la carte du monde « situer »

**Files :**
- Create : `video/scripts/actu-world.mjs`, `video/src/actu/world.json` (versionné), `video/src/actu/templates/Locator.tsx`.
- Modify : `scripts/lib/actu-enrich.mjs`, `scripts/lib/actu-fiche.mjs`, `scripts/lib/actu-script.mjs`, `scripts/actu-edition.mjs`, `video/src/actu/data.ts`, `video/src/actu/ActuSujet.tsx`, `video/src/actu/Frame.tsx`.
- Test : `test/actu-enrich.test.mjs`, `test/actu-fiche.test.mjs`, `test/actu-script.test.mjs`.

**Interfaces :**
- Produces :
  - `resolvePlace` rend en plus `iso3` (chaîne de 3 lettres) quand il est connu :
    - pour un pays, sa propre propriété Wikidata P298 ;
    - sinon, la P298 de son pays (P17) ;
    - absent sinon, sans échec.
  - `TEMPLATES` gagne `'locator'`, et l'accroche peut être `locator`. Une scène `locator` a de 1 à 3 `places` et aucune valeur.
  - `placeScenes(fiche, places, photoCounts) → fiche` remplace `mapsInWindow` dans l'édition et s'exécute **après** les photos :
    - une `map` dont un lieu sort de la fenêtre devient `locator` (3 lieux au plus, bulles retirées) ;
    - un `locator` dont tous les lieux sont dans la fenêtre devient `map` ;
    - s'il n'y a encore aucun `locator`, la **première** scène `photos` sans photo dont un lieu est hors fenêtre devient `locator`.
  - `world.json` : `{ K, S, W, H, countries: { "<ADM0_A3>": "<path>" } }`, avec la projection de l'essai (`git show essai/visuels:video/spike-visuels/world.mjs`).

- [ ] **Step 1 : écrire les tests qui échouent.**
  - `resolvePlace`, avec un `fetch` simulé :
    - Madrid → `iso3: 'ESP'` (via P17 → Q29 → P298) ;
    - Espagne (pays) → `'ESP'` ;
    - P298 absente → pas de champ `iso3`.
  - `parseFiche` : une scène `locator` avec 4 lieux est refusée ; avec 1 lieu, elle passe ; en accroche, elle est acceptée.
  - `placeScenes` :
    - `map` avec Madrid → `locator` ;
    - `locator` avec Achtarak → `map` ;
    - deux `photos` sans photo avec Madrid → seule la première devient `locator` ;
    - `photos` avec photo → inchangée.
  - `checkScript` attend 0 libellé pour `locator`.
- [ ] **Step 2 :** `npm test` → échec.
- [ ] **Step 3 : implémenter `iso3`, `TEMPLATES`, `placeScenes`**, et le branchement dans l'édition (retirer `mapsInWindow` de l'édition ; la fonction reste exportée tant que ses tests existent).
- [ ] **Step 4 : `actu-world.mjs`** (Natural Earth 50m, cache dans `tmpdir()`, comme `actu-map.mjs`) écrit `world.json`, puis on le versionne.
- [ ] **Step 5 : `Locator.tsx`**, repris de `essai/visuels` avec deux ajouts :
  - **plusieurs lieux** : un arc par lieu, et la boîte englobe Erevan et tous les lieux ;
  - **le pays éclairé** se désigne par `place.iso3`.

  `ActuSujet` route `locator`. `creditLines` ajoute la ligne de carte pour `map` **ou** `locator`.
- [ ] **Step 6 : vérification réelle.** Images fixes d'une fiche d'essai avec trois `locator` : Madrid, Los Angeles + Paris, et Sydney. Erevan et chaque lieu restent dans le cadre en fin d'animation (frame +80).
- [ ] **Step 7 :** tests et tsc passent. Commit `feat(actu): carte du monde « situer » pour les lieux hors d'Arménie`.

### Task 5 : la carte « d'après la source »

**Files :**
- Create : `video/src/actu/templates/Quote.tsx`.
- Modify : `scripts/lib/actu-fiche.mjs`, `scripts/lib/actu-script.mjs`, `video/src/actu/data.ts`, `video/src/actu/ActuSujet.tsx`.
- Test : `test/actu-fiche.test.mjs`, `test/actu-script.test.mjs`.

**Interfaces :**
- Produces :
  - `TEMPLATES` gagne `'quote'`, qui n'est jamais en accroche. Une scène `quote` cite **exactement 1** fait, sans valeurs ni lieux.
  - Chaque fait de la fiche porte `lang`, la langue de son article source (`topic.articles[].lang`).
  - Chaque scène de script porte `quoteText` (chaîne, vide sauf pour `quote`).
  - `checkScript` :
    - une scène `quote` dont le fait est dans une autre langue que la vidéo exige un `quoteText` non vide ;
    - quand la langue est la même, elle exige un `quoteText` vide ;
    - `quoteText` passe par `noter` et entre dans le contrôle d'alphabet.
  - `ScriptScene` (`data.ts`) gagne `quoteText?: string`, et `Fiche.facts` est typé `{ id, text, sourceId, quote, lang? }[]`.

- [ ] **Step 1 : écrire les tests qui échouent.**
  - `parseFiche` :
    - `quote` avec 2 factIds → refusée ;
    - `quote` en 1re scène → refusée par `sceneStructureProblems` ;
    - les faits portent `lang`.
  - `checkScript` (fr) :
    - fait `lang: 'ru'` sans `quoteText` → problème ;
    - fait `lang: 'fr'` avec `quoteText` → problème ;
    - `quoteText` avec un nombre absent des faits → problème.
  - `scriptPrompt` mentionne `quoteText` pour les scènes `quote`.
- [ ] **Step 2 :** `npm test` → échec.
- [ ] **Step 3 : implémenter le côté Node** : prompts de la fiche et du script, `parseFiche`, `parseScript` (lit `quoteText`) et `checkScript`.
- [ ] **Step 4 : `Quote.tsx`**, repris de `essai/visuels` (guillemet SVG compris), avec ces différences :
  - le texte en grand vient de `line.quoteText` ; s'il est vide, seul l'extrait est montré, en plus grand ;
  - la langue de l'extrait vient de `fact.lang` ;
  - l'extrait est coupé à 150 caractères, au mot, puis « […] » ;
  - le libellé reste en français (table `fr` seulement : la localisation viendra avec le plan des 7 langues).
- [ ] **Step 5 : vérification réelle.** Image fixe de la scène 5 de la fiche d'essai de la tâche 3, convertie en `quote` avec un `quoteText` saisi à la main.
- [ ] **Step 6 :** tests et tsc passent. Commit `feat(actu): carte « d'après la source »`.

### Task 6 : photos Flickr officielles *(conditionnelle)*

**Condition :** exécuter seulement si `FLICKR_API_KEY` est présente dans `.env`. Sinon le contrôleur note au registre « Task 6 : sautée, pas de clé », et passe à la suite.

**Files :**
- Create : `scripts/lib/actu-flickr.mjs`, `test/actu-flickr.test.mjs`.
- Modify : `scripts/actu-edition.mjs`, `video/src/actu/templates/Photos.tsx`, `video/src/actu/Frame.tsx`.

**Interfaces :**
- Produces :
  - `ACCOUNTS` : `[{ nsid, name }]`. Les comptes Flickr officiels, chacun vérifié à la main (licences employées) par l'implémenteur, avec l'URL de la preuve en commentaire.
  - `LICENSES = new Set(['4','7','8','9','10','11'])` et `LICENSE_LABEL` (id → « CC BY 4.0 »…).
  - `acceptPhoto(photo, { date, names }) → bool`, où `photo` vaut `{ license, datetaken, dateupload, title, description }` :
    - licence dans `LICENSES` ;
    - prise **ou** publiée entre `date − 3 j` et `date` ;
    - le titre ou la description contient l'un des `names`, en mots entiers et sans tenir compte des accents ni de la casse.
  - `factNames(fiche, places) → string[]` : tous les libellés des lieux, plus les suites d'au moins 2 mots à majuscule tirées des faits.
  - `flickrPhotos(fiche, places, date, { fetchImpl, key }) → photos[]` : au plus 2, au format `FichePhoto` plus `source: 'flickr'`, `account`, `taken`.

- [ ] **Step 1 : écrire les tests qui échouent.**
  - `acceptPhoto` :
    - licence 14 (NC) → faux ;
    - licence 11, prise 5 jours avant → faux ;
    - prise 2 jours avant, titre « Meeting with Ararat Mirzoyan » et `names` contenant « Ararat Mirzoyan » → vrai ;
    - même cas sans le nom → faux.
  - `factNames` extrait « Pedro Sanchez » de « … le PSOE de Pedro Sanchez … ».
  - `flickrPhotos`, avec un `fetch` simulé : la licence est relue sur chaque photo, et une panne rend `[]`.
- [ ] **Step 2 : implémenter.** Dans l'édition, les photos Flickr complètent les photos Commons des scènes `photos`, dans la limite de 4. `Photos.tsx` crédite « Photo : <compte> · <date> · <licence> », et `creditLines` reprend la même ligne. Une panne vaut `✗ flickr` au log, sans refuser le sujet.
- [ ] **Step 3 :** tests passent. Commit `feat(actu): photos Flickr officielles sous licence libre`.

### Task 7 : édition réelle et page de visionnage

**Files :** aucun fichier de code (sauf correctif) ; le registre est mis à jour.

- [ ] **Step 1 :** banque de fonds = le manifeste validé s'il existe, sinon `--fixture-backdrops`. Lancer `npm run actu:edition -- --date <jour> --lang fr`, puis la voix et le rendu (commandes du plan 1).
- [ ] **Step 2 :** compter les sujets rendus et refusés, avec leurs motifs. Extraire une image par scène de chaque vidéo et les regarder.
- [ ] **Step 3 :** servir `video/out/actu/<jour>/` sur le port 4176, et écrire le bilan au registre.
