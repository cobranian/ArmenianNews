import { STATIONS } from './stations.js'

// Le relais de la radio entre armenieinfo.ch et armenianews.org. Deux domaines :
// la navigation sans rechargement ne peut pas les traverser, le navigateur ouvre
// un document neuf et l'ancien lecteur disparaît. La station part donc dans
// l'adresse (?radio=<id>), et la page d'arrivée relance la lecture.
//
// Le navigateur peut REFUSER cette lecture : un geste fait sur un domaine n'en
// autorise pas un autre (Safari, sur iPhone, toujours). La barre propose alors
// de reprendre, et le premier toucher de la page suffit.
//
// Seul un lien venu de l'autre vitrine relance la radio (document.referrer) :
// une adresse partagée avec ?radio= n'est que nettoyée.
const PARAM = 'radio'
// Passé ce délai, un toucher ne relance plus rien : l'auditeur est ailleurs.
export const RESUME_WAIT_MS = 2 * 60 * 1000
const GESTURES = ['touchend', 'click', 'keydown']

const originOf = (u) => {
  try {
    return new URL(u).origin
  } catch {
    return null
  }
}
const without = (u) => {
  u.searchParams.delete(PARAM)
  return u
}
const known = (id) => STATIONS.some((s) => s.id === id && !s.offAir)

// L'adresse du lien vers l'autre vitrine, station comprise ; null si le lien
// n'y mène pas. Radio arrêtée : le paramètre d'un clic précédent est retiré.
export function decorate(href, here, siblings, { playing, loading, blocked, stationId }) {
  const to = originOf(href)
  if (!to || to === originOf(here) || !siblings.includes(to)) return null
  const u = without(new URL(href))
  if (playing || loading || blocked) u.searchParams.set(PARAM, stationId)
  return u.href
}

// { id, clean } : la station à reprendre (null si le lien ne vient pas de
// l'autre vitrine) et l'adresse nettoyée. null : pas de relais.
export function readHandoff(href, referrer, siblings) {
  const u = new URL(href)
  const id = u.searchParams.get(PARAM)
  if (id === null) return null
  const from = originOf(referrer)
  const ok = from && from !== u.origin && siblings.includes(from) && known(id)
  return { id: ok ? id : null, clean: without(u).href }
}

export function startHandoff({ engine, doc, win, siblings }) {
  // Au départ. En capture : avant le gestionnaire du sélecteur de langue
  // (Nav.jsx), qui ajoute l'ancre au href qu'il trouve.
  doc.addEventListener(
    'click',
    (e) => {
      const a = e.target?.closest?.('a[href]')
      if (!a || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || (a.target && a.target !== '_self')) return
      const href = decorate(a.href, win.location.href, siblings, engine.getState())
      if (href) a.href = href
    },
    true,
  )

  // À l'arrivée.
  const got = readHandoff(win.location.href, doc.referrer, siblings)
  if (!got) return
  win.history.replaceState(win.history.state, '', got.clean)
  if (!got.id) return
  let seen = false
  // `touchend` : sur iOS, toucher un texte n'émet pas de `click` sur document.
  // Les boutons de la radio lancent déjà la lecture : la relancer ici ferait
  // prendre leur clic pour une pause.
  const onGesture = (e) => {
    if (!engine.getState().blocked || e.target?.closest?.('#radio-bar, [data-radio-toggle], .radio, .radio-remote')) return
    engine.resumeFrom()
  }
  const stop = () => {
    unsubscribe()
    for (const g of GESTURES) doc.removeEventListener(g, onGesture, true)
  }
  for (const g of GESTURES) doc.addEventListener(g, onGesture, true)
  const unsubscribe = engine.subscribe(() => {
    const { blocked, loading, playing } = engine.getState()
    if (blocked) seen = true
    else if (playing || (seen && !loading)) stop()
  })
  win.setTimeout(() => {
    stop()
    engine.dropResume()
  }, RESUME_WAIT_MS)
  engine.resumeFrom(got.id)
}
