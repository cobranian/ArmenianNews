import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n.jsx'
import { SectionHead } from './SectionHead.jsx'
import { useSourceDrum } from './useSourceDrum.js'
import { pathFor } from '../../sites.config.js'
import { STATIONS } from '../radio/stations.js'
import { engine } from '../radio/engine.js'
import { useRadio, useSpectrum } from '../radio/useRadio.js'

/* La console de /radio/ — une VUE du moteur radio (src/radio/engine.js).
 *
 * Elle n'a plus d'<audio> : la lecture vit dans le moteur, partagé avec la
 * barre radio permanente (RadioBar.jsx) et le bouton de l'en-tête. Son
 * démontage NE COUPE donc PLUS la radio — il ne lâche que ses abonnements et
 * son canvas. Les stations et leurs flux sont dans src/radio/stations.js. */

// A live Yerevan clock — "broadcasting from Erevan, right now".
function useYerevanClock() {
  const [time, setTime] = useState('')
  useEffect(() => {
    const fmt = () => {
      try {
        setTime(
          new Intl.DateTimeFormat('fr-FR', {
            timeZone: 'Asia/Yerevan',
            hour: '2-digit',
            minute: '2-digit',
          }).format(new Date()),
        )
      } catch {
        setTime('')
      }
    }
    fmt()
    const id = setInterval(fmt, 15000)
    return () => clearInterval(id)
  }, [])
  return time
}

// `stepRef` : une référence que le lecteur remplit avec `step(dir)` — la même
// fonction que ⏮ / ⏭ de l'écran verrouillé. Les boutons de /radio/ (RadioPage)
// passent par elle plutôt que de recopier la logique de saut.
//
// `more` : afficher ou non le lien vers /radio/ sous le lecteur.
//
// Il n'a de sens QUE sur l'accueil. Sur /radio/ le lecteur est déjà à
// destination : le lien y pointerait sur la page courante, et le clic
// déclencherait une navigation de document — donc un rechargement qui COUPE le
// flux qu'on est en train d'écouter. D'où un drapeau plutôt qu'un second
// composant : deux lecteurs divergeraient au premier correctif.
export function Radio({ more = true, stepRef = null }) {
  const { t, lang } = useI18n()
  const time = useYerevanClock()
  const { stationId, playing, loading, error, song: nowSong, volume } = useRadio()
  const canvasRef = useRef(null)

  const station = STATIONS.find((s) => s.id === stationId) || STATIONS[0]
  const isPlain = !!station.plain
  useSpectrum(canvasRef, { playing, plain: isPlain })

  useEffect(() => {
    if (!stepRef) return
    stepRef.current = (dir) => (dir < 0 ? engine.prev() : engine.next())
    return () => {
      stepRef.current = null
    }
  }, [stepRef])

  const stationName = (id) => t(`radio.st.${id}`)

  // Sous 640px, la rangée de puces passe en `nowrap` + `overflow-x` (voir
  // global.css) : deux stations sur dix-sept se voient à 360px, trois à 560px, et
  // `scrollbar-width: none` fait qu'aucun indice ne dit que les autres
  // existent. Replié = cet état, inchangé ; déplié = la mise en page de BASE
  // reprend (`flex-wrap: wrap`), celle que le site sert déjà partout au-dessus
  // de 640px. On ne dessine donc rien de neuf, on rend atteignable ce qui
  // existe.
  //
  // Les dix-sept puces restent en permanence dans le `radiogroup` : replier change
  // la forme, jamais la composition. Rien n'est retiré aux lecteurs d'écran, et
  // il n'y a aucun radio enfermé dans un conteneur fermé — c'est ce qui écarte
  // <details>, qui aurait coupé le groupe en deux.
  const [stationsOpen, setStationsOpen] = useState(false)

  return (
    <section className="section radio-section" id="direct">
      <div className="container">
        <SectionHead
          eyebrow={t('radio.eyebrow')}
          title={t('radio.title')}
          subtitle={t('radio.subtitle')}
        />

        <div className="radio reveal">
          <div className="radio__console">
            {/* ⏮ ⏭ appellent le même `step` que l'écran verrouillé : saut des
                stations hors antenne, boucle aux deux bouts, lecture lancée.
                Glyphes en SVG — iOS rend ⏮ ⏭ en emoji. */}
            <div className="radio__transport">
              <button
                type="button"
                className="radio__step"
                aria-label={t('radio.remote.prev')}
                onClick={() => engine.prev()}
              >
                <svg viewBox="0 0 20 18" aria-hidden="true" focusable="false">
                  <path d="M0 0h3v18H0zM17 0v18L4 9z" />
                </svg>
              </button>
              <button
                type="button"
                className={`radio__play${playing ? ' is-playing' : ''}`}
                onClick={() => engine.toggle()}
                aria-pressed={playing}
                aria-label={playing ? t('radio.pause') : t('radio.play')}
              >
                <span className="radio__play-glyph" aria-hidden="true">
                  {playing ? '❚❚' : '▶'}
                </span>
              </button>
              <button
                type="button"
                className="radio__step"
                aria-label={t('radio.remote.next')}
                onClick={() => engine.next()}
              >
                <svg viewBox="0 0 20 18" aria-hidden="true" focusable="false">
                  <path d="M3 0l13 9-13 9zM17 0h3v18h-3z" />
                </svg>
              </button>
            </div>

            <div className="radio__body">
              <div className="radio__meta">
                <span
                  className={`radio__onair${playing ? ' is-live' : ''}`}
                  aria-live="polite"
                >
                  <span className="radio__dot" aria-hidden="true" />
                  {t('radio.onair')}
                </span>
                <span className="radio__now">{stationName(stationId)}</span>
                {time && (
                  <span className="radio__clock">
                    {t('radio.tz')} {time}
                  </span>
                )}
              </div>

              {nowSong && (
                <p className="radio__song">
                  <span className="radio__song-note" aria-hidden="true">♪ </span>
                  {nowSong.artist && (
                    <>
                      <span className="radio__song-artist">{nowSong.artist}</span>
                      {' — '}
                    </>
                  )}
                  <span className="radio__song-title">{nowSong.title}</span>
                </p>
              )}

              <canvas
                className="radio__viz"
                ref={canvasRef}
                aria-hidden="true"
              />

              <div className="radio__status" role="status">
                {error
                  ? t('radio.error')
                  : loading
                    ? t('radio.loading')
                    : playing
                      ? `${t('radio.onair')} · ${stationName(stationId)}`
                      : t('radio.play')}
                {error && (
                  <button type="button" className="radio__retry" onClick={() => engine.play()}>
                    {t('radio.retry')}
                  </button>
                )}
              </div>
            </div>

            <label className="radio__volume">
              <span className="radio__volume-icon" aria-hidden="true">
                ♪
              </span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={volume}
                onChange={(e) => engine.setVolume(parseFloat(e.target.value))}
                aria-label={t('radio.volume')}
              />
            </label>
          </div>

          <StationChips stationId={stationId} open={stationsOpen} />

          {/* La bascule, HORS du radiogroup : c'est un contrôle d'affichage,
              pas un choix de station.

              LE NOMBRE VIENT DE `STATIONS.length`, jamais d'une chaîne. Le
              dépôt écrit déjà le compte en toutes lettres dans quatorze textes
              — les quatre `radio.subtitle`, les quatre `radio.more`, les
              `radio.page.*`, les descriptions de src/seo.js, les cartes de
              pages/ — parce que `t()` ne sait pas interpoler, et
              `test/radio-count.test.mjs` existe pour les empêcher de mentir
              ensemble. Écrire « dix-sept » dans une clé de plus ferait entrer un
              quinzième texte dans cette famille. L'injecter le rend incapable
              de mentir, et n'ajoute rien à tenir à jour. La clé ne porte donc
              que les mots.

              Le nombre entre par un GABARIT `{n}` et non par une
              concaténation : « Voir les 12 stations », « Показать все 12
              радиостанций », « Տեսնել 12 ռադիոկայանները » ne placent pas le
              chiffre au même endroit, et coller un nombre au bout d'une chaîne
              donnerait une phrase fausse dans au moins deux des quatre langues. */}
          <button
            type="button"
            className="radio__stations-toggle"
            aria-expanded={stationsOpen}
            onClick={() => setStationsOpen((v) => !v)}
          >
            {stationsOpen
              ? t('radio.stations.less')
              : t('radio.stations.all').replace('{n}', STATIONS.length)}
            <span aria-hidden="true">{stationsOpen ? ' ⌃' : ' ⌄'}</span>
          </button>
        </div>

        {/* Le lien qui dit à Google laquelle des deux pages traite le sujet en
            profondeur. Son TEXTE porte la requête — « En savoir plus » ne dirait
            rien de la page visée. Absent de /radio/ : voir `more` ci-dessus. */}
        {more && (
          <p className="section__more">
            <a href={pathFor(lang, 'radio')}>
              {t('radio.more')} <span aria-hidden="true">→</span>
            </a>
          </p>
        )}
      </div>
    </section>
  )
}

// Les dix-sept puces de station — LE composant de la liste, partagé par la
// console de /radio/ et par la liste que déplie la barre radio (RadioBar.jsx).
// `open` : à plat (grille) ; replié, la rangée défile, et devient un tambour
// sous 640px si `drum` le permet. `id` : pour l'`aria-controls` d'une bascule.
export function StationChips({ stationId, open, drum = true, id }) {
  const { t } = useI18n()
  const stationsRef = useRef(null)
  const chipRefs = useRef({})
  const stationName = (sid) => t(`radio.st.${sid}`)

  // Replié, les dix-sept stations sont sur un TAMBOUR — la même roue à 360° que le
  // sélecteur de sources d'actualités (`useSourceDrum`), qui boucle : après la
  // quinzième revient la première. Déplié, la roue s'éteint et rend la main à la
  // grille où les dix-sept s'affichent à plat. Les deux états servent deux
  // gestes : faire défiler pour écouter de proche en proche, ou tout voir d'un
  // coup pour choisir.
  //
  // `pick` est sûr comme rappel d'arrêt : il ne part qu'une fois la roue
  // immobile — jamais à chaque image — et il sort immédiatement si la station
  // visée est déjà la station courante, donc un arrêt redondant ne coupe aucun
  // flux.
  useSourceDrum({
    trackRef: stationsRef,
    itemRefs: chipRefs,
    ids: STATIONS.map((s) => s.id),
    activeId: stationId,
    onSettle: (sid) => engine.settle(sid),
    enabled: drum && !open,
  })

  // Quand la rangée défile (repli sans JavaScript, ou au-dessus de 640px si
  // elle déborde), on amène la puce active dans le champ : sinon quelqu'un qui
  // écoute la quinzième station verrait les deux premières et se croirait
  // ailleurs.
  //
  // ON ÉCRIT `scrollLeft` À LA MAIN, ET SURTOUT PAS `scrollIntoView`.
  // `scrollIntoView` fait défiler TOUS les ancêtres défilables, document
  // compris ; `block: 'nearest'` n'est inerte que si l'élément est DÉJÀ
  // visible, ce qui n'est jamais le cas au montage puisque la console est sous
  // le pli. Avec `html { scroll-behavior: smooth }`, la page glissait donc
  // toute seule par-dessus le héros jusqu'aux puces, à chaque chargement, sur
  // les douze pages. Mesuré : scrollY 0 → 485px en une seconde à 900px de
  // large. Écrire `scrollLeft` sur la piste ne peut, par construction, bouger
  // qu'elle.
  useEffect(() => {
    const piste = stationsRef.current
    if (open || !piste || piste.classList.contains('is-drum')) return
    const puce = piste.querySelector('.radio__chip.is-active')
    if (!puce) return
    piste.scrollLeft = puce.offsetLeft - (piste.clientWidth - puce.offsetWidth) / 2
  }, [stationId, open])

  return (
    <div
      ref={stationsRef}
      id={id}
      className={`radio__stations${open ? ' is-open' : ''}`}
      role="radiogroup"
      aria-label={t('radio.station')}
    >
      {/* Une station hors antenne garde sa puce, son rang et sa place
          dans le groupe : elle est inerte, pas absente.

          ON EMPLOIE `aria-disabled`, JAMAIS L'ATTRIBUT `disabled`. Un
          bouton `disabled` sort du parcours de tabulation : la puce
          deviendrait infocusable, donc invisible au clavier et aux
          lecteurs d'écran, et personne n'apprendrait POURQUOI la station
          ne joue pas. C'est le même piège que celui déjà payé sur le
          tambour, où `visibility: hidden` retirait deux onglets de
          l'arbre d'accessibilité et tuait la navigation clavier.
          `aria-disabled` annonce l'état sans retirer l'élément ; c'est
          `pick` (src/radio/engine.js) qui refuse la sélection. */}
      {STATIONS.map((s) => (
        <button
          key={s.id}
          ref={(el) => (chipRefs.current[s.id] = el)}
          type="button"
          className={`radio__chip${s.id === stationId ? ' is-active' : ''}${
            s.offAir ? ' is-offair' : ''
          }`}
          role="radio"
          aria-checked={s.id === stationId}
          aria-disabled={s.offAir || undefined}
          onClick={() => engine.pick(s.id, { dir: 1 })}
        >
          {stationName(s.id)}
          {s.offAir && <span className="radio__chip-off"> · {t('radio.offair')}</span>}
        </button>
      ))}
    </div>
  )
}
