// scripts/lib/culture-pages.mjs
/**
 * Les pages de la section Culture — HTML complets écrits au build, hors du
 * bundle React et hors du prérendu, sur le modèle de brief-pages.mjs : même
 * coquille (static-shell.mjs), même feuille CSS, en-tête par site-meta.mjs
 * (cultureHeadFor).
 *
 * L'image d'un article est copiée UNE fois par vitrine, à /culture/<slug>/.
 */
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { ALL_LANGS, CULTURE_RUBRICS, culturePath, cultureUrl, cultureRubricPath, cultureVideosPath, cultureImagePath, langHrefsFor, siteOf } from '../../sites.config.js'
import { CULTURE_STRINGS } from '../../src/cultureStrings.js'
import { cultureHeadFor, cultureRubricHeadFor, cultureVideosHeadFor } from './site-meta.mjs'
import { focusY, objectPosition } from './culture-focus.mjs'
import { shareBarHtml } from './share-html.mjs'
import { cultureLangsBySlug, rubriqueOf } from './culture-links.mjs'
import { longDate } from './brief-links.mjs'
import { renderMarkdown } from './culture-markdown.mjs'
import { esc, pageShell } from './static-shell.mjs'
import { validEvent, pageSources } from './culture-validate.mjs'
import { videoFor, videosFor, embedUrl } from './culture-videos.mjs'

// Le Short d'un article, dans SA langue seulement (culture-videos.mjs). Lecteur
// youtube-nocookie en chargement différé : rien ne part vers YouTube tant que
// le lecteur n'approche pas de l'écran, et aucun cookie avant la lecture.
function videoBlock(lang, video) {
  if (!video) return ''
  const s = CULTURE_STRINGS[lang]
  return `<section class="culture__video">
        <h2>${esc(s.video)}</h2>
        <div class="culture__video-frame">
          <iframe src="${embedUrl(video.youtube)}" title="${esc(video.title)}" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
        </div>
      </section>`
}

// La vignette d'un article : son image copiée au build, ou le motif. Pas de
// texte alternatif — le titre est juste à côté, le lecteur d'écran le lirait
// deux fois.
function thumb(x) {
  // Rognée en 3:2 : un portrait garde le haut (culture-focus.mjs).
  const pos = objectPosition(focusY(x.image))
  return x.image
    ? `<img class="culture-thumb" loading="lazy" src="${cultureImagePath(x.slug, 'webp')}" alt="" width="${Number(x.image.width) || 1200}" height="${Number(x.image.height) || 800}" decoding="async"${pos ? ` style="object-position: ${pos}"` : ''}>`
    : '<span class="culture-thumb culture-thumb--motif" aria-hidden="true"></span>'
}

const card = (lang) => (x) =>
  `<li class="culture-card"><a href="${culturePath(lang, x.slug)}">${thumb(x)}<span class="culture-card__title">${esc(x.langs[lang].title)}</span><span class="culture-card__desc">${esc(x.langs[lang].description)}</span></a></li>`

// Les rubriques qui ont au moins un article dans la langue, dans l'ordre de
// CULTURE_RUBRICS : une rubrique vide n'a ni lien ni page (writeCulturePages).
export const rubricsOf = (lang, list) =>
  CULTURE_RUBRICS.filter((r) => list.some((x) => x.langs[lang] && rubriqueOf(x) === r))

// La barre des rubriques Culture : les classes de la barre Actualités
// (.rubricbar, global.css) pour que les deux se lisent pareil. `current` :
// 'tous', une rubrique, 'videos', ou null (article sans rubrique : rien de
// courant). « Vidéos » ferme la barre, seulement si la langue a au moins une
// vidéo (`hasVideos`) : sinon sa page n'existe pas (writeCulturePages).
function rubricBar(lang, list, current, hasVideos = false, mark = 'page') {
  const s = CULTURE_STRINGS[lang]
  const rubrics = rubricsOf(lang, list)
  if (!rubrics.length) return ''
  const item = (id, href, label) =>
    `<li><a class="rubricbar__link${id === current ? ' is-current' : ''}" href="${href}"${id === current ? ` aria-current="${mark}"` : ''}>${esc(label)}</a></li>`
  const items = [
    item('tous', culturePath(lang), s.all),
    ...rubrics.map((r) => item(r, cultureRubricPath(lang, r), s[`rubric_${r}`])),
    ...(hasVideos ? [item('videos', cultureVideosPath(lang), s.videos)] : []),
  ]
  return `<nav class="rubricbar" aria-label="${esc(s.rubricsLabel)}"><ul class="rubricbar__list">${items.join('')}</ul></nav>`
}

// Les vidéos de la langue dont l'article est publié dans la langue, la plus
// récente d'abord — la même liste que la bande de l'accueil (videosFor).
const videosOf = (lang, list, videos) => videosFor(videos, list, lang)

// --- La présentation « une », celle des Actualités (UneGrid.jsx, NewsMore.jsx)
// Mêmes classes, donc même cadre : une grande carte et cinq autour (rangées de
// trois sur ordinateur ; sur téléphone la grande puis la liste titre +
// vignette), puis la suite, six visibles et neuf de plus par clic sur
// « Afficher plus ». Page statique : TOUTES les cartes sont dans le HTML ;
// celles au-delà sont marquées data-more-hidden, que global.css ne masque que
// sous html.js (theme-init.js) — sans JavaScript, tout se lit. Le bouton est
// servi par src/showMore.js (bundle d'entrée, délégué sur document).
const UNE_SIZE = 6
const MORE_FIRST = 6

// Une carte « une » d'article Culture : son image (la grande carte la charge
// tout de suite, elle est au premier écran ; les autres attendent — loading
// AVANT src, img-lazy.test), la rubrique Culture en abricot, le titre, seul
// lien, étendu à la carte en CSS.
//
// Un PORTRAIT (plus haut que large) est montré ENTIER, sur un fond flouté de
// lui-même (le mode --fit de la carte de tête de l'accueil, une-fit.test) : le
// cadre 16:9 n'en garde que ~40 % de la hauteur, et la tête d'un portrait serré
// en occupe 45 à 75 % — Tcharents, Khatchatourian et Paradjanov réduits à leurs
// yeux (5 déc. 2026), quel que soit le point de cadrage. Une image paysage
// garde la coupe (focusY, culture-focus.mjs).
function uneMedia(x, lead) {
  const w = Number(x.image.width) || 1200
  const h = Number(x.image.height) || 800
  const src = cultureImagePath(x.slug, 'webp')
  const loading = lead ? 'eager' : 'lazy'
  if (h > w) {
    return `<div class="une__media une__media--fit"><img class="une__backdrop" loading="${loading}" src="${src}" alt="" aria-hidden="true" decoding="async"><img class="une__photo" loading="${loading}" src="${src}" alt="" width="${w}" height="${h}" decoding="async"></div>`
  }
  const pos = objectPosition(focusY(x.image))
  return `<div class="une__media"><img loading="${loading}" src="${src}" alt="" width="${w}" height="${h}" decoding="async"${pos ? ` style="object-position: ${pos}"` : ''}></div>`
}

function uneCard(lang, x, { lead = false, hidden = false } = {}) {
  const s = CULTURE_STRINGS[lang]
  const media = x.image ? uneMedia(x, lead) : '<div class="une__media une__media--motif culture-motif" aria-hidden="true"></div>'
  const rubric = rubriqueOf(x)
  return `<article class="une__card${lead ? ' une__card--lead' : ''}"${hidden ? ' data-more-hidden' : ''}>${media}<div class="une__body"><span class="une__rubric">${esc((rubric && s[`rubric_${rubric}`]) || s.nav)}</span><h2 class="une__title"><a href="${culturePath(lang, x.slug)}">${esc(x.langs[lang].title)}</a></h2></div></article>`
}

// La une, puis la suite. `items` : les articles de la page, le plus récent
// d'abord (loadCulture les trie ainsi).
function uneHtml(lang, items, heading, intro = '') {
  const s = CULTURE_STRINGS[lang]
  const une = items.slice(0, UNE_SIZE)
  const rest = items.slice(UNE_SIZE)
  const grid = `<section class="une">
        <div class="une__head"><h1 class="une__heading">${esc(heading)}</h1></div>
        ${intro ? `<p class="culture-une__intro">${esc(intro)}</p>` : ''}
        <div class="une__grid">${une.map((x, i) => uneCard(lang, x, { lead: i === 0 })).join('')}</div>
      </section>`
  if (!rest.length) return grid
  const more = rest.length > MORE_FIRST
  return `${grid}
      <section class="newsmore" data-more="" aria-label="${esc(s.carousel)}">
        <div class="une__grid">${rest.map((x, i) => uneCard(lang, x, { hidden: i >= MORE_FIRST })).join('')}</div>
        ${more ? `<p class="newsmore__actions" data-more-actions=""><button type="button" class="newsmore__btn" data-more-btn="">${esc(s.more)}</button></p>` : ''}
      </section>`
}

// Les données de l'îlot vidéo, dans un <script type="application/json"> : du
// JSON dont « < », « > », « & » et les deux séparateurs de ligne Unicode sont
// écrits en \uXXXX — un titre « </script> » ne peut pas fermer la balise, et
// JSON.parse rend le texte exact.
export const jsonForScript = (value) =>
  JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)

// Une carte de la page Vidéos : la carte de la bande de l'accueil
// (VideoStrip.jsx, .vcard 9:16, image de l'article), mais en LIEN vers
// l'article, qui intègre la vidéo : sans JavaScript, le clic mène quand même à
// elle. Avec, src/videoIsland.jsx l'intercepte et ouvre le lecteur plein écran.
function videoCard(lang, v, i) {
  const media = v.image
    ? `<img loading="lazy" decoding="async" src="${cultureImagePath(v.slug, 'webp')}" alt="">`
    : '<span class="vcard__motif" aria-hidden="true"></span>'
  return `<li><a class="vcard" href="${culturePath(lang, v.slug)}" data-video-index="${i}">${media}<span class="vcard__text"><span class="vcard__title">${esc(v.title)}</span><span class="vcard__pill" aria-hidden="true"><span class="vcard__play">▶</span></span></span></a></li>`
}

// Le sélecteur de langue : le même article dans l'autre langue s'il y est
// traduit, sinon l'index Culture de cette langue (cultureAlternates ne cite
// que les langues présentes — même règle, pour la même raison).
export function cultureLangHrefs(slug, bySlug) {
  return langHrefsFor(slug === null ? ALL_LANGS : (bySlug.get(slug) ?? []), cultureUrl, slug)
}

// Article précédent / suivant, dans l'ordre de l'index (le plus récent
// d'abord), en BOUCLE à l'écran : après le dernier revient le premier. Deux
// articles seulement → une seule flèche, sinon les deux mèneraient au même
// endroit.
//
// rel="prev"/"next" n'est posé QUE sur un lien qui ne fait pas le tour : pour
// un robot, ces deux valeurs décrivent une suite linéaire, et un « précédent »
// du plus récent vers le plus ancien la contredirait. Les flèches du clavier
// (/culture-keys.js) lisent data-step, présent sur les deux liens.
function neighbours(lang, article, list) {
  const items = list.filter((x) => x.langs[lang])
  const i = items.findIndex((x) => x.slug === article.slug)
  if (i < 0 || items.length < 2) return null
  const n = items.length
  return {
    items,
    i,
    next: { x: items[(i + 1) % n], wraps: i === n - 1 },
    prev: n > 2 ? { x: items[(i - 1 + n) % n], wraps: i === 0 } : null,
  }
}

function pager(lang, nb) {
  if (!nb) return ''
  const s = CULTURE_STRINGS[lang]
  const link = ({ x, wraps }, step, label, arrow) =>
    `<a class="culture-step culture-step--${step}" data-step="${step}"${wraps ? '' : ` rel="${step}"`} href="${culturePath(lang, x.slug)}">${thumb(x)}<span class="culture-step__label"><span class="culture-step__arrow" aria-hidden="true">${arrow}</span> ${esc(label)}</span><span class="culture-step__title">${esc(x.langs[lang].title)}</span></a>`
  return `<nav class="culture-pager" aria-label="${esc(s.carousel)}">
        ${nb.prev ? link(nb.prev, 'prev', s.prev, '‹') : '<span></span>'}
        <span class="culture-pager__count">${nb.i + 1} / ${nb.items.length}</span>
        ${link(nb.next, 'next', s.next, '›')}
      </nav>`
}

// « À lire aussi » : jusqu'à trois autres articles de la langue, choisis
// AUTOUR de l'article lu dans l'ordre de l'index (deux crans après, deux
// avant, trois après…), en sautant ceux que les flèches montrent déjà. Pris
// en tête d'index, ils renverraient presque tous vers les trois plus récents
// et les anciens ne seraient jamais recommandés. Rien de neuf à proposer →
// pas de section : répéter les flèches n'apporterait aucun lien.
export function readAlsoPicks(lang, article, list) {
  const items = list.filter((x) => x.langs[lang])
  const n = items.length
  const i = items.findIndex((x) => x.slug === article.slug)
  if (i < 0) return []
  const skip = new Set([article.slug, items[(i + 1) % n].slug])
  if (n > 2) skip.add(items[(i - 1 + n) % n].slug)
  const out = []
  for (let k = 2; k < n && out.length < 3; k++)
    for (const x of [items[(i + k) % n], items[(i - k + n) % n]])
      if (!skip.has(x.slug) && out.length < 3) {
        skip.add(x.slug)
        out.push(x)
      }
  return out
}

function readAlso(lang, article, list) {
  const picked = readAlsoPicks(lang, article, list)
  if (!picked.length) return ''
  return `<section class="culture__more"><h2>${esc(CULTURE_STRINGS[lang].readAlso)}</h2><ul class="culture-list">${picked.map(card(lang)).join('')}</ul></section>`
}

function figure(lang, article) {
  const img = article.image
  if (!img) return '<div class="culture__figure culture__figure--motif" aria-hidden="true"></div>'
  const s = CULTURE_STRINGS[lang]
  return `<figure class="culture__figure">
        <img src="${cultureImagePath(article.slug, 'webp')}" alt="${esc(article.langs[lang].title)}" width="${Number(img.width) || 1200}" height="${Number(img.height) || 800}" decoding="async">
        <figcaption class="culture__credit">${esc(s.image)} : ${esc(img.author)} — <a href="${esc(img.commonsUrl)}" rel="noopener">${esc(img.license)}</a></figcaption>
      </figure>`
}

function eventBlock(lang, raw, now) {
  const ev = validEvent(raw)
  if (!ev) return ''
  if (!(new Date(ev.date).getTime() >= now)) return ''
  const s = CULTURE_STRINGS[lang]
  return `<p class="culture__event">${esc(s.event)} : <a href="${esc(ev.url)}" rel="noopener">${esc(ev.title)}</a> — ${esc(longDate(lang, ev.date.slice(0, 10)))}${ev.location ? `, ${esc(ev.location)}` : ''}</p>`
}

// Étiquette d'une source selon son `kind`. Absent = Wikipedia : les articles
// déjà publiés n'ont pas de `kind` et doivent s'afficher comme avant.
function sourceLabel(x) {
  if (x.kind === 'hse') return ' (ՀՍՀ, Wikisource)'
  if (x.kind === 'unesco') return ' (UNESCO)'
  if (x.kind === 'peopleofar') return ' (PeopleOfAr)'
  return x.lang ? ` (Wikipedia ${esc(x.lang)})` : ''
}

// de/it sont traduites du français sans relecture dans leur langue : la page
// le dit sous le titre, avec un lien vers l'article français relu. Les autres
// langues ont `translatedFrom: ''` et ne portent rien (spec 2026-10-23).
function translatedFrom(lang, slug) {
  const label = CULTURE_STRINGS[lang].translatedFrom
  if (!label) return ''
  return `<p class="culture__translated"><a href="${cultureUrl('fr', slug)}" hreflang="fr">${esc(label)}</a></p>`
}

export function cultureArticleHtml({ siteId, lang, article, list, bySlug, cssHref, jsHref = null, now = Date.now(), videos = {}, seoTitles = {} }) {
  const s = CULTURE_STRINGS[lang]
  const a = article.langs[lang]
  const video = videoFor(videos, article.slug, lang)
  const nb = neighbours(lang, article, list)
  const sources = pageSources(article.sources, lang)
    .map((x) => `<li><a href="${esc(x.url)}" rel="noopener">${esc(x.title ?? x.url)}</a>${sourceLabel(x)}</li>`)
    .join('')
  const body = `    <main class="container culture" data-culture="${article.slug}">
      ${rubricBar(lang, list, rubriqueOf(article), videosOf(lang, list, videos).length > 0, 'true')}
      <p class="culture__kicker"><a href="${culturePath(lang)}">${esc(s.title)}</a></p>
      <h1 class="culture__title">${esc(a.title)}</h1>
      <p class="culture__date"><time datetime="${a.date}">${esc(longDate(lang, a.date))}</time></p>
      ${translatedFrom(lang, article.slug)}
      ${figure(lang, article)}
      <div class="culture__body">
${renderMarkdown(a.body)}
      </div>
      ${videoBlock(lang, video)}
      ${eventBlock(lang, article.meta?.agendaEvent, now)}
      ${shareBarHtml(lang, { url: cultureUrl(lang, article.slug), title: a.title })}
      <section class="culture__sources">
        <h2>${esc(s.sources)}</h2>
        <ul>${sources}</ul>
        <p>${esc(s.sourcesNote)}</p>
        <p>${esc(s.aiNote)}</p>
      </section>
      ${pager(lang, nb)}
      ${readAlso(lang, article, list)}
    </main>`
  const seoTitle = seoTitles?.[article.slug]?.[lang] ?? null
  const head = cultureHeadFor({ siteId, lang, slug: article.slug, article, bySlug, video, seoTitle })
  return pageShell({
    siteId,
    lang,
    head,
    cssHref,
    jsHref,
    body,
    langHrefs: cultureLangHrefs(article.slug, bySlug),
    current: 'culture',
  })
}

// L'index Culture, présenté comme « À la une » des Actualités : la barre des
// rubriques, puis la une et sa suite (uneHtml). Il reste indexable comme
// avant (cultureHeadFor : canonical, hreflang, sitemap inchangés).
export function cultureIndexHtml({ siteId, lang, list, bySlug, cssHref, jsHref = null, videos = {} }) {
  const s = CULTURE_STRINGS[lang]
  const items = list.filter((x) => x.langs[lang])
  const content = items.length
    ? uneHtml(lang, items, s.title, s.description)
    : `<h1 class="une__heading">${esc(s.title)}</h1>
      <p class="culture-une__intro">${esc(s.empty)}</p>`
  const body = `    <main class="container culture-une" data-culture="index">
      ${rubricBar(lang, list, 'tous', videosOf(lang, list, videos).length > 0)}
      ${content}
    </main>`
  const head = cultureHeadFor({ siteId, lang, bySlug, robots: items.length ? null : 'noindex, follow' })
  return pageShell({ siteId, lang, head, cssHref, jsHref, body, langHrefs: cultureLangHrefs(null, bySlug), current: 'culture', currentPage: true })
}

// L'index filtré par rubrique : la même présentation, restreinte à la
// rubrique, qui donne son titre à la page (comme une rubrique des
// Actualités). noindex, follow, hors sitemap (cultureRubricHeadFor) : un
// doublon partiel de l'index n'a rien à faire dans un moteur de recherche.
export function cultureRubricHtml({ siteId, lang, rubric, list, bySlug, cssHref, jsHref = null, videos = {} }) {
  const s = CULTURE_STRINGS[lang]
  const items = list.filter((x) => x.langs[lang] && rubriqueOf(x) === rubric)
  const body = `    <main class="container culture-une" data-culture="rubrique" data-rubrique="${rubric}">
      ${rubricBar(lang, list, rubric, videosOf(lang, list, videos).length > 0)}
      ${uneHtml(lang, items, s[`rubric_${rubric}`])}
    </main>`
  const head = cultureRubricHeadFor({ siteId, lang, rubric })
  return pageShell({ siteId, lang, head, cssHref, jsHref, body, langHrefs: cultureLangHrefs(null, bySlug), current: 'culture' })
}

// La page « Vidéos » : toutes les vidéos Culture de la langue, en cartes
// verticales 9:16 (celles de la bande de l'accueil), en grille. Le lecteur
// plein écran est celui de l'accueil (VideoPlayer.jsx), monté par le bundle
// d'entrée sur l'îlot [data-video-grid] (src/videoIsland.jsx) avec les
// données sérialisées dans la page. noindex, follow, hors sitemap, comme les
// pages filtrées. Une langue sans vidéo n'a pas cette page (writeCulturePages).
export function cultureVideosHtml({ siteId, lang, list, bySlug, cssHref, jsHref = null, videos = {} }) {
  const s = CULTURE_STRINGS[lang]
  const items = videosOf(lang, list, videos)
  const data = items.map(({ slug, youtube, title }) => ({ slug, youtube, title }))
  const body = `    <main class="container culture-une" data-culture="videos">
      ${rubricBar(lang, list, 'videos', items.length > 0)}
      <section class="vgrid" data-video-grid="">
        <div class="une__head"><h1 class="une__heading">${esc(s.videos)}</h1></div>
        <ul class="vgrid__list">${items.map((v, i) => videoCard(lang, v, i)).join('')}</ul>
        <script type="application/json" data-video-data="">${jsonForScript(data)}</script>
      </section>
    </main>`
  const head = cultureVideosHeadFor({ siteId, lang })
  return pageShell({ siteId, lang, head, cssHref, jsHref, body, langHrefs: cultureLangHrefs(null, bySlug), current: 'culture' })
}

// Les pages d'UNE vitrine : seulement ses langues. Les images ne sont copiées
// que pour les articles publiés dans au moins une de ses langues.
export async function writeCulturePages(site, dist, articles, cssHref, srcDir, now = Date.now(), videos = {}, seoTitles = {}, jsHref = null) {
  const bySlug = cultureLangsBySlug(articles)
  let n = 0
  const put = async (rel, html) => {
    const dir = path.join(dist, rel.replace(/^\/|\/$/g, ''))
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, 'index.html'), html, 'utf-8')
    n++
  }
  const langs = site.pages.map((p) => p.lang).filter((l) => siteOf(l) === site.id)
  for (const lang of langs) {
    await put(culturePath(lang), cultureIndexHtml({ siteId: site.id, lang, list: articles, bySlug, cssHref, jsHref, videos }))
    for (const rubric of rubricsOf(lang, articles))
      await put(cultureRubricPath(lang, rubric), cultureRubricHtml({ siteId: site.id, lang, rubric, list: articles, bySlug, cssHref, jsHref, videos }))
    if (videosOf(lang, articles, videos).length)
      await put(cultureVideosPath(lang), cultureVideosHtml({ siteId: site.id, lang, list: articles, bySlug, cssHref, jsHref, videos }))
    for (const article of articles.filter((a) => a.langs[lang]))
      await put(
        culturePath(lang, article.slug),
        cultureArticleHtml({ siteId: site.id, lang, article, list: articles, bySlug, cssHref, jsHref, now, videos, seoTitles }),
      )
  }
  for (const a of articles) {
    if (!a.image || !langs.some((l) => a.langs[l])) continue
    for (const ext of ['webp', 'jpg']) {
      const to = path.join(dist, cultureImagePath(a.slug, ext).replace(/^\//, ''))
      await mkdir(path.dirname(to), { recursive: true })
      await copyFile(path.join(srcDir, a.slug, `image.${ext}`), to)
    }
  }
  return n
}
