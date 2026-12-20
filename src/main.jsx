import React from 'react'
import ReactDOM from 'react-dom/client'
import { LanguageProvider } from './i18n.jsx'
import { RadioBar } from './components/RadioBar.jsx'
import { PRERENDERING } from './renderClock.js'
import { engine } from './radio/engine.js'
import { startHandoff } from './radio/handoff.js'
import { SITES } from '../sites.config.js'
import { startSoftnav } from './softnav.js'
import { appChunkOf } from './softnavRules.js'
import { startShowMore } from './showMore.js'
import { startFigureError } from './figureError.js'
import { startRubricBarScroll } from './rubricBarScroll.js'
import { mountVideoIslands } from './videoIsland.js'
import { mountMusicLinks } from './music/musicLinks.js'
import './styles/global.css'

// La COQUE de toutes les pages qui portent html[data-softnav] — les vues React
// comme les pages statiques (scripts/lib/static-shell.mjs) : la barre radio,
// la navigation sans rechargement, et l'application React quand la page a un
// #root. L'App vit dans un morceau à part (src/mountApp.js), chargé seulement
// là où il sert.
//
// JAMAIS import('./mountApp.js') ici : ce morceau porte news.json, son nom
// haché change à chaque instantané, et l'écrire dans l'entrée ferait changer
// l'entrée avec lui — toutes les pages statiques à chaque déploiement, et
// sameVersion en échec à la première navigation qui suit (voir preloadApp,
// vite.config.js). Son adresse se lit dans la page : la balise data-app du
// document, ou celle de la page reçue par la navigation sans rechargement.
// `npm run dev` n'a pas de balise : le module source.
const DEV_APP = import.meta.env.DEV ? `${import.meta.env.BASE_URL}src/mountApp.js` : null
const loadApp = (href = appChunkOf(document.head.innerHTML) ?? DEV_APP) =>
  href ? import(/* @vite-ignore */ new URL(href, location.href).href) : Promise.reject(new Error('morceau App introuvable dans la page'))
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

  // La barre radio permanente : une SECONDE racine, dans #radio-bar-ui (sous
  // #radio-bar, hors de #root). Jamais prérendue ni hydratée — createRoot, côté
  // client seulement. Le moteur radio qu'elle construit range ses deux <audio>
  // dans #radio-bar-audio, à côté, que React ne possède pas : la navigation
  // sans rechargement ne touche jamais #radio-bar, ils survivent donc à tout ce
  // qui arrive à la page.
  const bar = document.getElementById('radio-bar')
  const barUi = document.getElementById('radio-bar-ui')
  if (bar && barUi) {
    ReactDOM.createRoot(barUi).render(
      <React.StrictMode>
        <LanguageProvider>
          <RadioBar />
        </LanguageProvider>
      </React.StrictMode>,
    )
    // Avant la navigation sans rechargement : elle doit lire l'adresse nettoyée.
    startHandoff({ engine, doc: document, win: window, siblings: Object.values(SITES).map((s) => s.host) })
  }

  // « Afficher plus » des pages statiques Culture : un écouteur sur document,
  // posé une fois (src/showMore.js).
  startShowMore()
  startFigureError()

  // Les barres de rubriques qui défilent sur téléphone : l'entrée courante
  // ramenée dans le champ, au chargement et après chaque navigation sans
  // rechargement (src/rubricBarScroll.js).
  startRubricBarScroll({ app })

  // La navigation sans rechargement : seulement sur une page qui porte la
  // coque entière (data-softnav ET #radio-bar). Elle (dé)monte aussi les îlots
  // vidéo des pages statiques à chaque échange ; sans elle, ils sont montés
  // une fois, ici.
  const islands = () => {
    const videos = mountVideoIslands(document)
    const music = mountMusicLinks(document)
    return () => {
      videos()
      music()
    }
  }
  if (bar && barUi && document.documentElement.hasAttribute('data-softnav')) {
    startSoftnav({
      app,
      // L'App de la page REÇUE (son morceau, lu dans son HTML) : après un
      // instantané, c'est le morceau neuf, sur les mêmes React, i18n et moteur.
      mount: (el, href) => loadApp(href ?? DEV_APP).then(({ mount }) => mount(el)),
      islands,
    })
  } else {
    islands()
  }
}
