// La vie d'une ouverture du lecteur vidéo (VideoPlayer.jsx), sans DOM :
//
//   open()      → `radio:duck` et une entrée d'historique ({video: n}),
//                 pour que le bouton Retour du téléphone ferme le calque au
//                 lieu de quitter la page ;
//   close()     → la croix ou Échap : `radio:unduck`, puis history.back()
//                 retire notre entrée ;
//   popstate()  → le bouton Retour : l'entrée est déjà partie, seulement
//                 `radio:unduck` et onClose() ;
//   release()   → le lecteur se démonte (la page change sous lui) : s'il
//                 était encore ouvert, `radio:unduck`, et son entrée
//                 d'historique est retirée si elle est toujours la courante.
//
// Chacun des deux événements radio part EXACTEMENT une fois par ouverture :
// le popstate qu'entraîne notre propre history.back() arrive après coup et
// doit être muet, et StrictMode rejoue l'effet de montage en développement
// (open → release → open) : `release` attend donc un tour avant de fermer, et
// ne ferme rien si `open` est revenu entre-temps. La radio (src/radio/engine.js)
// écoute ces deux événements.
//
// LE RETOUR QU'ON A PROVOQUÉ SOI-MÊME arrive en asynchrone : un lecteur rouvert
// dans cet intervalle recevrait ce popstate et se refermerait aussitôt. Les
// retours provoqués sont donc comptés AU NIVEAU DU MODULE (`shared`), et
// `routePopstate` — l'unique écouteur de popstate — consomme d'abord ceux-là
// avant de prévenir le lecteur ouvert.
export function createShared() {
  return { selfBacks: 0, active: null, seq: 0 }
}
const SHARED = createShared()

export function routePopstate(shared = SHARED) {
  if (shared.selfBacks > 0) {
    shared.selfBacks -= 1
    return
  }
  shared.active?.popstate()
}

// Le lecteur tient-il l'historique ? Ouvert (son entrée est la courante), ou
// fermé mais son history.back() pas encore arrivé. Dans les deux cas une
// navigation sans rechargement (src/softnav.js) qui pousserait sa propre
// entrée se ferait défaire par ce retour : elle cède alors la place à la
// navigation classique.
export function videoHistoryBusy(shared = SHARED) {
  return shared.active !== null || shared.selfBacks > 0
}

export function createVideoSession({
  dispatch,
  history,
  onClose = () => {},
  shared = createShared(),
  defer = (fn) => setTimeout(fn, 0),
}) {
  let state = 'idle' // idle → open → closed
  let token = 0
  let gen = 0 // incrémenté à chaque `open`, même redondant (StrictMode)
  const selfBack = () => {
    shared.selfBacks += 1
    history.back()
  }
  const finish = () => {
    state = 'closed'
    if (shared.active === api) shared.active = null
    dispatch('radio:unduck')
  }
  const api = {
    open() {
      gen += 1
      if (state !== 'idle') return
      state = 'open'
      token = ++shared.seq
      shared.active = api
      dispatch('radio:duck')
      history.pushState({ video: token })
    },
    close() {
      if (state !== 'open') return
      finish()
      selfBack()
      onClose()
    },
    popstate() {
      if (state !== 'open') return
      finish()
      onClose()
    },
    release() {
      const g = gen
      defer(() => {
        if (g !== gen || state !== 'open') return
        finish()
        if (history.state?.()?.video === token) selfBack()
      })
    },
  }
  return api
}

// La touche pressée dans le calque → l'action du lecteur, ou null. Alt, Ctrl
// et ⌘ avec une flèche, c'est Précédent / Suivant du navigateur : pas à nous.
export function videoKeyAction(e) {
  if (e.key === 'Escape') return 'close'
  if (e.key === 'Tab') return 'tab'
  if (e.altKey || e.ctrlKey || e.metaKey) return null
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') return 'next'
  if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') return 'prev'
  return null
}

// Le branchement réel, pour le composant. Un seul écouteur de popstate pour
// toute la page, posé au premier lecteur.
let routed = false
export function windowVideoSession(onClose) {
  if (!routed) {
    routed = true
    window.addEventListener('popstate', () => routePopstate(SHARED))
  }
  return createVideoSession({
    dispatch: (type) => window.dispatchEvent(new CustomEvent(type, { detail: 'video' })),
    history: {
      pushState: (s) => window.history.pushState(s, ''),
      back: () => window.history.back(),
      state: () => window.history.state,
    },
    onClose,
    shared: SHARED,
  })
}

// Plein écran du lecteur (demande de Nareg, 3 déc. 2026). Le CALQUE entier passe en plein écran, pas la vidéo :
// les flèches, le compteur et l'enchaînement restent. L'iPhone n'a pas de plein écran d'élément (Fullscreen API
// absente de Safari iOS, présente sur iPad) : il ne reste que le plein écran natif d'un <video>, sans flèches ni
// enchaînement garanti ; un Short YouTube y garde le bouton de son propre lecteur, et le nôtre est masqué.
//   → 'exit' | 'element' | 'video' | null (null = aucun moyen : pas de bouton)
export function fullscreenMode({ doc, dialog, video }) {
  if (doc?.fullscreenElement || doc?.webkitFullscreenElement) return 'exit'
  if (dialog && (dialog.requestFullscreen || dialog.webkitRequestFullscreen)) return 'element'
  if (video?.webkitEnterFullscreen) return 'video'
  return null
}

/** Applique fullscreenMode ; une promesse refusée (geste absent, iframe) est sans suite. */
export function toggleFullscreen({ doc, dialog, video }) {
  const quiet = (p) => p?.catch?.(() => {})
  switch (fullscreenMode({ doc, dialog, video })) {
    case 'exit':
      return quiet(doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.())
    case 'element':
      return quiet(dialog.requestFullscreen ? dialog.requestFullscreen() : dialog.webkitRequestFullscreen())
    case 'video':
      return video.webkitEnterFullscreen()
    default:
      return undefined
  }
}
