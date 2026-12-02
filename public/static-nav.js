// L'en-tête des pages statiques (scripts/lib/static-shell.mjs) : le bouton
// jour / nuit et le sélecteur de langue replié. Les pages React ont les leurs
// (Nav.jsx), sans data-theme-toggle ni data-lang-fold : rien n'est géré deux fois.
//
// Délégué sur `document` et chargé sur TOUTES les pages (index.html compris) :
// la navigation sans rechargement ne réexécute aucun <script>.
// Fichier à part : la CSP est en script-src 'self' sans 'unsafe-inline'.

function setFold(fold, open) {
  fold.classList.toggle('is-open', open)
  var btn = fold.querySelector('.lang-fold__toggle')
  btn.setAttribute('aria-expanded', String(open))
  return btn
}

function openFolds() {
  return document.querySelectorAll('[data-lang-fold].is-open')
}

document.addEventListener('click', function (e) {
  if (e.target.closest('[data-theme-toggle]')) {
    var root = document.documentElement
    var next = root.dataset.theme === 'light' ? 'dark' : 'light'
    root.dataset.theme = next
    try {
      localStorage.setItem('theme', next)
    } catch {
      /* stockage bloqué : le thème vaut pour cette page */
    }
  }
  var fold = e.target.closest('[data-lang-fold]')
  if (fold && e.target.closest('[data-lang-fold] .lang-fold__toggle')) {
    setFold(fold, !fold.classList.contains('is-open'))
  } else if (!fold) {
    openFolds().forEach(function (f) {
      setFold(f, false)
    })
  }
})

document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return
  openFolds().forEach(function (f) {
    setFold(f, false).focus()
  })
})
