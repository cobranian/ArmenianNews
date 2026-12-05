/**
 * Recopie les vignettes d'une source sur NOS domaines, au moment du scrape.
 *
 * Pourquoi : depuis le 17 octobre 2026, thecaliforniacourier.com sert ses
 * images derrière un défi Cloudflare (`cf-mitigated: challenge`, 403) à tout
 * navigateur — et à wsrv.nl, et au CDN de WordPress (i0.wp.com). Une balise
 * <img> ne résout pas un défi : chaque carte retombait sur son motif. Les IP
 * des runners GitHub, elles, reçoivent l'image en 200 (sonde diag.yml). Le
 * seul chemin est donc de la télécharger dans la CI et de la servir nous-mêmes.
 *
 * Les fichiers vivent dans `public/<dossier>/`, commités par le job horaire :
 * un push sur `main` rebâtit SANS scraper, et des images générées au seul
 * scrape disparaîtraient au déploiement suivant.
 *
 * Depuis un poste résidentiel, le téléchargement échoue (même défi) : un scrape
 * local garde donc les images déjà recopiées et met `null` aux nouvelles —
 * la carte prend son motif, rien ne casse.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { UA, readCapped } from './http.mjs'

// Nom stable dérivé de l'URL d'origine : une image déjà recopiée n'est jamais
// re-téléchargée, et deux articles qui partagent une vignette partagent le fichier.
export function mirrorName(url) {
  return `${createHash('sha1').update(url).digest('hex').slice(0, 16)}.webp`
}

// Hôtes d'où une vignette peut être recopiée, PAR SOURCE (revue de sécurité du
// 5 déc. 2026, F4). L'URL vient d'une réponse REST tierce (`source_url`) : sans
// cette liste, un média WordPress modifié faisait GET n'importe quoi depuis la
// CI — ou depuis le réseau du poste lors d'un scrape local — et une réponse
// image/* d'un service interne finissait publiée dans public/cc/ ou public/da/.
// Chaque domaine couvre ses sous-domaines (www.). Mesuré : le Courier sert ses
// images sur www.thecaliforniacourier.com (40/40 dans le snapshot du 15 oct.),
// Diario Armenia sur www.diarioarmenia.org.ar. i0–i3.wp.com est le CDN Jetpack
// de WordPress, qui ne sert que des images publiques. Un hôte nouveau chez une
// source = une ligne `✗ image … hôte refusé` au log, et la carte prend son motif.
export const MIRROR_HOSTS = {
  californiacourier: ['thecaliforniacourier.com', 'i0.wp.com', 'i1.wp.com', 'i2.wp.com', 'i3.wp.com'],
  diarioarmenia: ['diarioarmenia.org.ar', 'i0.wp.com', 'i1.wp.com', 'i2.wp.com', 'i3.wp.com'],
}

// Plafond d'une image source : une vignette WordPress pèse quelques centaines
// de Ko, un original rarement plus de quelques Mo.
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024
const MAX_REDIRECTS = 3

// https seulement, port 443, aucun identifiant, aucune IP littérale (v4 ou v6),
// et un hôte de la liste ou l'un de ses sous-domaines.
export function isAllowedImageUrl(url, hosts) {
  let u
  try {
    u = new URL(url)
  } catch {
    return false
  }
  if (u.protocol !== 'https:' || u.username || u.password) return false
  if (u.port && u.port !== '443') return false
  const h = u.hostname.toLowerCase()
  if (h.startsWith('[') || /^[\d.]+$/.test(h) || /^0x/i.test(h)) return false
  return (hosts || []).some((d) => h === d || h.endsWith('.' + d))
}

// Redirections suivies À LA MAIN : chaque saut est revérifié contre la même
// liste, sans quoi un 302 d'un hôte permis vers 192.168.x.x passerait.
async function fetchImage(url, { hosts, timeout = 20000 } = {}) {
  const signal = AbortSignal.timeout(timeout)
  let current = url
  for (let hop = 0; ; hop++) {
    if (!isAllowedImageUrl(current, hosts)) throw new Error(`hôte refusé (${current})`)
    const res = await fetch(current, { headers: { 'User-Agent': UA, Accept: 'image/*' }, signal, redirect: 'manual' })
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel().catch(() => {})
      const loc = res.headers.get('location')
      if (!loc || hop >= MAX_REDIRECTS) throw new Error(`HTTP ${res.status} (redirection non suivie)`)
      current = new URL(loc, current).href
      continue
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    // Un défi Cloudflare répond en text/html : sans ce contrôle, la page
    // HTML partirait au décodage et l'erreur parlerait de format, pas de blocage.
    const type = res.headers.get('content-type') || ''
    if (!type.startsWith('image/')) {
      await res.body?.cancel().catch(() => {})
      throw new Error(`not an image (${type || 'no content-type'})`)
    }
    return readCapped(res, MAX_IMAGE_BYTES, current)
  }
}

/**
 * Remplace `image` (URL distante) par `/<dossier>/<nom>.webp` sur chaque
 * article. Une URL déjà locale (article resservi par le backfill) est laissée
 * telle quelle. Un échec met `image: null` — jamais l'URL distante, qui ne
 * s'affiche plus chez personne.
 *
 * `encode` est passé par l'appelant (scripts/lib/image.mjs) : c'est aussi lui
 * qui VALIDE l'image — sharp refuse de décoder ce qui n'en est pas une.
 *
 * `hosts` (obligatoire) : les domaines permis pour CETTE source
 * (MIRROR_HOSTS). Une URL hors liste n'est jamais demandée : image à null.
 */
export async function mirrorImages(articles, { dir, prefix, encode, hosts, width = 640, fetchImg = fetchImage, log = console }) {
  if (!Array.isArray(hosts) || !hosts.length) throw new Error('mirrorImages: hosts requis')
  mkdirSync(dir, { recursive: true })
  let copied = 0
  let failed = 0
  for (const a of articles) {
    if (!a?.image || !/^https?:\/\//.test(a.image)) continue
    const name = mirrorName(a.image)
    const file = join(dir, name)
    if (!existsSync(file)) {
      try {
        if (!isAllowedImageUrl(a.image, hosts)) throw new Error('hôte refusé')
        writeFileSync(file, await encode(await fetchImg(a.image, { hosts }), { width }))
        copied++
      } catch (err) {
        log.warn(`  ✗ image ${a.image}: ${err.message}`)
        a.image = null
        failed++
        continue
      }
    }
    a.image = `${prefix}${name}`
  }
  return { copied, failed }
}

// Supprime les fichiers du dossier qu'aucun article ne référence plus — sans
// quoi `public/<dossier>/` grossirait à chaque article, et partirait en entier
// dans les deux dist/ à chaque déploiement.
export function pruneMirror(articles, { dir, prefix }) {
  if (!existsSync(dir)) return 0
  const keep = new Set(
    articles
      .map((a) => a?.image)
      .filter((u) => typeof u === 'string' && u.startsWith(prefix))
      .map((u) => u.slice(prefix.length)),
  )
  let removed = 0
  for (const f of readdirSync(dir))
    if (!keep.has(f)) {
      unlinkSync(join(dir, f))
      removed++
    }
  return removed
}
