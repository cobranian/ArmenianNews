# Question au spectateur sous chaque Short Culture — plan d'exécution

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** chaque Short Culture porte une question au spectateur — propre au sujet si le Short en a une (`ytQuestion`), fixe par langue sinon — en tête de la description YouTube et dans la légende des Reels Facebook / Instagram.

**Architecture:** un champ facultatif `ytQuestion` dans `short.<lang>.json`, écrit par le brouillon Gemini, traduit, montré dans la PR ; un module pur (`culture-short.mjs`) porte la question fixe et le choix `shortQuestion(short, lang)`, lu par `youtube-meta.mjs` et `social.mjs`.

**Tech Stack:** Node (ESM), `node --test`, ESLint.

**Spec:** `docs/superpowers/specs/2026-12-19-question-shorts-design.md`

## Global Constraints

- Branche de travail `culture/question-shorts` (worktree), jamais `main` ; PR à la fin, fusion par Nareg.
- `ytQuestion` est **facultatif** : son absence n'est jamais une erreur de `validateShort`.
- `shortHash` d'un Short **sans** `ytQuestion` reste identique à l'actuel (aucune traduction, aucune vidéo déclarée périmée).
- `ytQuestion` : une phrase, 150 caractères au plus, aucune URL, aucun nombre absent de l'article ; **pas** d'exigence de « ? » final (l'arménien place `՞` dans le mot).
- Rien ne change dans la vidéo (Remotion), ni dans les publications d'articles non-Reels, ni dans les descriptions déjà publiées.
- Questions fixes, texte exact :
  - fr `Connaissiez-vous cette histoire ? Dites-le-nous en commentaire.`
  - en `Did you know this story? Tell us in the comments.`
  - de `Kannten Sie diese Geschichte? Schreiben Sie es uns in die Kommentare.`
  - it `Conoscevi questa storia? Raccontacelo nei commenti.`
  - es `¿Conocías esta historia? Cuéntanoslo en los comentarios.`
  - ru `Вы знали эту историю? Напишите нам в комментариях.`
  - hy `Գիտեի՞ք այս պատմությունը։ Գրեք մեկնաբանություններում։`
- Commits terminés par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Short existant sans question** → hash inchangé, description YouTube = question fixe + reste identique (test Task 1 et Task 3).
2. **`ytQuestion` vide ou blanc** (`""`, `"  "`) → traité comme absent : question fixe, pas de ligne vide en double (test Task 1).
3. **Traduction qui perd la question** alors que le fr en a une → la traduction est refusée (sinon une langue tomberait sur la fixe en silence) (test Task 2).
4. **Reel variante** (`variantReels`, sans Short propre) et **Short invalide** → question fixe, jamais `undefined` dans la légende (test Task 4).
5. **Légende Instagram tronquée à 2 200** → la question, placée juste après la tête, survit à la troncature (test Task 4).

---

### Task 1: le champ et la question fixe (`culture-short.mjs`)

**Files:**
- Modify: `scripts/lib/culture-short.mjs` (en-tête de schéma, constantes, `shortHash`, `validateShort`)
- Test: `test/culture-short.test.mjs`

**Interfaces:**
- Produces: `export const QUESTION_MAX = 150` ; `export const QUESTION_FALLBACK` (objet par langue, textes des Global Constraints) ; `export function shortQuestion(short, lang): string` — `short?.ytQuestion` taillé s'il est non vide, sinon `QUESTION_FALLBACK[lang]`.

- [ ] **Step 1: tests en échec**

```js
test('shortQuestion : la question du Short, sinon la fixe de la langue', () => {
  assert.equal(shortQuestion({ ytQuestion: ' Quel chant ? ' }, 'fr'), 'Quel chant ?')
  for (const v of [undefined, null, {}, { ytQuestion: '' }, { ytQuestion: '   ' }]) assert.equal(shortQuestion(v, 'hy'), QUESTION_FALLBACK.hy)
  assert.deepEqual(Object.keys(QUESTION_FALLBACK).sort(), Object.keys(HASHTAG).sort())
})
test('shortHash : inchangé sans ytQuestion, différent avec', () => {
  const s = valid() // le Short conforme déjà utilisé par ce fichier
  assert.equal(shortHash({ ...s }), shortHash(s))
  assert.equal(shortHash(s), HASH_AVANT) // valeur figée calculée AVANT la modification (copier la sortie actuelle)
  assert.notEqual(shortHash({ ...s, ytQuestion: 'Et vous ?' }), shortHash(s))
})
test('validateShort : ytQuestion facultatif, contrôlé s’il est là', () => {
  assert.deepEqual(validateShort(valid(), opts), [])
  assert.match(validateShort({ ...valid(), ytQuestion: 'x'.repeat(151) }, opts).join(), /ytQuestion de 151 caractères/)
  assert.match(validateShort({ ...valid(), ytQuestion: 'Voir www.x.ch ?' }, opts).join(), /URL interdite/)
  assert.match(validateShort({ ...valid(), ytQuestion: 'Et en 1234 ?' }, opts).join(), /nombres absents.*1234/)
  assert.match(validateShort({ ...valid(), ytQuestion: 42 }, opts).join(), /ytQuestion doit être un texte/)
})
```

- [ ] **Step 2:** `node --test test/culture-short.test.mjs` → FAIL (`shortQuestion` non exporté).
- [ ] **Step 3: implémenter.** `shortHash` : ajouter `ytQuestion` à `canon` **seulement si** `isText(s.ytQuestion)` (spread conditionnel). `validateShort` : `ytQuestion` absent/vide = rien ; non-chaîne = `ytQuestion doit être un texte` ; longueur > `QUESTION_MAX` = `ytQuestion de N caractères (max 150)` ; l'ajouter à `texts` (nombres + URL). Mettre à jour le commentaire de schéma en tête.
- [ ] **Step 4:** `node --test test/culture-short.test.mjs` → PASS ; `npm test` → tout vert (aucune traduction déclarée périmée).
- [ ] **Step 5:** commit `feat(culture): champ ytQuestion et question fixe par langue`.

### Task 2: le brouillon, la révision, la traduction et la PR écrivent la question

**Files:**
- Modify: `scripts/lib/culture-prompts.mjs` (`SHORT_EXAMPLE`, `SHORT_SHAPE`, `SHORT_RULES`, `buildShortTranslateMessages`)
- Modify: `scripts/lib/culture-short-translate.mjs` (`translateShort`)
- Modify: `scripts/lib/culture-checks.mjs` (`pickShort`)
- Modify: `scripts/culture-short-split.mjs` (`pick`)
- Modify: `scripts/lib/culture-pr.mjs` (`shortLines`)
- Test: `test/culture-prompts.test.mjs`, `test/culture-short-translate.test.mjs`, `test/culture-pr.test.mjs`

**Interfaces:**
- Consumes: `QUESTION_MAX` (Task 1).

- [ ] **Step 1: tests en échec**
  - prompts : le système de `buildShortMessages` contient `ytQuestion` et `QUESTION_MAX` ; `SHORT_EXAMPLE.ytQuestion` existe (duduk : `Avez-vous déjà entendu un duduk en concert ? Racontez-nous en commentaire.`) ; `buildShortTranslateMessages` avec un Short fr portant `ytQuestion` → le `user` le contient et le format de réponse le demande ; sans `ytQuestion` → ni l'un ni l'autre.
  - translate : un modèle factice qui rend la question → `short.ytQuestion` présent et passé à la garde d'alphabet (une question en latin pour `hy` → rejet `garde d'alphabet`) ; fr avec question + réponse sans → `Error` `/ytQuestion manquant/`.
  - pr : `shortLines({ ...s, ytQuestion: 'Et vous ?' })` contient `Question au spectateur : Et vous ?` ; sans → `Question au spectateur : (question fixe) ` suivi de `QUESTION_FALLBACK.fr`.
- [ ] **Step 2:** lancer les trois fichiers → FAIL.
- [ ] **Step 3: implémenter.** Règle à ajouter à `SHORT_RULES` (après `ytLead`) : `- ytQuestion : une question au spectateur, ${QUESTION_MAX} caractères au plus, qui l'invite à commenter en racontant un souvenir ou en donnant son avis sur le sujet ; elle n'affirme aucun fait et ne contient aucun nombre.` Traduction : la règle et le champ n'apparaissent que si `short.ytQuestion` est présent ; `translateShort` reprend `ytQuestion` de la réponse, l'exige si le fr en a un, l'ajoute à `texts`. `pickShort` / `pick` : gardent `ytQuestion` s'il est défini (même motif que `spoken`). `shortLines` : ligne après `Description YouTube`.
- [ ] **Step 4:** les trois fichiers → PASS ; `npm test` → vert.
- [ ] **Step 5:** commit `feat(culture): le Short propose une question, traduite et relue en PR`.

### Task 3: description YouTube

**Files:**
- Modify: `scripts/lib/youtube-meta.mjs` (`youtubeMeta`)
- Test: `test/youtube-queue.test.mjs`

**Interfaces:**
- Consumes: `shortQuestion` (Task 1). `youtubeMeta` garde sa signature.

- [ ] **Step 1: tests en échec** — avec `short.ytQuestion = 'Et vous ?'` : `description.split('\n').slice(0, 3)` vaut `['Et vous ?', '', short.ytLead]` ; sans : première ligne `QUESTION_FALLBACK[lang]` ; le reste de la description (à partir du chapeau) identique à l'ancienne sortie. Mettre à jour les attentes exactes existantes de ce fichier.
- [ ] **Step 2:** `node --test test/youtube-queue.test.mjs` → FAIL.
- [ ] **Step 3:** préfixer `[shortQuestion(short, lang), '']` au tableau `description`.
- [ ] **Step 4:** PASS ; `node --test test/culture-credit-clean.test.mjs` et `npm test` → vert.
- [ ] **Step 5:** commit `feat(youtube): la question au spectateur ouvre la description`.

### Task 4: légendes des Reels

**Files:**
- Modify: `scripts/lib/culture-load.mjs` (`loadCulture` : garder `shorts` publiables de `validateArticle`)
- Modify: `scripts/lib/social.mjs` (`reelItems`, `variantReels`, `compose`)
- Test: `test/social-reels.test.mjs`

**Interfaces:**
- Consumes: `shortQuestion` (Task 1).
- Produces: chaque item `kind: 'reel'` porte `question: string` (toujours défini).

- [ ] **Step 1: tests en échec**
  - `reelItems` avec un article dont `shorts.fr.ytQuestion = 'Et vous ?'` → `item.question === 'Et vous ?'` ; sans `shorts` → `QUESTION_FALLBACK.fr` ; variante → question fixe de sa langue.
  - `compose('facebook', reel).description.split('\n\n')[2]` = la question (après titre et description) ; `compose('instagram', reel).caption` la contient juste après la tête.
  - Instagram avec une description de 3 000 caractères : la légende tronquée contient toujours la question → la placer dans `head` n'est pas possible ; tronquer la **description** de tête, pas la question (vérifier que la question est présente et que la longueur ≤ 2 200).
  - Un item `kind: 'culture'` ne contient jamais de question.
- [ ] **Step 2:** `node --test test/social-reels.test.mjs` → FAIL.
- [ ] **Step 3: implémenter.** `loadCulture` ajoute `shorts` (déjà rendu par `validateArticle`). `reelItems` : `question: shortQuestion(a.shorts?.[it.lang], it.lang)` ; `variantReels` : `question: shortQuestion(null, lang)`. `compose` : pour un Reel, insérer `item.question` après `head` sur facebook et instagram ; sur instagram, si la légende dépasse 2 200, réduire la description de tête (via `truncate`) pour que question, lien, crédits et mots-dièse tiennent.
- [ ] **Step 4:** PASS ; `node --test test/social*.test.mjs test/publication*.test.mjs` puis `npm test` et `npm run lint` (0 erreur, 3 avertissements connus).
- [ ] **Step 5:** commit `feat(reels): la question au spectateur dans les légendes Facebook et Instagram`.

### Task 5: vérification réelle et PR

- [ ] **Step 1:** `node video/scripts/describe.mjs komitas fr` (ou l'équivalent qu'il accepte) → la description commence par la question fixe ; montrer la sortie.
- [ ] **Step 2:** `node --env-file=.env scripts/social-post.mjs test --channel instagram-ch --item reel:komitas` **sans `--yes`** (aperçu, rien n'est publié) → la légende contient la question fixe ; montrer la sortie. Si la commande publierait sans `--yes`, sauter l'étape et composer l'aperçu par un `node -e` sur `compose`.
- [ ] **Step 3:** `git push -u origin culture/question-shorts` ; `gh pr create` en français (résumé, les 7 questions fixes à relire, ce qui ne change pas), terminé par `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
