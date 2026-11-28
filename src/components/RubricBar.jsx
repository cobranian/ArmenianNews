import { useI18n } from '../i18n.jsx'
import { newsPath, NEWS_RUBRICS } from '../../sites.config.js'

// La barre des rubriques de la vue news : « À la une » puis les neuf rubriques,
// chacune un lien de document vers sa sous-page (newsPath) — pas d'onglet, pas
// d'état : chaque rubrique a son URL, prérendue et indexable. L'entrée courante
// porte aria-current. Sur téléphone, la barre défile à l'horizontale
// (global.css, .rubricbar).
export function RubricBar({ current = 'une' }) {
  const { t, lang } = useI18n()
  const items = [
    ['une', newsPath(lang), t('news.une')],
    ...NEWS_RUBRICS.map((r) => [r, newsPath(lang, r), t(`rubric.${r}`)]),
  ]
  return (
    <nav className="rubricbar" aria-label={t('news.rubrics')}>
      <ul className="rubricbar__list">
        {items.map(([id, href, label]) => (
          <li key={id}>
            <a
              className={`rubricbar__link${id === current ? ' is-current' : ''}`}
              href={href}
              aria-current={id === current ? 'page' : undefined}
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
