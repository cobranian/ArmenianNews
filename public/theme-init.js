// Apply the saved day/night theme before paint to avoid a flash.
// External (not inline) so the Content-Security-Policy can use script-src 'self'
// without allowing arbitrary inline scripts.
try {
  var t = localStorage.getItem('theme')
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t
} catch {
  /* no localStorage (private mode, blocked cookies) — keep the default theme */
}

// Firefox Android annonce une zone sûre en bas (la hauteur de la barre de navigation) alors que sa fenêtre
// s'arrête déjà au-dessus : les barres fixes laissaient 48 px vides sous elles (mesuré le 2026-12-21,
// Firefox 162). On l'annule (html.no-safe-b, global.css) tant que la fenêtre ne va pas jusqu'au bas de l'écran.
try {
  if (window.CSS && CSS.supports('-moz-appearance', 'none') && /Android/.test(navigator.userAgent)) {
    var probe = document.createElement('div')
    probe.style.cssText = 'position:fixed;visibility:hidden;height:env(safe-area-inset-bottom,0px)'
    document.documentElement.appendChild(probe)
    var safe = probe.getBoundingClientRect().height
    probe.remove()
    if (safe > 0 && screen.height - window.outerHeight >= safe + 20) document.documentElement.classList.add('no-safe-b')
  }
} catch {
  /* mesure impossible : on garde la zone sûre annoncée */
}

// Signale que JavaScript tourne : les blocs « révélés au défilement » ne sont
// masqués que sous html.js (global.css). Posé ici, avant le premier affichage
// et hors de la racine React, pour ne créer aucun écart d'hydratation.
document.documentElement.classList.add('js')
