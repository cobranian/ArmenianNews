# Texte Gemini : clé gratuite d'abord — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chaque appel de texte Gemini essaie une clé gratuite (projet Google sans facturation) et ne retombe sur la clé payante que si elle est refusée, à modèle identique.

**Architecture:** Tout le texte Gemini passe par `llmConfig()` et `chat()` de `scripts/lib/culture-llm.mjs`. `llmConfig()` rend la clé gratuite en `apiKey` et la payante en `paidKey` ; `chat()` rejoue une fois avec `paidKey`. Les appelants étalent déjà la config (`chat({ ...config })`) : aucun n'est à modifier. Le tableau de bord sonde les deux clés.

**Tech Stack:** Node (ESM, `node --test`), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-21-gemini-cle-gratuite-design.md`

## Global Constraints

- Même modèle sur les deux clés : la bascule ne change que l'en-tête `Authorization`.
- Sans `GEMINI_FREE_API_KEY`, le comportement et la forme des valeurs rendues sont **exactement** ceux d'aujourd'hui (les tests existants passent sans retouche).
- Une clé Gemini (gratuite ou payante) ne part que vers l'hôte `generativelanguage.googleapis.com`.
- Aucune clé dans un message d'erreur ni dans un log.
- Images et voix hors périmètre : `video/` et `video.yml` ne changent pas.
- `main` est fermé : travail sur une branche, PR, fusion par `gh pr merge --merge --admin` (par Nareg).
- Écrire à Nareg en français.

## Review Focus

1. Clé gratuite en 429 **et** clé payante en 429 : l'erreur levée est celle de la clé payante, avec son `status`, pour que `chatResilient` se replie sur OpenRouter comme aujourd'hui. (Tâche 1)
2. Réponse **vide** sur la clé gratuite : pas de second essai payant (même modèle, même filtre) ; le chemin actuel s'applique. (Tâche 1)
3. `ARTICLES_BASE_URL` pointé ailleurs que Gemini, ou `ARTICLES_API_KEY` posée : ni clé gratuite ni `paidKey` dans la config. (Tâche 1)
4. Clé gratuite posée sans clé payante : elle sert seule, sans `paidKey`, sans erreur. (Tâche 1)
5. Un workflow qui gagne `GEMINI_API_KEY` sans `GEMINI_FREE_API_KEY` paierait tout en silence. (Tâche 2)

---

### Tâche 0 (Nareg, à la main) : le projet gratuit et sa clé

- [ ] Sur aistudio.google.com → Projets : créer un projet **sans** compte de facturation (nom proposé : `armenie-info-gratuit`), y créer une clé API.
- [ ] Poser la clé dans le secret GitHub `GEMINI_FREE_API_KEY` du dépôt, et dans le `.env` local sous le même nom.
- [ ] Lire sur aistudio.google.com/rate-limit, projet gratuit, les limites de Gemini 3.8 Flash (requêtes/minute, requêtes/jour, jetons/minute) et les noter dans la spec, section « Réserves connues ».

Les tâches 1 à 3 ne dépendent pas de cette étape : sans le secret, le code se comporte comme avant.

### Tâche 1 : `culture-llm.mjs` — deux clés, un repli

**Files:**
- Modify: `scripts/lib/culture-llm.mjs` (`llmConfig`, `chat`)
- Test: `test/culture-llm.test.mjs`

**Interfaces:**
- Produces :
  - `llmConfig(env)` → `{ baseUrl, model, apiKey }`, plus `paidKey: string` **seulement** quand le fournisseur est Gemini, `ARTICLES_API_KEY` est absente, et `GEMINI_FREE_API_KEY` **et** `GEMINI_API_KEY` sont posées (`apiKey` = gratuite, `paidKey` = payante). Gratuite seule : `apiKey` = gratuite, pas de `paidKey`.
  - `chat({ …, paidKey })` → `{ text, model }`, plus `key: 'free' | 'paid'` **seulement** quand `paidKey` est fournie.
  - `resetFreeKeyState()` : exporté, pour les tests ; remet à zéro la mémoire « gratuite refusée ».

- [ ] **Step 1 : écrire les tests qui échouent** dans `test/culture-llm.test.mjs` (appeler `resetFreeKeyState()` en tête de chacun ; `fake`/`router` existent déjà, écrire un `fetchImpl` qui répond selon l'en-tête `Authorization`) :

```js
test('llmConfig : clé gratuite d’abord, payante en paidKey', () => {
  assert.deepEqual(llmConfig({ GEMINI_FREE_API_KEY: 'f', GEMINI_API_KEY: 'g' }),
    { baseUrl: DEFAULT_BASE_URL, model: DEFAULT_MODEL, apiKey: 'f', paidKey: 'g' })
  assert.deepEqual(llmConfig({ GEMINI_FREE_API_KEY: 'f' }), { baseUrl: DEFAULT_BASE_URL, model: DEFAULT_MODEL, apiKey: 'f' })
})
test('llmConfig : hors Gemini ou clé dédiée, jamais de clé gratuite ni de paidKey', () => {
  const env = { GEMINI_FREE_API_KEY: 'f', GEMINI_API_KEY: 'g', OPENROUTER_API_KEY: 'o' }
  for (const extra of [{ ARTICLES_BASE_URL: 'https://openrouter.ai/api/v1' }, { ARTICLES_BASE_URL: 'https://tiers.example/v1' }, { ARTICLES_API_KEY: 'a' }]) {
    const c = llmConfig({ ...env, ...extra })
    assert.ok(!('paidKey' in c) && c.apiKey !== 'f')
  }
})
test('chat : gratuite 429 → un essai payant, même modèle, key: paid', …)        // 2 appels, Bearer f puis Bearer g, même body
test('chat : gratuite refusée (401, 403, API_KEY_INVALID) → payante', …)
test('chat : après un refus, les appels suivants vont droit à la payante', …)   // 2e chat() : 1 seul appel, Bearer g
test('chat : gratuite OK → key: free, un seul appel', …)
test('chat : gratuite 429 puis payante 429 → erreur status 429, sans aucune des deux clés dans le message', …)
test('chat : réponse vide sur la gratuite → empty, pas d’essai payant', …)      // 1 seul appel
test('chat : gratuite 500 → pas d’essai payant', …)                              // panne du service, pas de la clé
test('chatResilient : gratuite 429 + payante 429 → repli OpenRouter', …)
```

- [ ] **Step 2 : lancer, constater l'échec** — `node --test test/culture-llm.test.mjs` → les nouveaux tests échouent, les anciens passent.

- [ ] **Step 3 : implémenter.** Dans `chat()`, le refus qui déclenche l'essai payant est `status === 429 || isKeyRefused(err)`, rien d'autre. La mémoire « gratuite refusée » est une variable de module (un processus = un passage). Au premier refus, **un** `console.warn` par processus, texte exact : `gemini : clé gratuite refusée (HTTP <status>) → clé payante`.

- [ ] **Step 4 : tout repasse** — `node --test test/culture-llm.test.mjs test/article-titles.test.mjs test/publication-review.test.mjs` → 0 échec, **sans avoir retouché un test existant**.

- [ ] **Step 5 : commit** — `feat(llm): clé Gemini gratuite d'abord, payante en débordement`.

### Tâche 2 : le secret dans les workflows

**Files:**
- Modify: `.github/workflows/{hourly,articles,articles-backfill,articles-merged,articles-publish,articles-revise,articles-translate,social-check}.yml`
- Test: `test/culture-llm.test.mjs`

- [ ] **Step 1 : test qui échoue**

```js
test('tout workflow de texte qui porte GEMINI_API_KEY porte aussi GEMINI_FREE_API_KEY', () => {
  // chaque .yml de .github/workflows sauf video.yml (voix) :
  // autant de lignes « GEMINI_FREE_API_KEY: ${{ secrets.GEMINI_FREE_API_KEY }} »
  // que de lignes « GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }} »
})
```

- [ ] **Step 2 :** `node --test test/culture-llm.test.mjs` → échec sur les huit fichiers.
- [ ] **Step 3 :** ajouter la ligne `GEMINI_FREE_API_KEY: ${{ secrets.GEMINI_FREE_API_KEY }}` juste sous chaque `GEMINI_API_KEY:` des huit workflows. `video.yml` reste tel quel.
- [ ] **Step 4 :** `npm test` → 0 échec.
- [ ] **Step 5 : commit** — `ci: GEMINI_FREE_API_KEY dans les workflows de texte`.

### Tâche 3 : le tableau de bord voit les deux clés

Choix du réalisateur (la spec laissait la forme libre) : pas de compteur d'appels, qui demanderait un registre de plus ; le tableau de bord **sonde chaque clé** deux fois par jour. Une clé gratuite qui répond 429 à la sonde est le signe que la facture remonte.

**Files:**
- Modify: `scripts/lib/publication-check.mjs` (`checkModels`), `scripts/publication-check.mjs` (`models`)
- Test: `test/publication-review.test.mjs` (ou le fichier qui teste déjà `checkModels`)

**Interfaces:**
- Consumes : `llmConfig(env).paidKey` (tâche 1).
- Produces : `checkModels({ primary, fallbacks, free })` — `free` facultatif, `{ ok, status?, explain? }`. Absent : sortie inchangée.

- [ ] **Step 1 : tests qui échouent**

```js
test('checkModels : clé gratuite qui répond → ligne ok', …)
// { key: 'llm-free', level: 'ok', text: 'Gemini gratuit répond — le texte ne coûte rien' }
test('checkModels : clé gratuite en 429 → « faire », la payante paie', …)
// { key: 'llm-free-429', level: 'faire', text contient 'quota gratuit atteint' et 'clé payante',
//   action: 'Lire le quota sur aistudio.google.com/rate-limit (projet gratuit)' }
test('checkModels : clé gratuite refusée (401/403) → « faire », action : vérifier GEMINI_FREE_API_KEY', …)
test('checkModels : sans free → sortie identique à aujourd’hui', …)
```

- [ ] **Step 2 :** lancer → échec.
- [ ] **Step 3 :** implémenter. Dans `models()`, quand `cfg.paidKey` existe : sonder la gratuite avec `{ ...cfg, paidKey: undefined }` (résultat → `free`), et la payante avec `{ ...cfg, apiKey: cfg.paidKey, paidKey: undefined }` (résultat → `primary`, comme aujourd'hui). La sonde gratuite ne doit **pas** retomber sur la payante, sinon elle dirait toujours « ok ».
- [ ] **Step 4 :** `npm test` et `npm run lint` → 0 échec, 0 erreur, 3 avertissements connus.
- [ ] **Step 5 : commit** — `feat(tableau-de-bord): sonde la clé Gemini gratuite`.

### Tâche 4 : mémos, PR, vérification réelle

**Files:**
- Modify: `CLAUDE.md` (« À savoir »), `scripts/lib/article-titles.mjs` (commentaire de tête : « GEMINI_API_KEY » → les deux clés), `scripts/lib/article-resumes.mjs:47` (le commentaire « Gemini est PAYANT » dit désormais « payant au-delà du quota gratuit » ; `MAX_GEMINI_PER_DAY` **ne change pas** ici, c'est l'étape 3 de la spec)

- [ ] **Step 1 :** dans `CLAUDE.md`, une puce : le quota gratuit épuisé ne casse rien, la clé payante prend le relais et la facture remonte en silence ; signes : `gemini : clé gratuite refusée` au log et la ligne « Gemini gratuit » du tableau de bord. Retirer en échange un piège périmé (le chercher ; à défaut, raccourcir une puce existante d'autant).
- [ ] **Step 2 :** essai réel local, si la tâche 0 est faite : `npm run brief -- --dry` ne touche pas Gemini ; utiliser `node scripts/publication-check.mjs` en lecture (vérifier d'abord qu'il a un mode sans écriture ; sinon un script de trois lignes dans le scratchpad qui appelle `chat({ ...llmConfig(), messages: [{ role: 'user', content: 'Réponds : OK' }] })` et affiche `key`). Attendu : `key: 'free'`.
- [ ] **Step 3 :** commit, pousser la branche, ouvrir la PR. Fusion par Nareg.
- [ ] **Step 4 :** après fusion et un passage horaire : `gh run view <id> --log | grep -E "titres|clé gratuite"`. Attendu : `✓ titres`, et aucune ligne `clé gratuite refusée` (ou une seule, si le quota est court — à rapporter à Nareg avec l'heure).

### Suite (hors de ce plan)

Étapes 2 et 3 de la spec : comparer la dépense de texte sur aistudio.google.com/spend une semaine après la fusion, puis décider de la voie B (si débordement) et des montées en qualité (plafond des résumés, brève, résumés hy/ru), chacune comme un changement à part.
