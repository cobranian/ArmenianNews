// La vie d'une ouverture du lecteur vidéo (VideoPlayer.jsx), sans DOM :
//
//   open()      → `radio:duck` et une entrée d'historique ({video: true}),
//                 pour que le bouton Retour du téléphone ferme le calque au
//                 lieu de quitter la page ;
//   close()     → la croix ou Échap : `radio:unduck`, puis history.back()
//                 retire notre entrée ;
//   popstate()  → le bouton Retour : l'entrée est déjà partie, seulement
//                 `radio:unduck` et onClose().
//
// Chacun des deux événements radio part EXACTEMENT une fois par ouverture :
// le popstate qu'entraîne notre propre history.back() arrive après coup et
// doit être muet, et StrictMode rejoue l'effet de montage (open() deux fois)
// en développement. La radio (Task 7) écoutera ces deux événements ; rien ne
// les écoute encore.
export function createVideoSession({ dispatch, history, onClose = () => {} }) {
  let state = 'idle' // idle → open → closed
  const finish = () => {
    state = 'closed'
    dispatch('radio:unduck')
  }
  return {
    open() {
      if (state !== 'idle') return
      state = 'open'
      dispatch('radio:duck')
      history.pushState({ video: true })
    },
    close() {
      if (state !== 'open') return
      finish()
      history.back()
      onClose()
    },
    popstate() {
      if (state !== 'open') return
      finish()
      onClose()
    },
  }
}

// Le branchement réel, pour le composant.
export function windowVideoSession(onClose) {
  return createVideoSession({
    dispatch: (type) => window.dispatchEvent(new CustomEvent(type, { detail: 'video' })),
    history: { pushState: (s) => window.history.pushState(s, ''), back: () => window.history.back() },
    onClose,
  })
}
