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
import { ALL_LANGS, CULTURE_RUBRICS, culturePath, cultureUrl, cultureRubricPath, cultureImagePath, langHrefsFor, siteOf } from '../../sites.config.js'
import { CULTURE_STRINGS } from '../../src/cultureStrings.js'
import { cultureHeadFor, cultureRubricHeadFor } from './site-meta.mjs'
import { focusY, objectPosition } from './culture-focus.mjs'
import { shareBarHtml } from './share-html.mjs'
import { cultureLangsBySlug, rubriqueOf } from './culture-links.mjs'
import { longDate } from './brief-links.mjs'
import { renderMarkdown } from './culture-markdown.mjs'
import { esc, pageShell } from './static-shell.mjs'
import { validEvent, pageSources } from './culture-validate.mjs'
import { videoFor, embedUrl } from './culture-videos.mjs'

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
// 'tous', une rubrique, ou null (article sans rubrique : rien de courant).
function rubricBar(lang, list, current) {
  const s = CULTURE_STRINGS[lang]
  const rubrics = rubricsOf(lang, list)
  if (!rubrics.length) return ''
  const item = (id, href, label) =>
    `<li><a class="rubricbar__link${id === current ? ' is-current' : ''}" href="${href}"${id === current ? ' aria-current="page"' : ''}>${esc(label)}</a></li>`
  const items = [
    item('tous', culturePath(lang), s.all),
    ...rubrics.map((r) => item(r, cultureRubricPath(lang, r), s[`rubric_${r}`])),
  ]
  return `<nav class="rubricbar" aria-label="${esc(s.rubricsLabel)}"><ul class="rubricbar__list">${items.join('')}</ul></nav>`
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
      ${rubricBar(lang, list, rubriqueOf(article))}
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

export function cultureIndexHtml({ siteId, lang, list, bySlug, cssHref, jsHref = null }) {
  const s = CULTURE_STRINGS[lang]
  const items = list.filter((x) => x.langs[lang])
  const content = items.length
    ? `<ul class="culture-list">${items.map(card(lang)).join('')}</ul>`
    : `<p class="culture__intro">${esc(s.empty)}</p>`
  const body = `    <main class="container culture" data-culture="index">
      <h1 class="culture__title">${esc(s.title)}</h1>
      <p class="culture__intro">${esc(s.description)}</p>
      ${rubricBar(lang, list, 'tous')}
      ${content}
    </main>`
  const head = cultureHeadFor({ siteId, lang, bySlug, robots: items.length ? null : 'noindex, follow' })
  return pageShell({ siteId, lang, head, cssHref, jsHref, body, langHrefs: cultureLangHrefs(null, bySlug), current: 'culture', currentPage: true })
}

// L'index filtré par rubrique : les mêmes cartes que l'index, restreintes à la
// rubrique. noindex, follow, hors sitemap (cultureRubricHeadFor) : un doublon
// partiel de l'index n'a rien à faire dans un moteur de recherche.
export function cultureRubricHtml({ siteId, lang, rubric, list, bySlug, cssHref, jsHref = null }) {
  const s = CULTURE_STRINGS[lang]
  const items = list.filter((x) => x.langs[lang] && rubriqueOf(x) === rubric)
  const body = `    <main class="container culture" data-culture="rubrique" data-rubrique="${rubric}">
      <h1 class="culture__title">${esc(s.title)}</h1>
      <p class="culture__intro">${esc(s[`rubric_${rubric}`])}</p>
      ${rubricBar(lang, list, rubric)}
      <ul class="culture-list">${items.map(card(lang)).join('')}</ul>
    </main>`
  const head = cultureRubricHeadFor({ siteId, lang, rubric })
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
    await put(culturePath(lang), cultureIndexHtml({ siteId: site.id, lang, list: articles, bySlug, cssHref, jsHref }))
    for (const rubric of rubricsOf(lang, articles))
      await put(cultureRubricPath(lang, rubric), cultureRubricHtml({ siteId: site.id, lang, rubric, list: articles, bySlug, cssHref, jsHref }))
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
