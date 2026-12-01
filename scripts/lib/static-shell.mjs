// La coquille HTML des pages statiques (brève, Culture) : même feuille CSS
// hachée, theme-init.js, balises GA et Cloudflare de la vitrine, et une nav
// commune. Une seule copie — deux coquilles divergeraient (nav, balises).
import { LANGS, LANG_SWITCH_LABEL, langPath, orderLangsFor } from '../../sites.config.js'
import { BRIEF_STRINGS } from '../../src/briefStrings.js'
import { navLinks } from '../../src/navLinks.js'
import { beaconTag, gaTag } from './site-meta.mjs'
import { esc } from './culture-markdown.mjs'

export { esc }

// Le sélecteur de langue, le même que celui de l'accueil (Nav.jsx, classe
// .lang) : un lien par langue, la langue du domaine en tête. `langHrefs` donne, par
// langue, la page VISÉE — la même page dans l'autre langue si elle existe,
// sinon l'index de la section : jamais un lien vers un 404.
function langSwitch(siteId, lang, langHrefs) {
  if (!langHrefs) return ''
  const links = orderLangsFor(siteId, LANGS)
    .map(
      (l) =>
        `<a href="${langHrefs[l.code]}" hreflang="${l.code}" lang="${l.code}" title="${esc(l.name)}"${l.code === lang ? ' aria-current="page"' : ''}>${esc(l.label)}</a>`,
    )
    .join('')
  const label = esc(LANG_SWITCH_LABEL[lang])
  const current = esc(LANGS.find((l) => l.code === lang).label)
  // Replié comme dans Nav.jsx (mêmes classes) ; public/static-nav.js l'ouvre.
  return `<div class="lang-fold" data-lang-fold="">
            <button type="button" class="lang-fold__toggle" aria-expanded="false" aria-controls="nav-lang" aria-label="${label} (${current})"><span lang="${lang}">${current}</span></button>
            <div class="lang-fold__panel" id="nav-lang"><div class="lang" role="group" aria-label="${label}">${links}</div></div>
          </div>`
}

// Le bouton « Radio en direct », le même que celui de Nav.jsx (mêmes classes,
// même attribut) : la radio permanente l'écoute par délégation sur document,
// donc il n'a besoin d'aucun script propre à la page.
function radioButton(label) {
  const l = esc(label)
  return `<button type="button" class="nav__radio" data-radio-toggle="" aria-pressed="false" aria-label="${l}" title="${l}"><span class="nav__radio-dot" aria-hidden="true"></span><span class="nav__radio-label" aria-hidden="true">${l}</span><svg class="nav__radio-icon" viewBox="0 0 12 12" aria-hidden="true"><path class="nav__radio-play" d="M3 1.5v9l7.5-4.5z"></path><path class="nav__radio-pause" d="M2.5 1.5H5v9H2.5zM7 1.5h2.5v9H7z"></path></svg></button>`
}

// La barre radio et ses deux conteneurs, comme dans index.html : la vue React
// (#radio-bar-ui) et les <audio> du moteur (#radio-bar-audio), que React ne
// possède pas. scripts/check-build.mjs exige exactement cette coque.
export const RADIO_BAR = '<div id="radio-bar"><div id="radio-bar-ui"></div><div id="radio-bar-audio"></div></div>'

// Les scripts délégués sur `document` (rien ne s'y attache à un élément) :
// chargés sur TOUTES les pages qui portent la coque, React comprises
// (index.html). Une page arrivée par la navigation sans rechargement
// (src/softnav.js) ne réexécute aucun <script> : ceux dont elle a besoin
// doivent déjà tourner. Ailleurs, ils ne trouvent rien et ne font rien.
export const DELEGATED_SCRIPTS = ['/share.js', '/culture-keys.js', '/static-nav.js']

// La coque des pages statiques. `jsHref` est le script module du build (lu
// dans index.html par jsHrefFrom) : il monte la barre radio dans #radio-bar et
// démarre la navigation sans rechargement — `data-softnav` sur <html> dit à
// cette navigation que la page peut être servie par échange de contenu. Les
// trois vont ensemble : sans `jsHref` (un test qui ne bâtit rien), ni
// data-softnav ni #radio-bar — une page annoncée échangeable sans le script qui
// fait jouer la radio n'aurait pas de barre en arrivée directe, et la marge
// basse réservée pour elle resterait vide. scripts/check-build.mjs exige les
// trois sur chaque page bâtie. La 404, les cartes lien*.html et /play/ ne
// passent pas par ici et ne les portent pas.
//
// `current` : la section de la barre que la page représente ('culture',
// 'news', 'agenda'), marquée comme dans Nav.jsx — aria-current="page" si la
// page EST cette section (`currentPage`), "true" si elle en est une sous-page
// (un article, une rubrique, un pays).
export function pageShell({ siteId, lang, head, cssHref, jsHref = null, body, langHrefs = null, current = null, currentPage = false }) {
  const s = BRIEF_STRINGS[lang]
  // La MÊME liste, dans le même ordre, que la barre de l'accueil
  // (src/navLinks.js) ; la marque ramène à l'accueil de la langue — pas de
  // lien « Accueil » en plus.
  const mark = currentPage ? 'page' : 'true'
  const nav = navLinks(lang)
    .map(([href, label, target]) => `<a href="${href}"${target === current ? ` aria-current="${mark}"` : ''}>${esc(label)}</a>`)
    .join('')
  return `<!doctype html>
<html lang="${lang}"${jsHref ? ' data-softnav' : ''}>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#100f0d" />
    ${head}
    ${gaTag(siteId)}
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="icon" href="/favicon.ico" sizes="48x48" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <script src="/theme-init.js"></script>
    <link rel="stylesheet" href="${cssHref}">
    ${jsHref ? `<script type="module" crossorigin src="${jsHref}"></script>` : ''}
  </head>
  <body class="brief-body">
    <header class="brief-nav">
      <div class="container brief-nav__inner">
        <a class="brief-nav__brand" href="${langPath(siteId, lang)}">${esc(s.brand)}</a>
        <nav class="brief-nav__links">${nav}</nav>
        <div class="brief-nav__tools">
          ${radioButton(s.radioLive)}
          <button type="button" class="theme-toggle" data-theme-toggle="" aria-label="${esc(s.theme)}" title="${esc(s.theme)}"></button>
          ${langSwitch(siteId, lang, langHrefs)}
        </div>
      </div>
    </header>
${body}
    ${jsHref ? RADIO_BAR : ''}
    ${DELEGATED_SCRIPTS.map((src) => `<script src="${src}" defer></script>`).join('')}
    ${beaconTag(siteId)}
  </body>
</html>
`
}
