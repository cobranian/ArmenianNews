import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../i18n.jsx'
import { listen, playerSrc } from '../ytBridge.js'
import { fullscreenMode, toggleFullscreen, videoKeyAction, windowVideoSession } from '../videoSession.js'
import { appleTouch, itemKey, itemKind, track, visitGate } from '../videoItem.js'

// Le lecteur plein écran de « La culture en vidéo » (spec 2026-11-28, § 6),
// sur le modèle de Lightbox.jsx : un calque en portail sur <body>, la page
// reste derrière, fond assombri. La vidéo verticale part d'office ; en haut
// le titre, le compteur « 6 sur 35 » et la croix ; ‹ › sur les côtés ; une
// rangée de repères (un par vidéo, la courante en abricot). Sur téléphone :
// plein cadre, repères en haut, glisser vers le haut ou le bas pour changer,
// ou ‹ › dans la bande du bas, hors de la vidéo (retouches du 28 nov.).
//
// Le clavier : ← → ↑ ↓ changent de vidéo (pas avec Alt, Ctrl ou ⌘ : c'est
// Précédent / Suivant du navigateur), Échap ferme, Tab reste dans le calque. Une
// touche pressée PENDANT que le focus est dans l'iframe va au
// lecteur YouTube (document d'une autre origine), pas à nous : c'est la
// limite de tout lecteur intégré.
//
// Enchaînement : src/ytBridge.js remonte l'état du lecteur sans script tiers ;
// l'état 0 (« terminée ») passe à la suivante, une seule fois par vidéo — le
// lecteur peut l'annoncer deux fois (onStateChange et infoDelivery).
//
// La radio et l'historique passent par src/videoSession.js : `radio:duck` à
// l'ouverture, `radio:unduck` à la fermeture, une fois chacun ; une entrée
// d'historique pour que le bouton Retour du téléphone ferme le calque.
//
// Deux sortes d'entrées (src/videoItem.js) : un Short YouTube (iframe et pont)
// ou un MP4 de « L'actualité en vidéo » (plan 3), lu par un <video playsInline>
// — sans playsInline l'iPhone passe en plein écran natif et l'enchaînement
// casse. La lecture part du clic sur la carte, donc le son est permis.
// Mesure GA4 : video_start, video_complete, video_chain (src/videoItem.js).
//
// Rendu seulement après un clic (jamais au prérendu) : rien ici ne touche
// l'hydratation.
const SWIPE_PX = 50

export function VideoPlayer({ videos, index, onClose }) {
  const { t } = useI18n()
  const n = videos.length
  const [cur, setCur] = useState(() => Math.min(Math.max(index, 0), n - 1))
  const dialogRef = useRef(null)
  const closeRef = useRef(null)
  const iframeRef = useRef(null)
  const touchRef = useRef(null)

  // La session vit autant que le calque (StrictMode rejoue l'effet de
  // montage, pas l'état : useState(fabrique) la garde unique).
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])
  const [session] = useState(() => windowVideoSession(() => onCloseRef.current()))

  // Plein écran : le calque entier (ordinateur, Android, iPad), sinon la vidéo native (iPhone, MP4 seulement).
  // L'état suit fullscreenchange : Échap ou le geste du système en sortent sans passer par le bouton.
  const [fs, setFs] = useState({ on: false, can: false })
  const readFs = useCallback(() => {
    const mode = fullscreenMode({ doc: document, dialog: dialogRef.current, video: videoRef.current })
    setFs({ on: mode === 'exit', can: mode !== null })
  }, [])
  useEffect(() => {
    document.addEventListener('fullscreenchange', readFs)
    document.addEventListener('webkitfullscreenchange', readFs)
    return () => {
      document.removeEventListener('fullscreenchange', readFs)
      document.removeEventListener('webkitfullscreenchange', readFs)
      // Fermé en plein écran : la page ne doit pas y rester.
      if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => {})
    }
  }, [readFs])
  const onFullscreen = () => toggleFullscreen({ doc: document, dialog: dialogRef.current, video: videoRef.current })

  const go = useCallback((d) => setCur((i) => Math.min(Math.max(i + d, 0), n - 1)), [n])

  // Début et fin d'une vidéo, quelle que soit sa sorte, UNE fois par passage
  // (src/videoItem.js, visitGate) : à la fin, mesure puis la suivante (la
  // dernière reste à l'écran).
  const [gate] = useState(visitGate)
  const videoRef = useRef(null)
  // Chaque changement de vidéo ouvre un passage, et un MP4 est lancé par
  // play() : au premier rendu, cet effet tourne encore dans le geste du clic
  // sur la carte (iPhone : son permis) ; ensuite c'est le MÊME élément
  // <video>, dont la permission survit à l'enchaînement.
  useLayoutEffect(() => {
    gate.enter(cur)
    const el = videoRef.current
    if (el) el.play()?.catch(() => {})
  }, [cur, gate])
  // La sorte de la vidéo courante décide du moyen sur iPhone (MP4 : oui, Short : non).
  useLayoutEffect(readFs, [cur, readFs])
  const onVideoEnd = useCallback(() => {
    if (!gate.once('end')) return
    track('video_complete', videos[cur])
    if (cur < n - 1) track('video_chain', videos[cur + 1])
    go(1)
  }, [cur, n, videos, go, gate])
  const onVideoStart = useCallback(() => {
    if (gate.once('start')) track('video_start', videos[cur])
  }, [cur, videos, gate])

  // Ouverture : radio baissée, entrée d'historique, défilement de la page
  // bloqué, focus sur la croix. Le bouton Retour ferme (popstate, routé par
  // src/videoSession.js). Démonté encore ouvert — la page a changé sous lui —,
  // `release` rend la radio et retire l'entrée d'historique.
  useEffect(() => {
    session.open()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    return () => {
      session.release()
      document.body.style.overflow = prevOverflow
    }
  }, [session])

  // Les éléments qu'on peut atteindre au clavier, dans l'ordre du DOM : la
  // croix, ‹, le lecteur, ›. Une flèche masquée ou inactive (aux
  // bouts de la liste) n'en est pas.
  const focusables = useCallback(() => {
    const root = dialogRef.current
    if (!root) return []
    return [...root.querySelectorAll('button, iframe, video')].filter((el) => !el.disabled && el.getClientRects().length > 0)
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      const action = videoKeyAction(e)
      if (action === 'close') {
        e.preventDefault()
        session.close()
      } else if (action === 'next') {
        e.preventDefault()
        go(1)
      } else if (action === 'prev') {
        e.preventDefault()
        go(-1)
      } else if (action === 'tab') {
        const f = focusables()
        if (!f.length) return
        const first = f[0]
        const last = f[f.length - 1]
        const active = document.activeElement
        // Une flèche devenue inactive perd le focus au profit de <body> :
        // le Tab suivant revient dans le calque, pas dans la page.
        if (!dialogRef.current?.contains(active)) {
          e.preventDefault()
          ;(e.shiftKey ? last : first).focus()
        } else if (e.shiftKey && active === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && active === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    // Le focus ne sort pas du calque, même par la souris ou un lecteur d'écran.
    const onFocusIn = (e) => {
      if (dialogRef.current && !dialogRef.current.contains(e.target)) closeRef.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocusIn)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('focusin', onFocusIn)
    }
  }, [go, session, focusables])

  // L'enchaînement : à la fin de la vidéo `cur`, la suivante (la dernière
  // reste à l'écran). L'iframe est refaite à chaque vidéo (key), donc le pont
  // aussi.
  useEffect(() => {
    const el = iframeRef.current
    if (!el) return
    return listen(el, (state) => {
      if (state === 1) onVideoStart()
      if (state === 0) onVideoEnd()
    })
  }, [cur, onVideoStart, onVideoEnd])

  const onTouchStart = (e) => {
    const p = e.touches[0]
    touchRef.current = p ? { x: p.clientX, y: p.clientY } : null
  }
  const onTouchEnd = (e) => {
    const start = touchRef.current
    touchRef.current = null
    const p = e.changedTouches[0]
    if (!start || !p) return
    const dy = p.clientY - start.y
    const dx = p.clientX - start.x
    if (Math.abs(dy) > SWIPE_PX && Math.abs(dy) > Math.abs(dx)) go(dy < 0 ? 1 : -1)
  }

  const v = videos[cur]
  const counter = t('video.counter').replace('{i}', cur + 1).replace('{n}', n)

  return createPortal(
    <div
      className="vp"
      role="dialog"
      aria-modal="true"
      aria-label={t('video.title')}
      ref={dialogRef}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className="vp__top">
        <div className="vp__head">
          <p className="vp__title">{v.title}</p>
          <p className="vp__count" aria-live="polite">
            {counter}
          </p>
        </div>
        {fs.can && (
          <button className="vp__close vp__fs" type="button" onClick={onFullscreen} aria-label={t(fs.on ? 'video.fullscreenExit' : 'video.fullscreen')} aria-pressed={fs.on}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={fs.on ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} />
            </svg>
          </button>
        )}
        <button className="vp__close" type="button" ref={closeRef} onClick={() => session.close()} aria-label={t('lb.close')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <button
        className="vp__nav vp__nav--prev"
        type="button"
        onClick={() => go(-1)}
        disabled={cur === 0}
        aria-label={t('video.prev')}
      >
        <span aria-hidden="true">‹</span>
      </button>

      <div className="vp__stage">
        <div className="vp__frame">
          {itemKind(v) === 'mp4' ? (
            <video
              key="mp4"
              ref={videoRef}
              src={v.src}
              poster={v.poster}
              playsInline
              controls
              preload="metadata"
              onPlay={onVideoStart}
              onEnded={onVideoEnd}
            />
          ) : (
          <iframe
            key={itemKey(v)}
            ref={iframeRef}
            src={playerSrc(v.youtube, window.location.origin, { muted: appleTouch(navigator) })}
            title={v.title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
          )}
        </div>
      </div>

      <button
        className="vp__nav vp__nav--next"
        type="button"
        onClick={() => go(1)}
        disabled={cur === n - 1}
        aria-label={t('video.next')}
      >
        <span aria-hidden="true">›</span>
      </button>

      {/* Les repères : un par vidéo, la courante en abricot. Purement visuels
          (le compteur dit la même chose en texte) : trente-six boutons de
          8 px seraient autant d'arrêts de tabulation et de cibles tactiles
          trop petites. */}
      <div className="vp__rail" aria-hidden="true">
        {videos.map((x, k) => (
          <span key={itemKey(x)} className={k === cur ? 'is-current' : undefined} />
        ))}
      </div>

      <p className="vp__hint" aria-hidden="true">
        {t('video.swipe')}
      </p>
    </div>,
    document.body,
  )
}
