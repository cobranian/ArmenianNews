// Les règles de la navigation sans rechargement (src/softnav.js), sans DOM —
// testées par test/softnav.test.mjs. Module JS plat : scripts/lib/brief-pages.mjs
// y lit aussi les deux fichiers de Vite (assetsOf) au build.

// Un clic qu'on peut servir sans recharger le document : un lien de PAGE du
// même site (chemin à slash final — jamais feed.xml, lien.html ni un fichier),
// hors des jeux (/play/ est une autre application), sans target ni download,
// au bouton principal sans modificateur (Ctrl-, ⌘-, Maj-clic : nouvel onglet
// ou fenêtre, l'affaire du navigateur), et qui n'est pas une simple ancre de
// la page courante (le navigateur défile très bien seul). `sameDoc` permet à
// l'appelant de le déclarer lui-même.
export function eligible({ href, base, target = '', download = false, button = 0, mods = false, sameDoc = false }) {
  if (button !== 0 || mods || download || sameDoc) return false
  if (target && target.toLowerCase() !== '_self') return false
  let to, from
  try {
    to = new URL(href, base)
    from = new URL(base)
  } catch {
    return false
  }
  if (to.origin !== from.origin) return false
  if (!to.pathname.endsWith('/')) return false
  if (to.pathname === '/play/' || to.pathname.startsWith('/play/')) return false
  if (to.hash && to.pathname === from.pathname && to.search === from.search) return false
  return true
}

// La feuille CSS et le script module que Vite a hachés dans la page. Deux
// pages qui n'ont pas les mêmes ne sont pas du même build.
export function assetsOf(html) {
  const css = html.match(/<link[^>]+rel="stylesheet"[^>]+href="(\/assets\/[^"]+\.css)"/)
  const js = html.match(/<script[^>]+type="module"[^>]+src="(\/assets\/[^"]+\.js)"/)
  return { css: css ? css[1] : null, js: js ? js[1] : null }
}

// L'adresse du morceau App d'une page React : le <link rel="modulepreload"
// data-app> que pose le plugin preloadApp (vite.config.js). L'entrée de la
// coque ne l'importe jamais par son nom — ce nom change à chaque instantané
// des données, et l'entrée changerait avec lui. null : pas d'App (page
// statique) ou page d'un autre build.
export function appChunkOf(html) {
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0]
    if (!/\sdata-app[\s=>]/.test(tag) || !/rel="modulepreload"/.test(tag)) continue
    const href = tag.match(/href="([^"]+\.js)"/)
    if (href) return href[1]
  }
  return null
}

// Même version du site ? Un déploiement entre deux clics change les hachages :
// la page reçue chargerait une feuille que le document courant n'a pas, et
// notre code ne serait plus le sien. Le moindre écart = rechargement complet.
// Une page sans script module n'est pas de la même version (elle ne relancerait
// pas la coque). Accepte du HTML ou le résultat d'assetsOf.
export function sameVersion(a, b) {
  const x = typeof a === 'string' ? assetsOf(a) : a
  const y = typeof b === 'string' ? assetsOf(b) : b
  return !!x.js && x.js === y.js && x.css === y.css
}

// Ce qui, dans le <head>, décrit LA page (et non le site) : à remplacer à
// chaque navigation. theme-color, les icônes, les polices, GA et la feuille
// restent ceux du document.
const MANAGED = [
  ['title', (tag) => tag === 'title'],
  ['meta[name="description"]', (tag, a) => tag === 'meta' && a.name === 'description'],
  ['meta[name="robots"]', (tag, a) => tag === 'meta' && a.name === 'robots'],
  ['link[rel="canonical"]', (tag, a) => tag === 'link' && a.rel === 'canonical'],
  ['link[rel="alternate"]', (tag, a) => tag === 'link' && a.rel === 'alternate'],
  ['meta[property^="og:"]', (tag, a) => tag === 'meta' && (a.property ?? '').startsWith('og:')],
  ['meta[name^="twitter:"]', (tag, a) => tag === 'meta' && (a.name ?? '').startsWith('twitter:')],
  ['script[type="application/ld+json"]', (tag, a) => tag === 'script' && a.type === 'application/ld+json'],
]
export const HEAD_SELECTORS = MANAGED.map(([sel]) => sel)

const headOf = (html) => {
  const m = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)
  return m ? m[1] : html
}

const attrsOf = (s) => {
  const out = {}
  for (const m of s.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? ''
  }
  return out
}

// Les balises gérées d'un <head>, sous une forme comparable quelle que soit la
// sérialisation (« /> » ou « > », ordre des attributs) : le <head> du
// document vient du DOM, celui de la page reçue du serveur.
function managedTags(html) {
  const tags = []
  for (const m of headOf(html).matchAll(/<(title|meta|link|script)\b([^>]*)>(?:([\s\S]*?)<\/\1>)?/gi)) {
    const tag = m[1].toLowerCase()
    const a = attrsOf(m[2])
    const key = `${tag} ${Object.keys(a)
      .sort()
      .map((k) => `${k}=${a[k]}`)
      .join(' ')} ${(m[3] ?? '').trim()}`
    tags.push({ tag, a, text: m[3] ?? '', key })
  }
  return tags
}

const decode = (s) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

// Ce que la page visée change dans le <head> : son titre, sa langue (<html
// lang>, si la page reçue est un document entier) et la liste des sélecteurs
// dont les balises diffèrent — y compris quand elles apparaissent ou
// disparaissent (un `robots` noindex, un JSON-LD).
export function headPatch(oldHeadHtml, newHeadHtml) {
  const before = managedTags(oldHeadHtml)
  const after = managedTags(newHeadHtml)
  const replace = []
  for (const [sel, match] of MANAGED) {
    const a = before.filter((t) => match(t.tag, t.a)).map((t) => t.key)
    const b = after.filter((t) => match(t.tag, t.a)).map((t) => t.key)
    if (a.join('\n') !== b.join('\n')) replace.push(sel)
  }
  const title = after.find((t) => t.tag === 'title')
  const lang = newHeadHtml.match(/<html\b[^>]*\blang="([^"]*)"/i)
  return { title: title ? decode(title.text.trim()) : null, lang: lang ? lang[1] : null, replace }
}
