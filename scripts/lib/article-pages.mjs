// scripts/lib/article-pages.mjs
/**
 * Les pages résumé des articles du fil — HTML complets écrits au build, hors du
 * bundle React et hors du prérendu, sur le modèle de culture-pages.mjs : même
 * coquille (static-shell.mjs), même feuille CSS, en-tête par site-meta.mjs
 * (articleHeadFor).
 *
 * Une page couvre chaque article du fil de la langue (newsArticles) PLUS
 * chaque entrée d'archive de moins de ARCHIVE_DAYS jours que ce fil aurait
 * retenue : un lien partagé hier ne doit pas tomber en 404 parce que l'article
 * a quitté la une.
 *
 * DÉTERMINISME. Le déploiement est horaire : une page ne doit changer que si
 * son contenu change. `now` ne sert donc QU'À la coupure des 30 jours — jamais
 * à un âge affiché, jamais à « mis à jour à ». Et « À lire aussi » cite les
 * articles PRÉCÉDENTS de la rubrique (date strictement antérieure), qui ne
 * bougent plus, pas les plus récents.
 *
 * Le résumé est celui de la langue de la page, et d'elle seule (`resumes[lang]`,
 * de/it compris). Jamais le résumé d'une autre langue en repli : sans lui, la
 * page n'a ni bloc de résumé ni mention IA.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  NEWS_RUBRICS, NEWS_RUBRIC_SLUGS, ALL_LANGS, articlePath, briefPath, articleUrl, langHrefsFor, langPath, newsPath, newsUrl, siteOf,
} from '../../sites.config.js'
import { ARTICLE_STRINGS } from '../../src/articleStrings.js'
import { BRIEF_STRINGS } from '../../src/briefStrings.js'
import { CULTURE_STRINGS } from '../../src/cultureStrings.js'
import { RUBRIC_LABELS } from '../../src/rubricLabels.js'
import { TAB_ORDER, EXTRA_FEEDS, SOURCE_NAMES, contentLang } from '../../src/newsLangs.js'
import { newsArticles } from '../../src/newsFeed.js'
import { articleId } from '../../src/articleId.js'
import { cardImage } from '../../src/cardImage.js'
import { ARCHIVE_DAYS } from './article-resumes.mjs'
import { articleHeadFor } from './site-meta.mjs'
import { longDate } from './brief-links.mjs'
import { esc, pageShell } from './static-shell.mjs'

const DAY = 86400000
const ARMENPRESS_NUM = /armenpress\.am\/(?:fr|en)\/article\/(\d+)/
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}/
const READ_ALSO_MAX = 3

const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '')
const domainOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
const time = (d) => {
  const t = d ? Date.parse(d) : NaN
  return Number.isFinite(t) ? t : null
}

// Les [source, édition] que le fil de `lang` lit — la même liste que newsArticles.
function feedSources(lang) {
  const read = contentLang(lang)
  return [...(TAB_ORDER[lang] || []).map((s) => [s, read]), ...(EXTRA_FEEDS[lang] || [])]
}

// Les articles qui ont une page en `lang` : le fil vivant, puis l'archive de
// moins de 30 jours que ce fil aurait retenue (même source ET même édition).
// Un id égal à un slug de rubrique de la langue est écarté : la rubrique prime.
export function pageArticles(lang, { news, archive = {}, now = Date.now(), log = console } = {}) {
  const sources = feedSources(lang)
  const limit = now - ARCHIVE_DAYS * DAY
  const reserved = new Set(Object.values(NEWS_RUBRIC_SLUGS[lang] ?? {}).map((s) => s.replace(/\/$/, '')))
  const seenUrl = new Set()
  const seenId = new Set()
  const seenNum = new Set()
  const out = []
  const add = (a) => {
    if (reserved.has(a.id)) {
      log.warn?.(`  ⚠ page résumé ${lang}/${a.id} écartée : id égal à un slug de rubrique`)
      return
    }
    if (seenId.has(a.id)) return
    seenId.add(a.id)
    out.push(a)
  }
  for (const a of newsArticles(news, lang)) {
    seenUrl.add(a.url)
    const num = a.source === 'armenpress' ? a.url.match(ARMENPRESS_NUM)?.[1] : null
    if (num) seenNum.add(num)
    add(a)
  }
  const rank = (e) => sources.findIndex(([s, l]) => s === e.source && l === e.lang)
  const old = Object.entries(archive)
    .map(([url, e]) => ({ ...e, url }))
    .filter((e) => !seenUrl.has(e.url) && e.title && rank(e) >= 0)
    .filter((e) => {
      const t = time(e.date) ?? time(e.checkedAt)
      return t !== null && t >= limit
    })
    // L'édition lue d'abord gagne (comme newsArticles) ; l'url départage.
    .sort((a, b) => rank(a) - rank(b) || (a.url < b.url ? -1 : a.url > b.url ? 1 : 0))
  for (const e of old) {
    const num = e.source === 'armenpress' ? e.url.match(ARMENPRESS_NUM)?.[1] : null
    if (num && seenNum.has(num)) continue
    if (num) seenNum.add(num)
    add({
      id: articleId(e.url),
      url: e.url,
      title: e.titles?.[lang] ?? e.title,
      titleLang: e.titles?.[lang] ? lang : e.lang,
      image: e.image ?? null,
      date: e.date ?? null,
      rubric: NEWS_RUBRICS.includes(e.rubric) ? e.rubric : null,
      source: e.source,
      lang: e.lang,
    })
  }
  return out
}

// La barre de rubriques : la MÊME structure et les mêmes classes que
// src/components/RubricBar.jsx, rendue ici à la main. Les pages de la brève
// (brief-pages.mjs) la portent aussi, « Résumé » en entrée courante.
export function rubricBar(lang, current) {
  const s = ARTICLE_STRINGS[lang]
  const items = [
    ['une', newsPath(lang), s.une],
    ['resume', briefPath(lang), BRIEF_STRINGS[lang].rubric],
    ...NEWS_RUBRICS.map((r) => [r, newsPath(lang, r), RUBRIC_LABELS[lang][r]]),
  ]
  const lis = items
    .map(([id, href, label]) => {
      const cur = id === current
      return `<li><a class="rubricbar__link${cur ? ' is-current' : ''}" href="${href}"${cur ? ' aria-current="true"' : ''}>${esc(label)}</a></li>`
    })
    .join('')
  return `<nav class="rubricbar" aria-label="${esc(s.rubrics)}"><ul class="rubricbar__list">${lis}</ul></nav>`
}

function crumbs(siteId, lang, rubric) {
  const s = ARTICLE_STRINGS[lang]
  const items = [
    [BRIEF_STRINGS[lang].home, langPath(siteId, lang)],
    [s.crumbs, newsPath(lang)],
    ...(rubric ? [[RUBRIC_LABELS[lang][rubric], newsPath(lang, rubric)]] : []),
  ]
  return `<nav class="article__crumbs" aria-label="${esc(s.crumbs)}">${items
    .map(([label, href]) => `<a href="${href}">${esc(label)}</a>`)
    .join('<span aria-hidden="true"> › </span>')}</nav>`
}

// Les trois articles PRÉCÉDENTS de la même rubrique : date strictement
// antérieure, les plus proches d'abord (id départage). Déterministe : ils ne
// changent plus une fois passés.
export function readAlsoPicks(article, list) {
  const t = time(article.date)
  if (t === null || !article.rubric) return []
  return list
    .filter((x) => x.id !== article.id && x.rubric === article.rubric && (time(x.date) ?? Infinity) < t)
    .sort((a, b) => time(b.date) - time(a.date) || (a.id < b.id ? -1 : 1))
    .slice(0, READ_ALSO_MAX)
}

// Un résumé est propre à une langue : la barre de langue renvoie à l'actualité
// de chaque langue, jamais à une traduction qui n'existe pas.
// L'article existe sous la même adresse (articleId) dans chaque langue dont le
// fil le lit : fr, de et it pour un article français. Ailleurs, la liste.
export const articleLangHrefs = (id = null, present = []) => {
  const list = langHrefsFor(ALL_LANGS, newsUrl, null)
  return Object.fromEntries(ALL_LANGS.map((l) => [l, present.includes(l) ? articleUrl(l, id) : list[l]]))
}

// Les ids qui ont une page, par langue : jamais de lien de langue vers un 404.
export const pageIds = (opts) =>
  Object.fromEntries(ALL_LANGS.map((l) => [l, new Set(pageArticles(l, { ...opts, log: { warn() {} } }).map((a) => a.id))]))

export function articleHtml({ siteId, lang, article, list, archive = {}, cssHref, jsHref = null, present = [] }) {
  const s = ARTICLE_STRINGS[lang]
  const resume = archive[article.url]?.resumes?.[lang]
  const summary = typeof resume === 'string' && resume.trim() ? resume.trim() : null
  const foreign = article.lang !== lang
  // « Article original en français / anglais » (de/it) : à côté du bouton
  // qui y mène (spec, § Données) — c'est le lien qu'elle qualifie.
  const origin = foreign ? (article.lang === 'fr' ? s.originalFr : article.lang === 'en' ? s.originalEn : null) : null
  const src = SOURCE_NAMES[article.source] ?? article.source
  const day = article.date?.match(DAY_ONLY)?.[0]
  const img = cardImage(article.source, article.image)
  const titleLang = article.titleLang ?? article.lang
  const itemLang = titleLang !== lang ? ` lang="${titleLang}"` : ''
  const picks = readAlsoPicks(article, list)
  const more = picks.length
    ? `<section class="article__more"><h2>${esc(fill(s.readAlso, { rubric: RUBRIC_LABELS[lang][article.rubric] }))}</h2><ul class="article__list">${picks
        .map((x) => `<li><a href="${articlePath(lang, x.id)}"${(x.titleLang ?? x.lang) !== lang ? ` lang="${x.titleLang ?? x.lang}"` : ''}>${esc(x.title)}</a></li>`)
        .join('')}</ul></section>`
    : ''
  // Une adresse de flux qui n'est pas http(s) (javascript:…) ne devient pas un lien.
  const cta = /^https?:/i.test(article.url)
    ? `<a class="article__cta" href="${esc(article.url)}" rel="noopener">${esc(fill(s.readFull, { domain: domainOf(article.url) }))}</a>`
    : ''
  const body = `    <main class="container article" data-article="${article.id}">
      ${rubricBar(lang, article.rubric ?? 'une')}
      ${crumbs(siteId, lang, article.rubric)}
      <h1 class="article__title"${itemLang}>${esc(article.title)}</h1>
      <p class="article__meta">${esc(src)}${day ? ` · <time datetime="${day}">${esc(longDate(lang, day))}</time>` : ''}</p>
      ${img ? `<figure class="article__figure"><div class="article__frame"><img class="article__backdrop" src="${esc(img)}" alt="" aria-hidden="true" referrerpolicy="no-referrer" decoding="async"><img class="article__photo" src="${esc(img)}" alt="" referrerpolicy="no-referrer" decoding="async"></div><figcaption class="article__credit">${esc(CULTURE_STRINGS[lang].image)} : ${esc(src)}</figcaption></figure>` : ''}
      ${summary ? `<div class="article__summary"><p class="article__text">${esc(summary)}</p><p class="article__ai">${esc(s.aiNote)}</p></div>` : ''}
      <p class="article__read">${cta}${origin ? `<span class="article__origin">${esc(origin)}</span>` : ''}</p>
      ${more}
    </main>`
  const description = summary ? [...summary].slice(0, 200).join('') : `${article.title} — ${src}`
  const head = articleHeadFor({ siteId, lang, id: article.id, title: article.title, description })
  return pageShell({ siteId, lang, head, cssHref, jsHref, body, langHrefs: articleLangHrefs(article.id, present), current: 'news' })
}

// Les pages d'une langue : { id, path, html }.
export function articlePagesFor(siteId, lang, { news, archive = {}, now = Date.now(), cssHref = '/assets/x.css', jsHref = null, log = console, ids = pageIds({ news, archive, now }) } = {}) {
  const list = pageArticles(lang, { news, archive, now, log })
  return list.map((article) => ({
    id: article.id,
    path: articlePath(lang, article.id),
    html: articleHtml({ siteId, lang, article, list, archive, cssHref, jsHref, present: ALL_LANGS.filter((l) => ids[l].has(article.id)) }),
  }))
}

export async function writeArticlePages(site, dist, { news, archive, now = Date.now(), cssHref, jsHref = null, log = console }) {
  let n = 0
  const langs = site.pages.map((p) => p.lang).filter((l) => siteOf(l) === site.id)
  const ids = pageIds({ news, archive, now })
  for (const lang of langs) {
    for (const p of articlePagesFor(site.id, lang, { news, archive, now, cssHref, jsHref, log, ids })) {
      const dir = path.join(dist, p.path.replace(/^\/|\/$/g, ''))
      await mkdir(dir, { recursive: true })
      await writeFile(path.join(dir, 'index.html'), p.html, 'utf-8')
      n++
    }
  }
  return n
}
