// Le fil d'actualités à plat d'une langue, pour l'accueil et la vue news.
//
// Module JS PLAT et sans import JSON (comme src/newsLangs.js) : Node, les tests
// et le bundle le lisent. `news` est passé en argument.
import { TAB_ORDER, EXTRA_FEEDS, feedFor, contentLang } from './newsLangs.js'
import { rubricOf } from './rubrics.js'
import { articleId } from './articleId.js'

const ARMENPRESS_NUM = /armenpress\.am\/(?:fr|en)\/article\/(\d+)/

const time = (a) => {
  const t = a.date ? Date.parse(a.date) : NaN
  return Number.isFinite(t) ? t : null
}

// Du plus récent au plus ancien, les articles sans date en dernier (tri stable).
function byDateDesc(a, b) {
  const ta = time(a)
  const tb = time(b)
  if (ta === null && tb === null) return 0
  if (ta === null) return 1
  if (tb === null) return -1
  return tb - ta
}

export function newsArticles(news, lang) {
  const read = contentLang(lang)
  const sources = [
    ...(TAB_ORDER[lang] || []).map((s) => [s, read]),
    ...(EXTRA_FEEDS[lang] || []),
  ]
  const seenUrl = new Set()
  const seenNum = new Set()
  const out = []
  for (const [source, feedLang] of sources) {
    for (const shelf of feedFor(news, source, feedLang)) {
      const key = shelf.categoryKey ?? shelf.sectionKey
      for (const a of shelf.articles || []) {
        if (!a?.url || !a.title || seenUrl.has(a.url)) continue
        // Même dépêche en deux éditions : l'édition française (lue d'abord) gagne.
        const num = source === 'armenpress' ? a.url.match(ARMENPRESS_NUM)?.[1] : null
        if (num && seenNum.has(num)) continue
        seenUrl.add(a.url)
        if (num) seenNum.add(num)
        out.push({
          id: articleId(a.url),
          url: a.url,
          // Titre traduit au build pour de/it (article-titles.mjs) ; sinon l'original.
          title: a.titles?.[lang] ?? a.title,
          titleLang: a.titles?.[lang] ? lang : feedLang,
          image: a.image ?? null,
          // Posé au build (withResumed) : la page de l'article a un résumé dans cette langue.
          resumed: !!a.resumed?.includes(lang),
          date: a.date ?? null,
          rubric: rubricOf(source, key, a),
          source,
          lang: feedLang,
        })
      }
    }
  }
  return out.sort(byDateDesc)
}

// Un article déjà résumé passe devant un plus récent qui ne l'est pas, sans
// vieillir la une de plus de 12 h : une panne des résumés ne la fige pas.
const READY_MS = 12 * 3600000
const readyIn = (articles) => {
  const limit = (time(articles.find((a) => time(a) !== null) ?? {}) ?? 0) - READY_MS
  return (a) => a.resumed && (time(a) ?? 0) >= limit
}

// Les n plus récents, les résumés d'abord ; rendus dans l'ordre du fil.
export function pickReady(articles, n = 6) {
  const ready = readyIn(articles)
  const kept = new Set([...articles.filter(ready), ...articles.filter((a) => !ready(a))].slice(0, n))
  return articles.filter((a) => kept.has(a))
}

// « À la une » : les plus récents avec image, une rubrique au plus une fois.
export function pickUne(articles, n = 6) {
  const ready = readyIn(articles)
  const byRubric = new Map()
  for (const a of articles) {
    if (!a.image) continue
    const cur = byRubric.get(a.rubric)
    if (!cur || (!ready(cur) && ready(a))) byRubric.set(a.rubric, a)
  }
  const picks = new Set(byRubric.values())
  return pickReady(articles.filter((a) => picks.has(a)), n)
}

export const inRubric = (articles, rubric) => articles.filter((a) => a.rubric === rubric)
