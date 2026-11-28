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
  return `<div class="lang" role="group" aria-label="${esc(LANG_SWITCH_LABEL[lang])}">${links}</div>`
}

// Le bouton « Radio en direct », le même que celui de Nav.jsx (mêmes classes,
// même attribut) : la radio permanente l'écoute par délégation sur document,
// donc il n'a besoin d'aucun script propre à la page.
function radioButton(label) {
  const l = esc(label)
  return `<button type="button" class="nav__radio" data-radio-toggle="" aria-label="${l}" title="${l}"><span class="nav__radio-dot" aria-hidden="true"></span><span class="nav__radio-label" aria-hidden="true">${l}</span><svg class="nav__radio-icon" viewBox="0 0 12 12" aria-hidden="true"><path class="nav__radio-play" d="M3 1.5v9l7.5-4.5z"></path><path class="nav__radio-pause" d="M2.5 1.5H5v9H2.5zM7 1.5h2.5v9H7z"></path></svg></button>`
}

export function pageShell({ siteId, lang, head, cssHref, body, langHrefs = null, scripts = [] }) {
  const s = BRIEF_STRINGS[lang]
  // La MÊME liste, dans le même ordre, que la barre de l'accueil
  // (src/navLinks.js) ; la marque ramène à l'accueil de la langue — pas de
  // lien « Accueil » en plus.
  const nav = navLinks(lang)
    .map(([href, label]) => `<a href="${href}">${esc(label)}</a>`)
    .join('')
  return `<!doctype html>
<html lang="${lang}">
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
  </head>
  <body class="brief-body">
    <header class="brief-nav">
      <div class="container brief-nav__inner">
        <a class="brief-nav__brand" href="${langPath(siteId, lang)}">${esc(s.brand)}</a>
        <nav class="brief-nav__links">${nav}</nav>
        <div class="brief-nav__tools">
          ${radioButton(s.radioLive)}
          ${langSwitch(siteId, lang, langHrefs)}
        </div>
      </div>
    </header>
${body}
    ${scripts.map((src) => `<script src="${src}" defer></script>`).join('')}
    ${beaconTag(siteId)}
  </body>
</html>
`
}
