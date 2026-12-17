// sitemap.xml et robots.txt, un jeu par vitrine.
//
// Générés au build et non au scrape, parce qu'il en faut désormais deux avec
// des <loc> différents et que public/ est partagé entre les deux sites.
//
// Le commentaire historique de scripts/scrape.mjs mettait en garde : « a push
// to main rebuilds without scraping, and a lastmod from that build would
// announce a freshness that never happened ». La garde tient toujours, et elle
// est respectée ici : `lastmod` vient de src/data/meta.json → generatedAt,
// l'horodatage du DERNIER SCRAPE. Un rebuild sans scrape réémet donc la même
// valeur. Ne jamais y substituer new Date() : ce serait exactement le bug
// contre lequel ce commentaire prévenait.
import { SITES, ALL_LANGS, ALL_VIEWS, NEWS_RUBRICS, urlFor, newsUrl, xDefaultFor, briefUrl, cultureUrl, agendaCountryUrl } from '../../sites.config.js'
import { briefLangsByDate, briefAlternates } from './brief-links.mjs'
import { cultureLangsBySlug, cultureAlternates } from './culture-links.mjs'
import { agendaPaysAlternates } from './site-meta.mjs'
import { PAYS_INDEX_MIN } from '../../src/agendaEvents.js'

// Les annotations xhtml:link dans le sitemap répètent ce que portent les
// <link hreflang> du HTML. Google accepte les deux et recoupe : c'est une
// redondance voulue, pas un oubli de factorisation.
//
// Les alternates d'une entrée citent la MÊME VUE dans les autres langues. Des
// alternates pointant sur les accueils annonceraient que /radio et l'accueil
// sont la même page en plusieurs langues — et Google, plutôt que d'arbitrer,
// écarterait le bloc.
function alternates(view) {
  return [
    ...ALL_LANGS.map(
      (l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${urlFor(l, view)}" />`,
    ),
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${xDefaultFor(view)}" />`,
  ].join('\n')
}

// Les sous-pages de rubrique de la vue news : indexables, donc toutes listées,
// et leurs alternates citent la MÊME rubrique dans les sept langues (x-default
// = l'anglaise) — même règle que alternates(view) ci-dessus.
function newsRubricEntries(site, lastmod) {
  return site.pages.flatMap(({ lang }) =>
    NEWS_RUBRICS.map(
      (r) => `  <url>
    <loc>${newsUrl(lang, r)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>hourly</changefreq>
    <priority>0.7</priority>
${xhtml([...ALL_LANGS.map((l) => [l, newsUrl(l, r)]), ['x-default', newsUrl('en', r)]])}
  </url>`,
    ),
  )
}

const xhtml = (alts) =>
  alts.map(([h, href]) => `    <xhtml:link rel="alternate" hreflang="${h}" href="${href}" />`).join('\n')

// Les brèves : l'index d'une langue si elle a au moins une brève (vide, il
// est en noindex — le lister serait contradictoire), et chaque page datée
// EXISTANTE, avec les mêmes alternates que son <head> (brief-links.mjs).
// lastmod d'une page datée = son generatedAt : elle ne change jamais.
function briefEntries(site, lastmod, briefs) {
  const byDate = briefLangsByDate(briefs)
  return site.pages.flatMap(({ lang }) => {
    const mine = briefs[lang] ?? []
    if (!mine.length) return []
    return [
      `  <url>
    <loc>${briefUrl(lang)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
${xhtml(briefAlternates(null, byDate, lang))}
  </url>`,
      ...mine.map(
        (b) => `  <url>
    <loc>${briefUrl(lang, b.date)}</loc>
    <lastmod>${b.generatedAt}</lastmod>
    <changefreq>never</changefreq>
    <priority>0.6</priority>
${xhtml(briefAlternates(b.date, byDate))}
  </url>`,
      ),
    ]
  })
}

// Les articles Culture : l'index d'une langue s'il a au moins un article (vide,
// il est en noindex — le lister serait contradictoire), et chaque article
// présent dans cette langue, avec les mêmes alternates que son <head>.
// lastmod = la date de l'article, ou celle de la vidéo de CETTE langue si elle
// est plus récente : une vidéo ajoutée change la page, et IndexNow ne soumet
// que les URL dont le jour de lastmod a bougé (scripts/lib/indexnow.mjs). Sans
// cela, 10 pages vidéo sont restées « rien de nouveau » le 14 nov. 2026.
// Comparaison de chaînes AAAA-MM-JJ : l'ordre lexical est l'ordre des dates.
const pageDate = (a, lang, videos) => {
  const v = videos?.[a.slug]?.[lang]?.uploadDate
  return v && v > a.date ? v : a.date
}

function cultureEntries(site, culture, videos) {
  const bySlug = cultureLangsBySlug(culture)
  return site.pages.flatMap(({ lang }) => {
    const mine = culture.filter((a) => a.langs[lang])
    if (!mine.length) return []
    const newest = mine.map((a) => pageDate(a, lang, videos)).sort().at(-1)
    return [
      `  <url>
    <loc>${cultureUrl(lang)}</loc>
    <lastmod>${newest}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
${xhtml(cultureAlternates(null, bySlug, lang))}
  </url>`,
      ...mine.map(
        (a) => `  <url>
    <loc>${cultureUrl(lang, a.slug)}</loc>
    <lastmod>${pageDate(a, lang, videos)}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
${xhtml(cultureAlternates(a.slug, bySlug))}
  </url>`,
      ),
    ]
  })
}

// Les pages Agenda par pays : seulement les INDEXABLES (PAYS_INDEX_MIN). Une
// page en noindex listée au sitemap serait un signal contradictoire.
function agendaPaysEntries(site, lastmod, pays) {
  const keys = [...pays.entries()].filter(([, evs]) => evs.length >= PAYS_INDEX_MIN).map(([k]) => k)
  return site.pages.flatMap(({ lang }) =>
    keys.map(
      (k) => `  <url>
    <loc>${agendaCountryUrl(lang, k)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.7</priority>
${xhtml(agendaPaysAlternates(k))}
  </url>`,
    ),
  )
}

export function sitemapFor(siteId, lastmod, briefs = {}, culture = [], pays = new Map(), videos = {}) {
  const site = SITES[siteId]
  if (!site) throw new Error(`site inconnu : ${siteId}`)
  if (!lastmod) throw new Error('lastmod manquant — attendu meta.json → generatedAt')

  const urls = [
    ...site.pages.flatMap((page) =>
      ALL_VIEWS.map(
        (view) => `  <url>
    <loc>${urlFor(page.lang, view)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>hourly</changefreq>
    <priority>${view === 'home' ? '1.0' : '0.8'}</priority>
${alternates(view)}
  </url>`,
      ),
    ),
    ...newsRubricEntries(site, lastmod),
    ...briefEntries(site, lastmod, briefs),
    ...cultureEntries(site, culture, videos),
    ...agendaPaysEntries(site, lastmod, pays),
  ].join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`
}

// sitemap-musique.xml : plan des pages Musique, recopié par scripts/musique-copie.mjs (2026-12-18)
export function robotsFor(siteId) {
  const site = SITES[siteId]
  if (!site) throw new Error(`site inconnu : ${siteId}`)
  return `# ${site.brand} — ${site.host}
User-agent: *
Allow: /

Sitemap: ${site.host}/sitemap.xml
Sitemap: ${site.host}/sitemap-musique.xml
`
}
