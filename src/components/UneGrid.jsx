import { useState } from 'react'
import { useI18n } from '../i18n.jsx'
import { articlePath } from '../../sites.config.js'
import { SOURCE_NAMES } from '../newsLangs.js'
import { cardImage, imageFailed } from '../cardImage.js'
import { useClientNow } from '../useClientNow.js'
import { Motif, hash, THEMES } from './motifs.jsx'

// La grille « À la une », façon RTS : une grande carte (2/3 de la largeur) et
// deux à sa droite, puis une rangée de trois. Sur téléphone : la grande carte,
// puis une liste (titre à gauche, vignette carrée à droite) — global.css.
//
// Chaque carte mène à la page résumé INTERNE de l'article (articlePath), pas à
// la source : c'est la page résumé qui renvoie à l'original. Un seul lien par
// carte, le titre, étendu à toute la carte en CSS (::after) : l'image n'est pas
// un second lien, sinon chaque carte annoncerait deux fois la même cible.
//
// L'âge part de l'heure du PRÉRENDU (useClientNow) et ne change qu'au montage :
// un « 3 h » cuit contre un « 5 h » calculé ferait refaire toute la page.
export function UneCard({ a, lead, level, now }) {
  const { t, lang, formatAge } = useI18n()
  const [broken, setBroken] = useState(false)
  const src = broken ? null : cardImage(a.source, a.image, lead ? 960 : 480)
  const seed = hash(a.url)
  const theme = THEMES[seed % THEMES.length]
  const age = a.date ? formatAge(a.date, now) : ''
  const Title = level
  return (
    <article className={`une__card${lead ? ' une__card--lead' : ''}`}>
      <div
        className={`une__media${src ? '' : ' une__media--motif'}${lead && src ? ' une__media--fit' : ''}`}
        style={src ? undefined : { '--c1': theme.c1, '--c2': theme.c2, '--ink': theme.ink }}
      >
        {/* La carte de tête montre son image ENTIÈRE, sur un fond flouté
            d'elle-même (même URL : une seule requête). Une affiche perdait son
            titre, un portrait son menton (une-fit.test). */}
        {lead && src && (
          <img className="une__backdrop" loading="eager" src={src} alt="" aria-hidden="true" referrerPolicy="no-referrer" />
        )}
        {src ? (
          // La grande carte est au premier écran de la vue : chargée tout de
          // suite. Les autres attendent (loading AVANT src, img-lazy.test).
          <img
            className="une__photo"
            loading={lead ? 'eager' : 'lazy'}
            src={src}
            alt=""
            referrerPolicy="no-referrer"
            ref={(el) => imageFailed(el) && setBroken(true)}
            onError={() => setBroken(true)}
          />
        ) : (
          <svg className="une__motif" viewBox="0 0 100 100" aria-hidden="true">
            <Motif index={seed} />
          </svg>
        )}
      </div>
      <div className="une__body">
        <span className="une__rubric">{t(`rubric.${a.rubric}`)}</span>
        <Title className="une__title" lang={a.titleLang !== lang ? a.titleLang : undefined}>
          <a href={articlePath(lang, a.id)}>{a.title}</a>
        </Title>
        <p className="une__meta">
          {age && <time dateTime={a.date}>{age}</time>}
          {age && ' · '}
          {SOURCE_NAMES[a.source]}
        </p>
      </div>
    </article>
  )
}

export function UneGrid({ articles, heading, as = 'h2', stamp = null }) {
  const now = useClientNow()
  const Heading = as
  const level = as === 'h1' ? 'h2' : 'h3'
  return (
    <section className="une">
      <div className="une__head">
        <Heading className="une__heading">{heading}</Heading>
        {stamp && <p className="une__stamp">{stamp}</p>}
      </div>
      {articles.length > 0 && (
        <div className="une__grid">
          {articles.map((a, i) => (
            <UneCard key={a.id} a={a} lead={i === 0} level={level} now={now} />
          ))}
        </div>
      )}
    </section>
  )
}
