import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n.jsx'
import { useClientNow } from '../useClientNow.js'
import { UneCard } from './UneGrid.jsx'

// La suite de la une, façon RTS : les cartes de la grille (UneCard, même cadre —
// rangées de trois sur ordinateur, titre + vignette sur téléphone), six au
// départ, neuf de plus par clic sur « Afficher plus », bouton retiré quand tout
// est affiché.
//
// Hydratation : le premier rendu montre toujours les six premières — le
// prérendu cuit exactement ce que le navigateur rend avant tout clic. Le bouton
// n'agit qu'au client.
//
// Accessibilité : après un clic, le focus clavier passe au titre de la
// première carte ajoutée (sinon il resterait sur un bouton qui a reculé, ou
// disparu), avec `preventScroll` : la page ne saute pas.
const FIRST = 6
const STEP = 9

export function NewsMore({ articles, level = 'h2' }) {
  const { t } = useI18n()
  const now = useClientNow()
  const [shown, setShown] = useState(FIRST)
  const gridRef = useRef(null)
  const focusFrom = useRef(null)

  useEffect(() => {
    const i = focusFrom.current
    if (i == null) return
    focusFrom.current = null
    gridRef.current?.children[i]?.querySelector('a')?.focus({ preventScroll: true })
  }, [shown])

  if (!articles.length) return null
  const more = () => {
    focusFrom.current = shown
    setShown((n) => n + STEP)
  }
  return (
    <section className="newsmore" aria-label={t('news.latest')}>
      <div className="une__grid" ref={gridRef}>
        {articles.slice(0, shown).map((a) => (
          <UneCard key={a.id} a={a} lead={false} level={level} now={now} />
        ))}
      </div>
      {shown < articles.length && (
        <p className="newsmore__actions">
          <button type="button" className="newsmore__btn" onClick={more}>
            {t('news.more')}
          </button>
        </p>
      )}
    </section>
  )
}
