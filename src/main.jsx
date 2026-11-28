import React from 'react'
import ReactDOM from 'react-dom/client'
import { LanguageProvider } from './i18n.jsx'
import { RadioBar } from './components/RadioBar.jsx'
import { PRERENDERING } from './renderClock.js'
import { startSoftnav } from './softnav.js'
import './styles/global.css'

// La COQUE de toutes les pages qui portent html[data-softnav] — les vues React
// comme les pages statiques (scripts/lib/static-shell.mjs) : la barre radio,
// la navigation sans rechargement, et l'application React quand la page a un
// #root. L'App vit dans un morceau à part (src/mountApp.js), chargé seulement
// là où il sert.
const loadApp = () => import('./mountApp.js')
const root = document.getElementById('root')

// Une page prérendue (npm run prerender) arrive avec son HTML : React le
// REPREND au lieu de le jeter. Avec createRoot, le navigateur n'affichait rien
// tant que React n'avait pas refait toute la page — premier affichage observé
// 1 478 ms contre 233 ms sans JavaScript, LCP simulé mobile 9,9 s contre 2,3 s
// (Lighthouse, 17 octobre 2026). Une page non prérendue (npm run dev, build
// brut) a une racine vide : createRoot, comme avant.
//
// L'hydratation n'est un gain que si le premier rendu client produit EXACTEMENT
// le HTML cuit : au moindre texte divergent, React 18 abandonne et refait toute
// la racine — on retombe sur l'ancien coût. Tout ce qui varie entre le prérendu
// et la visite (l'heure, le thème, la largeur d'écran) doit donc attendre le
// montage : voir src/renderClock.js.
if (PRERENDERING) {
  // Le prérendu (scripts/prerender.mjs) ne photographie plus la page montée :
  // ce DOM-là a déjà subi les effets (classes posées, états mis à jour) et
  // perd les séparateurs <!-- --> entre textes voisins — deux raisons pour que
  // l'hydratation diverge. renderToString produit exactement le premier rendu
  // qu'hydrateRoot attend. Ni barre radio ni navigation : on ne cuit que #root.
  loadApp().then(({ prerender }) => prerender(root))
} else {
  // Un morceau App qui ne se charge pas (réseau coupé, déploiement entre deux
  // requêtes) laisse la page prérendue lisible : on le dit, sans rejet non
  // traité. La navigation suivante retentera le chargement.
  const app = root
    ? loadApp()
        .then(({ mount }) => mount(root, { hydrate: root.hasChildNodes() }))
        .catch((err) => {
          console.warn('[app] montage impossible :', err?.message ?? err)
          return null
        })
    : null

  // La barre radio permanente : une SECONDE racine, dans #radio-bar, hors de
  // #root. Jamais prérendue ni hydratée — createRoot, côté client seulement.
  // Le moteur radio qu'elle construit attache ses deux <audio> sous
  // #radio-bar : la navigation sans rechargement n'y touche jamais, ils
  // survivent donc à tout ce qui arrive à la page.
  const bar = document.getElementById('radio-bar')
  if (bar) {
    ReactDOM.createRoot(bar).render(
      <React.StrictMode>
        <LanguageProvider>
          <RadioBar />
        </LanguageProvider>
      </React.StrictMode>,
    )
  }

  // La navigation sans rechargement : seulement sur une page qui porte la
  // coque entière (data-softnav ET #radio-bar).
  if (bar && document.documentElement.hasAttribute('data-softnav')) {
    startSoftnav({
      app,
      mount: (el) => loadApp().then(({ mount }) => mount(el)),
    })
  }
}
