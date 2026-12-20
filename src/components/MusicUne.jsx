import { useEffect, useState } from 'react'
import { useI18n } from '../i18n.jsx'
import { musicPath } from '../../sites.config.js'
import { loadUne, findArtist, pickDays } from '../music/musicUne.js'
import { musicStrings } from '../music/musicStrings.js'

// une.json, lu après le montage (jamais au prérendu : voir musicUne.js).
function useUne() {
  const [une, setUne] = useState(null)
  useEffect(() => {
    let on = true
    loadUne().then((d) => on && setUne(d))
    return () => {
      on = false
    }
  }, [])
  return une
}

// Le bloc « À écouter » de l'accueil : les artistes nés ou disparus ce
// jour-là (à défaut, dans la semaine), puis les dernières sorties. Chaque case
// mène à la page de l'artiste dans la Musique. Rien à afficher → rien de rendu.
export function MusicUne() {
  const { lang } = useI18n()
  const une = useUne()
  if (!une) return null
  const s = musicStrings(lang)
  const days = pickDays(une.jour, une.artists)
  const taken = new Set(days.map((d) => d.slug))
  const items = [
    ...days.map((d) => ({ slug: d.slug, name: d.name, cover: d.cover, tag: d.today ? s.today : s.week, sub: (d.kind === 'b' ? s.born : s.died).replace('{y}', d.year) })),
    ...une.recent.filter((r) => !taken.has(r.slug)).map((r) => ({ slug: r.slug, name: r.a, cover: r.c, tag: s.fresh, sub: r.t })),
  ].slice(0, 6)
  if (!items.length) return null
  return (
    <section className="mune container" aria-labelledby="mune-title">
      <div className="ccases__head">
        <h2 id="mune-title" className="ccases__title">
          {s.title}
        </h2>
        <a className="ccases__all" href={musicPath(lang)}>
          {s.all}
        </a>
      </div>
      <ul className="mune__list">
        {items.map((x) => (
          <li key={x.slug} className="mune__item">
            {x.cover ? <img loading="lazy" decoding="async" src={x.cover} alt="" referrerPolicy="no-referrer" /> : <span className="mune__motif" aria-hidden="true">♪</span>}
            <div className="mune__text">
              <span className="mune__tag">{x.tag}</span>
              <a className="mune__name" href={`${musicPath(lang)}${x.slug}/`}>
                {x.name}
              </a>
              <span className="mune__sub">{x.sub}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

// « Écouter cet artiste » : un lien vers la page Musique de l'artiste que
// `title` cite en entier ; rien sinon.
export function MusicLink({ title, className = 'music-link' }) {
  const { lang } = useI18n()
  const une = useUne()
  const hit = une && title ? findArtist(title, une.names) : null
  if (!hit) return null
  return (
    <a className={className} href={`${musicPath(lang)}${hit.slug}/`} draggable={false}>
      ♪ {musicStrings(lang).listen.replace('{name}', hit.name)}
    </a>
  )
}
