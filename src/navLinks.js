// Les liens de la barre de navigation, dans leur ORDRE — une seule liste pour
// les deux barres du site : celle de React (Nav.jsx : accueil et vues) et
// celle des pages statiques (scripts/lib/static-shell.mjs : brève, Culture,
// agenda par pays, résumés). Deux listes avaient divergé : les pages statiques
// n'offraient ni Actualités, ni Jeux, ni Réseaux (12 nov. 2026).
//
// Module JS PLAT, sans React, parce que Node le lit au build — même raison que
// src/seo.js et src/site.js (voir CLAUDE.md, section Lint). Les libellés
// viennent de BRIEF_STRINGS (gardés égaux aux nav.* d'i18n.jsx par
// test/brief-strings.test.mjs) et de CULTURE_STRINGS.
import { pathFor, culturePath, musicPath } from '../sites.config.js'
import { BRIEF_STRINGS } from './briefStrings.js'
import { CULTURE_STRINGS } from './cultureStrings.js'

// Nouvel accueil (28 nov. 2026) : cinq PAGES, plus aucune ancre — la section
// Radio a quitté l'accueil et Actualités a sa vue. Les mêmes liens sur toutes
// les pages, accueil compris. Le troisième champ est la vue visée : Nav.jsx
// s'en sert pour marquer la page courante.
export function navLinks(lang) {
  const s = BRIEF_STRINGS[lang]
  return [
    [pathFor(lang, 'news'), s.news, 'news'],
    [culturePath(lang), CULTURE_STRINGS[lang].nav, 'culture'],
    [pathFor(lang, 'agenda'), s.agenda, 'agenda'],
    [pathFor(lang, 'radio'), s.radioNav, 'radio'],
    [musicPath(lang), s.music, 'music'],
    [pathFor(lang, 'games'), s.games, 'games'],
  ]
}
