# Images mal cadrées et images floues — design court

Date : 3 décembre 2026. Petit changement (deux causes distinctes, un chantier).

## Intention

Nareg constate, sur PC et sur iPhone, des images **mal recadrées** (titre
d'affiche coupé sur la grande carte « À la une », portrait réduit du front au
nez en tête d'article) et des images **floues** (cartes du fil sur le .org).
Le but : qu'aucune image ne perde son information utile (texte incrusté,
visage) et qu'aucune ne soit agrandie au-delà de sa résolution réelle.

## Constats (mesurés le 3 déc. sur `origin/main`)

**Recadrage** — tout vient de `object-fit: cover` centré sur des cadres fixes :

- `.une__media` (16/9 ; la carte de tête prend une hauteur variable sur
  ordinateur) : l'affiche d'ArménieInfo.tv perd la moitié de son titre.
- `.article__figure img` (`max-height: 28rem` + `cover`) : un portrait vertical
  est forcé à l'horizontale, coupé au centre.

**Flou** — ce n'est pas le CSS, ce sont les URL que les scrapers stockent :

| Source | Stocké | Disponible | Part du flux |
|---|---|---|---|
| sport.news.am / style.news.am | `/static/news/s/` : 215×148 et 340×230 | `/static/news/b/` : 623–700 px de large | 60 / 300 cartes news.am |
| Asbarez (en) | taille WordPress `medium` 300×200 (`medium_large` absent) | original `source_url`, ~576 px | ~69 / 120 cartes |
| ArmRadio | ~40 / 209 en 300 px | à vérifier dans le module (même logique WordPress) | |

Les autres sources livrent 768 px ou plus (news.am principal 1600, CivilNet
976, Armenpress jusqu'à 6000×4000 — net, mais 4,9 Mo : hors sujet ici, à noter).

## Approches considérées

1. **Image entière + fond flouté d'elle-même** (`contain` sur un double
   décoratif `aria-hidden` en `cover` + `blur`) : rien n'est coupé.
2. **Coupe conservée, visée vers le haut** (`object-position: 50% 25%`) : les
   visages restent, le texte incrusté non.
3. **Hauteur libre** : rejetée, la grille de l'accueil façon RTS deviendrait
   irrégulière à chaque instantané.

**Choix (validé par Nareg)** : 1 pour la carte de tête `.une__card--lead` et
`.article__figure` ; 2 pour toutes les vignettes en `cover` (cartes
secondaires, vignettes 88 px, cases Culture, Instagram, Facebook, agenda,
`culture-thumb`).

Pour le flou, une seule voie raisonnable : **corriger l'URL à la source**
(un agrandissement CSS ne rend pas des pixels absents ; un proxy
d'agrandissement serait une infrastructure de plus pour rien).

## Le design

- **CSS** (`global.css`) : `.une__card--lead .une__media img` et
  `.article__figure img` passent en `object-fit: contain` au-dessus d'un
  second `<img>` identique (même URL, donc déjà en cache), `aria-hidden`,
  `alt=""`, `cover`, `filter: blur(…) brightness(…)`, légèrement agrandi pour
  masquer le bord transparent du flou. Le zoom au survol ne s'applique plus au
  premier plan de la carte de tête. `.article__figure` garde sa hauteur
  maximale, mais l'image n'y est plus coupée.
- **Vignettes** : `object-position: 50% 25%` sur les sélecteurs `cover`
  listés ci-dessus.
- **Composants** : `UneGrid.jsx` (carte de tête) et le composant qui rend
  `.article__figure` ajoutent le double décoratif. Rendu identique au
  prérendu et au montage (aucune dépendance à l'écran), donc sans risque
  d'hydratation.
- **Scrapers** (skill `toucher-une-source` à lire avant) :
  - `newsam.mjs` `legacyImage` : `/s/` → `/b/` (200 vérifié sur sport et
    style ; le format `/b/` est parfois vertical — c'est la coupe visée vers le
    haut qui le cadre).
  - `asbarez.mjs` `embeddedImage` : préférer `large`, puis `source_url`
    (l'original), avant `medium`.
  - ArmRadio : même vérification de l'ordre des tailles WordPress.
  - Les instantanés déjà stockés se renouvellent au fil des scrapes horaires ;
    pas de réécriture de `news.json` à la main.

## Hors sujet

Le poids des images Armenpress (4,9 Mo pour une vignette) — à traiter à part.

## Vérification

Skill `verifier-le-rendu` : téléphone et ordinateur, jour et nuit, carte de
tête avec une affiche à texte et avec un portrait, page article avec un
portrait ; `npm test`, `npm run lint`, `npm run build` + `check`,
`npm run hydration-check`. Scrapers : lancer les modules modifiés en local et
mesurer la largeur réelle des nouvelles URL.

## Laissé au constructeur

Valeurs exactes du flou et de l'assombrissement (lisibles dans les deux
thèmes) ; le pourcentage vertical de `object-position` si 25 % coupe mal sur
les cas réels.
