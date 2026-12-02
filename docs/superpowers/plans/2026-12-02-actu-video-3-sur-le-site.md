# L'actualité en vidéo — plan 3 : sur le site (fr d'abord)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** les 3 à 5 meilleures vidéos d'une édition, choisies par Nareg, apparaissent sous « À la une » de l'accueil, se lisent dans le lecteur plein écran existant, puis enchaînent sur « La culture en vidéo ».

**Architecture :** les MP4 et leurs affiches vont sur Cloudflare R2 (jamais dans `dist/`). Un manifeste commité, `src/data/actu-videos.json`, les décrit. Un module virtuel Vite ne livre au bundle que les vidéos de la langue de la page de moins de 48 h. `VideoStrip` et `VideoPlayer` apprennent à servir un MP4 en plus d'un Short YouTube. La publication est **locale et manuelle** (`npm run actu:publish`) : la CI viendra au plan 4.

**Tech stack :** Node (scripts, `node --test`), `wrangler r2 object put/delete` (session Cloudflare déjà connectée sur le poste de Nareg ; wrangler 4.170.0), Vite (module virtuel), React 18 (`<video playsinline>`), Firebase Hosting (CSP).

**Spec :** `docs/superpowers/specs/2026-11-29-actualite-en-video-design.md` (§ Hébergement et manifeste, § Sur le site). Les décisions du 1er décembre 2026 l'emportent sur la spec : visuel gelé, 3 à 5 vidéos par édition, **jamais sur YouTube**, Culture prioritaire.

## Global Constraints

- Les MP4 ne passent **jamais** par le bundle ni par `dist/` (anti-objectif de la spec).
- Clé R2 : `actu/<AAAA-MM-JJ>/<clé>-<lang>.mp4`, plus l'affiche `…-<lang>.jpg`.
- Manifeste `src/data/actu-videos.json` : par vidéo `id` (`<date>/<clé>-<lang>`), `lang`, `date` (ISO de publication), `rubrique`, `title`, `duration` (secondes, entier), `src`, `poster`, `sources[]` (`{ source, url }`). Purge au-delà de **7 jours** : manifeste **et** R2.
- Sur le site : vidéos de **moins de 48 h**, la plus récente en tête, langue de la page seulement. L'âge se mesure par rapport à `meta.json.generatedAt`, **jamais** à l'heure du build (même règle que le `lastmod` des sitemaps).
- Pas de lecture automatique sur la page : la lecture démarre au clic, puis s'enchaîne.
- CSP : l'hôte des vidéos entre dans `media-src` des **deux** blocs `headers` de `firebase.json` (`img-src` accepte déjà `https:`).
- Le lecteur doit couper la radio pendant une vidéo (`radio:duck` / `radio:unduck`, déjà dans `src/videoSession.js`).
- Le bandeau est prérendu ; un écart d'hydratation est interdit (`npm run hydration-check`).
- Libellés dans les **sept** blocs `STRINGS` (`src/i18n.jsx`) ; fr : « L'actualité en vidéo ».
- Jamais de `firebase deploy` en local : la mise en ligne passe par un push sur `main`, que Nareg fusionne (hors :20–:35).

## Tâche 0 — par Nareg, avant la tâche 2 (rien à coder)

1. Tableau de bord Cloudflare → R2 → activer (la carte est demandée), créer le bucket **`actu-video`**, région automatique.
2. Bucket → Settings → **Public Development URL (r2.dev)** : activer, noter l'URL `https://pub-<id>.r2.dev`.
3. Bucket → Settings → CORS : `[{"AllowedOrigins":["https://armenieinfo.ch","https://armenianews.org","http://localhost:4173","http://localhost:4174"],"AllowedMethods":["GET","HEAD"],"AllowedHeaders":["Range"]}]`.
4. Mettre `ACTU_VIDEO_BASE=https://pub-<id>.r2.dev` dans `.env`. Aucune clé secrète : l'envoi passe par la session `wrangler` (`npx wrangler whoami` doit répondre).

Claude ouvre les pages dans Chrome et guide ; Nareg clique, saisit, colle. Claude ne lit ni ne tape aucun identifiant.

## Review Focus

- **Manifeste vide ou toutes les vidéos de plus de 48 h** : le bandeau disparaît (aucun titre orphelin), la bande Culture reste à sa place.
- **Une affiche ou un MP4 qui répond 404** (objet purgé, R2 en panne) : la carte garde le motif, le lecteur affiche l'erreur du `<video>` et ‹ › restent utilisables ; jamais de calque figé.
- **Safari iOS** : `<video playsinline muted=false>` démarré par le clic sur la carte doit jouer avec le son ; sans `playsinline` l'iPhone passe en plein écran natif et l'enchaînement casse.
- **Langue sans vidéo d'actualité (de, it, en… tant que le plan 2 n'existe pas)** : aucun bandeau, et le lecteur Culture se comporte exactement comme avant.
- **Republier la même édition deux fois** : aucune entrée en double dans le manifeste, aucun objet orphelin sur R2.

---

### Tâche 1 : le manifeste (`scripts/lib/actu-videos.mjs`)

**Files :**
- Create : `scripts/lib/actu-videos.mjs`
- Create : `src/data/actu-videos.json` (contenu initial `{ "videos": [] }`)
- Test : `test/actu-videos.test.mjs`

**Interfaces :**
- Produces :
  - `videoKey(date, key, lang) → string` : `"2026-12-02/baisse-du-taux-de-pauvrete-en-armenie-en-2025-fr"` (sert d'`id` et de clé R2 sans extension, préfixée `actu/`).
  - `addVideos(manifest, entries) → manifest` : remplace une entrée de même `id`, sinon ajoute ; tri par `date` décroissante.
  - `purgeVideos(manifest, nowIso, days = 7) → { manifest, removed: Entry[] }`.
  - `recentVideos(manifest, lang, nowIso, hours = 48) → Entry[]` : langue donnée, `date` > now − 48 h, plus récente en tête ; une entrée mal formée (champ du schéma manquant, `src` non `https:`) est écartée.
  - `removeVideo(manifest, id) → { manifest, removed: Entry | null }`.
  - Type `Entry` = le schéma des Global Constraints.

- [ ] **Step 1 : tests qui échouent** — `addVideos` deux fois la même entrée → une seule ; `purgeVideos` avec une entrée de 8 jours et une de 6 → `removed` contient la première seule ; `recentVideos(m, 'fr', now)` exclut une vidéo `ru`, une de 49 h, une sans `src`, une avec `src: 'http://…'`, et rend les autres de la plus récente à la plus ancienne ; manifeste `{}` ou `{ videos: null }` → `[]` sans exception ; `removeVideo` d'un id inconnu → `removed: null`, manifeste inchangé.
- [ ] **Step 2 :** `node --test test/actu-videos.test.mjs` → FAIL (module absent).
- [ ] **Step 3 :** implémenter (fonctions pures, aucune E/S).
- [ ] **Step 4 :** `node --test test/actu-videos.test.mjs` → PASS ; `npm test` → tout vert.
- [ ] **Step 5 :** commit `feat(actu): manifeste des vidéos d'actualité (ajout, purge 7 j, 48 h par langue)`.

### Tâche 2 : publier, retirer (`scripts/actu-publish.mjs`)

**Files :**
- Create : `scripts/actu-publish.mjs`
- Modify : `package.json` (`"actu:publish": "node scripts/actu-publish.mjs"`)
- Test : `test/actu-publish.test.mjs`

**Interfaces :**
- Consumes : tâche 1 (toutes les fonctions) ; les sorties du rendu `video/out/actu/<date>/<clé>-<lang>.{mp4,jpg,credits.txt}` ; la fiche `video/public/actu-data/<date>/<clé>/fiche.json` (`title`, `rubric`, `sources[]`) et `script.<lang>.json`.
- Produces :
  - `planPublish({ date, lang, keys, outDir, dataDir, base, nowIso }) → { entries: Entry[], uploads: { file, key, contentType }[], problems: string[] }` (pure, injectable : lit via une fonction `read` passée en option pour les tests).
  - CLI : `npm run actu:publish -- --date 2026-12-02 --lang fr --only clé1,clé2,clé3 [--dry]` ; `npm run actu:publish -- remove <id> [--dry]`.

Règles :
- `--only` est **obligatoire** (3 à 5 clés : c'est Nareg qui choisit les bonnes vidéos) ; moins de 1 ou plus de 5 → refus.
- Une clé sans MP4, sans affiche ou sans fiche → problème, rien n'est envoyé (tout ou rien).
- `title` : le `title` de la fiche en fr ; pour une autre langue, le titre de la 1re scène du script de cette langue (le plan 2 fera mieux).
- `duration` : arrondi de la durée ffprobe du MP4 (`parseProbe` de `video/scripts/actu-check.mjs`).
- `date` : `nowIso` au moment de la publication.
- Envoi : `npx wrangler r2 object put actu-video/<clé> --file <f> --content-type video/mp4|image/jpeg --cache-control "public, max-age=604800, immutable" --remote`, MP4 et affiche ; ensuite seulement le manifeste est réécrit ; puis la purge supprime sur R2 les `removed` (`wrangler r2 object delete … --remote`). Un échec d'envoi laisse le manifeste intact.
- `ACTU_VIDEO_BASE` absent → refus avec le message de la tâche 0.
- `--dry` : affiche les commandes, n'écrit rien.

- [ ] **Step 1 : tests qui échouent** (`planPublish` sur des fichiers factices) — 3 clés complètes → 3 entrées et 6 envois, `src` = `${base}/actu/<date>/<clé>-fr.mp4` ; une clé sans MP4 → `problems` non vide et `entries` vide ; `--only` à 6 clés → problème ; `base` en `http:` → problème.
- [ ] **Step 2 :** `node --test test/actu-publish.test.mjs` → FAIL.
- [ ] **Step 3 :** implémenter `planPublish` puis la CLI (exécution des commandes par `execFileSync`, lecture de `.env` comme les autres scripts du dépôt).
- [ ] **Step 4 :** `node --test test/actu-publish.test.mjs` → PASS ; `npm run actu:publish -- --date 2026-11-30 --lang fr --only <3 clés> --dry` affiche 6 commandes `wrangler` et n'écrit rien (`git status` propre).
- [ ] **Step 5 :** commit `feat(actu): publication manuelle sur R2 et retrait d'une vidéo`.

### Tâche 3 : le module virtuel et la CSP

**Files :**
- Modify : `vite.config.js` (plugin `actuVideos()`, à côté de `cultureVideos()` ; ajouté à `plugins`)
- Modify : `firebase.json` (les deux `media-src`)
- Test : `test/actu-videos-wiring.test.mjs`

**Interfaces :**
- Consumes : `recentVideos` (tâche 1), `meta.json.generatedAt`.
- Produces : `import ACTU from 'virtual:actu-videos'` → `{ [lang]: Entry[] }`, **seulement** les langues de la vitrine bâtie (`SITE_ID`, comme `lightData()`), filtré par `recentVideos(…, meta.generatedAt)`.

- [ ] **Step 1 : tests qui échouent** — les deux blocs `headers` de `firebase.json` portent le même hôte R2 dans `media-src` (lu depuis une constante exportée `ACTU_VIDEO_HOST` de `scripts/lib/actu-videos.mjs`, que la tâche 2 utilise aussi pour refuser un `base` d'un autre hôte) ; `vite.config.js` déclare `virtual:actu-videos` et l'ajoute à `plugins` ; la fonction pure du plugin (`actuVideosModule(manifest, langs, nowIso)`, exportée de `scripts/lib/actu-videos.mjs`) rend `{ fr: [...] }` pour `['fr','de','it']` quand seul fr a des vidéos, et `{}` pour un manifeste vide.
- [ ] **Step 2 :** FAIL.
- [ ] **Step 3 :** implémenter. L'hôte réel vient de la tâche 0 ; tant qu'il n'est pas connu, la tâche s'arrête ici et le signale.
- [ ] **Step 4 :** PASS ; `npm test` vert ; `npm run build` passe.
- [ ] **Step 5 :** commit `feat(actu): module virtuel des vidéos d'actualité, hôte R2 dans la CSP`.

### Tâche 4 : le lecteur lit un MP4 et enchaîne

**Files :**
- Modify : `src/components/VideoPlayer.jsx`
- Create : `src/videoItem.js` (module plat, importable depuis Node)
- Modify : `src/styles/global.css` (`.vp__frame video` : mêmes dimensions que l'iframe)
- Test : `test/video-item.test.mjs`, `test/video-player.test.mjs` (complété)

**Interfaces :**
- Produces (`src/videoItem.js`) :
  - `itemKey(v) → string` : `v.youtube ?? v.id`.
  - `itemKind(v) → 'youtube' | 'mp4' | null` : `'mp4'` si `src` commence par `https://` et finit par `.mp4`.
  - `track(name, v)` : `window.gtag?.('event', name, { video_kind, video_id, lang })` ; noms `video_start`, `video_complete`, `video_chain` ; ne lève jamais.
- `VideoPlayer({ videos, index, onClose })` accepte des listes **mêlées** (MP4 puis YouTube). Pour un MP4 : `<video key={itemKey(v)} src poster playsInline autoPlay controls preload="metadata">` ; `onEnded` → `go(1)` une fois ; `onPlay` (première fois) → `video_start` ; `onEnded` → `video_complete`, et `video_chain` si une suivante existe. YouTube : inchangé (état 0 du pont).
- Le Tab-trap et les repères utilisent `itemKey`, plus `x.youtube`.

- [ ] **Step 1 : tests qui échouent** — `itemKind` : Short YouTube → `'youtube'`, entrée MP4 → `'mp4'`, `src` `http://` ou `.webm` → `null` ; `itemKey` des deux formes ; `track` sans `window.gtag` ne lève pas ; dans `test/video-player.test.mjs`, lecture du source : `playsInline` présent, aucune `key={v.youtube}` restante.
- [ ] **Step 2 :** FAIL.
- [ ] **Step 3 :** implémenter.
- [ ] **Step 4 :** PASS ; `npm run lint` → 0 erreur, pas d'avertissement nouveau.
- [ ] **Step 5 :** commit `feat(video): le lecteur plein écran lit aussi les MP4 et mesure les lectures`.

### Tâche 5 : le bandeau sous la une

**Files :**
- Modify : `src/components/VideoStrip.jsx` (props `titleKey = 'video.title'`, `id = 'videos'`, `playlist` facultatif, image de carte = `v.poster` quand elle existe)
- Modify : `src/App.jsx` (bandeau d'actualité juste après `home-une`, avant `BriefLead`)
- Modify : `src/i18n.jsx` (`actu.videoTitle` dans les sept blocs)
- Test : `test/actu-strip.test.mjs`

**Interfaces :**
- Consumes : `virtual:actu-videos` (tâche 3), `VideoPlayer` (tâche 4).
- Accueil : `<VideoStrip id="actu-videos" titleKey="actu.videoTitle" videos={ACTU[lang] ?? []} playlist={[...(ACTU[lang] ?? []), ...(VIDEOS[lang] ?? [])]} />`. `playlist` (par défaut `videos`) est la liste que reçoit le lecteur : un clic sur la 3e actualité ouvre l'index 2 de la playlist, puis enchaîne sur la Culture. La bande Culture garde son comportement actuel.
- Libellés : fr « L'actualité en vidéo », de « Nachrichten im Video », it « Le notizie in video », en « The news in video », es « Las noticias en vídeo », hy « Լուրերը տեսանյութով », ru « Новости в видео ».

- [ ] **Step 1 : tests qui échouent** — les sept blocs `STRINGS` ont `actu.videoTitle` ; `App.jsx` place le bandeau d'actualité avant `<BriefLead />` et lui passe une `playlist` qui commence par `ACTU[lang]` ; deux `VideoStrip` sur la page ont des `id` différents (`videos`, `actu-videos`).
- [ ] **Step 2 :** FAIL.
- [ ] **Step 3 :** implémenter. Carte : l'affiche R2 (`loading="lazy"` avant `src`, cf. `img-lazy.test`), motif si elle échoue, durée affichée (`m:ss`) car elle est mesurée.
- [ ] **Step 4 :** PASS ; `npm test`, `npm run lint`.
- [ ] **Step 5 :** commit `feat(accueil): bandeau « L'actualité en vidéo » sous la une`.

### Tâche 6 : bout à bout, en local, puis remise à Nareg

**Files :** `src/data/actu-videos.json` (première vraie publication), `CLAUDE.md` (un piège seulement s'il a été payé pendant le chantier).

- [ ] **Step 1 :** édition du jour : `npm run actu:edition -- --date <J> --lang fr --max 8`, voix, rendu (chaîne du plan 1). Montrer les vidéos à Nareg (serveur `:4176`) ; **il choisit 3 à 5 clés**.
- [ ] **Step 2 :** `npm run actu:publish -- --date <J> --lang fr --only <ses clés>` ; `curl -sI <src>` → `200`, `content-type: video/mp4`, `accept-ranges: bytes` ; `curl -sI -H 'Origin: https://armenieinfo.ch' <src>` → `access-control-allow-origin` présent.
- [ ] **Step 3 :** `npm run build && npm run prerender && npm run check && npm run hydration-check && npm run softnav-check` → tout vert ; aucun `.mp4` dans `dist/` (`find dist -name '*.mp4'` vide).
- [ ] **Step 4 :** aperçu `.ch` sur `:4173 --host` ; Chrome : bandeau visible en fr, absent en de ; clic → lecture avec le son, radio baissée, fin → vidéo suivante, dernière actualité → première vidéo Culture ; Échap ferme, radio rendue. Téléphone de Nareg via `192.168.1.195:4173` (Safari : `playsinline`).
- [ ] **Step 5 :** pousser la branche, ouvrir la PR (Nareg fusionne, hors :20–:35) ; après fusion, `curl -sI https://armenieinfo.ch/` → en-tête CSP avec l'hôte R2.

## Hors de ce plan

- 7 langues (plan 2), passages automatiques en CI et retrait d'un clic depuis une issue (plan 4).
- Tant que la publication est manuelle, une vidéo de plus de 48 h disparaît du site au premier build qui suit, mais **reste sur R2** jusqu'à la publication suivante (la purge tourne à la publication).
