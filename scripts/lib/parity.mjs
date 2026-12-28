// Parité Firebase ↔ VPS : quelles URL sonder, et ce qui compte comme un écart.
// Fonctions pures ; le réseau est dans scripts/parity.mjs.
import { readFileSync, readdirSync } from 'node:fs'
import { SITES, reactPages, briefPath, culturePath } from '../../sites.config.js'

const root = new URL('../../', import.meta.url)
const firebase = JSON.parse(readFileSync(new URL('firebase.json', root), 'utf8'))

// Les en-têtes comparés : ceux que firebase.json pose, plus le type de
// contenu. Le reste (date, etag, cache du CDN, serveur) diffère forcément.
const COMPARED = new Set(['content-type'])
for (const h of firebase.hosting) for (const r of h.headers) for (const { key } of r.headers) COMPARED.add(key.toLowerCase())

// Un chemin qui satisfait la regex d'une redirection de firebase.json.
export function sampleFor(regex) {
  return regex
    .replace(/^\^|\$$/g, '')
    .replace(/\(\?P<\w+>([a-z]+)\|[^)]*\)/g, '$1')
    .replace(/\(\?:([^|)]+)[^)]*\)/g, '$1')
    .replace(/\(\?P<\w+>\.\+\)/g, 'radio/')
    .replace(/\/\?/g, '/')
}

export function parityUrls(siteId) {
  const site = SITES[siteId]
  if (!site) throw new Error(`site inconnu : ${siteId}`)
  const fbSite = firebase.hosting.find((h) => h.site === site.firebaseSite)
  const urls = new Set()
  for (const { path } of reactPages(siteId)) {
    urls.add(path)
    if (path !== '/') urls.add(path.replace(/\/$/, ''))
  }
  for (const { lang } of site.pages) {
    urls.add(briefPath(lang))
    urls.add(culturePath(lang))
  }
  for (const name of site.standalone) urls.add(`/${name}.html`)
  for (const f of readdirSync(new URL('public/', root))) if (/^[0-9a-f]{32}\.txt$/.test(f)) urls.add(`/${f}`)
  for (const u of ['/robots.txt', '/sitemap.xml', site.ogImage, '/og-image.jpg', '/play/echecs/']) urls.add(u)
  for (const r of fbSite.redirects) urls.add(sampleFor(r.regex))
  // Un fichier sans règle de cache dans firebase.json, et un 404 sous
  // /assets/ : Firebase y répond « max-age=3600 » et le cache de 404.html
  // (mesuré le 28 déc. 2026), deux cas où Caddy différait sans rien dire.
  urls.add('/theme-init.js')
  urls.add('/assets/parite-absent.js')
  urls.add(`/parite-404-${Date.now()}/`)
  return [...urls]
}

// a = référence (Firebase), b = VPS ; { status, headers } avec des clés en
// minuscules. Rend la liste des écarts, vide si les deux concordent.
export function compareResponses(a, b) {
  const out = []
  if (a.status !== b.status) out.push(`code ${a.status} ≠ ${b.status}`)
  const keys = new Set(['location', ...COMPARED])
  for (const k of keys) {
    const va = a.headers[k]
    const vb = b.headers[k]
    if (va !== vb) out.push(`${k} : ${JSON.stringify(va)} ≠ ${JSON.stringify(vb)}`)
  }
  return out
}
