# Texte Gemini : clé gratuite d'abord, clé payante en débordement

Date : 21 décembre 2026. Statut : à approuver.

## Pourquoi

La facture Gemini du projet `armenie-info` est de 66,39 CHF sur 28 jours
(24 nov. – 21 déc. 2026, lu sur aistudio.google.com/spend) :

| Poste | CHF | Nature |
|---|---|---|
| Images (Nano Banana Pro) | 42,65 | unique : `backdrops-generate.mjs`, lancé à la main les 29–30 nov. |
| Texte (Gemini 3.8 Flash) | 20,47 | récurrent, ~0,40 à 0,60 par jour |
| Voix (Gemini 3.8 Flash TTS) | 3,06 | récurrent |

Le prix du texte **double le 1er janvier 2027** (0,75 → 1,50 $ en entrée,
3,75 → 7,50 $ en sortie par million de jetons, page des tarifs de Google).
Le texte passerait de ~15 à ~30 CHF par mois.

Nareg veut réduire ce coût avec des solutions gratuites, **sans baisse de
qualité**, et monter la qualité si c'est possible.

## Buts, non-buts, anti-buts

- **But** : le texte Gemini coûte le moins possible, à modèle identique.
- **But secondaire** : si le quota gratuit le permet, donner Gemini aux tâches
  que des modèles `:free` plus faibles font aujourd'hui.
- **Non-but** : les images et la voix. Elles restent sur la clé payante.
- **Anti-but** : remplacer Gemini par un modèle ouvert pour économiser. Un
  texte moins bon, même gratuit, est un échec.

## Approches considérées

- **A. Seconde clé Google sur un projet sans facturation** (retenue). L'offre
  gratuite sert le même Gemini 3.8 Flash. Chaque appel de texte essaie la clé
  gratuite ; refusée, il repart sur la clé payante. Même modèle des deux
  côtés : la qualité ne peut pas baisser, la facture ne garde que le
  débordement.
- **B. Rester payant, dépenser moins** (retenue pour le débordement de A,
  si débordement il y a) : traitement par lots (−50 %) pour le brouillon
  Culture de nuit, Flash-Lite pour les titres de/it s'il passe un essai
  comparatif.
- **C. Modèles ouverts gratuits en tête** (Groq, NVIDIA NIM, Cloudflare
  Workers AI, Cohere, OpenRouter) : écartée. Arménien moins sûr (mesuré dans
  ce dépôt), limites trop basses (Groq 100 requêtes/jour), Cohere non
  commercial, NVIDIA réservé aux essais.

Choix de Nareg (21 déc.) : **A puis B**.

## Réserves connues

- **Quota gratuit non publié.** Google renvoie à
  aistudio.google.com/rate-limit, par projet. Il se lit une fois le projet
  créé. Tout le reste en dépend.
- **Conditions de Google, Suisse.** « You may use only Paid Services when
  making API Clients available to users in the European Economic Area,
  Switzerland, or the United Kingdom. » Le site ne donne pas accès à Gemini à
  ses lecteurs ; le texte ne tranche pas ce cas. Nareg en juge.
- **Relecture humaine.** Sur l'offre gratuite, des relecteurs de Google
  peuvent lire les requêtes. Elles ne contiennent que des articles publics.

## Conception

### Étape 0 — à la main, par Nareg

Créer un projet Google **sans compte de facturation**, y créer une clé, la
poser dans le secret GitHub `GEMINI_FREE_API_KEY` et dans le `.env` local.
Lire ensuite le quota de Gemini 3.8 Flash (requêtes/minute, requêtes/jour,
jetons/minute) sur la page des limites.

### Étape 1 — la clé gratuite d'abord

Tout le texte Gemini passe déjà par `chat()` et `llmConfig()` de
`scripts/lib/culture-llm.mjs` (titres, secours des résumés, Culture, actu
vidéo, sonde du tableau de bord). Le changement tient donc dans ce module :

- `llmConfig()` : quand le point d'accès est Gemini et que
  `GEMINI_FREE_API_KEY` existe, `apiKey` est la clé gratuite et `paidKey` la
  clé payante. Sinon rien ne change.
- `chat()` : si la clé gratuite est refusée (429, 401, 403, clé invalide) et
  qu'une `paidKey` existe, **un** nouvel essai avec elle, même modèle, mêmes
  messages. Toute autre erreur suit le chemin actuel.
- Après un 429 gratuit, le reste du processus va droit à la clé payante
  (pas un aller-retour perdu par appel).
- Le résultat dit quelle clé a servi. Signe au log : `gemini : clé gratuite
  refusée (HTTP 429) → clé payante`.
- La règle existante tient : une clé Gemini ne part que vers l'hôte Gemini.

`GEMINI_FREE_API_KEY` se déclare dans chaque workflow qui porte déjà
`GEMINI_API_KEY` pour du texte (`hourly`, `articles*`, `social-check`). Un test
échoue si l'un des deux manque sans l'autre. `video.yml` (voix) n'en a pas
besoin.

Le tableau de bord épinglé gagne une ligne : part des appels servis par la
clé payante. C'est le seul moyen de voir le quota gratuit s'épuiser, puisque
rien ne casse.

### Étape 2 — mesurer une semaine

Comparer la dépense de texte sur aistudio.google.com/spend avant et après.
Deux issues :

- **Débordement nul ou négligeable** : B est inutile. Passer à l'étape 3.
- **Débordement réel** : appliquer B à la tâche qui déborde.

### Étape 3 — monter la qualité, si le quota le permet

Relever `MAX_GEMINI_PER_DAY` (40, posé parce que Gemini était payant) puis
essayer Gemini en tête pour la brève et les résumés arméniens et russes,
aujourd'hui confiés aux `:free`. Chaque bascule est son propre changement,
jugé par Nareg sur des textes réels côte à côte.

## Laissé au réalisateur

- La forme exacte du compteur du tableau de bord.
- Le seuil qui dit « débordement réel » à l'étape 2.
- La mise à jour des mémos : ligne de `CLAUDE.md` sur le piège muet (quota
  gratuit épuisé = facture qui remonte sans erreur), en retirant un piège
  périmé.
