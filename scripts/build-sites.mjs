/**
 * Bâtit les deux vitrines.
 *
 *   npm run build
 *
 * Un build Vite par site (le bundle diffère par sa langue de démarrage, pas
 * par son code), puis dérivation des pages supplémentaires du .org : /hy/ et
 * /ru/ partagent exactement le bundle de /, seules leurs métadonnées et leur
 * attribut <html lang> changent. Une copie de fichier HTML suffit donc — pas
 * de multi-entrée Rollup, pas d'assets dupliqués.
 *
 * Sortie : dist/ch/ et dist/org/, chacun prêt pour sa cible Firebase.
 */
import { spawnSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
// LANGS vient de sites.config.js, PAS de src/i18n.jsx : Node ne sait pas
// parser .jsx (ERR_UNKNOWN_FILE_EXTENSION), et ce script tourne sous Node.
// C'est la raison pour laquelle la liste a été déplacée à Task 1.
import { SITES, ALL_LANGS, LANGS, reactPages, feedPath } from '../sites.config.js'
import { applyAnalytics, replaceMeta } from './lib/site-meta.mjs'
import { stripAgendaLd } from './lib/agenda-ld.mjs'
import { sitemapFor, robotsFor } from './lib/sitemap.mjs'
import { notFoundHtml } from './lib/not-found.mjs'
import { llmsFor } from './lib/llms.mjs'
import { feedFor } from './lib/feed.mjs'
import { loadBriefs, cssHrefFrom, jsHrefFrom, writeBriefPages } from './lib/brief-pages.mjs'
import { loadCulture, unpublishedLine } from './lib/culture-load.mjs'
import { writeCulturePages } from './lib/culture-pages.mjs'
import { withTitles, withArchiveTitles } from './lib/article-titles.mjs'
import { writeArticlePages } from './lib/article-pages.mjs'
import { readArchive, withResumed } from './lib/article-resumes.mjs'
import { writeAgendaPaysPages } from './lib/agenda-pays.mjs'
import { loadCultureVideos } from './lib/culture-videos.mjs'
import { evenementsAVenir, paysDeLAgenda } from '../src/agendaEvents.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// Invariant : chaque langue de l'interface doit vivre à exactement une URL.
// Sans cette assertion, ajouter une cinquième langue à LANGS la rendrait
// traduite partout et joignable nulle part — en silence.
{
  const declared = Object.values(SITES).flatMap((s) => s.pages.map((p) => p.lang))
  const known = LANGS.map((l) => l.code)
  const missing = known.filter((l) => !declared.includes(l))
  const extra = declared.filter((l) => !known.includes(l))
  if (missing.length || extra.length) {
    console.error(
      `sites.config.js et LANGS divergent — sans page : [${missing}] ; sans traduction : [${extra}]`,
    )
    process.exit(1)
  }
  if (new Set(declared).size !== declared.length) {
    console.error(`une langue est servie à deux adresses : [${declared}]`)
    process.exit(1)
  }
  if (declared.length !== ALL_LANGS.length) {
    console.error(`ALL_LANGS (${ALL_LANGS.length}) ne couvre pas les pages (${declared.length})`)
    process.exit(1)
  }
}

// `vite build` dans un processus fils, avec SITE_ID dans son environnement.
// Un processus par site plutôt que l'API JS : la config de Vite est mise en
// cache par processus, et deux builds successifs en lisant une seule ferait
// produire au second les métadonnées du premier — silencieusement.
function viteBuild(siteId) {
  const outDir = path.join('dist', siteId)
  console.log(`\n▸ build ${siteId} → ${outDir}`)
  const res = spawnSync(
    process.execPath,
    [path.join('node_modules', 'vite', 'bin', 'vite.js'), 'build', '--outDir', outDir, '--emptyOutDir'],
    {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, SITE_ID: siteId, VITE_SITE_ID: siteId },
    },
  )
  if (res.status !== 0) {
    console.error(`build ${siteId} en échec (code ${res.status})`)
    process.exit(res.status ?? 1)
  }
}

// Les pages autres que la racine : même bundle, métadonnées régénérées.
//
// Deux dimensions désormais — la langue ET la vue. Une seule page est produite
// par Vite (la racine du site, dans sa langue de tête) ; toutes les autres sont
// dérivées du HTML BÂTI, qui seul porte les hachages d'assets.
//
// Les sous-pages de rubrique de la vue news (/actualites/politique/…) en sont
// aussi : même bundle, head propre à la rubrique (reactPages, sites.config.js).
//
// Une page de vue perd en plus le @graph Event de l'agenda : il vit hors des
// sentinelles, donc la copie l'emporterait sur une page qui n'affiche aucun
// événement. Voir scripts/lib/agenda-ld.mjs.
async function derivePages(site) {
  const dist = path.join(root, 'dist', site.id)
  const built = await readFile(path.join(dist, 'index.html'), 'utf-8')

  for (const { lang, view, rubric, path: rel } of reactPages(site.id)) {
    if (rel === '/') continue // celle-là sort de Vite
    const dir = path.join(dist, rel.replace(/^\/|\/$/g, ''))
    await mkdir(dir, { recursive: true })
    let html = replaceMeta(built, { siteId: site.id, lang, view, rubric })
    if (view !== 'home') html = stripAgendaLd(html)
    await writeFile(path.join(dir, 'index.html'), html, 'utf-8')
    console.log(`  → dist/${site.id}${rel}index.html (${lang}, ${view}${rubric ? `/${rubric}` : ''})`)
  }
}

// Pages autonomes : un HTML complet par vitrine, hors du bundle React (cartes de
// liens à partager sur les réseaux). La liste vit dans sites.config.js, PAR
// SITE : `pages/<nom>.<siteId>.html` → `dist/<siteId>/<nom>.html`.
//
// ELLES NE PEUVENT PAS VIVRE DANS public/. Vite copie ce dossier tel quel dans
// les DEUX dist/, donc la carte française atterrirait aussi sur
// armenianews.org — une page en français, sous un domaine anglais, que rien ne
// signalerait. C'est exactement le piège de la carte de partage (og:image)
// avant qu'elle ne devienne propre à chaque vitrine.
//
// L'absence du fichier est une ERREUR DURE, pas un avertissement : une carte
// manquante se déploierait en silence, et son URL — déjà partagée sur les
// réseaux — répondrait 404 ; du temps du rewrite ** → index.html, c'était
// même l'application entière servie en 200 à sa place.
async function copyStandalone(site) {
  for (const name of site.standalone ?? []) {
    const src = path.join(root, 'pages', `${name}.${site.id}.html`)
    const dst = path.join(root, 'dist', site.id, `${name}.html`)
    let html
    try {
      html = await readFile(src, 'utf-8')
    } catch {
      console.error(`pages/${name}.${site.id}.html introuvable — build interrompu.`)
      process.exit(1)
    }
    // GA4 + beacon de CETTE vitrine, par le même générateur que les pages
    // React : un ID écrit à la main dans la carte serait celui du voisin le
    // jour où l'on recopie une carte d'un site à l'autre.
    await writeFile(dst, applyAnalytics(html, site.id))
    console.log(`  → dist/${site.id}/${name}.html`)
  }
}

// lastmod = l'horodatage du dernier SCRAPE, jamais celui du build.
// Voir l'avertissement en tête de scripts/lib/sitemap.mjs.
async function lastmod() {
  try {
    const meta = JSON.parse(await readFile(path.join(root, 'src/data/meta.json'), 'utf-8'))
    if (meta.generatedAt) return meta.generatedAt
    console.error('src/data/meta.json ne porte pas de generatedAt.')
  } catch {
    console.error('src/data/meta.json introuvable ou illisible.')
  }
  // Échec dur plutôt que sitemaps absents en silence : sans generatedAt on ne
  // peut pas dater les sitemaps, et un déploiement sans sitemap ne se voit que
  // des semaines plus tard, dans Search Console. `npm run scrape` régénère
  // meta.json ; il est aussi versionné, donc un dépôt sain en a toujours un.
  console.error('Impossible de dater les sitemaps — build interrompu.')
  process.exit(1)
}

// Les brèves quotidiennes : HTML statiques, après le build Vite (il faut le
// nom haché de la feuille CSS). Voir scripts/lib/brief-pages.mjs.
async function writeBriefs(site, briefs) {
  const dist = path.join(root, 'dist', site.id)
  const built = await readFile(path.join(dist, 'index.html'), 'utf-8')
  const n = await writeBriefPages(site, dist, briefs, cssHrefFrom(built), jsHrefFrom(built))
  console.log(`  → dist/${site.id} : ${n} pages de brève`)
}

// Les articles Culture : HTML statiques, comme la brève. Un article invalide
// a déjà été écarté par loadCulture (avertissement au log) — le build ne
// casse jamais à cause du contenu. Voir scripts/lib/culture-pages.mjs.
const CULTURE_DIR = path.join(root, 'src/data/culture')
async function writeCulture(site, culture, videos, seoTitles) {
  const dist = path.join(root, 'dist', site.id)
  const built = await readFile(path.join(dist, 'index.html'), 'utf-8')
  const n = await writeCulturePages(site, dist, culture, cssHrefFrom(built), CULTURE_DIR, Date.now(), videos, seoTitles, jsHrefFrom(built))
  console.log(`  → dist/${site.id} : ${n} pages Culture`)
}

// Les pages résumé des articles du fil : HTML statiques, noindex, hors sitemap.
// L'archive des résumés n'est lue qu'ICI (jamais depuis src/ : elle gonflerait
// le bundle). Voir scripts/lib/article-pages.mjs.
async function writeArticles(site, news, archive) {
  const dist = path.join(root, 'dist', site.id)
  const built = await readFile(path.join(dist, 'index.html'), 'utf-8')
  const n = await writeArticlePages(site, dist, { news, archive, now: Date.now(), cssHref: cssHrefFrom(built), jsHref: jsHrefFrom(built) })
  console.log(`  → dist/${site.id} : ${n} pages résumé`)
}

// Les pages Agenda par pays : HTML statiques, comme Culture. Voir
// scripts/lib/agenda-pays.mjs.
async function writeAgendaPays(site, pays) {
  const dist = path.join(root, 'dist', site.id)
  const built = await readFile(path.join(dist, 'index.html'), 'utf-8')
  const n = await writeAgendaPaysPages(site, dist, pays, cssHrefFrom(built), jsHrefFrom(built))
  console.log(`  → dist/${site.id} : ${n} pages Agenda par pays`)
}

// UNE horloge pour les deux vitrines : les pages pays du .ch et du .org se
// citent par hreflang, elles doivent couvrir exactement les mêmes pays.
async function loadAgendaPays() {
  const a = JSON.parse(await readFile(path.join(root, 'src/data/agenda.json'), 'utf-8'))
  return paysDeLAgenda(evenementsAVenir([...(a.switzerland || []), ...(a.world || [])]))
}

async function writeSeoFiles(site, stamp, briefs, culture, pays, videos) {
  const dist = path.join(root, 'dist', site.id)
  await writeFile(path.join(dist, 'sitemap.xml'), sitemapFor(site.id, stamp, briefs, culture, pays, videos), 'utf-8')
  console.log(`  → dist/${site.id}/sitemap.xml`)
  await writeFile(path.join(dist, 'robots.txt'), robotsFor(site.id), 'utf-8')
  console.log(`  → dist/${site.id}/robots.txt`)
  // La carte du site pour les assistants IA (scripts/lib/llms.mjs).
  await writeFile(path.join(dist, 'llms.txt'), llmsFor(site.id, { briefs, culture }), 'utf-8')
  console.log(`  → dist/${site.id}/llms.txt`)
  // Un flux RSS par langue (scripts/lib/feed.mjs), sous la page de la langue.
  for (const { lang } of site.pages) {
    const rel = feedPath(lang).replace(/^\//, '')
    await mkdir(path.dirname(path.join(dist, rel)), { recursive: true })
    await writeFile(path.join(dist, rel), feedFor(lang, { briefs, culture }), 'utf-8')
    console.log(`  → dist/${site.id}${feedPath(lang)}`)
  }
  // La page 404, dans la langue du domaine. Firebase la sert avec un vrai
  // statut 404 à toute URL sans fichier — depuis que firebase.json n'a plus
  // de rewrite ** → index.html. Sans ce fichier, Firebase servirait sa propre
  // page d'erreur, nue et en anglais. Voir scripts/lib/not-found.mjs.
  await writeFile(path.join(dist, '404.html'), notFoundHtml(site.id), 'utf-8')
  console.log(`  → dist/${site.id}/404.html`)
}

const stamp = await lastmod()
const briefs = await loadBriefs(path.join(root, 'src/data/briefs'))
const culture = await loadCulture(CULTURE_DIR)
const pays = await loadAgendaPays()
const titles = JSON.parse(await readFile(path.join(root, 'src/data/article-titles.json'), 'utf-8'))
const archive = withArchiveTitles(await readArchive(new URL('../src/data/article-resumes/', import.meta.url)), titles)
const news = withResumed(withTitles(JSON.parse(await readFile(path.join(root, 'src/data/news.json'), 'utf-8')), titles), archive)
const videos = await loadCultureVideos(path.join(root, 'src/data/culture-videos.json'))
// Titres courts des articles Culture trop longs (cultureHeadFor). Absent ou
// illisible = titres complets, jamais un build cassé.
const seoTitles = await readFile(path.join(root, 'src/data/culture-seo-titles.json'), 'utf-8')
  .then(JSON.parse)
  .catch(() => ({}))
const cultureStale = unpublishedLine(culture)
if (cultureStale) console.warn(`\n${cultureStale}\n`)

for (const site of Object.values(SITES)) {
  viteBuild(site.id)
  await derivePages(site)
  await copyStandalone(site)
  await writeBriefs(site, briefs)
  await writeCulture(site, culture, videos, seoTitles)
  await writeArticles(site, news, archive)
  await writeAgendaPays(site, pays)
  await writeSeoFiles(site, stamp, briefs, culture, pays, videos)
}

console.log(
  `\n✓ ${Object.keys(SITES).length} vitrines bâties : ` +
    Object.values(SITES)
      .map((s) => `${s.id} (${s.pages.map((p) => p.lang).join('/')})`)
      .join(', '),
)
