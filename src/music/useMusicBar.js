import { useSyncExternalStore } from 'react'
import { musicBar } from './musicBar.js'

// L'état de la barre musicale pour une vue React (même motif que useRadio) :
// au prérendu et à l'hydratation, React lit OFF — le HTML cuit ne dépend jamais
// de ce que le visiteur écoutait.
const OFF = Object.freeze({ active: false, songs: [], i: 0, name: '', playing: false, blocked: false })
const serverState = () => OFF

export function useMusicBar() {
  return useSyncExternalStore(musicBar.subscribe, musicBar.getState, serverState)
}
