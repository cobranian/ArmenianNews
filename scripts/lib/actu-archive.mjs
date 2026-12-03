// « L'actualité en vidéo » : images d'archive (photos et vidéos Wikimedia Commons) en fond des scènes, AVANT
// les dessins Gemini. Une archive montre une entité vérifiée par Wikidata (chose, personne ou lieu de la fiche),
// jamais un résultat de recherche par mots-clés : une photo d'un autre événement passerait pour celle du jour.
// Partie pure (choix par scène) + accès Commons (métadonnées, URL de la version allégée d'une vidéo).
import { getJson, api } from './culture-sources.mjs'
import { mentions } from './actu-fiche.mjs'
import { isFreeLicense } from './culture-license.mjs'

// Des fichiers valides qui ne montrent pas une scène : logo, drapeau, carte, blason, sceau, schéma.
const NOT_A_PICTURE = /\b(logo|flag|drapeau|map|carte|coat of arms|blason|seal|emblem|diagram|icon|signature|collage|montage)\b/i
export const notAPicture = (file) => NOT_A_PICTURE.test(String(file ?? '').replace(/[_-]/g, ' ')) || /\.svg$/i.test(file ?? '')

/**
 * Une archive (ou null) par scène. `wants[i]` : la scène prendrait un fond. `entities` : { name, image?, video? }.
 * Seule une entité NOMMÉE par les faits de la scène convient (Trump n'illustre pas la participation en Espagne) ;
 * la vidéo avant la photo. Aucune : null, la scène garde un dessin.
 * Une entité ne sert qu'une fois par vidéo ; `shown` (déjà en carte photo ou en portrait) est exclu.
 */
export function pickArchive({ scenes, facts = [], entities = [], wants = [], shown = new Set() }) {
  const text = new Map(facts.map((f) => [f.id, f.text]))
  const used = new Set(shown)
  const media = (e) => (e.video && !notAPicture(e.video) ? { kind: 'video', file: e.video } : e.image && !notAPicture(e.image) ? { kind: 'image', file: e.image } : null)
  const pool = entities.filter((e) => media(e))
  return scenes.map((sc, i) => {
    if (!wants[i]) return null
    const said = (sc.factIds ?? []).map((id) => text.get(id) ?? '').join(' ')
    const free = pool.filter((e) => !used.has(e.name))
    const pick = free.find((e) => mentions(said, e.mention ?? e.name)) 
    if (!pick) return null
    used.add(pick.name)
    return { name: pick.name, ...media(pick) }
  })
}

/** URL de la version que Commons calcule pour une vidéo (« 480p.vp9.webm »), ou null hors de upload.wikimedia.org. */
export function transcodeUrl(url, variant) {
  const m = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f]\/[0-9a-f]{2})\/([^/]+)$/.exec(String(url ?? ''))
  return m ? `https://upload.wikimedia.org/wikipedia/commons/transcoded/${m[1]}/${m[2]}/${m[2]}.${variant}` : null
}

// Une agence d'État (souvent en filigrane) n'a pas sa place dans nos images, même sous licence libre.
const STATE_MEDIA = /(?<!\p{L})(бел ?та|belta|тасс|tass|риа ?новости|ria ?novosti|sputnik|спутник|rt|xinhua|cgtn|irna|tasnim|press ?tv|sana|kcna|azertac|azərtac|anadolu|trt)(?!\p{L})/iu
export const stateMedia = (author) => STATE_MEDIA.test(String(author ?? ''))

const stripHtml = (s) => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()

/** Métadonnées Commons d'un fichier (photo ou vidéo) : null si la licence n'est pas libre ou l'auteur absent. */
export async function commonsInfo(file, fetchImpl = fetch) {
  const title = file.startsWith('File:') ? file : `File:${file}`
  const j = await getJson(
    api('commons.wikimedia.org', { action: 'query', titles: title, prop: 'imageinfo', iiprop: 'url|extmetadata|size|mime', iiurlwidth: '1280' }),
    fetchImpl,
  )
  const page = Object.values(j?.query?.pages ?? {})[0]
  const i = page?.imageinfo?.[0]
  if (!i) return null
  const m = i.extmetadata ?? {}
  const author = stripHtml(m.Artist?.value)
  const license = stripHtml(m.LicenseShortName?.value)
  if (!author || /^see above/i.test(author) || !isFreeLicense(license)) return null
  return {
    file: title,
    url: i.url,
    thumbUrl: i.thumburl ?? i.url,
    mime: i.mime,
    width: i.width,
    duration: i.duration ?? null,
    size: i.size,
    author: author.slice(0, 80),
    license,
    commonsUrl: i.descriptionurl,
  }
}

// ───────────────────────── Téléchargement ─────────────────────────
export const CLIP_SEC = 20 // une scène dure moins de 15 s : 20 s d'archive suffisent
const MAX_VIDEO_BYTES = 60e6

/**
 * Le média choisi, prêt à écrire : { buffer, ext, kind, author, license, commonsUrl, durationSec? }, ou null.
 * Photo : la vignette Commons en 1280 px. Vidéo : la version 480p que Commons calcule (l'original à défaut),
 * coupée à CLIP_SEC, sans le son, en mp4 (`toMp4`, ffmpeg, injectable dans les tests).
 */
export async function fetchArchive(pick, { fetchImpl = fetch, download, toMp4 } = {}) {
  const info = await commonsInfo(pick.file, fetchImpl)
  if (!info || stateMedia(info.author)) return null
  const credit = { author: info.author, license: info.license, commonsUrl: info.commonsUrl }
  if (pick.kind === 'image') {
    if (!/^image\/(jpeg|png|webp)$/.test(info.mime ?? '') || !(info.width >= 800)) return null
    return { ...credit, kind: 'image', ext: 'jpg', buffer: await download(info.thumbUrl, fetchImpl) }
  }
  if (!/^video\//.test(info.mime ?? '')) return null
  const small = transcodeUrl(info.url, '480p.vp9.webm')
  let raw = null
  for (const url of [small, info.size < MAX_VIDEO_BYTES ? info.url : null].filter(Boolean)) {
    try {
      const res = await fetchImpl(url, { headers: { 'User-Agent': 'ArmenieInfoBot/1.0' }, signal: AbortSignal.timeout(120000) })
      if (res.ok) {
        raw = Buffer.from(await res.arrayBuffer())
        break
      }
    } catch {
      // version suivante
    }
  }
  if (!raw || raw.length > MAX_VIDEO_BYTES) return null
  const clip = await toMp4(raw, CLIP_SEC)
  return clip ? { ...credit, kind: 'video', ext: 'mp4', buffer: clip.buffer, durationSec: clip.durationSec } : null
}
