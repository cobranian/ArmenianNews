import { useMemo } from 'react'
import { useI18n } from '../i18n.jsx'
import { SITE_ID } from '../site.js'
import { newsRubricFromPath, newsPath } from '../../sites.config.js'
import { articlesFor } from '../newsSources.js'
import { pickUne, inRubric } from '../newsFeed.js'
import { RubricBar } from './RubricBar.jsx'
import { UneGrid } from './UneGrid.jsx'
import { NewsMore } from './NewsMore.jsx'
import { NewsBrowser } from './NewsBrowser.jsx'

// La vue « Actualités » et ses neuf sous-pages de rubrique. La rubrique vient
// de l'URL, comme la langue et la vue — lue une fois, au rendu : chaque
// rubrique est un fichier HTML prérendu à part (reactPages, sites.config.js).
//
//   - « À la une » (rubric null) : la grille de pickUne (une rubrique au plus
//     une fois) ;
//   - une rubrique : la grille de ses six articles les plus récents avec image
//     (sans la contrainte d'une rubrique par carte).
//
// Puis, dans les deux cas : la suite en cartes du même cadre (NewsMore, « Afficher
// plus » — aucun article de la grille n'y revient), et les carrousels par
// source filtrés sur la rubrique (NewsBrowser — une autre lecture, qui peut
// répéter).
//     Sans aucun article, un message et un lien vers « À la une » — la page
//     reste indexable : son URL ne dépend pas du snapshot de l'heure.
//
// `data-rubric` n'est pas décoratif : scripts/prerender.mjs le lit pour refuser
// de cuire « À la une » dans le fichier d'une rubrique (jumelle de data-view).
const UNE_SIZE = 6

export function NewsPage() {
  const { t, lang } = useI18n()
  const rubric = newsRubricFromPath(SITE_ID, window.location.pathname)
  const all = useMemo(() => articlesFor(lang), [lang])

  const pool = rubric ? inRubric(all, rubric) : all
  const une = rubric ? pool.filter((a) => a.image).slice(0, UNE_SIZE) : pickUne(pool, UNE_SIZE)
  const inUne = new Set(une.map((a) => a.id))
  const rest = pool.filter((a) => !inUne.has(a.id))
  const heading = rubric ? t(`rubric.${rubric}`) : t('news.une')

  return (
    <main className="viewpage newspage" data-rubric={rubric ?? 'une'}>
      <div className="container">
        <RubricBar current={rubric ?? 'une'} />
        {pool.length ? (
          <>
            <UneGrid articles={une} heading={heading} as="h1" />
            <NewsMore articles={rest} />
            <NewsBrowser rubric={rubric} />
          </>
        ) : (
          <section className="newspage__empty">
            <h1 className="une__heading">{heading}</h1>
            <p>{rubric ? t('news.empty.rubric') : t('news.empty')}</p>
            {rubric && (
              <p className="viewpage__back">
                <a href={newsPath(lang)}>{t('news.backToUne')}</a>
              </p>
            )}
          </section>
        )}
      </div>
    </main>
  )
}
