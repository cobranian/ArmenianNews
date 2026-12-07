# Glisser d'une image à l'autre dans la visionneuse (mobile)

**Demande (6 déc. 2026).** Sur téléphone, quand une image est ouverte en grand,
passer à la précédente / suivante d'un glissement du doigt, pour tous les
carrousels — aujourd'hui seuls les boutons ‹ › et les flèches du clavier le font.

## Portée

Une seule visionneuse sert tous les carrousels d'images : `src/components/Lightbox.jsx`
(agenda de l'accueil et de `/agenda/`, murs Instagram et Don Narek). La
visionneuse vidéo (`VideoPlayer.jsx`) glisse déjà, verticalement (façon Shorts)
— hors portée.

## Approches considérées

1. **L'image suit le doigt (retenue par l'utilisateur).** Pendant le geste la
   scène (image + légende) se déplace avec le doigt et pâlit ; au lâcher elle
   sort de son côté et la suivante entre de l'autre, ou revient en place.
2. Changement au lâcher seulement — plus simple, mais rien ne répond sous le
   doigt. Écartée par l'utilisateur.
3. Vraie piste défilante avec les voisines rendues, ou une bibliothèque
   (Swiper…) — réécriture de la visionneuse ou dépendance pour un seul geste.
   Écartées (mon choix).

## Comportement

- Écoute par Pointer Events sur `.lb__stage`, un seul doigt ; souris comprise.
- **Verrou d'axe** : le geste n'est pris qu'une fois nettement horizontal
  (|dx| > 10 px et |dx| > |dy|). Vertical → rien, la fiche défile comme avant
  (résumé de l'agenda déplié). `touch-action: pan-y` sur la scène.
- Seuil : > 50 px **ou** coup rapide (> 0,4 px/ms) → `go(±1)` (boucle comme les
  flèches). Sinon retour animé en place.
- Animation : sortie ~180 ms, entrée de l'autre côté ~220 ms ; opacité liée au
  déplacement. `prefers-reduced-motion` : pas de translation, changement net.
- Un toucher franc (pas de geste) ouvre toujours le zoom ; un geste ne doit
  pas déclencher le clic du bouton zoom ni d'un lien (clic avalé après geste).
- Le zoom plein écran (`ZoomView`) n'est pas concerné : il garde son geste.
- `n === 1` : pas de glissement.

## Ajout du 7 déc. 2026 : glisser vers le haut ferme

- Geste vertical **vers le haut** (doigt ou stylet, pas la souris : un geste
  vertical à la souris sélectionne du texte) : image + légende suivent le doigt,
  le calque `.lb` pâlit ; au lâcher, > 80 px ou coup rapide (> 0,4 px/ms et
  > 30 px) → la scène monte, le calque s'efface, `onClose()`. Sinon retour.
  Vers le bas : rien. Marche aussi avec une seule image.
- Un geste né dans le **résumé déplié** (`.lb__sum`, seul élément qui défile)
  lui reste : il défile, ne ferme pas.
- `touch-action` de la scène passe de `pan-y pinch-zoom` à `pinch-zoom` : avec
  `pan-y`, le navigateur prend le vertical et envoie `pointercancel`, le geste
  n'arriverait jamais. `.lb__sum` garde `pan-y` (conteneur de défilement le
  plus proche, son `touch-action` l'emporte).
- Hors portée : `VideoPlayer.jsx`, où le vertical passe déjà d'une vidéo à
  l'autre (façon Shorts).

## Laissé au constructeur

Valeurs exactes de durée/courbe, structure du code (hook ou module pur testable).
Vérification : Puppeteer en vrai viewport mobile (`pointer: coarse`), skill
`verifier-le-rendu`, puis `npm test`, `npm run lint`.
