// L'en-tête des pages statiques (Culture, résumés, brève) : le même bouton
// jour / nuit et le même sélecteur de langue replié que l'accueil (Nav.jsx),
// animés par public/static-nav.js. Le script est joué ici contre un faux
// document : un bouton sans gestionnaire ne ferait rien, sans aucune erreur.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pageShell } from '../scripts/lib/static-shell.mjs'
import { CULTURE_STRINGS } from '../src/cultureStrings.js'
import { BRIEF_STRINGS } from '../src/briefStrings.js'
import { ALL_LANGS } from '../sites.config.js'

const lire = (p) => readFileSync(new URL(p, import.meta.url), 'utf-8')
const langHrefs = Object.fromEntries(ALL_LANGS.map((l) => [l, `/${l}/`]))
const page = (lang = 'fr') => pageShell({ siteId: 'ch', lang, head: '', cssHref: '/x.css', body: '', langHrefs })

test('coque statique : bouton de thème, langues repliées, script délégué chargé partout', () => {
  const html = page()
  assert.match(html, /<button type="button" class="theme-toggle[^"]*" data-theme-toggle="" aria-label="Mode jour \/ nuit"/)
  assert.match(html, /<div class="lang-fold" data-lang-fold="">\s*<button type="button" class="lang-fold__toggle" aria-expanded="false" aria-controls="nav-lang"[^>]*><span lang="fr">FR<\/span>/)
  assert.match(html, /<div class="lang-fold__panel" id="nav-lang"><div class="lang"/)
  assert.ok(html.includes('<script src="/static-nav.js" defer></script>'))
  assert.ok(lire('../index.html').includes('<script src="/static-nav.js" defer></script>'))
  for (const l of ALL_LANGS) assert.ok(BRIEF_STRINGS[l].theme, l)
})

// Un faux document minimal : des gestionnaires, une classe, un bouton.
function run() {
  const on = {}
  const store = {}
  const root = { dataset: {} }
  const cls = new Set()
  const btn = { attrs: {}, focused: 0, setAttribute: (k, v) => (btn.attrs[k] = v), focus: () => btn.focused++ }
  const fold = { classList: { toggle: (c, v) => (v ? cls.add(c) : cls.delete(c)), contains: (c) => cls.has(c) }, querySelector: () => btn }
  const document = {
    documentElement: root,
    addEventListener: (t, f) => (on[t] = f),
    querySelectorAll: () => (cls.has('is-open') ? [fold] : []),
  }
  new Function('document', 'localStorage', lire('../public/static-nav.js'))(document, { setItem: (k, v) => (store[k] = v) })
  const target = (map) => ({ closest: (s) => map[s] ?? null })
  return { on, store, root, cls, btn, fold, target }
}

test('thème : le clic bascule, enregistre, et le thème par défaut est la nuit', () => {
  const r = run()
  const click = () => r.on.click({ target: r.target({ '[data-theme-toggle]': {} }) })
  click()
  assert.equal(r.root.dataset.theme, 'light')
  assert.equal(r.store.theme, 'light')
  click()
  assert.equal(r.root.dataset.theme, 'dark')
})

test('langues : le bouton ouvre, Échap ferme et rend le focus, un clic ailleurs ferme', () => {
  const r = run()
  const open = () => r.on.click({ target: r.target({ '[data-lang-fold] .lang-fold__toggle': {}, '[data-lang-fold]': r.fold }) })
  open()
  assert.ok(r.cls.has('is-open'))
  assert.equal(r.btn.attrs['aria-expanded'], 'true')
  r.on.keydown({ key: 'Escape' })
  assert.ok(!r.cls.has('is-open'))
  assert.equal(r.btn.focused, 1)
  open()
  r.on.click({ target: r.target({}) })
  assert.ok(!r.cls.has('is-open'))
  assert.equal(r.btn.focused, 1, 'un clic ailleurs ne vole pas le focus')
})

test('Nav.jsx : Échap et le clic ailleurs ferment aussi le menu des langues', () => {
  const src = lire('../src/components/Nav.jsx')
  assert.match(src, /e\.key !== 'Escape'/)
  assert.match(src, /addEventListener\('pointerdown'/)
})

// Demande de Nareg (1er déc. 2026) : la mention ne cite plus l'outil, dans
// aucune langue — un libellé oublié ne se verrait que sous sa langue.
test('mention sous un article Culture : pas d’outil d’IA, dans les sept langues', () => {
  for (const l of ALL_LANGS) assert.doesNotMatch(CULTURE_STRINGS[l].aiNote, /\bIA\b|\bAI\b|\bKI\b|KI-|ИИ|բանական/, l)
})

// La barre des rubriques d'un article s'affiche comme celle de l'index : toute
// la largeur du site, une seule rangée. Seul le texte reste en colonne.
test('article Culture et résumé : la colonne de lecture ne bride pas la barre des rubriques', () => {
  const css = lire('../src/styles/global.css')
  assert.match(css, /\.culture > :not\(\.rubricbar\),\s*\.article > :not\(\.rubricbar\) \{/)
  for (const [, regle] of css.matchAll(/^\.(?:culture|article)(?:,\n\.article)? \{([^}]*)\}/gm)) assert.doesNotMatch(regle, /max-width/)
  assert.match(css.match(/^\.culture__video-frame \{[^}]*\}/m)[0], /margin-inline: auto/)
})
