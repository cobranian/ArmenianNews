# Glissement de la visionneuse — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** glisser le doigt à gauche / à droite sur la visionneuse (`Lightbox.jsx`) change d'image, l'image suivant le doigt.

**Architecture:** décisions du geste dans un module plat `src/swipe.js` (testé par Node, comme `src/zoomMath.js`) ; `Lightbox.jsx` branche des Pointer Events sur `.lb__stage` et pose transform/opacité par ref (pas de rendu React par mouvement).

**Tech Stack:** React 18, Pointer Events, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-06-glissement-visionneuse-design.md`

## Global Constraints

- Verrou d'axe : |dx| > 10 px et |dx| > |dy| ; seuil 50 px ou vitesse > 0,4 px/ms.
- Doigt vers la gauche (dx < 0) = image suivante (`go(1)`), vers la droite = précédente.
- `prefers-reduced-motion: reduce` : changement net, sans translation.
- Hors repos, le style inline de `.lb__stage` doit être VIDÉ (`''`), pas `translateX(0)` : un transform fait de la scène le bloc conteneur du `.lb__close` fixe sur ordinateur.
- Aucun export non-composant dans un `.jsx` (lint `react-refresh`).

## Review Focus

- Geste vertical sur la fiche agenda au résumé déplié → la fiche défile, l'image ne bouge pas.
- Toucher franc sur l'image → le zoom s'ouvre ; glissement qui finit sur l'image → le zoom NE s'ouvre PAS.
- Glissement qui finit sur « Voir la publication » / un bouton de partage → le lien ne part pas.
- Un seul item (`n === 1`) → aucun déplacement.
- Fin du geste en plein milieu d'une animation (double glissement rapide) → pas d'image sautée ni de scène restée décalée.

---

### Task 1: module `src/swipe.js`

**Files:** Create `src/swipe.js`, `test/swipe.test.mjs`

**Interfaces — Produces:**
- `SWIPE_LOCK_PX = 10`, `SWIPE_PX = 50`, `SWIPE_VELOCITY = 0.4`
- `axisLock(dx: number, dy: number): 'x' | 'y' | null` — null tant que |dx| et |dy| ≤ 10 ; 'x' si |dx| > |dy|, sinon 'y'.
- `swipeStep(dx: number, ms: number): -1 | 0 | 1` — 1 (suivante) si dx < 0 et (|dx| > 50 ou |dx|/ms > 0,4), -1 symétrique, sinon 0. `ms ≤ 0` → vitesse ignorée.
- `dragOpacity(dx: number, width: number): number` — 1 − 0,5 × min(|dx|/width, 1).

- [ ] Tests : `axisLock(5,3)` null ; `axisLock(12,3)` 'x' ; `axisLock(8,20)` 'y' ; `axisLock(-15,-15)` 'y' (égalité = vertical) ; `swipeStep(-60,1000)` 1 ; `swipeStep(60,1000)` -1 ; `swipeStep(-30,1000)` 0 ; `swipeStep(-30,50)` 1 (vitesse 0,6) ; `swipeStep(-30,0)` 0 ; `dragOpacity(0,400)` 1 ; `dragOpacity(200,400)` 0.75 ; `dragOpacity(-800,400)` 0.5.
- [ ] `node --test test/swipe.test.mjs` → échoue (module absent) ; implémenter ; → passe.
- [ ] Commit.

### Task 2: branchement dans la Lightbox

**Files:** Modify `src/components/Lightbox.jsx`, `src/styles/global.css` (règle `.lb__stage`) ; Create `test/swipe-wiring.test.mjs`

**Interfaces — Consumes:** Task 1.

- [ ] Tests (lecture des sources, style `zoom-wiring.test.mjs`) : Lightbox importe `axisLock, swipeStep, dragOpacity` depuis `'../swipe.js'` ; porte `onPointerDown` et `onClickCapture` sur `.lb__stage` ; la remise au repos écrit `style.transform = ''` ; teste `prefers-reduced-motion` ; `<img className="lb__img"` porte `draggable={false}` ; la règle CSS `.lb__stage {` contient `touch-action: pan-y`.
- [ ] Implémenter : pointerdown (un pointeur, `n > 1`, pas pendant une animation) mémorise départ + temps ; pointermove → `axisLock` ; à 'x' : `setPointerCapture`, `translateX(dx)` + `dragOpacity`, sans transition ; 'y' : on abandonne. pointerup : `swipeStep` ; ≠ 0 → sortie 180 ms vers ∓largeur, puis `go(step)`, entrée depuis ±30 % de la largeur en 220 ms, puis styles vidés ; 0 → retour 180 ms puis vidés. pointercancel → retour. Après un geste verrouillé en 'x', `onClickCapture` avale le clic suivant (preventDefault + stopPropagation). Réduit : `go(step)` direct.
- [ ] `npm test`, `npm run lint` (0 erreur, 3 avertissements) → OK.
- [ ] Vérif rendu (skill `verifier-le-rendu`) : build + Puppeteer viewport 390×844 `hasTouch`, ouvrir une carte agenda et une tuile Instagram, glisser par `Input.dispatchTouchEvent` : compteur 1/N → 2/N, retour arrière, petit geste = pas de changement, geste vertical = pas de changement, toucher = zoom ouvert.
- [ ] Commit, PR.
