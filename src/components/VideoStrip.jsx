import { useCallback, useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n.jsx'
import { cultureImagePath } from '../../sites.config.js'
import { VideoPlayer } from './VideoPlayer.jsx'
import { formatDuration, itemKey } from '../videoItem.js'

// « La culture en vidéo » (spec 2026-11-28, § 2.3) : une bande de cartes
// verticales 9:16, cinq de front et des flèches ‹ › sur ordinateur, environ
// 2,2 et le défilement au doigt sur téléphone. La carte montre l'IMAGE DE
// L'ARTICLE Culture, pas la vignette YouTube (son texte incrusté se
// superposerait au nôtre), le titre du Short et sa durée.
//
// `videos` vient de `virtual:culture-videos` (vite.config.js) : la langue de
// la page, articles publiés seulement, la plus récente en tête.
//
// La bande est prérendue ; le lecteur (VideoPlayer, en portail) n'existe
// qu'après un clic, donc rien ici ne dépend de l'écran au premier rendu. Les
// flèches partent de l'état du prérendu (‹ inactive, › active) et ne se
// recalent qu'au montage.
//
// La même bande sert « L'actualité en vidéo » (plan 3) : titleKey et id
// propres, carte = l'affiche R2 (v.poster) et la durée mesurée ; `playlist`
// (par défaut `videos`) est la liste que reçoit le lecteur — les nouvelles
// du jour PUIS la Culture, si bien qu'un clic sur la 3e nouvelle ouvre
// l'index 2 et enchaîne ensuite sur les Shorts.
export function VideoStrip({ videos, titleKey = 'video.title', id = 'videos', playlist }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(null)
  const [edges, setEdges] = useState({ start: true, end: false })
  const [broken, setBroken] = useState({})
  const trackRef = useRef(null)
  const cardsRef = useRef([])

  const measure = useCallback(() => {
    const el = trackRef.current
    if (!el) return
    setEdges({
      start: el.scrollLeft < 5,
      end: el.scrollLeft + el.clientWidth > el.scrollWidth - 5,
    })
  }, [])

  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    measure()
    el.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      el.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [measure])

  // Le focus revient à la carte qui a ouvert le lecteur.
  const openerRef = useRef(null)
  const close = useCallback(() => {
    setOpen(null)
    const card = cardsRef.current[openerRef.current]
    if (card) requestAnimationFrame(() => card.focus())
  }, [])

  if (!videos?.length) return null

  const page = (dir) => {
    const el = trackRef.current
    if (el) el.scrollBy({ left: dir * el.clientWidth, behavior: 'smooth' })
  }

  return (
    <section className="videos" id={id} aria-labelledby={`${id}-title`}>
      <div className="container">
        <div className="videos__head">
          <h2 id={`${id}-title`} className="videos__title">
            {t(titleKey)}
          </h2>
          <div className="videos__arrows">
            <button type="button" onClick={() => page(-1)} disabled={edges.start} aria-label={t('video.stripPrev')}>
              <span aria-hidden="true">‹</span>
            </button>
            <button type="button" onClick={() => page(1)} disabled={edges.end} aria-label={t('video.stripNext')}>
              <span aria-hidden="true">›</span>
            </button>
          </div>
        </div>
        <ul className="videos__track" ref={trackRef}>
          {videos.map((v, i) => (
            <li key={itemKey(v)}>
              <button
                type="button"
                className="vcard"
                ref={(el) => (cardsRef.current[i] = el)}
                onClick={() => {
                  openerRef.current = i
                  setOpen(i)
                }}
              >
                {v.poster && !broken[itemKey(v)] ? (
                  <img
                    // Sous le pli : différée (loading AVANT src, img-lazy.test).
                    loading="lazy"
                    decoding="async"
                    src={v.poster}
                    alt=""
                    onError={() => setBroken((b) => ({ ...b, [itemKey(v)]: true }))}
                  />
                ) : v.image && !broken[v.slug] ? (
                  <img
                    // Sous le pli : différée (loading AVANT src, img-lazy.test).
                    loading="lazy"
                    decoding="async"
                    src={cultureImagePath(v.slug, 'webp')}
                    alt=""
                    onError={() => setBroken((b) => ({ ...b, [v.slug]: true }))}
                  />
                ) : (
                  <span className="vcard__motif" aria-hidden="true" />
                )}
                <span className="vcard__text">
                  <span className="vcard__title">{v.title}</span>
                  {/* Pas de durée : les 252 fiches de culture-videos.json disent
                      toutes PT44S, ce qui est faux pour certaines (Gorky dure
                      50 s). Décision de Nareg du 28 nov. 2026 : « ▶ » seul tant
                      que les durées ne sont pas mesurées sur les vraies vidéos. */}
                  <span className="vcard__pill" aria-hidden="true">
                    <span className="vcard__play">▶</span>
                    {formatDuration(v.duration) && <span className="vcard__time">{formatDuration(v.duration)}</span>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {open != null && <VideoPlayer videos={playlist ?? videos} index={open} onClose={close} />}
    </section>
  )
}
