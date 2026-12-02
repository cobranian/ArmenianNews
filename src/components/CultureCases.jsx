import { useState } from 'react'
import { useI18n } from '../i18n.jsx'
import { culturePath, cultureImagePath } from '../../sites.config.js'
import { CULTURE_STRINGS } from '../cultureStrings.js'

// Les quatre cases Culture de l'accueil (spec 2026-11-28, § 2.2) : les quatre
// derniers articles publiés dans la langue de la page, image 3:4 sous un
// dégradé sombre, la rubrique Culture et le titre par-dessus. « Tous les
// articles » mène à l'index. Quatre de front sur ordinateur, 2 × 2 sur
// tablette, une rangée qui défile au doigt (scroll-snap) sur téléphone.
//
// Un seul lien par case, le titre, étendu à toute la case en CSS (::after),
// comme les cartes de la une : l'image n'est pas un second lien.
//
// Les articles viennent de `virtual:culture-teaser` (vite.config.js), déjà
// filtrés sur la langue. Rien à afficher → rien de rendu.
export function CultureCases({ items }) {
  const { lang } = useI18n()
  const [broken, setBroken] = useState({})
  if (!items?.length) return null
  const s = CULTURE_STRINGS[lang]
  return (
    <section className="ccases container" id="culture" aria-labelledby="ccases-title">
      <div className="ccases__head">
        <h2 id="ccases-title" className="ccases__title">
          {s.nav}
        </h2>
        <a className="ccases__all" href={culturePath(lang)}>
          {s.all}
        </a>
      </div>
      <ul className="ccases__list">
        {items.map((x) => (
          <li key={x.slug} className="ccase">
            {x.image && !broken[x.slug] ? (
              <img
                // Sous le pli : différée (loading AVANT src, img-lazy.test).
                loading="lazy"
                decoding="async"
                src={cultureImagePath(x.slug, 'webp')}
                alt=""
                // Un portrait garde le haut (scripts/lib/culture-focus.mjs).
                style={x.focus == null ? undefined : { objectPosition: `50% ${Math.round(x.focus * 100)}%` }}
                onError={() => setBroken((b) => ({ ...b, [x.slug]: true }))}
              />
            ) : (
              <span className="ccase__motif" />
            )}
            <div className="ccase__text">
              <span className="ccase__rubric">{(x.rubrique && s[`rubric_${x.rubrique}`]) || s.nav}</span>
              <h3 className="ccase__title">
                <a href={culturePath(lang, x.slug)}>{x.title}</a>
              </h3>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
