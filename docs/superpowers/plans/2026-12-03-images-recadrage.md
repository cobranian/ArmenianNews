# Images mal cadrées et floues — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ne plus couper l'information utile des grandes images (carte de tête, en-tête d'article), viser le haut sur les vignettes, et stocker des images assez grandes pour ne plus être floues.

**Architecture:** Deux grandes images passent en « image entière sur fond flouté d'elle-même » (un second `<img>` décoratif, même URL). Les vignettes gardent `cover`, avec `object-position` vers le haut. Les scrapers WordPress et news.am stockent une rendition plus grande.

**Tech Stack:** React 18 (prérendu + hydratation), CSS plat (`src/styles/global.css`), scrapers Node (`scripts/sources/`), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-03-images-recadrage-design.md`

## Global Constraints

- Travailler dans un **worktree tiré d'`origin/main`** (le `main` local a 254 commits de retard et porte des changements `video/` sans rapport : ne pas y toucher). Recopier la spec et ce plan dans le worktree au premier commit.
- Lire le skill `toucher-une-source` avant les tâches 3 et 4, et le skill `verifier-le-rendu` avant la tâche 5.
- `loading` AVANT `src` sur toute `<img>` différée (`test/img-lazy.test.mjs`).
- Un seul lien par carte de la une (`test/internal-links.test.mjs`) : l'image décorative n'est pas un lien.
- Le second `<img>` est décoratif : `alt=""` et `aria-hidden="true"`, même `src`, même `referrerPolicy`.
- Rendu identique au prérendu et au montage (aucune valeur dépendant de l'écran) — hydratation.
- Aucune édition à la main de `src/data/news.json` : les nouvelles URL arrivent avec les scrapes horaires.
- Ne jamais lancer de commande de déploiement Firebase en local.

## Review Focus

1. **Carte de tête sur iPhone, mode nuit, image claire en 16/9 exact** : aucun bandeau ne doit apparaître (le premier plan remplit le cadre). Vérifié en tâche 5.
2. **Image qui échoue** (404 news.am `/b/`, wsrv en panne) : la carte retombe sur le motif, sans fond flouté orphelin ; la page article retire toute la figure (`figureError.js` doit matcher les deux images). Tests en tâches 1 et 2.
3. **Pages Culture qui réutilisent `.une__media` sans fond flouté** (`scripts/lib/culture-pages.mjs`) : elles ne doivent pas passer en `contain`, sinon bandeaux vides. Le `contain` est donc lié à la classe modificatrice `une__media--fit`, jamais à `.une__card--lead`. Test en tâche 1.
4. **Image `/b/` verticale de news.am (700×1048) dans une vignette 88 px** : le visage reste dans le cadre grâce à `object-position: 50% 25%`. Vérifié en tâche 5.
5. **Rendition WordPress quand `medium_large` existe** : on garde 768 px, on ne bascule pas sur un original de plusieurs Mo. Test en tâche 3.

---

### Task 1: Carte de tête « image entière sur fond flouté »

**Files:**
- Modify: `src/components/UneGrid.jsx` (`UneCard`, bloc `une__media`)
- Modify: `src/styles/global.css` (bloc `.une__media`, ~l. 5313-5340, et le bloc `prefers-reduced-motion` ~l. 6178)
- Test: `test/une-fit.test.mjs` (nouveau)

**Interfaces:**
- Produces: les classes CSS `une__media--fit`, `une__backdrop`, `une__photo`, réutilisées par la tâche 5 pour la vérification.

- [ ] **Step 1 : écrire le test qui échoue** — `test/une-fit.test.mjs`, lecture de source comme `internal-links.test.mjs` :
  - `UneCard` contient `une__media--fit` conditionné à `lead` (regex `/lead && src \? ' une__media--fit'/` ou équivalent lisible ; asserter la présence de la chaîne `une__media--fit` et de `lead` dans la même expression de classe).
  - `UneCard` contient exactement deux `<img` ; celle de classe `une__backdrop` porte `aria-hidden="true"` et `alt=""`, et n'est rendue que si `lead`.
  - `global.css` : la règle `object-fit: contain` vit sous un sélecteur contenant `.une__media--fit`, et **aucune** règle sous `.une__card--lead .une__media img` ne pose `contain` (garde du Review Focus 3).
  - `scripts/lib/culture-pages.mjs` ne contient pas `une__media--fit`.
- [ ] **Step 2 : lancer** `node --test test/une-fit.test.mjs` → ÉCHEC.
- [ ] **Step 3 : implémenter.**
  - JSX : si `lead && src`, le conteneur prend aussi `une__media--fit`, et rend d'abord `<img className="une__backdrop" loading="eager" src={src} alt="" aria-hidden="true" referrerPolicy="no-referrer" />`, puis l'image existante, qui gagne `className="une__photo"`. Les cartes secondaires ne changent pas.
  - CSS : `.une__media--fit .une__photo { object-fit: contain; }` ; `.une__backdrop { object-fit: cover; filter: blur(24px) brightness(0.7); transform: scale(1.15); }` (déjà `position: absolute; inset: 0` via `.une__media img`) ; au survol, `.une__card:hover .une__media--fit img` ne zoome pas le premier plan, et le fond garde son `scale(1.15)` (sinon ses bords transparents apparaissent). Ajouter `.une__backdrop` au bloc `prefers-reduced-motion` existant si une transition s'y applique.
- [ ] **Step 4 : lancer** `node --test test/une-fit.test.mjs test/img-lazy.test.mjs test/internal-links.test.mjs` → OK.
- [ ] **Step 5 : commit** `feat(une): carte de tête en image entière sur fond flouté`.

### Task 2: En-tête des pages article

**Files:**
- Modify: `scripts/lib/article-pages.mjs:202` (la `<figure class="article__figure">`)
- Modify: `src/styles/global.css` (`.article__figure`, ~l. 6222-6231)
- Modify: `src/figureError.js` si besoin (voir Step 3)
- Test: `test/article-pages.test.mjs` (ajouter un test)

**Interfaces:**
- Produces: structure `figure.article__figure > div.article__frame > (img.article__backdrop + img.article__photo)` + `figcaption`.

- [ ] **Step 1 : test qui échoue** — dans `test/article-pages.test.mjs`, `test('l’image d’en-tête est entière sur un fond flouté décoratif', …)` sur `page('fr', U(10))` :
  - `p.html` correspond à `/<div class="article__frame"><img class="article__backdrop" src="https:\/\/armenpress\.am\/storage\/10\.webp" alt="" aria-hidden="true"[^>]*><img class="article__photo" src="https:\/\/armenpress\.am\/storage\/10\.webp"/`
  - la `figcaption` reste après `</div>`.
- [ ] **Step 2 : lancer** `node --test test/article-pages.test.mjs` → ÉCHEC sur ce seul test.
- [ ] **Step 3 : implémenter.** Markup comme ci-dessus (les deux `img` gardent `referrerpolicy="no-referrer" decoding="async"`). CSS : `.article__frame { position: relative; overflow: hidden; display: flex; justify-content: center; max-height: 28rem; background: var(--surface); }` ; `.article__photo { position: relative; display: block; max-width: 100%; max-height: 28rem; width: auto; height: auto; }` (plus de `object-fit: cover`) ; `.article__backdrop { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: blur(24px) brightness(0.7); transform: scale(1.15); }`. `figureError.js` : `SEL = '.article__figure img'` couvre déjà les deux images (même URL, même échec) — le laisser, et ajouter dans le test existant de `figureError`, s'il y en a un, le cas d'une figure à deux images ; sinon rien.
- [ ] **Step 4 : lancer** `npm test` → OK.
- [ ] **Step 5 : commit** `feat(article): photo d'en-tête entière sur fond flouté`.

### Task 3: Rendition WordPress — plus jamais la miniature de 300 px

**Files:**
- Create: `scripts/lib/wp-image.mjs`
- Modify: `scripts/sources/{armenews,armenianweekly,armradio,asbarez,californiacourier,oragark}.mjs` (`embeddedImage`) et `scripts/sources/{diarioarmenia,soyarmenio}.mjs` (boucle sur la liste de médias)
- Test: `test/wp-image.test.mjs` (nouveau)

**Interfaces:**
- Produces: `wpImageUrl(media: object | null | undefined) -> string | null` — `media.media_details.sizes.medium_large.source_url`, sinon `…large.source_url`, sinon `media.source_url` (l'original : WordPress ne crée `medium_large` que pour un original de plus de 768 px, donc un original sans cette taille est petit). Jamais `medium`. Les appelants gardent leur `safeUrl(clean(…))`.

- [ ] **Step 1 : tests qui échouent** — `test/wp-image.test.mjs` :
  - `{ media_details: { sizes: { medium: {source_url:'m'}, medium_large: {source_url:'ml'}, large: {source_url:'l'} } }, source_url: 'o' }` → `'ml'` (Review Focus 5).
  - sans `medium_large`, avec `large` et `medium` → `'l'`.
  - seulement `medium` (cas Asbarez mesuré : miniature 300×200, original 576×384) → `'o'`.
  - `null`, `{}` → `null`.
  - lecture de source : aucun fichier de `scripts/sources/` ne contient plus `sizes.medium_large || sizes.large || sizes.medium`.
- [ ] **Step 2 : lancer** `node --test test/wp-image.test.mjs` → ÉCHEC.
- [ ] **Step 3 : implémenter** `wpImageUrl` et remplacer les huit sélections par `safeUrl(clean(wpImageUrl(media)))` (ou `m` pour diarioarmenia / soyarmenio). Mettre à jour le commentaire de `soyarmenio.mjs:34`.
- [ ] **Step 4 : lancer** `npm test` → OK ; puis le module Asbarez seul en local (procédure du skill `toucher-une-source`) et mesurer 3 URL avec un `sharp` lancé depuis le dépôt : largeur ≥ 576.
- [ ] **Step 5 : commit** `fix(sources): rendition WordPress medium_large, large ou original — jamais la miniature`.

### Task 4: news.am sport / style — la grande image

**Files:**
- Modify: `scripts/sources/newsam.mjs:126-141` (`legacyImage` et son commentaire)
- Test: `test/newsam-legacy.test.mjs` (lignes 20, 24, 34, 39)

- [ ] **Step 1 : mettre à jour les attentes** `/static/news/s/` → `/static/news/b/` dans `test/newsam-legacy.test.mjs`.
- [ ] **Step 2 : lancer** `node --test test/newsam-legacy.test.mjs` → ÉCHEC.
- [ ] **Step 3 : implémenter** : `/b/` dans `legacyImage`. Commentaire : `/s/` = 215×148 (sport) ou 340×230 (style), flou sur une carte de 430 px ; `/b/` = 623 à 700 px de large, parfois vertical, mesuré le 3 déc. 2026.
- [ ] **Step 4 : lancer** `npm test` → OK ; module newsam en local, 3 URL sport + 3 style mesurées (200, largeur ≥ 600).
- [ ] **Step 5 : commit** `fix(newsam): image /b/ des verticales sport et style au lieu de la vignette /s/`.

### Task 5: Vignettes visées vers le haut, puis vérification du rendu

**Files:**
- Modify: `src/styles/global.css` — ajouter `object-position: 50% 25%` aux règles `object-fit: cover` de `.une__media img` (hors `--fit`), `.ccase img`, `.ig-card` (image de couverture), `.fb-card` (image de couverture), `.agenda-card__photo`, `.culture-thumb`, `.cc__media img`. Un `style` en ligne de `culture-pages.mjs` garde la priorité, c'est voulu.

- [ ] **Step 1 : appliquer le CSS.**
- [ ] **Step 2 : `npm run lint`** → 0 erreur, 5 avertissements connus ; **`npm test`** → OK.
- [ ] **Step 3 : `npm run build && npm run check`** → OK ; puis `npm run prerender` et `npm run hydration-check` → 0 écart.
- [ ] **Step 4 : vérification visuelle (skill `verifier-le-rendu`, Puppeteer, vrai viewport)** — 390 px et 1280 px, jour et nuit, sur `dist/ch` et `dist/org` :
  - carte de tête avec l'affiche d'ArménieInfo.tv (titre entier lisible) et avec une photo 16/9 (aucun bandeau) ;
  - une page article dont l'image est un portrait (tête et menton visibles) ;
  - une vignette 88 px d'une image verticale (visage dans le cadre).
  Captures dans le dossier temporaire, montrées à Nareg.
- [ ] **Step 5 : commit** `style: vignettes recadrées vers le haut` ; PR vers `main` (spec et plan inclus), corps terminé par la ligne d'attribution.
