# Accueil RTS — étape 2, l'interface : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** ce plan construit l'interface décrite par la spec. Il comprend :
- le nouvel en-tête et le nouvel accueil (À la une, Culture, La culture en vidéo) ;
- la vue Actualités et ses 9 pages de rubrique ;
- les pages résumé statiques ;
- les rubriques Culture ;
- le lecteur vidéo plein écran ;
- une radio qui ne se coupe jamais en naviguant, grâce à une barre permanente et à la navigation sans rechargement.

Rien n'est mis en ligne avant le feu vert de Nareg en local.

**Architecture :** les pages restent ce qu'elles sont aujourd'hui.
- Les vues React sont prérendues puis hydratées.
- Les pages statiques (brève, Culture, résumés) sont écrites en Node par `pageShell`.

Deux pièces nouvelles traversent les deux familles de pages :
- **Le moteur radio.** C'est un module unique, `src/radio/engine.js`. Il possède les deux `<audio>`, la Media Session et l'analyseur. La barre radio, l'îlot React `#radio-bar`, en est la vue.
- **La navigation sans rechargement.** Elle vit dans `src/softnav.js`. Elle récupère la page suivante, remplace tout le `<body>` sauf `#radio-bar`, démonte ou monte l'application React, et met à jour l'en-tête du document et l'historique.

Le point d'entrée Vite unique (`src/main.jsx`) devient une coque légère : barre radio et navigation. Il charge `App` à la demande quand la page a un `#root`. Les pages statiques chargent ce même point d'entrée, donc **une seule instance du moteur** existe par document.

**Tech Stack :** React 18 (hydrateRoot / createRoot), Vite 5 (modules virtuels, `build.manifest` inutile), Node pour les pages statiques (`pageShell`), `node --test` sans réseau, Puppeteer local (`puppeteer-core` + `findChrome`) pour les contrôles de navigateur.

**Spec :** `docs/superpowers/specs/2026-11-28-accueil-rts-design.md`. Carte du code, relevée le 28 nov. 2026 : `C:\Users\nareg\AppData\Local\Temp\claude\c32f7d25f2ca98c5\dab51d0d-7993-486e-b742-e2e0408f5cff\scratchpad\codemap-stage2.md`. Elle est hors dépôt ; le contrôleur en cite des extraits dans les dispatchs.

## Global Constraints

- **Ne jamais lancer :**
  - `npm run scrape` ;
  - un déploiement, `firebase` ou `gh workflow run` ;
  - un `git push` vers `main`.

  Le contrôleur pousse la branche et ouvre la PR. Nareg fusionne.
- **Chaque tâche finit avec :**
  - `npm test` vert ;
  - `npm run lint` à 0 erreur et exactement 5 avertissements connus.
- **Les tests ne touchent jamais le réseau.**
- **Les contrôles de navigateur se lancent depuis le worktree :**
  - commandes `npm run build`, puis `npm run prerender`, puis `npm run check`, puis `npm run hydration-check` (local, Chrome) ;
  - seulement aux tâches qui le demandent.
- **Hydratation :** tout ce qui dépend de l'heure, du thème ou de l'écran part de la valeur du prérendu (`RENDER_NOW`, `useClientNow`) et ne change qu'au montage. `npm run hydration-check` doit rester propre.
- **Dates :** toujours par les formateurs du contexte i18n (`formatDate`, `formatAge`…). Jamais `Intl`, ni `toLocale*`, en direct.
- **Toute clé i18n nouvelle :**
  - va dans les **sept** blocs `STRINGS` de `src/i18n.jsx`, ou dans un module plat de chaînes (`src/*Strings.js`) couvert par `test/i18n-parity.test.mjs` ;
  - le français porte tous ses accents ;
  - un nombre écrit en toutes lettres n'est jamais calculé.
- **CSS :** chaque `font-family` posé est suivi de son `font-size-adjust` (convention de `.claude/skills/verifier-le-rendu/pieges-rendu.md`). Cibles tactiles ≥ 44 px sous `pointer: coarse`. `prefers-reduced-motion` est respecté. Les deux thèmes passent par les variables existantes (`--apricot`, `--text`, `--surface`…).
- **CSP :** aucune origine nouvelle. Le lecteur YouTube passe par `https://www.youtube-nocookie.com` (déjà dans `frame-src`), sans `iframe_api` (script tiers interdit par `script-src`).
- **URL :** jamais écrite à la main hors des tests. Tout dérive de `sites.config.js` (`urlFor`, `pathFor`, tables de slugs), et chaque slug porte son slash final.
- **Pages résumé et pages Culture filtrées :**
  - `noindex, follow` ;
  - absentes des sitemaps et de `llms.txt` ;
  - jamais de `Event` ni de JSON-LD d'article.
- **Pages de rubrique Actualités :** indexables, dans le sitemap, `hreflang` réciproques sur les sept langues.
- **Commits :**
  - en français, `feat(accueil): …` ou `fix(accueil): …` ;
  - un par tâche au minimum, comme point de retour ;
  - fin de message :

    ```
    Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
    Claude-Session: https://claude.ai/code/session_01HwuwL1XAZSELrvWVi4BA3u
    ```
- **Les tests qui lisent le code source comme du texte** (`nav-links`, `radio-count`, `now-playing`, `internal-links`, `about`, `source-count`, `article-resumes-wiring`, `i18n-parity`) sont mis à jour **dans le même commit** que le code qu'ils lisent. Leur invariant est conservé, jamais supprimé.

## Review Focus

1. **Un déploiement survient pendant la visite.** Le CSS ou le JS haché de la page récupérée diffère de celui du document. La navigation doit se faire en rechargement complet, jamais en mélangeant deux versions. Test : `T8` « softnav : versions différentes ⇒ rechargement ».
2. **Retour arrière à travers les deux familles de pages.** Exemple : accueil, puis résumé (statique), puis Retour. La position de défilement revient, la radio joue sans coupure, `<html lang>` et `<title>` sont ceux de l'accueil. Test : scénario du contrôle navigateur `T9`.
3. **iPhone, écran verrouillé, après trois navigations.** Les commandes Media Session (lecture, ⏮, ⏭) agissent toujours sur le même `<audio>`, et l'élément nu est toujours utilisé sur iOS. Test : `T7` « engine : un seul jeu d'éléments, handlers posés une fois ».
4. **Un résumé absent dans la langue de la page.** Exemple : un article fr sans `resumes.de` sur /de/. La page n'affiche **ni** le résumé français, **ni** la mention « Résumé rédigé automatiquement ». Elle montre seulement le titre, l'image et le bouton. Test : `T3` « page résumé sans résumé de la langue ».
5. **Ouvrir une vidéo pendant que la radio joue, puis fermer par Échap, par ✕ ou par le bouton Retour du téléphone.** La radio reprend, une seule fois. Une vidéo dont la lecture automatique est refusée laisse le lecteur utilisable (bouton lecture YouTube visible). Test : `T6` « player : pause et reprise de la radio ».

---

### Task 1 : Couche de données des actualités (modules plats)

**Files :**
- Create : `src/articleId.js`, `src/newsFeed.js`.
- Modify :
  - `src/newsLangs.js` (ajout de `EXTRA_FEEDS`) ;
  - `scripts/lib/article-resumes.mjs` (importe `EXTRA_FEEDS` au lieu de `DE_IT_SOURCES_EN`) ;
  - `scripts/lib/light-data.mjs` et `vite.config.js` (le .ch embarque Armenpress `en`) ;
  - `sites.config.js` (`VIEWS.news`, `NEWS_RUBRIC_SLUGS`, `newsUrl`, `newsPath`, `articleUrl`, `articlePath`, `newsRubricFromPath`).
- Test :
  - `test/news-feed.test.mjs` (nouveau) ;
  - mise à jour de `test/light-data.test.mjs`, `test/article-resumes.test.mjs`, `test/views.test.mjs`, `test/brief-urls.test.mjs` (collision de slugs).

**Interfaces :**
- Produces :
  - `articleId(url: string) -> string`. Ce sont 10 caractères `[0-9a-z]`, stables, avec le même résultat en Node et dans le navigateur : FNV-1a 64 bits en BigInt, en base 36, complété à gauche par des `0` puis tronqué à 10.
  - `EXTRA_FEEDS = { de: [['armenpress', 'en']], it: [['armenpress', 'en']] }`.
  - `newsArticles(news, lang) -> Article[]`, où `Article = { id, url, title, image|null, date|null, rubric, source, lang }` et `lang` est la langue de contenu. La fonction :
    - parcourt `TAB_ORDER[lang]` × `feedFor`, puis `EXTRA_FEEDS[lang]` ;
    - dédoublonne par URL ;
    - dédoublonne Armenpress fr/en par numéro d'article (`/article/(\d+)`), l'édition française gagnant ;
    - trie du plus récent au plus ancien, les articles sans date en dernier.
  - `pickUne(articles, n = 6) -> Article[]` : les plus récents **avec image**, une rubrique au plus une fois, au plus `n`. Quand moins de `n` rubriques ont un article avec image, la liste est plus courte et n'est pas complétée.
  - `inRubric(articles, rubric) -> Article[]`.
  - `NEWS_SLUGS` (futurs `VIEWS.news.slugs`) : fr `actualites/`, de `nachrichten/`, it `notizie/`, en `news/`, es `noticias/`, hy `news/`, ru `news/`.
  - `NEWS_RUBRIC_SLUGS[lang][rubric]` :

    | | armenie | politique | economie | monde | societe | diaspora | culture | sports | opinion |
    |---|---|---|---|---|---|---|---|---|---|
    | fr | armenie | politique | economie | monde | societe | diaspora | culture | sports | opinion |
    | de | armenien | politik | wirtschaft | welt | gesellschaft | diaspora | kultur | sport | meinung |
    | it | armenia | politica | economia | mondo | societa | diaspora | cultura | sport | opinione |
    | en, hy, ru | armenia | politics | economy | world | society | diaspora | culture | sports | opinion |
    | es | armenia | politica | economia | mundo | sociedad | diaspora | cultura | deportes | opinion |

    Chaque valeur porte son slash final.
  - `newsUrl(lang, rubric = null)`, `newsPath(lang, rubric = null)` : la vue news, ou sa sous-page de rubrique.
  - `articleUrl(lang, id)`, `articlePath(lang, id)` : `newsPath(lang) + id + '/'`.
  - `newsRubricFromPath(siteId, pathname) -> rubric|null`.
  - (T2) `viewFromPath` rendra `'news'` pour la vue **et** pour ses sous-pages de rubrique. Une page résumé est statique et n'est jamais demandée à `viewFromPath`.

- [ ] **Step 1 : écrire `test/news-feed.test.mjs`**, avec ces assertions :
  - `articleId` est stable : la même entrée donne la même sortie, conforme à `/^[0-9a-z]{10}$/` ;
  - deux URL différentes d'un jeu de 2 000 URL réelles (`listArticles` sur `src/data/news.json`) ne donnent jamais le même id ;
  - `newsArticles(news,'de')` contient un article `https://armenpress.am/en/article/N` **sauf** si `/fr/article/N` est aussi présent ;
  - `newsArticles(news,'fr')` ne contient aucun article d'édition anglaise ;
  - `pickUne` de 10 articles politique + 1 sport avec image rend 2 articles, de rubriques distinctes ; un article sans image n'est jamais choisi ;
  - `newsUrl('de','economie') === 'https://armenieinfo.ch/de/nachrichten/wirtschaft/'` ;
  - `viewFromPath('org','/hy/news/politics/') === 'news'` ;
  - `newsRubricFromPath('org','/hy/news/politics/') === 'politique'` ;
  - `newsRubricFromPath('ch','/actualites/') === null` ;
  - aucun slug de `NEWS_RUBRIC_SLUGS` ne ressemble à un id (`/^[0-9a-z]{10}$/`) ;
  - aucun slug de vue, de brève ou de Culture n'entre en collision (étendre `test/brief-urls.test.mjs`).
- [ ] **Step 2 : lancer** `node --test test/news-feed.test.mjs`. Attendu : FAIL (modules absents).
- [ ] **Step 3 : écrire le code.**
  - Implémenter les modules et les tables.
  - `lightData` : `newsForLangs(news, langs, tabOrder, extra)`, où `extra` est l'union des `EXTRA_FEEDS` des langues de page du site, de sorte que le .ch embarque `armenpress.en`.
  - `article-resumes.mjs` : `summaryLangs` lit `EXTRA_FEEDS`. Son comportement est inchangé, et `test/article-resumes.test.mjs` reste vert.
  - Les slugs de la vue vivent ici dans une table `NEWS_SLUGS`, **hors de `VIEWS`**. Ajouter une vue à `ALL_VIEWS` exige la route, `VIEW_SEO`, `SANS_AGENDA`, le pied de page, la 404 et `llms`, qui arrivent tous en T2. `newsUrl`, `newsPath`, `articlePath` et `newsRubricFromPath` lisent `NEWS_SLUGS`. T2 posera `VIEWS.news = { slugs: NEWS_SLUGS }` et étendra `viewFromPath`.
- [ ] **Step 4 : lancer** `npm test` et `npm run lint`. Attendu : vert, 0 erreur, 5 avertissements.
- [ ] **Step 5 : commit** `feat(accueil): couche de données des actualités (ids, une, rubriques, slugs)`.

### Task 2 : Vue Actualités et ses 9 pages de rubrique

**Files :**
- Create : `src/components/NewsPage.jsx`, `src/components/UneGrid.jsx`, `src/components/RubricBar.jsx`, `src/components/NewsList.jsx`, `test/news-view.test.mjs`.
- Modify :
  - `sites.config.js` (`VIEWS.news = { slugs: NEWS_SLUGS }`, et `viewFromPath` rend `'news'` pour les sous-pages de rubrique) ;
  - `src/seo.js` (`VIEW_SEO.news`, `NEWS_RUBRIC_SEO`) ;
  - `src/App.jsx` (route) ;
  - `scripts/lib/agenda-guard.mjs` (`SANS_AGENDA` + `news`) ;
  - `src/components/Footer.jsx`, `scripts/lib/not-found.mjs`, `scripts/lib/llms.mjs` ;
  - `scripts/lib/site-meta.mjs` (`headFor({siteId, lang, view, rubric})`) ;
  - `scripts/build-sites.mjs` (`derivePages` écrit aussi les 9 sous-pages par langue) ;
  - `scripts/prerender.mjs` (boucle sur les sous-pages, garde `data-rubric`) ;
  - `scripts/lib/sitemap.mjs` (sous-pages avec leurs `hreflang`) ;
  - `scripts/check-build.mjs` (contrôles par sous-page et comptes du sitemap) ;
  - `scripts/hydration-check.mjs` (liste des pages) ;
  - `src/i18n.jsx` ;
  - `test/i18n-parity.test.mjs`, `test/internal-links.test.mjs`, `test/not-found.test.mjs`, `test/llms.test.mjs`.

**Interfaces :**
- Consumes (T1) : `newsArticles`, `pickUne`, `inRubric`, `newsUrl`, `newsPath`, `articlePath`, `newsRubricFromPath`, `NEWS_RUBRIC_SLUGS`.
- Produces :
  - `<UneGrid articles={Article[6]} heading as="h1"|"h2" stamp?>`. C'est la grille RTS : une grande carte (2/3) et deux à droite, puis une rangée de trois. Sur téléphone, la grande carte puis une liste (titre à gauche, vignette carrée à droite).

    Chaque carte est un lien **interne** vers `articlePath(lang, a.id)`. Elle montre :
    - l'image 16:9, avec la même règle de proxy que `NewsBrowser`. Extraire `cardImage(source, url, width)` de `NewsBrowser.jsx` vers `src/cardImage.js` et l'utiliser aux deux endroits ;
    - la rubrique, en abricot ;
    - le titre ;
    - la ligne `formatAge` · `SOURCE_NAMES[source]`.
  - `<RubricBar current={rubric|'une'} />` : « À la une » puis les 9 rubriques, avec des liens `newsPath`. Défilement horizontal sur téléphone, `aria-current` sur l'entrée courante.
  - `<NewsList articles />` : liste chronologique, 30 articles par page de vue, sans pagination dans cette étape. C'est la décision de constructeur de la spec : « Nombre d'articles par page ».
  - `NewsPage` lit `newsRubricFromPath(SITE_ID, location.pathname)` :
    - `null` (« À la une ») : `RubricBar`, `UneGrid` de `pickUne`, puis `NewsList` du reste (hors une), 30 articles ;
    - une rubrique : `RubricBar`, `UneGrid` des 6 plus récents avec image de la rubrique (sans la contrainte « une par rubrique »), puis `NewsList`. Quand aucun article n'existe : un message `news.empty.rubric` et un lien vers « À la une ». La page reste indexable.
  - `data-view="news"` et `data-rubric="<id>|une"` sur la racine.
  - `VIEW_SEO.news[lang] = { title, description }`, et `NEWS_RUBRIC_SEO[lang][rubric] = { title, description }` (≤ 160 caractères, sans nombre en toutes lettres).
  - `headFor({siteId, lang, view: 'news', rubric})` :
    - le canonical vaut `newsUrl(lang, rubric)` ;
    - les sept `hreflang` pointent vers la même rubrique, plus `x-default` = en ;
    - `stripAgendaLd` s'applique, comme pour toute vue autre que l'accueil.

- [ ] **Step 1 : écrire `test/news-view.test.mjs`**, sur le modèle de `test/about.test.mjs` (relire son en-tête). Il vérifie :
  - les slugs exacts de `VIEWS.news` ;
  - `viewFromPath('org','/hy/news/politics/') === 'news'` ;
  - `urlFor` et `viewFromPath` ;
  - `VIEW_SEO.news` et `NEWS_RUBRIC_SEO` présents pour les 7 langues et les 9 rubriques, ≤ 160 caractères ;
  - `headFor` sur une sous-page : canonical, 7 `hreflang` réciproques et `x-default` ;
  - `agendaGuardChecks('news', '<html></html>')` OK, mais KO avec `{"@type":"Event"}` ;
  - `App.jsx` contient `view === 'news' ? (` suivi de `<NewsPage />` ;
  - `Footer.jsx` et la 404 contiennent `pathFor(lang, 'news')` ;
  - `sitemapFor` liste 7 × (1 + 9) entrées news par vitrine, chacune avec 8 alternates.
- [ ] **Step 2 : lancer** le test. Attendu : FAIL.
- [ ] **Step 3 : écrire le code.**
  - Implémenter la vue et le câblage.
  - Mettre à jour les tests listés : la clé `news` dans `i18n-parity`, `llms` et la liste du pied de page.
  - `check-build` :
    - contrôles de page (lang, canonical, `hreflang`, `agendaGuard`, analytics) appliqués aux 7 × 9 sous-pages ;
    - comptes du sitemap : les sous-pages news sont reconnues par une regex dédiée (`NEWS_LOC`), comme `PAYS_LOC`.
  - `prerender.mjs` : la garde vérifie `data-view` **et** `data-rubric`, sur le modèle de la garde `data-view` décrite dans CLAUDE.md.
- [ ] **Step 4 : lancer** `npm test` et `npm run lint`, puis `npm run build && npm run check`. Attendu : vert ; `check` couvre 7 × 6 vues, plus 63 sous-pages.
- [ ] **Step 5 : lancer** `npm run prerender && npm run hydration-check`. Attendu : `✓ 105 pages prérendues`, et `hydration-check` sans écart.
- [ ] **Step 6 : commit** `feat(accueil): page Actualités et pages de rubrique`.

### Task 3 : Pages résumé statiques

**Files :**
- Create : `scripts/lib/article-pages.mjs`, `src/articleStrings.js`, `test/article-pages.test.mjs`.
- Modify :
  - `scripts/build-sites.mjs` (lit l'archive par `readArchive` et appelle `writeArticlePages`) ;
  - `scripts/check-build.mjs` (contrôle des pages résumé) ;
  - `src/components/NewsBrowser.jsx` (le titre de chaque carte du fil mène à `articlePath` ; un lien secondaire « source » reste externe) ;
  - `test/article-resumes-wiring.test.mjs` : l'invariant devient « aucun fichier de `src/` n'**importe** l'archive ». Le nom peut apparaître dans un commentaire, mais `import` ou `glob` de `data/article-resumes` reste interdit. La lecture se fait dans `scripts/` seulement.

**Interfaces :**
- Consumes : `readArchive` (`scripts/lib/article-resumes.mjs`), `newsArticles`, `articleId`, `articlePath`, `newsPath`, `pageShell`, `cssHrefFrom`, `RUBRIC_LABELS`, `SOURCE_NAMES`.
- Produces :
  - `articlePagesFor(siteId, lang, {news, archive, now}) -> Page[]`, où `Page = { id, path, html }`. Cette fonction pure couvre :
    - chaque article de `newsArticles(news, lang)` ;
    - plus chaque entrée d'archive de moins de 30 jours (`ARCHIVE_DAYS`) que `newsArticles` aurait retenue pour cette langue : même langue de contenu, source dans `TAB_ORDER` ou `EXTRA_FEEDS`.
  - `writeArticlePages(site, dist, {news, archive, now, cssHref})` : écrit `dist/<id>/<articlePath>index.html` pour chaque langue du site.
  - `ARTICLE_STRINGS[lang]` : `{ readFull: 'Lire l'article complet sur {domain}', aiNote: 'Résumé rédigé automatiquement à partir de l'article. Seul l'article original fait foi.', originalFr: 'Article original en français', originalEn: 'Article original en anglais', readAlso: 'À lire aussi en {rubric}', crumbs: 'Actualités' }`, traduit dans les sept langues.
- Contenu de la page (`<main class="container article" data-article="<id>">`) :
  - en tête, la même barre de rubriques que T2, rendue en HTML ; la rubrique courante est marquée ;
  - le fil d'Ariane ;
  - le `h1` ;
  - la source et la date (`longDate`, `src/hyDate.js` pour hy) ;
  - l'image créditée à la source ;
  - **le résumé de la langue de la page seulement** : `entry.resumes[lang]`, et pour de/it le résumé de/it. Sinon, aucun bloc de résumé et aucune mention IA ;
  - le bouton externe `rel="noopener"` ;
  - pour de/it, la mention de la langue d'origine ;
  - « À lire aussi » : les 3 articles **précédents** de la même rubrique (date strictement antérieure, les plus proches). Ce choix est déterministe : une page ne change que si son résumé change, sans quoi le déploiement horaire réécrirait des milliers de fichiers.
- `<head>` : `robots` vaut `noindex, follow`, avec un canonical sur soi et sans `hreflang`. Il n'y a ni JSON-LD, ni `og:image` étranger. La carte de la vitrine reste.

  La barre de langue renvoie vers `newsUrl(l)` de chaque langue, puisqu'un résumé est propre à une langue.

- [ ] **Step 1 : écrire `test/article-pages.test.mjs`**, avec des fixtures construites à la main (pas de réseau). Il vérifie :
  - un article fr avec `resumes.fr` montre le résumé et la mention ;
  - **la page /de/ du même article sans `resumes.de` ne contient ni le texte français, ni `aiNote`**, mais le titre, l'image et le bouton ;
  - un article Armenpress en, sur /it/, porte `originalEn` ;
  - `noindex, follow` est présent, le canonical vaut `articleUrl` et il n'y a aucun `hreflang` ;
  - « À lire aussi » ne cite que des articles antérieurs de la même rubrique, au plus 3 ;
  - la sortie est identique (octet pour octet) entre deux appels avec un `now` différent d'une heure ;
  - une entrée d'archive de plus de 30 jours ne produit pas de page ;
  - les chaînes sont échappées (un titre `<script>` rend `&lt;script&gt;`).
- [ ] **Step 2 : lancer** le test. Attendu : FAIL.
- [ ] **Step 3 : implémenter**, puis brancher les pages dans `build-sites.mjs` après `writeCulture`.
  - `check-build` vérifie, pour **chaque** page résumé :
    - `<html lang>` ;
    - `noindex` ;
    - le canonical ;
    - l'absence au sitemap ;
    - GA, avec le même `analyticsChecks`.
  - Le sitemap ne change pas.
- [ ] **Step 4 : lancer** `npm test`, `npm run lint`, puis `npm run build && npm run check`. Attendu : vert. `check` imprime le nombre de pages résumé par vitrine.
- [ ] **Step 5 : commit** `feat(accueil): pages résumé des articles (statiques, noindex)`.

### Task 4 : Rubriques Culture

**Files :**
- Modify :
  - les 36 fichiers `src/data/culture/<slug>/meta.json` (champ `rubrique`) ;
  - `scripts/lib/culture-validate.mjs` ;
  - `scripts/culture-draft.mjs` (le modèle choisit `rubrique` dans la liste fermée ; une valeur hors liste vaut `null`) ;
  - `scripts/lib/culture-pages.mjs` (barre de rubriques Culture sur l'article et l'index, pages d'index filtrées) ;
  - `scripts/lib/culture-links.mjs` (`teaserFor` ajoute `rubrique`) ;
  - `src/cultureStrings.js` ;
  - `sites.config.js` (`CULTURE_RUBRIC_SLUGS`, `cultureRubricUrl`, `cultureRubricPath`) ;
  - `scripts/check-build.mjs`.
- Test : `test/culture-rubrics.test.mjs` (nouveau), plus la mise à jour de `test/culture-validate.test.mjs` et de `test/culture-pages.test.mjs`.

**Interfaces :**
- Produces :
  - `CULTURE_RUBRICS = ['histoire','patrimoine','musique','litterature','arts','cinema','traditions']` ;
  - `CULTURE_RUBRIC_SLUGS[lang][r]` :
    - fr : identiques aux ids ;
    - en/hy/ru : history, heritage, music, literature, arts, cinema, traditions ;
    - de : geschichte, erbe, musik, literatur, kunst, kino, traditionen ;
    - it : storia, patrimonio, musica, letteratura, arti, cinema, tradizioni ;
    - es : historia, patrimonio, musica, literatura, artes, cine, tradiciones ;

    tous avec leur slash final ;
  - `cultureRubricPath(lang, r)` : `culturePath(lang) + slug`.
- Règles :
  - **Au build**, un `rubrique` absent ou inconnu n'est **pas fatal**. C'est une `note`, l'article reste publié, et il n'apparaît que sous « Tous les articles ».
  - **`culture:check` (PR)** en fait une **erreur**.
  - Un slug d'article égal à un slug de rubrique est refusé.
  - Une rubrique sans article dans une langue n'apparaît pas dans la barre de cette langue, et sa page n'est pas écrite.
  - Les pages filtrées sont `noindex, follow`, absentes du sitemap, avec les mêmes cartes que l'index.

- [ ] **Step 1 : classer les 36 articles.** Proposer une rubrique par article d'après son titre et son `fr.md`, et l'écrire dans `meta.json`. La liste « slug → rubrique » va dans le rapport de tâche, pour relecture par Nareg (spec, « Laissé au constructeur »).
- [ ] **Step 2 : écrire les tests.**
  - Barre présente sur un article.
  - `aria-current` sur sa rubrique.
  - Page filtrée en `noindex`.
  - Rubrique vide absente.
  - Collision de slug refusée.
  - `culture:check` en échec sans `rubrique`, alors que le build passe avec une note.
  - `teaserFor` porte `rubrique`.
- [ ] **Step 3 : lancer** les tests. Attendu : FAIL.
- [ ] **Step 4 : implémenter.**
- [ ] **Step 5 : lancer** `npm test`, `npm run lint`, `npm run build && npm run check`. Attendu : vert.
- [ ] **Step 6 : commit** `feat(accueil): rubriques Culture (barre, index filtrés, classement des 36 articles)`.

### Task 5 : En-tête et nouvel accueil (sans vidéo, sans radio permanente)

**Files :**
- Create : `src/components/CultureCases.jsx`, `src/components/UpdatedStamp.jsx`.
- Modify :
  - `src/App.jsx` (accueil : `RubricBar` puis `UneGrid` (avec `h1`, « À la une ») et `UpdatedStamp`, puis `CultureCases`, puis un emplacement `{/* T6 */}`, puis `BriefLead` (de/it), `News`, `CultureTeaser` retiré, `Agenda`, `SocialSection`) ;
  - retirer `<Hero />` et `<Radio />` de l'accueil ;
  - `src/navLinks.js` (nouvel ordre : Actualités → `pathFor(lang,'news')`, Culture → `culturePath`, Agenda → `pathFor(lang,'agenda')`, Radio → `pathFor(lang,'radio')`, Jeux → `pathFor(lang,'games')`) ;
  - `src/components/Nav.jsx` : la marque devient une ligne (Fraunces italique, dégradé abricot, ~26 px) ; ajout d'un bouton `button.nav__radio[data-radio-toggle]` « Radio en direct », point rouge et ▶/⏸, réduit à l'icône sous 960 px ;
  - `scripts/lib/static-shell.mjs` (même en-tête : mêmes liens et même bouton `data-radio-toggle`) ;
  - `src/briefStrings.js` (libellés) ;
  - `src/styles/global.css` ;
  - `test/nav-links.test.mjs`, `test/culture-links-ui.test.mjs` (l'accueil monte `CultureCases` à la place de `CultureTeaser`) ;
  - `scripts/hydration-check.mjs` (sonde : `h1` de la une).

**Interfaces :**
- Consumes : `UneGrid`, `RubricBar` (T2) ; `virtual:culture-teaser` avec `rubrique` (T4) ; `useClientNow`, `formatAge`.
- Produces :
  - `<CultureCases items={teaser.slice(0,4)} />` : 4 cases (image 3:4, dégradé sombre en bas, rubrique Culture et titre), « Tous les articles » renvoyant vers `culturePath`. 2×2 sur tablette, défilement au doigt sur téléphone (`scroll-snap`) ;
  - `<UpdatedStamp iso={meta.generatedAt} />` : « Mis à jour il y a 12 min » (`news.updated` avec `{age}`), valeur du prérendu puis mise à jour au montage.
  - Le bouton `[data-radio-toggle]` n'a **aucun** gestionnaire React. T7 l'écoute par délégation sur `document`, pour que le même bouton marche sur les pages statiques.
- Note : `CultureTeaser.jsx` et `Hero.jsx` ne sont plus montés. Les supprimer, avec leurs règles CSS mortes. `test/culture-links-ui.test.mjs` change d'invariant : « l'accueil monte les cases Culture ».

- [ ] **Step 1 : mettre à jour les tests.** Écrire d'abord les tests de texte mis à jour, puis un test `test/home-layout.test.mjs` :
  - `App.jsx` monte, dans l'ordre, `RubricBar`, `UneGrid`, `CultureCases`, `News`, `Agenda` ;
  - aucun `<Hero` ni `<Radio` dans l'accueil ;
  - `navLinks` rend l'ordre exact ci-dessus pour les 7 langues ;
  - `static-shell` émet `data-radio-toggle`.
- [ ] **Step 2 : lancer.** Attendu : FAIL.
- [ ] **Step 3 : implémenter.** Le rendu suit la maquette validée (spec, ligne 4) et les règles de `verifier-le-rendu`.
- [ ] **Step 4 : lancer** `npm test`, `npm run lint`, `npm run build && npm run prerender && npm run check && npm run hydration-check`. Attendu : vert, sans écart d'hydratation.
- [ ] **Step 5 : captures.** Avec le skill `verifier-le-rendu`, capturer l'accueil fr, en et hy, à 1280 px et 390 px (`pointer: coarse`, Puppeteer), en jour et en nuit, dans `C:\Users\nareg\AppData\Local\Temp\claude\c32f7d25f2ca98c5\dab51d0d-7993-486e-b742-e2e0408f5cff\scratchpad\captures\t5\`.
- [ ] **Step 6 : commit** `feat(accueil): en-tête et nouvel accueil (une, culture)`.

### Task 6 : « La culture en vidéo » et lecteur plein écran

**Files :**
- Create : `src/components/VideoStrip.jsx`, `src/components/VideoPlayer.jsx`, `src/ytBridge.js`, `test/video-player.test.mjs`.
- Modify :
  - `vite.config.js` (module virtuel `virtual:culture-videos`) ;
  - `src/App.jsx` (emplacement T6) ;
  - `src/i18n.jsx` ;
  - `src/styles/global.css`.

**Interfaces :**
- Produces :
  - `virtual:culture-videos` vaut `{ [lang]: Video[] }` pour les seules langues de la vitrine. `Video = { slug, youtube, title, uploadDate, seconds, image: boolean }`, trié par `uploadDate` décroissant ; `seconds` est dérivé de `duration` (`PT44S` → 44, `PT1M5S` → 65). La lecture passe par `loadCultureVideos` et `loadCulture`, et seuls les articles publiés dans la langue entrent.
  - `<VideoStrip videos />` :
    - cartes 9:16, image de l'article (`cultureImagePath(slug,'webp')`), titre, pastille « ▶ 44 s » (`video.duration` avec `{s}`) ;
    - 5 visibles et flèches ‹ › sur ordinateur, environ 2,2 visibles avec défilement au doigt sur téléphone.
  - `<VideoPlayer videos index onClose />` :
    - un calque `role="dialog"` `aria-modal`, en portail, sur le modèle de `Lightbox.jsx` ;
    - un iframe `https://www.youtube-nocookie.com/embed/<id>?autoplay=1&playsinline=1&enablejsapi=1&rel=0&origin=<location.origin>`, avec `allow="autoplay; encrypted-media; picture-in-picture; fullscreen"` et `referrerpolicy="strict-origin-when-cross-origin"` ;
    - le titre, le compteur « 6 sur 35 » (`video.counter` avec `{i}` et `{n}`), la croix, ‹ ›, et les repères ;
    - au clavier : ← → ↑ ↓ et Échap ; focus piégé, puis rendu à la carte à la fermeture ;
    - sur téléphone : plein cadre, glisser vers le haut ou le bas (seuil 50 px), repères en haut ;
    - à l'ouverture, `history.pushState({video: true})`, pour que le bouton Retour du téléphone ferme le calque ;
    - enchaînement à la fin de chaque vidéo.
  - `src/ytBridge.js` : `listen(iframe, onState)` envoie `{"event":"listening"}` à l'iframe et décode les messages `infoDelivery` / `onStateChange` d'origine `https://www.youtube-nocookie.com`. L'état 0 signifie « vidéo terminée ». Tout message d'une autre origine est ignoré.
  - Radio : à l'ouverture, `window.dispatchEvent(new CustomEvent('radio:duck', {detail: 'video'}))` ; à la fermeture, `'radio:unduck'`. T7 les branche, et ici rien n'écoute encore.
- [ ] **Step 1 : écrire les tests des parties pures** dans `test/video-player.test.mjs` :
  - le parse de durée : `PT44S` → 44, `PT1M5S` → 65 ;
  - le tri et le filtrage par langue du module virtuel (fonction pure `videosFor(videos, articles, lang)` exportée d'un `scripts/lib/`) ;
  - `ytBridge` : un message d'une origine étrangère est ignoré ; un état 0 appelle `onState(0)` ;
  - le calque émet `radio:duck` à l'ouverture et `radio:unduck` à la fermeture, **exactement une fois** chacun, y compris quand la fermeture vient de `popstate`. Logique isolée dans `src/videoSession.js`, testable sans DOM.
- [ ] **Step 2 : lancer.** Attendu : FAIL.
- [ ] **Step 3 : implémenter.**
- [ ] **Step 4 : lancer** `npm test`, `npm run lint`, `npm run build && npm run prerender && npm run check && npm run hydration-check`. Attendu : vert.
- [ ] **Step 5 : vérifier dans Chrome** avec `npm run preview` : ouverture, enchaînement, Échap et Retour, sur 1280 px et 390 px. Captures dans `…\scratchpad\captures\t6\`.
- [ ] **Step 6 : commit** `feat(accueil): la culture en vidéo et lecteur plein écran`.

### Task 7 : Moteur radio et barre radio permanente (pages React)

**Files :**
- Create :
  - `src/radio/engine.js` ;
  - `src/radio/stations.js` (le littéral `const STATIONS = [` y déménage tel quel) ;
  - `src/components/RadioBar.jsx` ;
  - `src/radio/useRadio.js` (`useSyncExternalStore`) ;
  - `test/radio-engine.test.mjs`.
- Modify :
  - `src/components/Radio.jsx` : il devient une vue du moteur. Il n'a plus d'`<audio>`, et son démontage **ne coupe plus** la radio ; il ne lâche que ses abonnements et son canvas ;
  - `src/components/RadioPage.jsx` ;
  - `src/main.jsx` : monte `RadioBar` dans `#radio-bar` avec `createRoot`, hors de `#root` ;
  - `index.html` : `<div id="radio-bar"></div>` après `#root` ;
  - `src/styles/global.css` : barre fixée en bas, `padding-bottom: calc(<hauteur> + env(safe-area-inset-bottom))` sur `body`, cibles ≥ 44 px ;
  - `test/radio-count.test.mjs` et `test/now-playing.test.mjs`, qui lisent désormais `src/radio/stations.js` et `src/radio/engine.js`.

**Interfaces :**
- Produces : `engine = { getState(), subscribe(fn), play(id?), pause(), toggle(), next(), prev(), pick(id), duck(reason), unduck(reason), analyser() }`.
  - `getState() -> { stationId, playing, loading, error, song, live }`.
  - Il y a un **seul** module et **un seul** jeu de deux `<audio>`. Ils sont créés par le moteur au premier appel, puis attachés à `#radio-bar`, et jamais détruits.
  - Toute la logique actuelle de `Radio.jsx` est transportée **sans changement de comportement** :
    - `pickEl` / `appleMobile` (élément nu sur iOS, `plain`) ;
    - `ensureGraph` (créé une fois) ;
    - `skipFrom`, `waitForNetwork`, `stallCheck` ;
    - Media Session : handlers posés **une fois** au chargement du moteur, `seek*` à `null`, métadonnées ;
    - le sondage now-playing (20 s, seulement en lecture) ;
    - `offAir`.
  - Délégation `document.addEventListener('click', …)` sur `[data-radio-toggle]`, qui reflète l'état via `aria-pressed` et `.is-playing`.
  - `radio:duck` / `radio:unduck` (T6) : `duck` met en pause **seulement si** la radio jouait, et `unduck` reprend seulement ce que `duck` a coupé.
- `<RadioBar />` :
  - ▶/⏸ et la station ;
  - « EN DIRECT » et l'égaliseur (canvas branché sur `engine.analyser()`, pouls calme sur iOS, en `plain` ou en mouvement réduit) ;
  - « Suivante » ;
  - « 17 stations », avec le compte lu par `t('radio.stations.all')` et `{n}` : cet élément déplie la liste des stations, dans le même composant que les puces actuelles ;
  - repliée par défaut, présente même radio éteinte.
- [ ] **Step 1 : écrire `test/radio-engine.test.mjs`.** Le moteur reçoit ses dépendances navigateur par injection : `createEngine({doc, mediaSession, AudioContext, fetch, ua})`, faux objets, sans DOM réel.

  Assertions :
  - deux éléments audio créés une seule fois après trois `play`/`pause`/`pick` ;
  - sur un UA iPhone, chaque station passe par l'élément nu, et aucun `AudioContext` n'est construit ;
  - les handlers Media Session sont posés une fois, avec `seekbackward`, `seekforward` et `seekto` à `null` ;
  - `duck` puis `unduck` reprend la lecture ; `duck` quand la radio est à l'arrêt, puis `unduck`, ne lance rien ;
  - `next` saute les `offAir` (en réutilisant `stepStation`).

  Mettre à jour `radio-count` et `now-playing`, avec le même invariant sur le nouveau fichier.
- [ ] **Step 2 : lancer.** Attendu : FAIL.
- [ ] **Step 3 : implémenter.** Une **pure extraction** d'abord, puis la barre. Le comportement de `/radio/` doit rester identique : console, télécommande, liste.
- [ ] **Step 4 : lancer** `npm test`, `npm run lint`, `npm run build && npm run prerender && npm run check && npm run hydration-check`. Attendu : vert.
- [ ] **Step 5 : vérifier dans Chrome** (`npm run preview`).
  - Lancer une station depuis la barre, ouvrir une vidéo : la radio se met en pause. Fermer la vidéo : elle reprend.
  - Le bouton de l'en-tête reflète l'état.
  - `/radio/` fonctionne comme avant.
  - Capture de la barre à 390 px, jour et nuit.
- [ ] **Step 6 : commit** `feat(accueil): moteur radio unique et barre radio permanente`.

### Task 8 : Navigation sans rechargement (React et pages statiques)

**Files :**
- Create : `src/softnav.js` (DOM), `src/softnavRules.js` (règles pures), `test/softnav.test.mjs`.
- Modify :
  - `src/main.jsx` : coque = `RadioBar`, plus `softnav.start()`, plus montage d'`App` par `import('./mountApp.js')` quand `#root` existe ; `hydrateRoot` au premier document s'il est prérendu, `createRoot` après une navigation ;
  - `src/mountApp.js` (nouveau) : `mount(rootEl, {hydrate}) -> unmount()` ;
  - `src/i18n.jsx` et `src/App.jsx` : `lang` et `view` sont relus à chaque montage. Aujourd'hui ils sont lus au montage du composant, ce qui suffit, puisque chaque navigation remonte une racine neuve. Vérifier `src/hooks/useReveal.js` dans ce cas ;
  - `scripts/lib/static-shell.mjs` : `pageShell` émet `<div id="radio-bar"></div>` et `<script type="module" src="<jsHref>">`, et charge **toujours** `/share.js` et `/culture-keys.js`. Ces deux scripts sont délégués sur `document`, donc inoffensifs ailleurs, et ils seront présents après un échange de contenu ;
  - `scripts/lib/brief-pages.mjs`, `culture-pages.mjs`, `agenda-pays.mjs`, `article-pages.mjs` : passer `jsHref`, avec un nouveau `jsHrefFrom(html)` à côté de `cssHrefFrom` ;
  - `scripts/lib/site-meta.mjs` : `beaconTag` ajoute `"spa": true` au JSON `data-cf-beacon` ;
  - `index.html` ;
  - `html[data-softnav]` posé sur toutes les pages qui portent la coque (React et `pageShell`), mais **pas** sur la 404, les cartes `lien*.html` et `/play/`.

**Interfaces :**
- `softnavRules.js` (pur, testé) :
  - `eligible({href, base, target, download, button, mods, sameDoc}) -> boolean` vaut `true` seulement si toutes ces conditions tiennent :
    - même origine ;
    - chemin terminé par `/` ;
    - pas `/play/` ;
    - pas de `target` ni de `download` ;
    - bouton 0, sans modificateur ;
    - pas une simple ancre de la même page.
  - `assetsOf(html) -> {css, js}`.
  - `sameVersion(a, b) -> boolean`.
  - `headPatch(oldHeadHtml, newHeadHtml) -> {title, lang, replace: [selectors]}`. Il couvre `title`, `meta[name=description|robots]`, `link[rel=canonical|alternate]`, `meta[property^=og:]`, `meta[name^=twitter:]` et `script[type="application/ld+json"]`.
- `softnav.js` :
  - un clic délégué ;
  - `fetch(url, {credentials: 'same-origin'})` ;
  - `DOMParser` ;
  - **repli en `location.assign(url)`** dans tous ces cas : réponse non 200, pas de `html[data-softnav]`, `!sameVersion`, ou exception.

  Échange :
  1. mémoriser `scrollY` dans `history.state` de l'entrée courante ;
  2. démonter `App` s'il est monté ;
  3. remplacer tous les enfants de `body` sauf `#radio-bar` et les `<script>` ;
  4. appliquer `headPatch` et `<html lang>` ;
  5. `history.pushState({softnav: true, y: 0}, '', url)`. Le titre est posé **avant**, parce que la mesure améliorée GA4 lit `document.title` au changement d'historique ;
  6. monter `App` si `#root` ;
  7. défiler en haut, ou vers `#ancre` ;
  8. placer le focus sur le premier `h1` (`tabindex="-1"`).

  `popstate` : même échange depuis le cache HTML (un `Map` url → html), puis restauration de `state.y`. `history.scrollRestoration = 'manual'`.

  **GA4 :** aucun `page_view` manuel. La mesure améliorée « changements d'historique » est active par défaut, et un envoi manuel compterait double. Le contrôle se fait après mise en ligne dans le rapport Temps réel ; c'est un point de la checklist de Nareg.

- [ ] **Step 1 : écrire `test/softnav.test.mjs`**, avec ces assertions :
  - `eligible` : vrai pour `/hy/news/` depuis `/hy/` ; faux pour une autre origine, `?x` sans slash final, `/play/x/`, `target=_blank`, Ctrl-clic et `#top` ;
  - **softnav : versions différentes ⇒ rechargement** : `sameVersion` est faux quand le hash CSS **ou** JS diffère ;
  - `headPatch` remplace le canonical et les alternates, et garde `theme-color` ;
  - `pageShell` émet `#radio-bar`, `data-softnav`, le script module et les deux scripts délégués ;
  - `notFoundHtml` n'a **pas** `data-softnav` ;
  - `beaconTag` porte `"spa": true`.
- [ ] **Step 2 : lancer.** Attendu : FAIL.
- [ ] **Step 3 : implémenter.**
- [ ] **Step 4 : lancer** `npm test`, `npm run lint`, `npm run build && npm run prerender && npm run check && npm run hydration-check`. Attendu : vert. Le premier document reste hydraté sans écart.
- [ ] **Step 5 : commit** `feat(accueil): navigation sans rechargement, radio continue sur tout le site`.

### Task 9 : Contrôle navigateur de la navigation et de la radio, puis captures pour Nareg

**Files :**
- Create : `scripts/softnav-check.mjs` (local, Chrome, jamais en CI, sur le modèle de `scripts/hydration-check.mjs`), plus le script npm `softnav-check`.
- Modify : `CLAUDE.md`, seulement pour ce qui est silencieux et payé :
  - une ligne `npm run softnav-check` dans « Commandes » ;
  - un piège : « une page hors coque (`data-softnav` absent) recharge » ;
  - un piège : « la radio vit dans `src/radio/engine.js` ; un `<audio>` créé ailleurs couperait la radio en naviguant » ;
  - retirer en contrepartie une ligne périmée, conformément à l'en-tête de CLAUDE.md ;

  et le skill `verifier-le-rendu` (ajout de la barre radio aux largeurs testées).

**Interfaces :**
- `softnav-check` sert `dist/ch` et `dist/org` (`vite preview`). Il remplace les flux radio par un **faux flux local** (interception Puppeteer de `media-src` vers un petit WAV en boucle servi par le script) : aucun réseau radio. Il joue ce scénario, en 1280 px puis en 390 px `pointer: coarse` :
  1. accueil, puis ▶ dans la barre ;
  2. clic sur une carte de la une, vers la page résumé (statique) ;
  3. clic sur « Actualités › Politique » (React) ;
  4. clic sur un article Culture (statique) ;
  5. Retour ×3.

  À chaque étape, il vérifie :
  - le même élément `<audio>` (marqueur `dataset.id`), non `paused`, `currentTime` croissant ;
  - `document.title` et `<html lang>` conformes à la page ;
  - aucune erreur console ;
  - au Retour, `scrollY` restauré à ±5 px.

  Puis :
  - changement de langue sur la même vitrine (fr → de) : la radio continue, et `lang` vaut `de` ;
  - un faux déploiement (réécrire le hash CSS d'une page dans `dist`) : le clic recharge, ce qui se voit à un `performance.navigation` neuf.
- [ ] **Step 1 : écrire le script.** Le lancer : `npm run build && npm run prerender && npm run softnav-check`. Attendu : `✓` pour chaque étape, sur les deux vitrines et les deux largeurs.
- [ ] **Step 2 : corriger.** Chaque échec trouvé se corrige dans le module de la tâche concernée, en commits `fix(accueil): …`.
- [ ] **Step 3 : rejouer la série complète.** Lancer `npm test`, `npm run lint`, `npm run check`, `npm run hydration-check`, `npm run softnav-check`. Attendu : tout vert.
- [ ] **Step 4 : produire les captures pour Nareg.** Accueil, Actualités, une rubrique, une page résumé avec résumé, une sans résumé, un article Culture avec sa barre, le lecteur vidéo ouvert, la barre radio dépliée. En fr, en et hy, à 1280 px et 390 px, en jour et en nuit. Dossier : `…\scratchpad\captures\final\`, avec un `index.html` qui les présente.
- [ ] **Step 5 : commit** `feat(accueil): contrôle navigateur de la navigation sans rechargement`.

---

## Après le plan (contrôleur, pas un sous-agent)

1. Revue finale de toute la branche sur le modèle le plus capable.
2. Démarrer `npm run preview` (vitrine .ch) et `npm run preview:org`, puis donner à Nareg les adresses locales et les captures. **Validation sur son ordinateur et son téléphone.** Le téléphone passe par l'adresse du réseau local, `vite preview --host`.
3. Retouches demandées par Nareg.
4. Pousser la branche et ouvrir la PR, que Nareg fusionne lui-même, hors de la fenêtre :20–:35.
5. Après la mise en ligne :
   - lire le premier log horaire (`✓ N pages prérendues`, temps du prérendu, nombre de pages résumé déployées) ;
   - contrôler le rapport Temps réel GA4 pendant une navigation sans rechargement, pour s'assurer qu'une page vue est comptée par page.
