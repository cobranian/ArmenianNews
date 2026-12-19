// ESSAI « L'actualité en vidéo » — données du journal du 29 nov. 2026
// (élections locales dans 12 communes). Faits : Armenpress, CivilNet, News.am.
import words from './words.fr.json'
import envelope from './envelope.json'
import map from './map.json'

export const FPS = 30
export type Word = { text: string; line: number; startMs: number; endMs: number }
export const WORDS = words as Word[]
export const ENV = envelope as number[]
export const MAP = map as unknown as {
  W: number
  H: number
  arm: string
  neighbours: string[]
  sevan: string
  towns: Record<string, [number, number]>
}

const lastMs = WORDS[WORDS.length - 1].endMs
export const VOICE_END = lastMs / 1000
export const TOTAL = Math.ceil((VOICE_END + 3) * FPS)

// Début (en images) de la phrase `line` du script, un poil avant la voix.
export const lineFrame = (line: number) => {
  const w = WORDS.find((x) => x.line === line)
  if (!w) throw new Error(`ligne ${line} absente`)
  return line === 0 ? 0 : Math.max(0, Math.round((w.startMs / 1000) * FPS) - 5)
}
// Image où le mot `text` (n-ième occurrence dans la ligne) est prononcé.
export const wordFrame = (line: number, text: string, nth = 0) => {
  const w = WORDS.filter((x) => x.line === line && x.text.replace(/[.,:…]/g, '') === text)[nth]
  if (!w) throw new Error(`mot « ${text} » absent de la ligne ${line}`)
  return Math.round((w.startMs / 1000) * FPS)
}

// Scènes = phrases du script (spike-data/script.fr.txt).
export const SCENES = [
  'hook',
  'carte',
  'bureaux',
  'listes',
  'ecarts',
  'contrat',
  'duels',
  'police',
  'fin',
] as const
export type SceneId = (typeof SCENES)[number]
// La carte attend que le tampon « Élections locales » ait été vu.
export const sceneStart = (i: number) => lineFrame(i) + (i === 1 ? 12 : 0)
export const sceneEnd = (i: number) => (i + 1 < SCENES.length ? sceneStart(i + 1) : TOTAL)

export type Town = { id: string; name: string; mode: 'listes' | 'candidats'; label: [number, number, 'start' | 'end' | 'middle'] }
// Ordre d'apparition : du nord au sud.
export const TOWNS: Town[] = [
  { id: 'noyemberyan', name: 'Noyemberyan', mode: 'listes', label: [18, 8, 'start'] },
  { id: 'ashotsk', name: 'Achotsk', mode: 'listes', label: [-16, -10, 'end'] },
  { id: 'amasia', name: 'Amasia', mode: 'listes', label: [-16, 22, 'end'] },
  { id: 'spitak', name: 'Spitak', mode: 'listes', label: [18, 8, 'start'] },
  { id: 'aparan', name: 'Aparan', mode: 'listes', label: [18, 8, 'start'] },
  { id: 'sevan', name: 'Sevan', mode: 'listes', label: [0, -20, 'middle'] },
  { id: 'metsadzor', name: 'Metsadzor', mode: 'candidats', label: [0, -20, 'middle'] },
  { id: 'arevut', name: 'Arevout', mode: 'candidats', label: [-16, 8, 'end'] },
  { id: 'ashtarak', name: 'Achtarak', mode: 'listes', label: [18, 8, 'start'] },
  { id: 'baghramyan', name: 'Baghramyan', mode: 'listes', label: [-16, 14, 'end'] },
  { id: 'metsamor', name: 'Metsamor', mode: 'listes', label: [0, 36, 'middle'] },
  { id: 'kapan', name: 'Kapan', mode: 'listes', label: [-18, 8, 'end'] },
]

export type Photo = { file: string; town: string; region: string; author: string; license: string }
export const PHOTOS: Photo[] = [
  { file: 'actu/kapan.jpg', town: 'Kapan', region: 'Syunik', author: 'RaffyDikranian', license: 'CC BY-SA 3.0' },
  { file: 'actu/sevan.jpg', town: 'Sevan', region: 'Gegharkunik', author: 'Spetsnaz1991', license: 'CC BY 2.0' },
  { file: 'actu/spitak.jpg', town: 'Spitak', region: 'Lori', author: 'Mariannaqwe', license: 'CC BY-SA 3.0' },
  { file: 'actu/noyemberyan.jpg', town: 'Noyemberyan', region: 'Tavush', author: 'Mariannaqwe', license: 'CC BY-SA 3.0' },
]

export const SOURCES = 'Sources : Armenpress, CivilNet, News.am · 29.11.2026'
export const CREDITS = [
  'Carte : Natural Earth · Wikidata',
  'Photos : RaffyDikranian, Spetsnaz1991, Mariannaqwe — Wikimedia Commons (CC BY / BY-SA)',
  'Musique : « Atlas • Armenia » — Vadim Makes Sound (Pixabay)',
  'Voix de synthèse (Gemini)',
]
