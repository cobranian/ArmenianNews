// Ce que reçoit chaque gabarit de scène. Les images sont LOCALES à la scène (Sequence) :
// `at(texte)` donne l'image, dans la scène, où le mot est dit (null s'il ne l'est pas).
import { Fiche, ScriptScene, Word, wordFrame } from '../data'

export type TemplateProps<S> = {
  scene: S
  line: ScriptScene
  fiche: Fiche
  lang: string
  dir: string
  at: (text: string) => number | null
  /** La scène a un fond illustré (le gabarit « photos » sans photo ne dessine alors rien). */
  backdrop?: boolean
}

export const makeAt = (words: Word[], index: number, start: number) => (text: string) => {
  const w = wordFrame(words, index, text)
  return w === null ? null : w - start
}
