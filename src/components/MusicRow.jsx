import { useI18n } from '../i18n.jsx'
import { musicPath } from '../../sites.config.js'
import { musicBar } from '../music/musicBar.js'
import { musicStrings } from '../music/musicStrings.js'

// La rangée musicale : elle prend la place de la rangée radio tant qu'une file
// venue de la page Musique joue (src/music/musicBar.js). ✕ rend la barre à la
// radio. Le lecteur YouTube, lui, reste visible au-dessus de la barre
// (.mbar-player) : YouTube interdit un lecteur caché.
export function MusicRow({ music }) {
  const { lang } = useI18n()
  const s = musicStrings(lang)
  const song = music.songs[music.i]
  if (!song) return null
  const home = musicPath(lang)
  return (
    <div className="rbar mbar" role="region" aria-label={s.bar}>
      <div className="container rbar__row">
        <button
          type="button"
          className={`rbar__play${music.playing ? ' is-playing' : ''}`}
          aria-pressed={music.playing}
          aria-label={music.playing ? s.pause : s.play}
          onClick={() => musicBar.toggle()}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
            {music.playing ? <path d="M2.5 1.5H5v9H2.5zM7 1.5h2.5v9H7z" /> : <path d="M3 1.5v9l7.5-4.5z" />}
          </svg>
        </button>

        <div className="rbar__info">
          <a className="rbar__station mbar__title" href={song.slug ? `${home}${song.slug}/` : home}>
            {song.title}
          </a>
          <span className="rbar__status" role="status">
            {music.blocked && !music.playing ? s.tap : song.artist}
          </span>
        </div>

        <button type="button" className="rbar__next mbar__prev" aria-label={s.prev} onClick={() => musicBar.prev()}>
          <svg viewBox="0 0 20 18" aria-hidden="true" focusable="false">
            <path d="M17 0L4 9l13 9zM0 0h3v18H0z" />
          </svg>
        </button>

        <button type="button" className="rbar__next" aria-label={s.next} onClick={() => musicBar.next()}>
          <svg viewBox="0 0 20 18" aria-hidden="true" focusable="false">
            <path d="M3 0l13 9-13 9zM17 0h3v18h-3z" />
          </svg>
        </button>

        <a className="rbar__toggle mbar__open" href={home}>
          {s.open}
        </a>

        <button type="button" className="rbar__next mbar__close" aria-label={s.close} onClick={() => musicBar.close()}>
          <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
            <path d="M2 2l8 8M10 2l-8 8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  )
}
