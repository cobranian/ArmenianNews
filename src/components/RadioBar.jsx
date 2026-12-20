import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n.jsx'
import { BRIEF_STRINGS } from '../briefStrings.js'
import { STATIONS } from '../radio/stations.js'
import { engine } from '../radio/engine.js'
import { useRadio, useSpectrum } from '../radio/useRadio.js'
import { StationChips } from './Radio.jsx'
import { MusicRow } from './MusicRow.jsx'
import { useMusicBar } from '../music/useMusicBar.js'
import { musicBar, followLinks } from '../music/musicBar.js'

// La barre radio permanente (spec 2026-11-28, § 7) : fixée en bas de chaque
// page, présente même radio éteinte, repliée par défaut. ▶/⏸, la station,
// « En direct » et l'égaliseur quand le flux sonne, « Suivante », et la
// bascule « Voir les 17 stations » qui déplie la liste — les MÊMES puces que
// la console de /radio/ (StationChips), à plat.
//
// Montée par main.jsx dans #radio-bar-ui, HORS de #root, avec createRoot : elle
// n'est jamais prérendue ni hydratée, et rien de ce qu'elle affiche ne peut
// faire diverger l'hydratation de la page. C'est aussi elle qui construit le
// moteur (en s'abonnant) et lui confie les noms traduits.
export function RadioBar() {
  const { t, lang } = useI18n()
  const { stationId, playing, loading, error, blocked, live } = useRadio()
  const [open, setOpen] = useState(false)
  const canvasRef = useRef(null)
  const plain = !!STATIONS.find((s) => s.id === stationId)?.plain
  useSpectrum(canvasRef, { playing, plain, bars: 10, gap: 2 })

  // Les noms de station et la marque de l'écran verrouillé.
  useEffect(() => {
    engine.setTranslator(t)
  }, [t])

  // La file laissée par la page Musique, reprise à l'arrivée (une fois : la
  // barre survit ensuite à la navigation sans rechargement).
  const music = useMusicBar()
  useEffect(() => {
    followLinks()
    musicBar.resume()
  }, [])

  const label = BRIEF_STRINGS[lang]?.radioLive ?? BRIEF_STRINGS.fr.radioLive
  const status = error ? t('radio.error') : loading ? t('radio.loading') : blocked ? t('radio.resume') : null

  if (music.active) return <MusicRow music={music} />

  return (
    <div
      className={`rbar${open ? ' is-open' : ''}`}
      role="region"
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) setOpen(false)
      }}
    >
      {/* La liste dépliée s'ouvre AU-DESSUS de la rangée, qui garde sa
          hauteur : la marge basse réservée sur <body> reste juste. */}
      <div className="rbar__panel" hidden={!open}>
        <div className="container">
          <StationChips stationId={stationId} open drum={false} id="rbar-stations" />
        </div>
      </div>

      <div className="container rbar__row">
        <button
          type="button"
          className={`rbar__play${playing ? ' is-playing' : ''}`}
          aria-pressed={playing}
          aria-label={playing ? t('radio.pause') : t('radio.play')}
          onClick={() => engine.toggle()}
        >
          {/* SVG et non glyphes : « ▶ » s'affiche en émoji sur iOS. */}
          <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
            {playing ? <path d="M2.5 1.5H5v9H2.5zM7 1.5h2.5v9H7z" /> : <path d="M3 1.5v9l7.5-4.5z" />}
          </svg>
        </button>

        <div className="rbar__info">
          <span className="rbar__station">{t(`radio.st.${stationId}`)}</span>
          <span className="rbar__status" role="status">
            {status ??
              (live && (
                <span className="rbar__live">
                  <span className="rbar__dot" aria-hidden="true" />
                  {t('radio.onair')}
                </span>
              ))}
          </span>
        </div>

        {playing && <canvas className="rbar__eq" ref={canvasRef} aria-hidden="true" />}

        <button type="button" className="rbar__next" aria-label={t('radio.remote.next')} onClick={() => engine.next()}>
          <svg viewBox="0 0 20 18" aria-hidden="true" focusable="false">
            <path d="M3 0l13 9-13 9zM17 0h3v18h-3z" />
          </svg>
        </button>

        {/* Le nombre entre par le gabarit `{n}` de la clé, comme dans la
            console : il vient de STATIONS.length, jamais d'une chaîne (voir
            le commentaire de la bascule dans Radio.jsx). */}
        <button
          type="button"
          className="rbar__toggle"
          aria-expanded={open}
          aria-controls="rbar-stations"
          onClick={() => setOpen((v) => !v)}
        >
          {/* Dépliée, sur téléphone, la bascule n'affiche que son chevron (le
              texte reste son nom accessible) : « Տեսնել ավելի քիչ » sur deux
              lignes rognait le nom de la station à 390px (global.css). */}
          <span className="rbar__toggle-text">{open ? t('radio.stations.less') : t('radio.stations.all').replace('{n}', STATIONS.length)}</span>
          <span className="rbar__toggle-chev" aria-hidden="true">{open ? ' ⌄' : ' ⌃'}</span>
        </button>
      </div>
    </div>
  )
}
