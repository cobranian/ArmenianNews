// Le montage de l'application React dans #root — chargé à part par main.jsx
// (import dynamique) : une page statique (Culture, brève, résumé, agenda par
// pays) n'a pas de #root et ne télécharge jamais ce morceau.
//
// Trois façons de monter, une par moment de la vie d'une page :
//
//   - prerender(el)        le navigateur du build (scripts/prerender.mjs) :
//                          renderToString, exactement le premier rendu
//                          qu'hydrateRoot attendra (voir main.jsx) ;
//   - mount(el, {hydrate}) le PREMIER document, prérendu : hydrateRoot reprend
//                          le HTML cuit, au moindre écart React refait tout en
//                          silence (CLAUDE.md, « Le HTML prérendu est HYDRATÉ »);
//   - mount(el)            une page atteinte par la navigation sans
//                          rechargement (src/softnav.js) : createRoot sur un
//                          conteneur NEUF. Pas d'hydratation : l'instant cuit
//                          dans data-now n'est pas celui qu'a lu renderClock.js
//                          au chargement du document, et le HTML divergerait.
//                          Le rendu est synchrone (flushSync) pour que softnav
//                          puisse défiler et poser le focus juste après.
//
// mount rend une fonction de démontage : softnav démonte l'App avant chaque
// échange de contenu. Langue, vue et rubrique sont relues à chaque montage
// (LanguageProvider, App, Nav lisent location au montage ; softnav a déjà
// poussé l'URL de la page visée).
//
// Fichier .js sans JSX : createElement, comme le ferait le compilateur.
import { StrictMode, createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, hydrateRoot } from 'react-dom/client'
import App from './App.jsx'
import { LanguageProvider } from './i18n.jsx'
import { freshMount } from './renderClock.js'

const tree = () => createElement(StrictMode, null, createElement(LanguageProvider, null, createElement(App)))

export function mount(el, { hydrate = false } = {}) {
  let root
  if (hydrate) {
    // `onRecoverableError` est la seule trace d'un écart en production, et
    // scripts/hydration-check.mjs la compte.
    root = hydrateRoot(el, tree(), {
      onRecoverableError(error) {
        console.warn('[hydratation]', error?.message ?? error)
      },
    })
  } else {
    // Ce montage est un premier rendu à lui seul : vrai thème, heure réelle
    // (src/renderClock.js) — sinon Nav partirait en thème sombre et l'âge des
    // dépêches à l'heure du premier document, puis sauteraient au montage.
    freshMount()
    root = createRoot(el)
    flushSync(() => root.render(tree()))
  }
  return () => root.unmount()
}

export async function prerender(el) {
  // Import dynamique : un chunk à part, que seul le navigateur du build
  // télécharge.
  const { renderToString } = await import('react-dom/server')
  el.innerHTML = renderToString(tree())
  document.documentElement.dataset.prerendered = 'ok'
}
