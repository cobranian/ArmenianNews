import { useI18n } from '../i18n.jsx'
import { articlePath } from '../../sites.config.js'
import { SOURCE_NAMES } from '../newsLangs.js'
import { useClientNow } from '../useClientNow.js'

// La liste chronologique sous la grille : 30 articles par page de vue, sans
// pagination à cette étape (décision de la spec, « Nombre d'articles par
// page »). Texte seul — rubrique, titre, âge · source —, chaque titre menant à
// la page résumé interne. L'âge part de l'heure du prérendu (useClientNow).
// (Non exporté : un export non-composant ici ajouterait un avertissement
// react-refresh au lint.)
const NEWS_LIST_MAX = 30

export function NewsList({ articles }) {
  const { t, lang, formatAge } = useI18n()
  const now = useClientNow()
  if (!articles.length) return null
  return (
    <section className="newslist">
      <h2 className="newslist__heading">{t('news.latest')}</h2>
      <ol className="newslist__items">
        {articles.slice(0, NEWS_LIST_MAX).map((a) => {
          const age = a.date ? formatAge(a.date, now) : ''
          return (
            <li className="newslist__item" key={a.id}>
              <span className="newslist__rubric">{t(`rubric.${a.rubric}`)}</span>
              <h3 className="newslist__title" lang={a.lang !== lang ? a.lang : undefined}>
                <a href={articlePath(lang, a.id)}>{a.title}</a>
              </h3>
              <p className="newslist__meta">
                {age && <time dateTime={a.date}>{age}</time>}
                {age && ' · '}
                {SOURCE_NAMES[a.source]}
              </p>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
