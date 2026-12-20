import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { useI18n } from '../i18n.jsx'
import { Motif } from './motifs.jsx'
import { ShareBar } from './ShareBar.jsx'
import { ZoomView } from './ZoomView.jsx'
import { MusicLink } from './MusicUne.jsx'
import { axisLock, swipeStep, closeStep, dragOpacity } from '../swipe.js'

// Glissement : la scène sort de son côté, puis la suivante entre de l'autre.
const OUT_MS = 180
const IN_MS = 220
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* ------------------------------------------------------------------ *
 * Lightbox — the social cards enlarge in place instead of leaving the
 * page. This is the peintres#movses mechanic (frame lifts on hover, click
 * opens an enlarged view, ‹ › browse the set) worn in Arménie Info's own
 * skin: basalt/abricot that flips with the day/night toggle, not the
 * reference's cream paper. The way out to the network is a link INSIDE
 * the lightbox, so "il peut aller sur Facebook" without the card itself
 * navigating away.
 *
 * Rendered through a portal on <body>: the shelf track clips its overflow
 * on the x-axis, so a lightbox mounted inside it would be cut off.
 *
 * `items` — [{ img, alt, title, sub, href, cta, seed, c1, c2, ink }].
 * A photo-less post falls back to its deterministic Armenian motif, the
 * same one its card shows, so the enlarged view never comes up blank.
 * ------------------------------------------------------------------ */
export function Lightbox({ items, startIndex = 0, onClose }) {
  const { t, lang } = useI18n()
  const [cur, setCur] = useState(startIndex)
  const stageRef = useRef(null)
  const restoreRef = useRef(null)

  const n = items.length
  // Le résumé dépliable (agenda) : `item.summary` est une fonction qui le
  // charge. Les résultats sont rangés PAR INDEX d'item et lus pour l'item
  // courant seulement — un chargement lent ne peut donc jamais afficher le
  // résumé d'un autre événement si le lecteur a changé d'image entre-temps.
  // `null` = pas de résumé : la ligne disparaît pour cet item.
  const [sumOpen, setSumOpen] = useState(false)
  const [sums, setSums] = useState(() => new Map())
  // Le plein écran de l'image (ZoomView) ; `zoomBtnRef` reprend le focus à
  // sa fermeture.
  const [zoom, setZoom] = useState(false)
  const zoomBtnRef = useRef(null)
  const closeZoom = useCallback(() => {
    setZoom(false)
    requestAnimationFrame(() => zoomBtnRef.current?.focus())
  }, [])

  // Changer d'image replie le résumé : l'affiche reste le cœur de la visionneuse.
  // Elle referme aussi le zoom, qui montrerait sinon l'image précédente.
  const go = useCallback(
    (d) => {
      setSumOpen(false)
      setZoom(false)
      setCur((i) => (i + d + n) % n)
    },
    [n],
  )

  // --- Glisser d'une image à l'autre (spec 2026-12-06-glissement-visionneuse).
  // Ce qui glisse suit le doigt par son style inline, posé ici et jamais par
  // React (pas un rendu par mouvement). Glissent l'image et la légende, PAS
  // la croix de fermeture : un transform sur l'un de ses ancêtres en ferait
  // le bloc conteneur de la croix, fixe sur ordinateur — elle quitterait le
  // coin de l'écran pendant le geste. Au repos ce style est VIDÉ. Les
  // décisions (axe, seuil, opacité) sont dans src/swipe.js.
  const drag = useRef(null) // { id, x, y, t, axis, dx } du geste en cours
  const busy = useRef(false) // une animation joue : on n'en lance pas d'autre
  const swallow = useRef(false) // le clic qui suit un glissement est avalé
  const timers = useRef(new Set())
  useEffect(() => {
    const live = timers.current
    return () => live.forEach(clearTimeout)
  }, [])
  const after = (ms, fn) => {
    const id = setTimeout(() => {
      timers.current.delete(id)
      fn()
    }, ms)
    timers.current.add(id)
  }

  // Les flèches et ‹ › attendent la fin d'une animation de glissement : sinon
  // la sortie en cours ajoute un pas, et l'image intermédiaire passe inaperçue.
  const nav = useCallback(
    (d) => {
      if (!busy.current) go(d)
    },
    [go],
  )

  const MOVING = ':scope > .lb__frame, :scope > .lb__meta > :not(.lb__close)'
  const moving = () => (stageRef.current ? [...stageRef.current.querySelectorAll(MOVING)] : [])
  const setStage = (transform, opacity, ms) => {
    for (const { style: s } of moving()) {
      s.transition = ms ? `transform ${ms}ms var(--ease), opacity ${ms}ms var(--ease)` : 'none'
      s.transform = transform
      s.opacity = opacity
    }
  }
  // Le calque entier (.lb) pâlit pendant un glissement vers le haut : la croix,
  // qui ne bouge pas, s'efface avec lui, et la page réapparaît dessous.
  const setVeil = (opacity, ms) => {
    const s = stageRef.current?.parentElement?.style
    if (!s) return
    s.transition = ms ? `opacity ${ms}ms var(--ease)` : 'none'
    s.opacity = opacity
  }
  const restStage = () => {
    for (const { style: s } of moving()) {
      s.transition = ''
      s.transform = ''
      s.opacity = ''
    }
    const s = stageRef.current?.parentElement?.style
    if (s) {
      s.transition = ''
      s.opacity = ''
    }
  }
  const stageWidth = () => stageRef.current?.offsetWidth || window.innerWidth

  const finishSwipe = (step) => {
    stageRef.current?.classList.remove('lb__stage--drag')
    if (reducedMotion()) {
      restStage()
      if (step) go(step)
      return
    }
    busy.current = true
    if (!step) {
      setStage('none', '1', OUT_MS)
      after(OUT_MS, () => {
        restStage()
        busy.current = false
      })
      return
    }
    const w = stageWidth()
    setStage(`translateX(${-step * w}px)`, '0', OUT_MS)
    after(OUT_MS, () => {
      // Rendu SYNCHRONE : la nouvelle image et sa légende sont dans le DOM
      // avant que leur position d'entrée ne soit posée.
      flushSync(() => go(step))
      setStage(`translateX(${step * w * 0.3}px)`, '0', 0)
      void stageRef.current?.offsetWidth // la position d'entrée est posée avant l'animation
      setStage('none', '1', IN_MS)
      after(IN_MS, () => {
        restStage()
        busy.current = false
      })
    })
  }

  // Glisser vers le haut ferme : la scène monte et le calque s'efface, ou
  // tout revient en place si le geste n'a pas suffi.
  const finishLift = (close) => {
    stageRef.current?.classList.remove('lb__stage--drag')
    if (reducedMotion()) {
      restStage()
      if (close) onClose()
      return
    }
    busy.current = true
    if (!close) {
      setStage('none', '', OUT_MS)
      setVeil('1', OUT_MS)
      after(OUT_MS, () => {
        restStage()
        busy.current = false
      })
      return
    }
    const h = stageRef.current?.offsetHeight || window.innerHeight
    setStage(`translateY(${-h * 0.4}px)`, '', OUT_MS)
    setVeil('0', OUT_MS)
    after(OUT_MS, onClose)
  }

  const onPointerDown = (e) => {
    // Pendant une animation, le toucher est avalé : son clic ouvrirait le
    // zoom que go() refermerait aussitôt.
    if (busy.current) {
      swallow.current = true
      return
    }
    swallow.current = false
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // Un second doigt n'interrompt pas le premier ; un geste resté ouvert par
    // le MÊME pointeur (bouton relâché hors de la scène) est remplacé.
    if (drag.current && drag.current.id !== e.pointerId) return
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      t: e.timeStamp,
      axis: null,
      dx: 0,
      dy: 0,
      // Le résumé déplié défile : un geste vertical qui y naît lui appartient.
      // À la souris, un geste vertical sélectionne du texte : il ne ferme pas.
      lift: e.pointerType !== 'mouse' && !e.target.closest?.('.lb__sum'),
    }
  }
  const onPointerMove = (e) => {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    // Bouton relâché hors de la scène (avant le verrou, donc sans capture) :
    // le pointerup n'est jamais arrivé ici. Sans ce garde, l'image suivrait
    // la souris survolant la scène, bouton levé.
    if (e.pointerType === 'mouse' && !(e.buttons & 1)) {
      drag.current = null
      if (d.axis === 'x') finishSwipe(0)
      return
    }
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.axis) {
      d.axis = axisLock(dx, dy)
      if (!d.axis) return
      // Horizontal sans autre image, ou vertical né dans le résumé (ou à la
      // souris) : le geste n'est pas à la visionneuse.
      if ((d.axis === 'x' && n < 2) || (d.axis === 'y' && !d.lift)) {
        drag.current = null
        return
      }
      swallow.current = true
      e.currentTarget.setPointerCapture?.(e.pointerId)
      // À la souris, le geste ne sélectionne pas la légende.
      e.currentTarget.classList.add('lb__stage--drag')
      window.getSelection()?.removeAllRanges()
    }
    if (d.axis === 'y') {
      // Seul le haut ferme : vers le bas, la scène reste à sa place.
      d.dy = dy
      const up = Math.min(dy, 0)
      setStage(`translateY(${up}px)`, '', 0)
      setVeil(String(dragOpacity(up, stageRef.current?.offsetHeight || window.innerHeight)), 0)
      return
    }
    d.dx = dx
    setStage(`translateX(${dx}px)`, String(dragOpacity(dx, stageWidth())), 0)
  }
  const onPointerEnd = (e) => {
    // Le clic d'un geste suit son pointerup de près ; un glissement au doigt
    // n'en produit souvent aucun. Le drapeau ne doit pas lui survivre : il
    // avalerait la prochaine activation au clavier (Entrée sur un lien).
    after(300, () => {
      swallow.current = false
    })
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    drag.current = null
    if (d.axis === 'y') {
      finishLift(e.type !== 'pointercancel' && closeStep(d.dy, e.timeStamp - d.t))
      return
    }
    if (d.axis !== 'x') return
    finishSwipe(e.type === 'pointercancel' ? 0 : swipeStep(d.dx, e.timeStamp - d.t))
  }
  const onClickCapture = (e) => {
    if (!swallow.current) return
    swallow.current = false
    e.preventDefault()
    e.stopPropagation()
  }

  // Remember what had focus, lock the page scroll, focus the dialog; put it
  // all back when the lightbox closes.
  useEffect(() => {
    restoreRef.current = document.activeElement
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    stageRef.current?.focus()
    return () => {
      document.body.style.overflow = prevOverflow
      const el = restoreRef.current
      if (el && typeof el.focus === 'function') el.focus()
    }
  }, [])

  // Escape closes, arrows browse, Tab stays trapped inside the dialog.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        nav(-1)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        nav(1)
      } else if (e.key === 'Tab') {
        const f = stageRef.current?.parentElement?.querySelectorAll(
          'button, [href]',
        )
        if (!f || !f.length) return
        const first = f[0]
        const last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [nav, onClose])

  // Un résumé n'est demandé qu'une fois par item (le ref, pas l'état : deux
  // ouvertures dans le même rendu ne doivent pas lancer deux chargements).
  const asked = useRef(new Set())
  const loadSum = useCallback(
    (idx) => {
      if (asked.current.has(idx) || !items[idx]?.summary) return
      asked.current.add(idx)
      setSums((m) => new Map(m).set(idx, undefined))
      items[idx]
        .summary()
        .catch(() => null)
        .then((text) => setSums((m) => new Map(m).set(idx, text || null)))
    },
    [items],
  )

  // Sur ordinateur (visionneuse plus large que sa bascule mobile, 620px), le
  // résumé s'ouvre de lui-même, à chaque événement : il y a la place, et
  // c'est l'information qui manque à l'affiche. Au téléphone il reste replié
  // — déplié, il mangerait l'affiche (voir .lb__sum dans le bloc ≤620px).
  useEffect(() => {
    if (!items[cur]?.summary || !window.matchMedia('(min-width: 621px)').matches) return
    loadSum(cur)
    setSumOpen(true)
  }, [cur, items, loadSum])

  const item = items[cur]
  const showPhoto = !!item.img
  const sumText = sums.get(cur)
  const hasSum = !!item.summary && sumText !== null
  const toggleSum = () => {
    if (!sumOpen) loadSum(cur)
    setSumOpen((o) => !o)
  }

  return createPortal(
    <div
      className="lb"
      role="dialog"
      aria-modal="true"
      aria-label={t('lb.dialog')}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      {n > 1 && (
        <button
          className="lb__nav lb__nav--prev"
          type="button"
          onClick={() => nav(-1)}
          aria-label={t('lb.prev')}
        >
          <span aria-hidden="true">‹</span>
        </button>
      )}

      <div
        className="lb__stage"
        ref={stageRef}
        tabIndex={-1}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={onClickCapture}
      >
        <div
          className={`lb__frame${showPhoto ? '' : ' lb__frame--motif'}`}
          style={
            showPhoto
              ? undefined
              : { '--c1': item.c1, '--c2': item.c2, '--ink': item.ink }
          }
        >
          {showPhoto ? (
            <button
              ref={zoomBtnRef}
              className="lb__zoom"
              type="button"
              onClick={() => setZoom(true)}
              // L'action ET ce que montre l'image : un aria-label remplace
              // l'alt de l'<img> dans le nom accessible.
              aria-label={item.alt ? `${t('lb.zoom')}, ${item.alt}` : t('lb.zoom')}
            >
              <img className="lb__img" key={cur} src={item.img} alt={item.alt} draggable={false} />
            </button>
          ) : (
            <svg className="lb__motif" viewBox="0 0 100 100" aria-hidden="true">
              <Motif index={item.seed} />
            </svg>
          )}
          <span className="lb__corner lb__corner--tl" aria-hidden="true" />
          <span className="lb__corner lb__corner--br" aria-hidden="true" />
        </div>

        {/* `--sans-sortie` quand l'item n'a pas de lien : le bloc perd la hauteur
            du bouton, et la croix de fermeture — ancrée à son sommet — descendrait
            dans les flèches sur mobile. Le CSS y réserve la place manquante. */}
        <div
          className={`lb__meta${item.href ? '' : ' lb__meta--sans-sortie'}${item.share ? ' lb__meta--partage' : ''}`}
        >
          {/* On mobile this pins to the caption's right, level with the title
              (see .lb__close in global.css), so it reads next to "Don Narek"
              rather than over the picture. On desktop it's a fixed,
              viewport-anchored button and its place in the DOM is immaterial —
              its containing block is .lb (backdrop-filter), not this block. */}
          <button
            className="lb__close"
            type="button"
            onClick={onClose}
            aria-label={t('lb.close')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <p className="lb__cap">
            {item.sub && <span className="lb__net">{item.sub}</span>}
            <span className="lb__title">{item.title}</span>
            {hasSum && (
              <button
                className="lb__sum-toggle"
                type="button"
                aria-expanded={sumOpen}
                aria-controls="lb-sum"
                onClick={toggleSum}
              >
                {t('lb.summary')} <span aria-hidden="true">{sumOpen ? '▴' : '▾'}</span>
              </button>
            )}
          </p>
          {sumOpen && typeof sumText === 'string' && (
            <div className="lb__sum" id="lb-sum">
              <p>{sumText}</p>
              <small className="lb__sum-note">{t('lb.summaryNote')}</small>
            </div>
          )}
          {/* Un item sans `href` n'a pas de sortie : c'est le cas de la photo
              épinglée de Don Narek, qui est le portrait du mur et non une
              publication à aller lire (voir Social.jsx). La légende reste seule
              — .lb__meta est un flex, elle occupe simplement toute la ligne. */}
          {item.music && <MusicLink title={item.music} className="lb__listen" />}
          {item.href && (
            <a className="lb__out" href={item.href} rel="noopener noreferrer" draggable={false}>
              {item.cta} <span aria-hidden="true">→</span>
            </a>
          )}
          {/* `item.share` ({ url, title }) : seuls les événements de l'agenda
              en portent un — les posts du mur social se partagent sur leur
              réseau d'origine. Pleine largeur, sous la légende. */}
          {item.share && (
            <div className="lb__share">
              <ShareBar lang={lang} url={item.share.url} title={item.share.title} />
            </div>
          )}
        </div>
      </div>

      {n > 1 && (
        <button
          className="lb__nav lb__nav--next"
          type="button"
          onClick={() => nav(1)}
          aria-label={t('lb.next')}
        >
          <span aria-hidden="true">›</span>
        </button>
      )}

      {n > 1 && (
        <p className="lb__count" aria-hidden="true">
          {cur + 1} <span>/</span> {n}
        </p>
      )}

      {zoom && showPhoto && (
        <ZoomView src={item.img} alt={item.alt} closeLabel={t('lb.zoomClose')} onClose={closeZoom} />
      )}
    </div>,
    document.body,
  )
}
