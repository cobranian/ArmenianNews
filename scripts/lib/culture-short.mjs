// Le texte d'un Short, rangé à côté de son article :
// src/data/culture/<slug>/short.<lang>.json =
//   { facts: [{ eyebrow, title, text, big, spoken? }] × 7, outroTitle, ytTitle, ytLead,
//     ytQuestion? (facultative : la question posée en tête de description),
//     music (fr seul), sourceHash (hors fr : shortHash du short fr), model? }
//
// Module pur : aucun accès disque ni réseau. Le rendu (video/scripts/sync.mjs)
// recompose à partir de ces fichiers les données que lit Remotion.
import { createHash } from 'node:crypto'
import { parseFrontMatter } from './culture-markdown.mjs'

export const SHORT_FACTS = 7
// Une phrase lue en six secondes sur un téléphone.
export const SHORT_MAX_TEXT = 130
// La phrase dite d'un fait : ~6 secondes de voix, à peine plus que l'écran.
export const SHORT_MAX_SPOKEN = 90
// Les articles datés de ce jour ou après portent un `spoken` par fait. Les
// plus anciens n'en ont pas, et leur vidéo (déjà en ligne) reste muette.
// Posée à la fusion (25 nov. 2026, 23:00 UTC) : la date du PREMIER brouillon
// écrit par le code fusionné, celui du 26 nov. à 03:00 UTC. Trop tard ne
// coûte rien ; trop tôt, un article rédigé par l'ancien code se publie sans
// vidéo (video.yml échoue alors, au lieu de se taire).
export const SPOKEN_SINCE = '2026-11-26'
// Dates AAAA-MM-JJ : la comparaison de chaînes suit l'ordre chronologique.
export const spokenRequired = (date) => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= SPOKEN_SINCE
// LE verdict « ce Short (et ses traductions) doit-il porter un `spoken` ? »,
// pris en un seul endroit : un Short français qui en porte un l'exige de ses
// traductions, un article daté de SPOKEN_SINCE ou après l'exige de tous.
// culture-check et culture-translate (traduction, rattrapage --short-only,
// Short français à la publication) le lisent ici — un verdict
// différent d'un côté faisait refaire, ou inventer, la phrase dite.
export const needSpoken = (shortFr, frDate) =>
  (Array.isArray(shortFr?.facts) && shortFr.facts.some((f) => f && typeof f === 'object' && f.spoken !== undefined)) ||
  spokenRequired(frDate)
// Limite d'un titre YouTube, mot-dièse compris.
export const YT_TITLE_MAX = 100
// Pistes ACCEPTÉES dans short.fr.json (mazia, otar : les Shorts publiés) ;
// celles que le modèle PROPOSE sont dans TRACK_THEMES (culture-prompts.mjs).
export const TRACK_IDS = ['mazia', 'sergo', 'otar', 'atlas', 'medina', 'echoes', 'whispers', 'folk', 'elegy']
// Repris de video/scripts/describe.mjs (title = `${ytTitle} ${HASH[lang]}`).
export const HASHTAG = { fr: '#Arménie', en: '#Armenia', hy: '#Հայաստան', ru: '#Армения', de: '#Armenien', it: '#Armenia', es: '#Armenia' }
// La question qui ouvre la description YouTube : celle du Short (ytQuestion,
// facultative), sinon la fixe de la langue. Pas de « ? » exigé : l'arménien
// met ՞ dans le mot.
export const QUESTION_MAX = 150
export const QUESTION_FALLBACK = {
  fr: 'Connaissiez-vous cette histoire ? Dites-le-nous en commentaire.',
  en: 'Did you know this story? Tell us in the comments.',
  de: 'Kannten Sie diese Geschichte? Schreiben Sie es uns in die Kommentare.',
  it: 'Conoscevi questa storia? Raccontacelo nei commenti.',
  es: '¿Conocías esta historia? Cuéntanoslo en los comentarios.',
  ru: 'Вы знали эту историю? Напишите нам в комментариях.',
  hy: 'Գիտեի՞ք այս պատմությունը։ Գրեք մեկնաբանություններում։',
}
export const shortQuestion = (short, lang) =>
  typeof short?.ytQuestion === 'string' && short.ytQuestion.trim() !== '' ? short.ytQuestion.trim() : QUESTION_FALLBACK[lang]

const FACT_KEYS = ['eyebrow', 'title', 'text', 'big', 'spoken']
const STRING_FIELDS = ['outroTitle', 'ytTitle', 'ytLead']

// Empreinte du short fr, que chaque traduction recopie dans sourceHash : un
// short fr retouché déclare ses traductions périmées. Champs et clés des faits
// en ordre fixe, pour que l'ordre d'écriture du fichier ne change rien ;
// sourceHash et model en sont exclus (ils ne sont pas le texte).
export function shortHash(shortFr) {
  const s = shortFr ?? {}
  const canon = {
    facts: (Array.isArray(s.facts) ? s.facts : []).map((f) => Object.fromEntries(FACT_KEYS.map((k) => [k, f?.[k]]))),
    outroTitle: s.outroTitle,
    ytTitle: s.ytTitle,
    ytLead: s.ytLead,
    music: s.music,
    // Seulement s'il est là : un Short sans question garde l'empreinte
    // d'avant, et ses traductions ne sont pas déclarées périmées.
    ...(isText(s.ytQuestion) ? { ytQuestion: s.ytQuestion } : {}),
  }
  return createHash('sha256').update(JSON.stringify(canon)).digest('hex')
}

// Un nombre s'écrit « 4 000 », « 4 000 » (espace fine), « 4,000 », « 4.000 » ou
// « 4'000 » (Suisse) selon la langue : tous valent 4000. Un séparateur n'est
// retiré que devant exactement trois chiffres : le décimal « 4,4 » reste deux nombres.
const normalizeNumbers = (s) => String(s ?? '').replace(/(\d)[ \u00a0\u202f\u2009,.'\u2019](?=\d{3}(?!\d))/g, '$1')
const numbersOf = (s) => normalizeNumbers(s).match(/\d+/g) ?? []

const URL_RE = /https?:\/\/|\bwww\./i

const isText =(v) => typeof v === 'string' && v.trim() !== ''

// Les erreurs d'un short, en clair ; [] = conforme.
// `requireSpoken` : le `spoken` de chaque fait est exigé ; un seul fait qui en
// porte un l'exige déjà des sept.
export function validateShort(short, { lang, articleText, requireSpoken = false } = {}) {
  if (!short || typeof short !== 'object' || Array.isArray(short)) return ['le short n’est pas un objet JSON']
  const errors = []

  const facts = short.facts
  if (!Array.isArray(facts) || facts.length !== SHORT_FACTS) {
    errors.push(`il faut ${SHORT_FACTS} faits exactement (${Array.isArray(facts) ? facts.length : 'aucun'})`)
  }
  const needSpoken = requireSpoken || (Array.isArray(facts) && facts.some((f) => f && typeof f === 'object' && f.spoken !== undefined))
  for (const [i, f] of (Array.isArray(facts) ? facts : []).entries()) {
    const n = i + 1
    if (!f || typeof f !== 'object') {
      errors.push(`fait ${n} : pas un objet`)
      continue
    }
    for (const k of ['eyebrow', 'title', 'text']) if (!isText(f[k])) errors.push(`fait ${n} : ${k} manquant`)
    if (typeof f.text === 'string' && f.text.length > SHORT_MAX_TEXT) {
      errors.push(`fait ${n} : text de ${f.text.length} caractères (max ${SHORT_MAX_TEXT})`)
    }
    if (needSpoken && !isText(f.spoken)) errors.push(`fait ${n} : spoken manquant`)
    if (typeof f.spoken === 'string' && f.spoken.length > SHORT_MAX_SPOKEN) {
      errors.push(`fait ${n} : spoken de ${f.spoken.length} caractères (max ${SHORT_MAX_SPOKEN})`)
    }
    if (typeof f.big !== 'boolean') errors.push(`fait ${n} : big doit valoir true ou false`)
  }

  for (const k of STRING_FIELDS) if (!isText(short[k])) errors.push(`${k} manquant`)

  // ytQuestion : facultative ; absente ou vide = rien à dire.
  const q = short.ytQuestion
  if (q !== undefined && q !== null) {
    if (typeof q !== 'string') errors.push('ytQuestion doit être un texte')
    else if (/[\r\n]/.test(q)) errors.push('ytQuestion : une seule ligne')
    else if (q.length > QUESTION_MAX) errors.push(`ytQuestion de ${q.length} caractères (max ${QUESTION_MAX})`)
  }

  const tag = HASHTAG[lang]
  if (!tag) errors.push(`langue inconnue : ${lang}`)
  else if (isText(short.ytTitle)) {
    const len = `${short.ytTitle} ${tag}`.length
    if (len > YT_TITLE_MAX) errors.push(`ytTitle + ${tag} : ${len} caractères (max ${YT_TITLE_MAX})`)
  }

  if (lang === 'fr' && !TRACK_IDS.includes(short.music)) {
    errors.push(`music doit valoir ${TRACK_IDS.join(', ')} (${short.music ?? 'absente'})`)
  }

  // Tout nombre du short doit figurer dans l'article de la même langue.
  const known = new Set(numbersOf(articleText))
  const texts = [
    ...(Array.isArray(facts) ? facts : []).flatMap((f) => (f && typeof f === 'object' ? [f.eyebrow, f.title, f.text, f.spoken] : [])),
    short.ytTitle,
    short.ytLead,
    short.ytQuestion,
  ]
  const missing = [...new Set(texts.flatMap(numbersOf))].filter((d) => !known.has(d))
  if (missing.length) errors.push(`nombres absents de l’article : ${missing.join(', ')}`)

  // Aucune URL : le prompt l'interdit, le code l'exige (texte publié sur
  // YouTube et à l'écran).
  if ([...texts, short.outroTitle].some((s) => typeof s === 'string' && URL_RE.test(s))) {
    errors.push('URL interdite dans le texte (http://, https:// ou www.)')
  }

  return errors
}

// Le texte contre lequel un Short est validé : titre, description et corps de
// son article — JAMAIS le .md brut. Son front-matter porte sourceHash (64
// chiffres hexadécimaux), model et date : autant de nombres qu'aucun lecteur
// ne lit, et qu'un nombre inventé par le modèle y trouvait (revue du 20 nov.
// 2026). Le même texte partout : brouillon, /corrige, culture-check,
// culture-translate — sinon un Short accepté ici est refusé là, et réécrit.
export const shortReference = ({ title, description, body } = {}) => [title, description, body].map((s) => s ?? '').join('\n')

// La même référence depuis un .md entier ; '' s'il est illisible (le Short
// échouera alors sur ses nombres, et le .md sur sa propre erreur).
export function shortReferenceOf(md) {
  try {
    const { data, body } = parseFrontMatter(md)
    return shortReference({ title: data.title, description: data.description, body })
  } catch {
    return ''
  }
}

// Le Short français à la publication (culture-translate). `raw` : le contenu
// de short.fr.json, null s'il est absent ; `reference` : shortReference du
// fr.md ; `published` : la vidéo française est déjà en ligne ; `frDate` : la
// date du fr.md (needSpoken).
// Rend { short, draft, problems } :
//   - présent et conforme : short ;
//   - présent mais non conforme : problems, et JAMAIS draft — un fichier relu
//     (ou corrigé à la main) n'est pas réécrit en silence : changer son texte
//     changerait shortHash, rendrait périmés les Shorts traduits, et ferait
//     partir un texte que personne n'a vu ;
//   - absent : draft, sauf si la vidéo française est déjà en ligne (Garni).
export function frShortAtPublish({ raw, reference, published = false, frDate }) {
  if (raw == null) return { short: null, draft: !published, problems: [] }
  const parsed = parseShortJson(raw)
  const problems = parsed
    ? validateShort(parsed, { lang: 'fr', articleText: reference, requireSpoken: needSpoken(parsed, frDate) })
    : ['JSON illisible']
  return { short: problems.length ? null : parsed, draft: false, problems }
}

// La marque, dans le résumé de culture-translate, d'un Short français rédigé
// PENDANT la publication : personne ne l'a relu. articles-publish.yml la
// cherche pour suspendre la fusion, articles-merged.yml pour ne pas lancer
// video.yml (test/culture-workflows.test.mjs garde les trois côtés).
export const SHORT_DRAFTED_MARK = 'texte de la vidéo rédigé à la publication'

// Le short d'une traduction est-il à (re)faire ? Absent ou illisible (null),
// périmé (sourceHash ≠ `want`, l'empreinte du short fr) ou non conforme à son
// article (`articleText` : shortReference de son .md) — le même verdict que
// culture-check. `requireSpoken` : needSpoken du Short français — une
// traduction sans `spoken` d'un français qui en porte est à refaire.
export function shortNeedsTranslation(current, { want, lang, articleText, requireSpoken = false }) {
  if (!current || typeof current !== 'object') return true
  if (current.sourceHash !== want) return true
  return validateShort(current, { lang, articleText, requireSpoken }).length > 0
}

// La réponse d'un modèle : JSON nu ou dans un bloc ```json```. null si ce
// n'est pas un objet.
export function parseShortJson(text) {
  const raw = String(text ?? '')
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/)
  const candidates = [fenced?.[1], raw, raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)]
  for (const c of candidates) {
    if (!c || !c.trim()) continue
    try {
      const v = JSON.parse(c)
      if (v && typeof v === 'object' && !Array.isArray(v)) return v
    } catch {
      // candidat suivant
    }
  }
  return null
}
