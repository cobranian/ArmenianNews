// scripts/lib/culture-short-credits.mjs
//
// Quelles images d'un fait (meta.shortImages) un Short peut montrer, et sous
// quel nom de fichier. Module léger (ni sharp ni réseau) : la vidéo
// (video/scripts/sync.mjs), la description YouTube (video-publish.mjs) et
// les légendes des Reels (social.mjs) lisent CETTE règle, pour que l'écran et
// les textes créditent les mêmes photos.
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import path from 'node:path'

// Le crédit d'une image Commons (Artist, LicenseShortName) est écrit par
// N'IMPORTE QUI : il part pourtant tel quel dans les légendes Instagram et
// Facebook, la description YouTube et l'écran du Short, sous le nom du site
// (revue de sécurité du 5 déc. 2026, F9). Nettoyé UNE fois, là où il est lu
// sur Commons (fetchCommonsCandidates), et encore à chaque sortie pour les
// meta.json antérieurs : ni URL, ni domaine nu, ni @mention, ni #hashtag, ni
// syntaxe Markdown/HTML, ni caractère invisible ou de direction ; 120
// caractères au plus. Idempotent.
export const CREDIT_MAX = 120
const URL_LIKE = /(?:\b(?:https?|ftp):\/\/|\bwww\.)[^\s)\]>]*/giu
// Un domaine nu (« evil.example/don ») : TLD en minuscules d'une liste
// fermée, pour ne pas manger « A.Savin », « G.dallorto » ou « Mr.Rosewater ».
const BARE_DOMAIN = /[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.(?:com|net|org|info|biz|io|am|ru|fr|ch|de|it|es|uk|us|co|me|ly|gl|xyz|app|site|online|shop|store|top|link|live|club|click|example)(?![\p{L}\p{N}-])(?:\/[^\s)\]>]*)?/gu
const INVISIBLE = /[\p{Cc}\p{Cf}]/gu
const MARKUP = /[[\]<>`*@#|~\\{}]/g
export function cleanCredit(s) {
  const t = String(s ?? '')
    .normalize('NFC')
    .replace(INVISIBLE, ' ')
    .replace(URL_LIKE, ' ')
    .replace(BARE_DOMAIN, ' ')
    .replace(MARKUP, ' ')
    // Ce que le retrait laisse vide : « [](https://…) » → « () ».
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:.\-–—]+|[\s,;:\-–—]+$/g, '')
  const cp = [...t]
  if (cp.length <= CREDIT_MAX) return t
  return cp.slice(0, CREDIT_MAX - 1).join('').trimEnd() + '…'
}

// La marque d'une image de la vidéo relue sur Commons PENDANT la publication
// (son `file` remplacé à la main dans la PR) : la case cochée n'a vu ni son
// image, ni son auteur, ni sa licence, que n'importe qui peut changer sur
// Commons entre-temps (F8, 5 déc. 2026). Comme SHORT_DRAFTED_MARK, elle
// suspend la fusion (articles-publish.yml) ou le rendu (articles-merged.yml)
// jusqu'au second geste du relecteur.
export const SHORT_IMAGE_REFETCHED_MARK = 'image de la vidéo relue sur Commons à la publication'

// Une image FOURNIE À LA MAIN (22 déc. 2026, Minas Avétissian) : un fichier
// que l'éditeur a déposé lui-même dans le dossier de l'article, hors de
// Commons — `{ "manual": "<identifiant>", "file": "<légende>", "author",
// "license"?, "sourceUrl"?, "width", "height" }`. Elle n'est JAMAIS relue ni
// téléchargée : ni licence vérifiée, ni crédit nettoyé à la source. C'est une
// décision de l'éditeur, image par image, dans la PR de l'article ; aucun
// brouillon automatique n'en écrit. L'identifiant nomme le fichier
// (shortImageFile) : le changer, c'est changer d'image.
export const MANUAL_ID = /^[a-z0-9][a-z0-9-]{2,39}$/
export const isManual = (entry) => typeof entry?.manual === 'string' && MANUAL_ID.test(entry.manual) && !entry.commonsUrl
// Ce qui désigne UNE image : sa page Commons, ou son identifiant manuel.
export const shortImageKey = (entry) => entry?.commonsUrl || (isManual(entry) ? `manual:${entry.manual}` : null)

// Vrai si l'entrée doit être relue sur Commons : son `file` a été remplacé à
// la main dans la PR (le commonsUrl ne finit plus par ce fichier), ou elle n'a
// jamais été résolue. Une image fournie à la main ne l'est jamais.
export function isStale(entry) {
  if (isManual(entry)) return false
  if (!entry?.commonsUrl || !entry.file) return true
  const tail = decodeURIComponent(entry.commonsUrl.split('/wiki/').pop() ?? '')
  return tail.replace(/_/g, ' ') !== entry.file.replace(/_/g, ' ')
}

// Le fichier porte l'empreinte de SA page Commons, jamais un numéro de place :
// supprimer, échanger ou renouveler des entrées ne peut pas laisser l'image
// d'une autre sous un crédit (revue du 27 nov. 2026 — avec short-<n>.jpg,
// retirer l'entrée 2 laissait son image sous le crédit de l'entrée 3).
export const shortImageFile = (entry) => `short-${createHash('sha1').update(shortImageKey(entry)).digest('hex').slice(0, 10)}.jpg`
export const SHORT_FILE = /^short-[0-9a-f]{10}\.jpg$/

// Les entrées créditables, dans l'ordre : à jour, ni la photo de l'article
// (un imageChoice changé la ferait passer deux fois de suite), ni un doublon.
export function creditedShortImages(meta) {
  const seen = new Set([meta?.image?.commonsUrl].filter(Boolean))
  return (meta?.shortImages ?? []).filter((e) => {
    const key = shortImageKey(e)
    if (isStale(e) || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// Les mêmes, avec leur fichier présent dans le dossier de l'article.
export function usableShortImages(base, meta) {
  return creditedShortImages(meta)
    .map((entry) => ({ entry, src: path.join(base, shortImageFile(entry)) }))
    .filter(({ src }) => existsSync(src))
}

// Une entrée remplacée à la main attend d'être relue : la publication doit
// alors passer par culture-translate (translationRuns).
export const shortImagesNeedSync = (meta) => (meta?.shortImages ?? []).some(isStale)
