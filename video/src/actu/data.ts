// « L'actualité en vidéo » : le contrat des données d'un sujet (dossier sous public/),
// le minutage des scènes et les petits formateurs partagés par les gabarits.
import { staticFile } from 'remotion'
import mapJson from './map.json'

export const FPS = 30

export type Place = { name: string; qid?: string; lat: number; lon: number; labels?: Partial<Record<string, string>>; image?: string; iso3?: string; isCountry?: boolean }
export type FichePhoto = { place: string; src: string; author?: string; license?: string; commonsUrl?: string }
/** Déduit des faits (scripts/lib/actu-locator.mjs). Absent (fiche ancienne) : ni Erevan ni arc. */
export type LocatorView = { home: boolean; arc: boolean; lit: string[] }
export type FicheScene =
  | { template: 'keyNumber'; value: string; factIds?: string[] }
  | { template: 'map'; places: string[]; bubbles?: { place: string; value: string }[]; factIds?: string[] }
  | { template: 'photos'; places: string[]; factIds?: string[] }
  | { template: 'locator'; places: string[]; factIds?: string[]; view?: LocatorView }
  | { template: 'quote'; factIds?: string[] }
  | { template: 'portrait'; person: string; factIds?: string[] }
  | { template: 'tally'; values: string[]; factIds?: string[] }
  | { template: 'compare'; values: string[]; places?: string[]; factIds?: string[] }
export type SceneChart = { kind: 'ring'; value: number } | { kind: 'trend'; dir: 'up' | 'down' } | { kind: 'seats'; total: number; parts: number[] } | { kind: 'line'; label: string; unit: string; points: { year: number; value: number }[]; source: string }
export type FicheArchive = { kind: 'image' | 'video'; src: string; name: string; author: string; license: string; commonsUrl?: string; durationSec?: number }
export type Fiche = {
  key: string
  rubric?: string
  theme?: string
  title: string
  label?: string
  date: string
  sources: { id: string; url: string; source: string }[]
  scenes: FicheScene[]
  facts?: { id: string; text: string; sourceId: string; quote: string; lang?: string }[]
  places?: Place[]
  photos?: FichePhoto[]
  /** Photos d'archive nettes en haut de la scène (1 ou 2, chemins sous le dossier du sujet), ou null. */
  hero?: ({ src: string; tall?: boolean; x?: number; y?: number; name: string; year?: number; author: string; license: string; source?: string; illustration?: boolean; video?: boolean; durationSec?: number }[] | null)[]
  /** Le graphique animé de chaque scène, ou null (déduit des faits : scripts/lib/actu-chart.mjs). */
  charts?: (SceneChart | null)[]
  /** La piste du sujet (scripts/lib/actu-music.mjs) ; absente : Atlas • Armenia. */
  music?: { key: string; file: string; title: string; author: string; license: string }
  /** Une image d'archive (photo ou vidéo Commons, chemin sous le dossier du sujet) par scène, ou null. */
  archive?: (FicheArchive | null)[]
  /** Un fond illustré par scène (chemin sous public/) ou null : seulement sans archive. */
  backdrops?: (string | null)[]
}
export type ScriptScene = { spoken: string; eyebrow: string; title: string; labels: string[]; quoteText?: string }
export type Script = { lang: string; scenes: ScriptScene[]; outro: { spoken: string; kicker: string } }
export type Word = { text: string; scene: number; startMs: number; endMs: number }

export type ActuData = { fiche: Fiche; script: Script; words: Word[] }
export type Captions = 'mot' | 'groupe'
export type ActuProps = { dir: string; lang: string; captions: Captions; data?: ActuData; noBackdrops?: boolean }

// ───────────────────────── Chargement (calculateMetadata) ─────────────────────────
const getJson = async <T,>(dir: string, file: string): Promise<T> => {
  const r = await fetch(staticFile(`${dir}/${file}`))
  if (!r.ok) throw new Error(`${dir}/${file} : HTTP ${r.status}`)
  return (await r.json()) as T
}
export const loadActu = async (dir: string, lang: string): Promise<ActuData> => {
  const [fiche, script, words] = await Promise.all([
    getJson<Fiche>(dir, 'fiche.json'),
    getJson<Script>(dir, `script.${lang}.json`),
    getJson<Word[]>(dir, `words.${lang}.json`),
  ])
  checkActu(dir, { fiche, script, words })
  return { fiche, script, words }
}

/** Refuse tôt, en clair, ce qui ferait planter le minutage plus loin (interpolate sur une
 *  plage vide) : chaque scène et le générique doivent avoir au moins un mot. */
export const checkActu = (dir: string, { fiche, script, words }: ActuData) => {
  if (!script.outro) throw new Error(`${dir} : script sans outro`)
  if (!words.length) throw new Error(`${dir} : words vide`)
  const n = fiche.scenes.length
  for (let i = 0; i < n; i++) if (!words.some((w) => w.scene === i)) throw new Error(`${dir} : scène ${i} sans mot`)
  if (!words.some((w) => w.scene === n)) throw new Error(`${dir} : générique sans mot`)
}

// ───────────────────────── Minutage ─────────────────────────
export const msToFrame = (ms: number) => Math.round((ms / 1000) * FPS)
export const totalFrames = (words: Word[]) => Math.ceil(((words[words.length - 1].endMs + 3000) / 1000) * FPS)

/** Débuts des scènes (les n scènes de la fiche, puis la fin) : premier mot − 5 images, la
 *  scène 0 à 0, la fin pile sur son premier mot. Strictement croissants (écart ≥ 1 image),
 *  même si deux premiers mots tombent à moins de 5 images l'un de l'autre. */
export const sceneStarts = (words: Word[], n: number): number[] => {
  const starts: number[] = []
  for (let i = 0; i <= n; i++) {
    const w = words.find((x) => x.scene === i)
    let s = i === 0 ? 0 : w ? msToFrame(w.startMs) - (i === n ? 0 : 5) : (starts[i - 1] ?? 0)
    if (i > 0) s = Math.max(s, starts[i - 1] + 1) // strictement croissant : jamais de plage vide
    starts.push(s)
  }
  return starts
}

// ───────────────────────── Textes ─────────────────────────
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
const digits = (s: string) => s.replace(/\D/g, '')

/** Image où un mot de la phrase `scene` correspond à `text` (nom de lieu : début ou fin du
 *  mot, pour « d'Achtarak » et « Аштараке » ; nombre : mêmes chiffres). null si absent. */
export const wordFrame = (words: Word[], scene: number, text: string): number | null => {
  const isNum = /^\d[\d.,\s]*$/.test(text.trim()) // « \s » couvre les espaces insécables
  const key = isNum ? digits(text) : fold(text.split(/[\s(]/)[0] ?? '')
  if (!key) return null
  const w = words.find((x) => {
    if (x.scene !== scene) return false
    if (isNum) return digits(x.text) === key
    const f = fold(x.text)
    return f.length > 0 && (f.startsWith(key) || f.endsWith(key))
  })
  return w ? msToFrame(w.startMs) : null
}

// ───────────────────────── Nombres ─────────────────────────
// Espace insécable : l'espace fine (U+202F) disparaît presque dans Fraunces à -6 d'approche.
const GROUP_SEP = String.fromCharCode(0xa0)
const GROUPED = /^\d{1,3}(?:[.,]\d{3})+$/

/** Valeur numérique d'un nombre de la fiche (« 49,000 » → 49000, « 2,5 » → 2.5). NaN sinon. */
export const parseValue = (v: string): number => {
  const s = v.trim().replace(/\s*%$/, '')
  if (GROUPED.test(s)) return Number(s.replace(/[.,]/g, ''))
  if (/^\d+(?:[.,]\d+)?$/.test(s)) return Number(s.replace(',', '.'))
  return NaN
}
const decimals = (v: string) => (GROUPED.test(v.trim()) ? 0 : (v.trim().split(/[.,]/)[1]?.length ?? 0))

/** Affichage d'un nombre : milliers séparés par une espace insécable, virgule décimale (point en anglais). */
export const formatNumber = (n: number, lang: string, dec = 0): string => {
  const [int, frac] = Math.abs(n).toFixed(dec).split('.')
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, GROUP_SEP)
  return (n < 0 ? '−' : '') + grouped + (frac ? (lang === 'en' ? '.' : ',') + frac : '')
}
/** Un nombre de la fiche à l'étape `t` (0..1) de son décompte ; tel quel s'il n'est pas un nombre. */
export const countValue = (v: string, lang: string, t = 1): string => {
  const n = parseValue(v)
  if (Number.isNaN(n)) return v
  const d = decimals(v.replace(/\s*%$/, ''))
  const unit = /%$/.test(v.trim()) ? (lang === 'en' ? '%' : GROUP_SEP + '%') : ''
  return formatNumber(d ? n * t : Math.round(n * t), lang, d) + unit
}
/** Texte du script : « 233,494 » → « 233 494 » (sauf en anglais, où la virgule est la règle). */
export const prettyText = (s: string, lang: string): string =>
  lang === 'en' ? s : s.replace(/\b\d{1,3}(?:[.,]\d{3})+(?![.,]?\d)/g, (m) => m.replace(/[.,]/g, GROUP_SEP))

// ───────────────────────── Lieux ─────────────────────────
export const placeLabel = (p: Place | undefined, name: string, lang: string) => p?.labels?.[lang] ?? p?.labels?.fr ?? p?.name ?? name
export const findPlace = (fiche: Fiche, name: string) => fiche.places?.find((p) => p.name === name)

// ───────────────────────── Carte ─────────────────────────
export type MapData = {
  projection: { lon0: number; lon1: number; lat0: number; lat1: number; k: number; W: number; H: number }
  arm: string
  neighbours: string[]
  sevan: string
}
export const MAP = mapJson as MapData
export const project = (lat: number, lon: number): [number, number] => {
  const p = MAP.projection
  return [((lon - p.lon0) / (p.lon1 - p.lon0)) * p.W, ((p.lat1 - lat) / (p.lat1 - p.lat0)) * p.H]
}
// Repère de la capitale (seul lieu fixe : il situe le lecteur, il n'affirme rien du sujet).
export const YEREVAN = { lat: 40.181, lon: 44.514 }

// ───────────────────────── Habillage par langue ─────────────────────────
export const BRAND: Record<string, string> = {
  fr: 'Arménie Info',
  en: 'Armenia News',
  hy: 'Արմենիա Ինֆո',
  ru: 'Armenia News',
  de: 'Arménie Info',
  it: 'Arménie Info',
  es: 'Armenia News',
}
export const SITE: Record<string, { more: string; url: string }> = {
  fr: { more: 'La suite sur', url: 'armenieinfo.ch' },
  de: { more: 'Mehr auf', url: 'armenieinfo.ch' },
  it: { more: 'Continua su', url: 'armenieinfo.ch' },
  en: { more: 'More on', url: 'armenianews.org' },
  es: { more: 'Más en', url: 'armenianews.org' },
  hy: { more: 'Ավելին՝', url: 'armenianews.org' },
  ru: { more: 'Подробнее на', url: 'armenianews.org' },
}
export const YEREVAN_LABEL: Record<string, string> = { fr: 'Erevan', de: 'Jerewan', it: 'Erevan', en: 'Yerevan', es: 'Ereván', hy: 'Երևան', ru: 'Ереван' }

// Copie de SOURCE_NAMES (src/newsLangs.js du site) : video/ est un paquet à part.
const SOURCE_NAMES: Record<string, string> = {
  armenpress: 'Armenpress',
  armradio: 'ArmRadio',
  courrier: "Courrier d'Erevan",
  armenews: "Nouvelles d'Arménie",
  artzakank: 'Artzakank',
  armenieinfotv: 'ArménieInfo.tv',
  asbarez: 'Asbarez',
  oragark: 'Oragark',
  soyarmenio: 'Soy Armenio',
  diarioarmenia: 'Diario Armenia',
  norsevan: 'Nor Sevan',
  armenianweekly: 'Armenian Weekly',
  californiacourier: 'California Courier',
  civilnet: 'CivilNet',
  newsam: 'NEWS.am',
}
export const sourceName = (id: string) => SOURCE_NAMES[id] ?? id

const DAYS = ['DIM.', 'LUN.', 'MAR.', 'MER.', 'JEU.', 'VEN.', 'SAM.']
const MONTHS = ['JANV.', 'FÉVR.', 'MARS', 'AVR.', 'MAI', 'JUIN', 'JUIL.', 'AOÛT', 'SEPT.', 'OCT.', 'NOV.', 'DÉC.']
const parseDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return { y, m, d, dow: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }
}
/** « 2026-11-29 » → « DIM. 29 NOV. » */
export const headerDate = (iso: string) => {
  const { m, d, dow } = parseDate(iso)
  return Number.isNaN(dow) ? iso : `${DAYS[dow]} ${d} ${MONTHS[m - 1]}`
}
/** « 2026-11-29 » → « 29.11.2026 » */
export const creditDate = (iso: string) => {
  const { y, m, d } = parseDate(iso)
  return [d, m, y].some(Number.isNaN) ? iso : `${("0" + d).slice(-2)}.${("0" + m).slice(-2)}.${y}`
}
