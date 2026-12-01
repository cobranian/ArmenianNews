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

// « À la une » : les plus récents avec image, une rubrique au plus une fois.
export function pickUne(articles, n = 6) {
  const rubrics = new Set()
  const out = []
  for (const a of articles) {
    if (out.length >= n) break
    if (!a.image || rubrics.has(a.rubric)) continue
    rubrics.add(a.rubric)
    out.push(a)
  }
  return out
}

export const inRubric = (articles, rubric) => articles.filter((a) => a.rubric === rubric)
