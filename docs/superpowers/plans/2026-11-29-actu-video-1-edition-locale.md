# L'actualité en vidéo — plan 1 : une édition française fabriquée en local

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** une commande locale qui prend les résumés d'un jour et produit ~10 vidéos verticales françaises (MP4 + affiche) consultables sur le téléphone de Nareg, sans rien publier.

**Architecture:** la logique pure (choix des sujets, fiche, texte, contrôles) vit dans `scripts/lib/actu-*.mjs` (paquet racine, testée par `npm test`, sans réseau) ; un CLI `scripts/actu-edition.mjs` appelle le LLM, Wikidata et Commons et écrit des fiches dans `video/actu-data/<date>/` ; le paquet `video/` fait la voix, le minutage, le rendu Remotion (gabarits paramétrés) et les contrôles du MP4.

**Tech Stack:** Node 24 (ESM, `node --test`), Remotion 4.0.540, `@remotion/install-whisper-cpp` 4.0.540 (whisper.cpp 1.7.6, modèle `small`), ffmpeg/ffprobe, Gemini (texte via `chatResilient`, voix via `video/scripts/tts.mjs`).

**Spec:** `docs/superpowers/specs/2026-11-29-actualite-en-video-design.md` (commit `1dc68a55` sur `essai/actu-video`). Prototype de référence : `video/src/actu/ActuVideo.tsx` et `video/spike-data/*.mjs` du worktree `ArmenianNews-actu-video`.

Ce plan couvre l'étape 1 de l'« Ordre de construction » de la spec. Les plans 2 (7 langues), 3 (R2, manifeste, bandeau, lecteur — après la fusion de #239) et 4 (CI, tableau de bord, retrait) suivront.

## Global Constraints

- Branche neuve `actu-video` depuis `origin/main`, worktree `ArmenianNews-actu-video-v1` ; y reprendre les commits de la spec (`1dc68a55`) et de ce plan (`git cherry-pick`). Ne JAMAIS construire sur `essai/actu-video` (jetable).
- Rien n'est publié : pas de R2, pas de manifeste dans `src/data/`, pas de workflow. Sorties dans `video/actu-data/` et `video/out/actu/`, **ignorés par git**.
- Aucun fait, chiffre ou nom affiché qui ne soit dans la fiche ; aucun chiffre de la fiche qui ne soit dans un résumé source. En cas de doute, le sujet tombe.
- Ce qui fait foi : `src/data/article-resumes/<date>.json` (champ `resumes[lang]`) + le titre de l'article.
- Le texte dit écrit **tous les nombres en chiffres** (règle des Shorts), pour que le contrôle soit mécanique.
- Images : Wikimedia Commons seulement, auteur + licence à l'écran ; pas d'image IA, pas de photo de presse ; auteur « See above » / collage écarté. User-Agent `WIKI_UA` (`scripts/lib/culture-sources.mjs`).
- Voix : une requête TTS par vidéo ; style « professional TV news anchor, confident and warm, crisp diction, brisk lively pace, slight emphasis on numbers » ; voix femme de `VOICES[lang]` (`video/scripts/voices.mjs`).
- Durée de la voix : 35 à 75 s. Débit (car./s, espaces compris) : fr 16,1 · ru 14,8 · hy 15,5 · autres 15,5.
- Sous-titres : mot à mot (Whisper) sauf `hy` → par groupe (pauses). Texte affiché = texte du script, jamais la transcription.
- Vidéo : 720×1280, 30 i/s, H.264 crf 28, AAC 96 kb/s ; musique `atlas` de `video/src/shorts/music.json` (volume 0,07, remontée à 0,22 sur le générique).
- Marque : fr → « Arménie Info ». En-tête « L'ACTUALITÉ EN VIDÉO », mention « VOIX DE SYNTHÈSE ».
- Logs de refus : `✗ actu-video/<lang> : <raison>` (le préfixe que le tableau de bord lira au plan 4).
- User-facing text en français avec accents ; commits se terminent par les lignes d'attribution de la session.

## Review Focus

1. **Nombres écrits différemment** (« 233 494 », « 233 494 », « 49 000 », « 1,973 milliard », « 8 h », « 20-ից ») — doivent être reconnus comme le même nombre ; une décimale ne doit pas passer pour un millier. Test dans la tâche 1.
2. **Le LLM renvoie du JSON enveloppé** (```json … ```), tronqué ou avec un `factId` inventé — refus propre du sujet, jamais un plantage de toute l'édition. Tests dans les tâches 2, 3, 5.
3. **Un lieu introuvable ou ambigu dans Wikidata** (« Baghramyan » existe dans deux provinces) — le lieu est résolu avec la province quand la fiche la donne, sinon retiré de la scène carte ; une carte sans lieu tombe. Test dans la tâche 4.
4. **Whisper rate un passage** (noms propres déformés : « Cappan », « Noyé-Bérien ») — l'alignement par caractères comble les trous par interpolation, monotone, sans mot à durée négative. Test dans la tâche 7.
5. **Second passage du même jour** — un fait déjà traité (dossier existant dans `video/actu-data/<date>/`) n'est pas refait. Test dans la tâche 2.

---

### Task 1: Branche, nombres

**Files:**
- Create: `scripts/lib/actu-numbers.mjs`
- Test: `test/actu-numbers.test.mjs`
- Modify: `.gitignore` (ajouter `video/actu-data/` et `video/out/`)

**Interfaces:**
- Produces: `numbersIn(text: string): Set<string>` — formes canoniques : entier sans séparateur (`"233494"`), décimal avec point (`"1.973"`).

- [ ] **Step 1: worktree + spec.** `git worktree add -b actu-video ../ArmenianNews-actu-video-v1 origin/main`, puis `git cherry-pick 1dc68a55 <commit du plan>`. `npm ci` à la racine et `npm --prefix video ci`.
- [ ] **Step 2: test qui échoue** — `test/actu-numbers.test.mjs` :

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import { numbersIn } from '../scripts/lib/actu-numbers.mjs'
const s = (t) => [...numbersIn(t)].sort()
test('milliers : espace, insécable, fine, apostrophe', () => {
  assert.deepEqual(s('233 494 et 49 000 et 12 000 et 3’500'), ['12000', '233494', '3500', '49000'])
})
test('décimale française et anglaise', () => {
  assert.deepEqual(s('1,973 milliard'), ['1.973'])
  assert.deepEqual(s('1.5 million'), ['1.5'])
  assert.deepEqual(s('12,000 voters'), ['12000'])
})
test('heures et suffixes collés', () => {
  assert.deepEqual(s('de 8 h à 20h, ժամը 8-ից մինչև 20-ը'), ['20', '8'])
})
test('aucun nombre', () => assert.equal(numbersIn('Mais pas pour le Parlement.').size, 0))
```

- [ ] **Step 3:** `node --test test/actu-numbers.test.mjs` → FAIL (module absent).
- [ ] **Step 4: implémenter `numbersIn`.** Règle : groupes `\d{1,3}([    '’.,]\d{3})+` sans autre chiffre collé = milliers (séparateurs retirés) ; sinon `\d+[.,]\d+` = décimal (virgule → point) ; sinon `\d+`.
- [ ] **Step 5:** test → PASS ; `npm run lint` → 0 erreur.
- [ ] **Step 6: commit** `feat(actu): nombres canoniques pour les contrôles`.

### Task 2: Candidats et choix des sujets

**Files:**
- Create: `scripts/lib/actu-topics.mjs`
- Test: `test/actu-topics.test.mjs`

**Interfaces:**
- Consumes: le JSON d'un jour d'`article-resumes` (`{ [url]: { title, source, lang, rubric, resumes: {lang: text} } }`).
- Produces:
  - `candidates(day): Candidate[]` — `{ id: 'a1'…, url, source, lang, rubric, title, text }` ; `text` = résumé dans la langue de l'article, sinon le premier disponible ; les entrées sans aucun résumé sont omises.
  - `clusterPrompt(cands: Candidate[], done: string[]): {role, content}[]` — demande des groupes d'articles décrivant le **même fait**, au format `{"clusters":[{"ids":["a1","a7"],"label":"…"}]}` ; `done` = libellés déjà traités ce jour (à exclure).
  - `parseClusters(reply: string, cands): {ids: string[], label: string}[]` — tolère ```json```, ignore les ids inconnus, jette un groupe devenu vide.
  - `rankTopics(clusters, cands, {max = 10, perRubric = 3}): Topic[]` — `Topic = { key, label, rubric, articles: Candidate[] }` ; tri : nombre de **sources distinctes** décroissant, puis nombre de chiffres (`numbersIn`) des textes ; rubrique = la plus fréquente du groupe ; au plus `perRubric` par rubrique ; `key` = slug ASCII du label (≤ 48 car.).

- [ ] **Step 1: tests qui échouent** :
  - `candidates` sur un jour de 3 entrées dont une sans résumé → 2 candidats, ids `a1`, `a2`.
  - `parseClusters('```json\n{"clusters":[{"ids":["a1","zz"],"label":"X"}]}\n```', cands)` → `[{ids:['a1'], label:'X'}]` ; réponse non-JSON → `[]`.
  - `rankTopics` : un groupe à 3 sources passe devant un groupe à 1 source ; 5 groupes « politique » + 1 « sports » avec `perRubric: 3` → 3 politique + 1 sports.
  - `clusterPrompt(cands, ['Élections locales'])` : le message utilisateur contient « Élections locales » et chaque id.
- [ ] **Step 2:** `node --test test/actu-topics.test.mjs` → FAIL.
- [ ] **Step 3: implémenter** les quatre fonctions (prompt en français, consigne : « même fait, même jour ; un article peut n'appartenir à aucun groupe ; n'invente aucun id »).
- [ ] **Step 4:** test → PASS ; lint propre.
- [ ] **Step 5: commit** `feat(actu): candidats et choix des sujets`.

### Task 3: La fiche (faits sourcés + plan de scènes)

**Files:**
- Create: `scripts/lib/actu-fiche.mjs`
- Test: `test/actu-fiche.test.mjs`

**Interfaces:**
- Consumes: `Topic` (tâche 2), `numbersIn` (tâche 1).
- Produces:
  - `TEMPLATES = ['keyNumber', 'map', 'photos', 'tally', 'compare']`
  - `fichePrompt(topic): {role, content}[]`
  - `parseFiche(reply: string, topic): { fiche: Fiche | null, problems: string[] }` où

```ts
type Fiche = {
  key: string; rubric: string; title: string            // title : français, ≤ 70 car.
  sources: { id: string; url: string; source: string }[] // ids de candidats du sujet
  facts: { id: string; text: string; sourceId: string; quote: string }[]
  places: { name: string; province?: string; country?: string }[]   // résolus en tâche 4
  scenes: (
    | { template: 'keyNumber'; factIds: string[]; value: string }
    | { template: 'map'; factIds: string[]; places: string[]; bubbles?: { place: string; value: string }[] }
    | { template: 'photos'; factIds: string[]; places: string[] }
    | { template: 'tally'; factIds: string[]; values: string[] }       // 2 ou 3
    | { template: 'compare'; factIds: string[]; values: [string, string]; places?: [string, string] }
  )[]
}
```

  Règles de `parseFiche` (chacune = un `problem`, fiche `null` si au moins un) : JSON lisible ; `quote` est une sous-chaîne (espaces normalisés) du `text` du candidat `sourceId` ; chaque nombre de `facts[].text` ∈ `numbersIn(quote)` ; chaque `value`/`values`/`bubbles.value` ∈ nombres des faits ; `factIds` et noms de `places` existent ; 5 à 9 scènes ; la 1re scène est `keyNumber`, `compare` ou `map` (l'accroche) ; au moins 3 faits contenant un nombre ou un lieu.
- [ ] **Step 1: tests qui échouent** — une fiche valide (reprendre les élections du 29 nov. : 233 494, 317, 49 000 / 73, 3 signalements ; sources armenpress/civilnet/newsam) → `problems: []` ; puis chaque règle cassée isolément (citation absente du résumé, `"233 495"` inventé, `factId: 'f99'`, 4 scènes, 1re scène `photos`, JSON entouré de ```json```) → la bonne raison dans `problems`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3: implémenter.** Le prompt donne les candidats (id, source, titre, résumé), les règles ci-dessus, et un exemple de fiche ; il exige des citations **exactes**.
- [ ] **Step 4:** PASS ; lint.
- [ ] **Step 5: commit** `feat(actu): fiche sourcée et plan de scènes`.

### Task 4: Lieux (Wikidata) et photos (Commons)

**Files:**
- Create: `scripts/lib/actu-enrich.mjs`
- Test: `test/actu-enrich.test.mjs`

**Interfaces:**
- Consumes: `fetchCommonsCandidates`, `getJson`, `api`, `WIKI_UA` (`scripts/lib/culture-sources.mjs`).
- Produces:
  - `resolvePlace({name, province?, country?}, fetchImpl): Promise<Place | null>` — `Place = { name, qid, lat, lon, labels: Record<lang, string>, image?: string }` ; recherche `wbsearchentities` (langues `hy`, `en`, `fr`), garde les entités avec `P625` ; pays `Q399` par défaut ; si plusieurs, celle dont la description ou `P131` contient la province ; sinon `null`.
  - `photosFor(places: Place[], fetchImpl, {max = 4}): Promise<Photo[]>` — `Photo = { place, file, thumbUrl, author, license, commonsUrl }` ; source = `P18` du lieu via `fetchCommonsCandidates({files:[image]})` ; écarte `author` matching `/^see above/i` et les fichiers dont le nom contient `collage`.
  - `applyPlaces(fiche, places): { fiche, problems }` — retire des scènes les lieux non résolus ; une scène `map`/`photos` qui n'a plus de lieu est supprimée ; si moins de 5 scènes restent → problème « trop peu de scènes après résolution des lieux ».
- [ ] **Step 1: tests qui échouent** avec un `fetchImpl` factice renvoyant des réponses enregistrées : « Baghramyan » + province « Armavir » choisit l'entité d'Armavir parmi deux ; nom introuvable → `null` ; photo « Kapan collage.jpg » écartée ; `applyPlaces` supprime une scène `photos` sans lieu.
- [ ] **Step 2:** FAIL. **Step 3:** implémenter (pause 300 ms entre appels, `User-Agent` + `Api-User-Agent` = `WIKI_UA`). **Step 4:** PASS ; lint.
- [ ] **Step 5: commit** `feat(actu): lieux Wikidata et photos Commons`.

### Task 5: Le texte d'une langue et ses contrôles

**Files:**
- Create: `scripts/lib/actu-script.mjs`
- Test: `test/actu-script.test.mjs`

**Interfaces:**
- Consumes: `Fiche`, `Place`, `numbersIn`, `translationScriptProblem` (`scripts/lib/brief-script.mjs`).
- Produces:
  - `RATE = { fr: 16.1, ru: 14.8, hy: 15.5 }`, défaut `15.5` ; `MIN_S = 35`, `MAX_S = 75`.
  - `scriptPrompt(fiche, places, lang): {role, content}[]`
  - `parseScript(reply, fiche, lang): Script | null` où

```ts
type Script = {
  lang: string
  scenes: { spoken: string; eyebrow: string; title: string; labels: string[] }[] // une entrée par scène de la fiche
  outro: { spoken: string; kicker: string }   // ex. « Dépouillement dès 20 h » / « La suite sur armenieinfo.ch »
}
```
    `labels` : `keyNumber` 1 (« électeurs aux urnes »), `tally` = nombre de valeurs, `compare` 2, `map`/`photos` 0.
  - `checkScript(script, fiche, places, lang): string[]` — problèmes : nombre de scènes ≠ fiche ; un nombre (dans `spoken`, `title`, `labels`, `outro`) absent des nombres de la fiche ; `translationScriptProblem(tout le texte, lang)` ; durée estimée `chars / RATE[lang]` hors `[MIN_S, MAX_S]` ; `eyebrow` > 28 car. ou `title` > 60 car.
- [ ] **Step 1: tests qui échouent** : le script français des élections (`video/spike-data/script.fr.txt` découpé en scènes) passe ; « 233 495 » → problème cité ; texte de 200 car. → « trop court » ; texte russe avec 20 % de latin → raison de `translationScriptProblem` ; 6 scènes pour une fiche à 7 → problème.
- [ ] **Step 2:** FAIL. **Step 3:** implémenter (le prompt impose : nombres en chiffres, phrases pour l'oreille, première phrase = accroche, noms de lieux = `labels[lang]` de Wikidata, aucun fait hors fiche). **Step 4:** PASS ; lint.
- [ ] **Step 5: commit** `feat(actu): texte par langue et contrôles`.

### Task 6: CLI de l'édition

**Files:**
- Create: `scripts/actu-edition.mjs`
- Modify: `package.json` (script `"actu:edition": "node scripts/actu-edition.mjs"`)

**Interfaces:**
- Consumes: tâches 2 à 5, `chatResilient` (`scripts/lib/culture-llm.mjs`, `sticky` partagé sur le run).
- Produces, par sujet retenu : `video/actu-data/<date>/<key>/fiche.json` (fiche + `places: Place[]` résolus + `photos: Photo[]`), `script.<lang>.json`, `photos/<n>.jpg` (téléchargées, `downloadImage`).

- [ ] **Step 1:** options `--date AAAA-MM-JJ` (défaut : jour UTC), `--lang fr` (liste séparée par virgules), `--max 10`, `--dry` (n'écrit rien, affiche le choix des sujets). `done` = `label` lus dans les `fiche.json` déjà présents du jour.
- [ ] **Step 2:** chaque refus → `console.log('✗ actu-video/<lang> : <key> — <raison>')` et le sujet (ou la langue) est sauté ; un échec LLM sur un sujet ne stoppe pas les autres ; code de sortie 0 si au moins un sujet × langue est écrit, 1 sinon.
- [ ] **Step 3: vérifier.** `node scripts/actu-edition.mjs --date 2026-11-29 --dry` → liste ≤ 10 sujets, rubriques mêlées, élections en tête. Puis sans `--dry` sur `--max 3` → 3 dossiers avec `fiche.json`, `script.fr.json`, photos ; relire une fiche à la main contre ses résumés.
- [ ] **Step 4: commit** `feat(actu): CLI de l'édition (local)`.

### Task 7: Minutage des mots

**Files:**
- Create: `video/scripts/actu-timing.mjs`, `video/scripts/whisper.mjs`
- Test: `video/test/actu-timing.test.mjs`

**Interfaces:**
- Produces:
  - `type Word = { text: string; scene: number; startMs: number; endMs: number }` (`scene` = index de scène, l'outro = dernier index).
  - `alignChars(lines: string[], tokens: {text, startMs, endMs}[]): Word[]` — reprise de `video/spike-data/align.mjs` (normalisation `NFKD`, `\p{L}\p{N}`, Needleman-Wunsch sur caractères, trous interpolés).
  - `parseSilences(ffmpegStderr: string): [number, number][]`
  - `alignByPauses(lines: string[], silences, durationS: number): Word[]` — reprise de `video/spike-data/align-silence.mjs` (pauses virtuelles quand il en manque).
  - `transcribe(wav16kPath, lang): Promise<tokens>` dans `whisper.mjs` — installe whisper.cpp 1.7.6 + `small` dans `../.cache-whisper` (hors dépôt) et **recopie `Release/*` dans `build/bin/`** sous Windows si l'exécutable y manque.
- [ ] **Step 1: tests qui échouent** : `alignChars` sur les jetons enregistrés du spike (`video/spike-data/whisper.json` copié en `video/test/fixtures/actu-whisper.fr.json`) → « Kapan » de la scène 1 démarre entre 10 600 et 10 800 ms ; tous les `startMs` croissants ; `endMs ≥ startMs`. `alignByPauses` avec 0 silence → mots répartis, croissants, dernier `endMs` ≤ durée. `parseSilences` d'un extrait de stderr ffmpeg → paires.
- [ ] **Step 2:** `npm --prefix video run test -- --test-name-pattern actu` → FAIL. **Step 3:** implémenter. **Step 4:** PASS ; `npm --prefix video run lint`.
- [ ] **Step 5: commit** `feat(actu): minutage des sous-titres`.

### Task 8: La voix

**Files:**
- Modify: `video/scripts/tts.mjs` (paramètre `style` optionnel dans `requestBody` et `synthesize`, défaut = `STYLE` actuel)
- Create: `video/scripts/actu-voice.mjs`
- Test: `video/test/tts.test.mjs` (cas ajouté)

**Interfaces:**
- Consumes: `synthesize`, `VOICES`, tâche 7.
- Produces: `voiceFor(dir, lang): Promise<{wav: string, words: Word[], model: string, seconds: number}>` — écrit `voice.<lang>.wav` (loudnorm I=-16, TP=-1.5, 48 kHz) et `words.<lang>.json` dans le dossier du sujet. Texte envoyé = `scenes[].spoken` + `outro.spoken`, une phrase par ligne. Refus si la durée sort de ±15 % de `chars / RATE[lang]` → `✗ actu-video/<lang> : <key> — voix <s> s, attendu ~<e> s`. Minutage : `alignByPauses` si `lang === 'hy'`, sinon `transcribe` + `alignChars`.
- [ ] **Step 1: test qui échoue** : `requestBody({ text, voice, model, style: 'X' })` porte `style: 'X'` ; sans `style`, le `STYLE` historique (les Shorts ne changent pas).
- [ ] **Step 2:** FAIL. **Step 3:** implémenter. **Step 4:** PASS. **Step 5: vérifier** sur un dossier de la tâche 6 : `node video/scripts/actu-voice.mjs <dir> fr` → wav + words, durée dans la plage.
- [ ] **Step 6: commit** `feat(actu): voix et minutage d'un sujet`.

### Task 9: Gabarits Remotion

**Files:**
- Create: `video/src/actu/Frame.tsx` (en-tête, barre de progression, titre de scène, sous-titres, voile, générique), `video/src/actu/templates/{KeyNumber,MapScene,Photos,Tally,Compare}.tsx`, `video/src/actu/ActuSujet.tsx`, `video/src/actu/map.json` (contour Arménie Natural Earth 10m + voisins + lac Sevan, projection du spike : `LON 43.25–46.85`, `LAT 38.7–41.45`, `W = 1000`)
- Create: `video/scripts/actu-map.mjs` (régénère `map.json` ; à lancer une fois, jamais au rendu)
- Create: `video/src/actu/fixtures/elections/` (fiche + script + words + voice du spike, pour le Studio et les tests visuels)
- Modify: `video/src/Root.tsx` (composition `ActuSujet`, 720×1280 rendu, `calculateMetadata` = fin du dernier mot + 3 s)

**Interfaces:**
- Consumes: `Fiche` (+ `places`, `photos`), `Script`, `Word[]`.
- Produces: `ActuSujet: React.FC<{ dir: string; lang: string; captions: 'mot' | 'groupe' }>` qui lit `staticFile(<dir>/…)`.

Reprendre la mise en page validée du prototype `illustre` (`video/src/actu/ActuVideo.tsx` du worktree d'essai) à l'identique, mais **paramétrée** : coordonnées des lieux projetées à la volée depuis `lat/lon` ; caméra de la carte cadrée sur la boîte englobante des lieux de la scène (zoom ≤ 3) ; bulles proportionnelles à `√value` ; compteurs sur les `value` ; photos en grille 1/2/4 ; scène calée sur le premier mot de sa phrase (− 5 images). Le texte affiché vient du `Script`, les noms de lieux de `places[].labels[lang]`.

- [ ] **Step 1:** `npx remotion still ActuSujet --props='{"dir":"actu/fixtures/elections","lang":"fr","captions":"mot"}'` aux images 20, 300, 760, 1150, 1500 → planche contact ; comparer à `out/actu-stills/sheet-i.jpg` du spike (mêmes scènes, même lisibilité). Puis un sujet réel de la tâche 6 avec une scène `tally` et une `photos` à 2 images.
- [ ] **Step 2:** `npm --prefix video run lint` → 0 erreur dans `src/actu/`.
- [ ] **Step 3: commit** `feat(actu): gabarits Remotion paramétrés`.

### Task 10: Rendu, contrôle du MP4, page de visionnage

**Files:**
- Create: `video/scripts/actu-render.mjs`, `video/scripts/actu-check.mjs`
- Test: `video/test/actu-check.test.mjs`
- Modify: `video/package.json` (`"actu": "node scripts/actu-render.mjs"`)

**Interfaces:**
- Produces:
  - `checkMedia({ duration, hasAudio, meanVolumeDb }, expectedS): string[]` (pur) — problèmes si durée hors `expectedS ± 2 s`, pas d'audio, volume moyen < −30 dB.
  - CLI `node scripts/actu-render.mjs --date <d> --lang fr` : pour chaque sujet × langue ayant `words.<lang>.json` → `out/actu/<date>/<key>-<lang>.mp4` (720×1280, crf 28, AAC 96k) + `<key>-<lang>.jpg` (affiche = image à 1,5 s) ; `ffprobe` + `volumedetect` → `checkMedia` ; refus = MP4 supprimé + `✗ actu-video/<lang> : …` ; écrit `out/actu/<date>/index.html` (une `<video playsinline controls>` par sujet, titre, durée, sources).
- [ ] **Step 1: test qui échoue** pour `checkMedia` : cas sain → `[]` ; muet ; −40 dB ; durée −5 s.
- [ ] **Step 2:** FAIL. **Step 3:** implémenter. **Step 4:** PASS ; lint.
- [ ] **Step 5: commit** `feat(actu): rendu, contrôle et page de visionnage`.

### Task 11: Une vraie édition, de bout en bout

- [ ] **Step 1:** `npm run actu:edition -- --date <aujourd'hui> --lang fr` puis, pour chaque dossier, `node video/scripts/actu-voice.mjs <dir> fr`, puis `npm --prefix video run actu -- --date <aujourd'hui> --lang fr`. Noter : sujets retenus / refusés (et pourquoi), requêtes TTS consommées, durée totale.
- [ ] **Step 2:** contrôle humain par l'implémenteur sur 3 sujets : chaque chiffre affiché retrouvé dans un résumé source ; crédits photo présents ; pas de mot coupé en fin de vidéo.
- [ ] **Step 3:** servir `video/out/actu/<date>/` sur le réseau local (`python -m http.server 4175 --bind 0.0.0.0`) et donner le lien à Nareg. **Ne rien pousser** sans son accord.
- [ ] **Step 4:** noter pour le plan 2 : le contrôle des noms d'organisations (« Contrat civil ») n'est pas mécanique en v1 — seuls les lieux viennent de Wikidata.
- [ ] **Step 5:** `npm test`, `npm run lint`, `npm --prefix video test`, `npm --prefix video run lint` → tout vert ; commit `chore(actu): édition locale de bout en bout`.
