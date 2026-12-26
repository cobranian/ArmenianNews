// Titre et description YouTube d'un Short — la partie PURE, partagée par la CI
// (scripts/video-publish.mjs, qui remplit src/data/youtube-queue.json) et par
// l'outil local video/scripts/describe.mjs. Une seule écriture : les Shorts
// envoyés automatiquement disent exactement ce que disaient les 160 envoyés à
// la main (historique : video/youtube-meta/<slug>-<lang>.json).
//
// Description = chapeau, lien vers l'article (utm), crédit de la photo,
// mots-dièse, puis crédit de la musique. Une œuvre CC BY-SA — la photo OU la
// piste — oblige la vidéo à la même licence (partage dans les mêmes
// conditions), et la description le dit ; domaine public, CC0 et CC BY
// n'imposent que la mention de l'auteur.
import { readFileSync } from 'node:fs'
import { cultureUrl } from '../../sites.config.js'
import { HASHTAG, YT_TITLE_MAX, shortQuestion } from './culture-short.mjs'
import { cleanCredit } from './culture-short-credits.mjs'

// Les pistes : la même table que lit Remotion (video/src/shorts/music.json).
const { TRACKS } = JSON.parse(readFileSync(new URL('../../video/src/shorts/music.json', import.meta.url), 'utf8'))

const TAGS = {
  fr: '#Arménie #culture #histoire #Shorts',
  en: '#Armenia #culture #history #Shorts',
  hy: '#Հայաստան #մշակույթ #պատմություն #Shorts',
  ru: '#Армения #культура #история #Shorts',
  de: '#Armenien #Kultur #Geschichte #Shorts',
  it: '#Armenia #cultura #storia #Shorts',
  es: '#Armenia #cultura #historia #Shorts',
}
const FULL = {
  fr: "L'article complet :",
  en: 'Full article:',
  hy: 'Ամբողջական հոդվածը՝',
  ru: 'Полная статья:',
  de: 'Der vollständige Artikel:',
  it: "L'articolo completo:",
  es: 'Artículo completo:',
}
// L'anglais garde « Public domain » tel que Commons l'écrit.
const PD = {
  fr: 'domaine public',
  hy: 'հանրային սեփականություն',
  ru: 'общественное достояние',
  de: 'gemeinfrei',
  it: 'pubblico dominio',
  es: 'dominio público',
}
const PHOTO = {
  fr: (a, l) => `Photo : ${a}, ${l}, via Wikimedia Commons :`,
  en: (a, l) => `Photo: ${a}, ${l}, via Wikimedia Commons:`,
  hy: (a, l) => `Լուսանկարը՝ ${a}, ${l}, Wikimedia Commons-ի միջոցով՝`,
  ru: (a, l) => `Фото: ${a}, ${l}, через Wikimedia Commons:`,
  de: (a, l) => `Foto: ${a}, ${l}, via Wikimedia Commons:`,
  it: (a, l) => `Foto: ${a}, ${l}, via Wikimedia Commons:`,
  es: (a, l) => `Foto: ${a}, ${l}, vía Wikimedia Commons:`,
}
const SAME = {
  fr: (l) => `Cette vidéo est diffusée sous la même licence (${l}).`,
  en: (l) => `This video is shared under the same licence (${l}).`,
  hy: (l) => `Այս տեսանյութը տարածվում է նույն լիցենզիայով (${l})։`,
  ru: (l) => `Это видео распространяется по той же лицензии (${l}).`,
  de: (l) => `Dieses Video wird unter derselben Lizenz (${l}) veröffentlicht.`,
  it: (l) => `Questo video è distribuito con la stessa licenza (${l}).`,
  es: (l) => `Este vídeo se distribuye bajo la misma licencia (${l}).`,
}

// La ligne de crédit d'une piste (♪ …) : aussi celle de src/data/reels.json.
export function musicLine(trackId) {
  const t = TRACKS[trackId]
  if (!t) throw new Error(`piste « ${trackId} » inconnue (video/src/shorts/music.json)`)
  return `♪ ${t.title} — ${t.author} · ${t.license} · ${t.url}`
}

// La licence CC BY-SA qu'impose à la vidéo l'une de ses œuvres, null si
// aucune. Celle de la photo d'abord : c'est la ligne des Shorts déjà publiés
// (Khor Virap : photo BY-SA 3.0, piste BY-SA 4.0), que la file doit redire à
// l'identique ; sinon celle de la piste (mazia, otar).
const isBySa = (l) => /BY-SA/i.test(l ?? '')
export function shareAlikeLicense(photoLicense, musicLicense) {
  if (isBySa(photoLicense)) return photoLicense
  return isBySa(musicLicense) ? musicLicense : null
}

// La BY-SA de version la plus haute : une œuvre qui combine du BY-SA 3.0 et
// du 4.0 peut être diffusée en 4.0 (clause « version ultérieure »), jamais
// l'inverse.
const bySaVersion = (l) => Number(/BY-SA[- ](\d+(?:\.\d+)?)/i.exec(l ?? '')?.[1] ?? 0)
export function highestBySa(licenses) {
  return licenses.filter(isBySa).sort((a, b) => bySaVersion(b) - bySaVersion(a))[0] ?? null
}

// `same` : la licence imposée (shareAlikeLicense). Sous le crédit de la photo
// quand c'est elle qui l'impose : le texte des Shorts déjà envoyés ne change pas.
// Le début de PHOTO[lang], sans « via Wikimedia Commons ».
const PHOTO_BY = { fr: 'Photo : ', en: 'Photo: ', hy: 'Լուսանկարը՝ ', ru: 'Фото: ', de: 'Foto: ', it: 'Foto: ', es: 'Foto: ' }
// Seule une adresse http(s) part dans la description : sourceUrl est écrit à la main.
const httpUrl = (u) => (/^https?:\/\/[^\s]+$/.test(u ?? '') ? u : null)
function photoLines(lang, credit, same) {
  // Fournie à la main (hors Commons) : son crédit, et sa source s'il y en a une.
  if (credit.manual) return [`${PHOTO_BY[lang]}${[credit.author, credit.license].filter(Boolean).join(', ')}`, ...(httpUrl(credit.sourceUrl) ? [credit.sourceUrl] : [])]
  const lic = PD[lang] && /^public domain$/i.test(credit.license) ? PD[lang] : credit.license
  const lines = [PHOTO[lang](credit.author, lic), credit.commonsUrl]
  if (same && same === credit.license) lines.push(SAME[lang](same))
  return lines
}

// short : { ytTitle, ytLead } ; credit : { author, license, commonsUrl } (le
// meta.json de l'article) ; music : l'id de piste (short.fr.json#music).
export function youtubeMeta({ slug, lang, short, credit, music }) {
  if (!TAGS[lang]) throw new Error(`langue inconnue : ${lang}`)
  const title = `${short.ytTitle} ${HASHTAG[lang]}`
  if (title.length > YT_TITLE_MAX) throw new Error(`${slug}/${lang} : titre de ${title.length} caractères (YouTube : ${YT_TITLE_MAX} max)`)
  const url = `${cultureUrl(lang, slug)}?utm_source=youtube&utm_medium=video`
  const track = musicLine(music)
  // `credit` : une photo, ou toutes celles du Short (une par fait),
  // dédoublonnées par page Commons.
  // Auteur et licence nettoyés (cleanCredit) : texte Commons, éditable par tous.
  // Une image fournie à la main n'a pas de page Commons : sa source, sinon son crédit.
  const credits = [...new Map((Array.isArray(credit) ? credit : [credit]).map((c) => ({ ...c, author: cleanCredit(c.author), license: cleanCredit(c.license) })).map((c) => [c.commonsUrl ?? `manual:${c.sourceUrl ?? c.author}`, c])).values()]
  // Une image hors Commons n'est pas sous licence libre : la vidéo ne peut
  // pas se dire « sous la même licence » que ses autres photos.
  const closed = credits.some((c) => c.manual)
  // Une piste CC BY-SA (mazia, otar) oblige elle aussi la vidéo à la même
  // licence, quelle que soit la photo : la ligne suit alors son crédit. Une
  // seule photo garde la règle d'origine (texte des Shorts déjà publiés).
  const same = closed
    ? null
    : credits.length === 1
      ? shareAlikeLicense(credits[0].license, TRACKS[music].license)
      : highestBySa([...credits.map((c) => c.license), TRACKS[music].license])
  // La ligne de même licence, une seule fois : sous la première photo qui
  // l'impose, sinon après la musique.
  let placed = false
  const photos = credits.flatMap((c, i) => {
    const here = !placed && same != null && same === c.license
    if (here) placed = true
    return [...(i ? [''] : []), ...photoLines(lang, c, here ? same : null)]
  })
  const description = [
    shortQuestion(short, lang),
    '',
    short.ytLead,
    '',
    `${FULL[lang]} ${url}`,
    '',
    ...photos,
    '',
    TAGS[lang],
    '',
    track,
    ...(same && !placed ? [SAME[lang](same)] : []),
  ].join('\n')
  return { title, description }
}
