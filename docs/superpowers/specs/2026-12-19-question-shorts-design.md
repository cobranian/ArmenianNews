# Une question au spectateur sous chaque Short Culture — design

Date : 19 décembre 2026. Demande de Nareg.

## Intention

Chaque Short Culture publié doit inviter le spectateur à **commenter**, par une
question. Aujourd'hui seuls les mots-dièse sont automatiques (titre et
description YouTube, légendes des Reels) ; la question n'a été posée qu'une
fois, à la main, pour Komitas (10 déc. : commentaire épinglé sur fr, tête de
description sur les six autres chaînes — l'épinglage exige un téléphone validé
que ces chaînes n'ont pas).

## Objectifs

- Une **question propre au sujet** pour chaque nouveau Short, rédigée avec le
  reste du Short, traduite dans les 7 langues, relue dans la PR Culture.
- Une **question fixe** par langue quand le Short n'a pas la sienne — elle
  couvre dès le départ le catalogue des Reels (161 vidéos, une par jour et par
  compte).
- Où elle paraît : **en tête de la description YouTube** et **dans la légende
  des Reels** (Facebook, Instagram).

## Non-objectifs

- Rien dans la vidéo elle-même (ni écran final, ni voix) : le décrochage en fin
  de Short est déjà mesuré (« Abonnez-vous », 1er déc.).
- Pas de commentaire posté ni épinglé par l'API.
- Les descriptions des Shorts **déjà en ligne** sur YouTube ne sont pas
  retouchées (chantier à part, s'il est demandé un jour).
- Les publications d'**articles** (non-Reels) ne changent pas.

## Anti-objectifs

- Une question de quiz qui affirme un fait : elle échapperait à la relecture
  des faits. La question invite à un souvenir ou un avis (« Quel chant de
  Komitas vous a fait connaître la musique arménienne ? »).
- Déclarer périmés les Shorts existants : ajouter le champ ne doit changer ni
  l'empreinte (`shortHash`) d'un Short qui n'en a pas, ni faire refaire une
  traduction ou une vidéo.

## Approches considérées

1. **Question propre au sujet seule** — la plus engageante, mais le catalogue
   existant n'en aurait aucune.
2. **Question fixe seule** — immédiate, sans relecture, mais générique.
3. **Les deux (choisie par Nareg)** — propre au sujet quand elle existe,
   fixe sinon.

Écartée d'emblée : une question générée à la publication, sans relecture.

## Ce qui est décidé

- Nouveau champ texte **facultatif** du Short, `ytQuestion`
  (`src/data/culture/<slug>/short.<lang>.json`), dans le brouillon Gemini
  (consigne : une phrase, souvenir ou avis, se termine par une invitation à
  commenter, aucune URL, aucun nombre absent de l'article — les gardes
  existantes de `validateShort` s'y appliquent).
- Traduit avec le reste (`culture-short-translate`, prompt de traduction),
  affiché dans la PR Culture à côté de la description YouTube.
- `QUESTION_FIXE` par langue (7 langues) dans un module pur, repli quand
  `ytQuestion` est absent.
- Description YouTube (`youtubeMeta`) : la question **en première ligne**, puis
  une ligne vide, puis le chapeau actuel.
- Légende des Reels (`social.mjs`, Facebook et Instagram) : la question juste
  après le texte de tête.

## Laissé au constructeur

- Le libellé exact des sept questions fixes (relu par Nareg dans la PR).
- La façon dont un Reel retrouve la question de son Short (lecture de
  `short.<lang>.json` au moment de composer l'envoi, ou recopie dans
  `reels.json`).
- `shortHash` : n'inclure `ytQuestion` que s'il est présent, pour garder
  l'empreinte des Shorts existants (test à l'appui).
- Les tests : description avec et sans question, légendes Reel fb/ig, hash
  inchangé sans le champ, validation (URL, nombres, longueur).
