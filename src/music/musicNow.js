// Passage de la file entre la page Musique et la barre musicale du site
// (20 déc. 2026). La Musique est une application à part (/musique-app/) : en
// sortir recharge la page et coupe le son. Chacune écrit donc dans
// localStorage (`music-now`) ce qui joue et à quelle seconde ; l'autre le
// relit en arrivant et reprend. Même forme des deux côtés (handoff.js de la
// maquette du catalogue) :
//   { v: 1, at: <ms>, name, i, pos: <secondes>, playing, songs: [...] }
// Une chanson porte au moins key, title, artist, slug, cover, links ; la barre
// du site ne joue que celles qui ont links.youtube (lecteur youtube-nocookie,
// le seul cadre que la CSP du site autorise).
//
// Module plat, sans React ni DOM : `store` (localStorage par défaut) se
// remplace dans test/music-now.test.mjs.
import { debrouiller } from './brouillage.js'
import { creerCoffre } from './coffre.js'

export const KEY = 'music-now'
export const FRESH_MS = 30 * 60 * 1000 // au-delà, on ne reprend pas tout seul

const storeOf = (store) => store ?? (typeof localStorage !== 'undefined' ? localStorage : null)

export function readNow({ store, now = Date.now() } = {}) {
  try {
    const s = JSON.parse(storeOf(store)?.getItem(KEY) || 'null')
    if (!s || s.v !== 1 || !Array.isArray(s.songs) || !Number.isInteger(s.i) || !s.songs[s.i]) return null
    if (typeof s.at !== 'number' || now - s.at > FRESH_MS) return null
    if (!s.songs.every((x) => x && typeof x.key === 'string' && typeof x.title === 'string' && x.links && typeof x.links === 'object')) return null
    return s
  } catch {
    return null
  }
}

export function writeNow(state, { store, now = Date.now() } = {}) {
  try {
    if (!state) storeOf(store)?.removeItem(KEY)
    else storeOf(store)?.setItem(KEY, JSON.stringify({ ...state, v: 1, at: now }))
  } catch {
    // Stockage indisponible ou plein : pas de reprise, rien d'autre.
  }
}

// Le visiteur a-t-il accepté, dans la page Musique, de charger les lecteurs
// externes (clé `music-embeds` de la maquette) ? Sans cet accord, la barre ne
// charge pas YouTube.
export function consented({ store } = {}) {
  try {
    return storeOf(store)?.getItem('music-embeds') === 'yes'
  } catch {
    return false
  }
}

// L'accord donné sur l'autre vitrine vaut ici quand le visiteur en arrive avec
// sa musique en cours (voir `fromSister`).
// Le service choisi sur l'autre vitrine, repris ici pour la page Musique.
export function keepService(service, { store } = {}) {
  if (!SERVICE.test(service ?? '')) return
  try {
    storeOf(store)?.setItem('music-service', service)
  } catch {
    // Stockage indisponible.
  }
}
export function allow({ store } = {}) {
  try {
    storeOf(store)?.setItem('music-embeds', 'yes')
  } catch {
    // Stockage indisponible : pas de reprise.
  }
}
// La page d'où l'on vient est-elle une de nos vitrines, autre que celle-ci ?
// Un lien fabriqué ailleurs ne peut donc pas faire charger YouTube.
export function fromSister(referrer, here, sisters) {
  let o
  try {
    o = new URL(referrer).origin
  } catch {
    return false
  }
  return o !== here && sisters.includes(o)
}
// Sur un canal d'essai, les liens de langue visent les vitrines en ligne :
// on les ramène sur le canal d'essai correspondant.
export function onTestHost(url, here, prod, test) {
  if (!Object.values(test).includes(here)) return url
  for (const id of Object.keys(prod)) {
    if (test[id] && (url === prod[id] || url.startsWith(prod[id] + '/'))) return test[id] + url.slice(prod[id].length)
  }
  return url
}

// Changement de langue vers l'AUTRE vitrine : autre domaine, donc autre
// localStorage. La chanson en cours part alors dans l'adresse
// (?reprise=<artiste>/<rang>&t=<secondes>), comme le fait la page Musique.
const REPRISE = /^([a-z0-9-]+)\/(\d+)$/
const ID = /^[\w:.-]{1,80}$/
const SERVICE = /^(youtube|soundcloud|spotify|apple|deezer)$/ // les services de « Mon service » (page Musique)
// `sisters` : les origines de nos vitrines. Aucun autre site ne reçoit la
// chanson écoutée (les liens vers les sources des articles restent intacts).
// Partent aussi l'identifiant de la chanson (son rang peut changer quand le
// catalogue est refait) et le service choisi dans la page Musique (noté par
// vitrine, clé `music-service`).
export function withReprise(url, song, pos, origin, sisters, { store } = {}) {
  if (!song || !REPRISE.test(song.key ?? '')) return url
  let u
  try {
    u = new URL(url, origin)
  } catch {
    return url
  }
  if (u.origin === origin || !sisters.includes(u.origin)) return url
  u.searchParams.set('reprise', song.key)
  u.searchParams.set('t', String(Math.max(0, Math.floor(pos) || 0)))
  if (ID.test(song.id ?? '')) u.searchParams.set('id', song.id)
  let service = ''
  try {
    service = storeOf(store)?.getItem('music-service') ?? ''
  } catch {
    // Stockage indisponible : le service par défaut de l'autre vitrine.
  }
  if (SERVICE.test(service)) u.searchParams.set('s', service)
  return u.href
}
export function readReprise(search) {
  const q = new URLSearchParams(search)
  const m = REPRISE.exec(q.get('reprise') ?? '')
  if (!m) return null
  const id = q.get('id') ?? ''
  const s = q.get('s') ?? ''
  return { slug: m[1], k: Number(m[2]), pos: Math.max(0, parseInt(q.get('t'), 10) || 0), id: ID.test(id) ? id : '', service: SERVICE.test(s) ? s : '' }
}
// Le fichier d'un artiste, quel que soit l'état du paquet servi par la page
// Musique : en clair, scellé (brouillage.js) ou sous enveloppe (28 déc. 2026 :
// fichier chiffré, à une adresse que seul le gardien donne, avec un fichier de
// secours quand il se tait — coffre.js). C'est index.json qui le dit : `env`
// présent = sous enveloppe. Sans index lisible, on lit le fichier comme avant.
// Rend le fichier (encore scellé ou déjà en clair : queueFrom lit les deux),
// ou null — jamais d'exception : sans file, la barre ne reprend pas, c'est tout.
// `lire` : fetch. Sous enveloppe, un artiste absent de l'index n'est pas
// demandé au gardien, qui donnerait une adresse à tout nom bien formé.
const MUSIC_DATA = '/musique-app/music/'
export async function loadArtistFile(slug, { lire, base = MUSIC_DATA, delaiMs } = {}) {
  const json = (url, options) => lire(url, options).then((r) => (r.ok ? r.json() : null))
  try {
    const index = debrouiller(await json(`${base}index.json`).catch(() => null))
    if (!index?.env?.g) return await json(`${base}artists/${slug}.json`)
    if (!index.artists?.some((a) => a.slug === slug)) return null
    const coffre = creerCoffre({
      base,
      gardien: index.env.g,
      jour: index.built,
      lire,
      relireJour: () => json(`${base}index.json`, { cache: 'no-store' }).then((i) => debrouiller(i).built),
      ...(delaiMs ? { delaiMs } : {}),
    })
    return await coffre.ouvrir(`artists/${slug}`)
  } catch {
    return null
  }
}

// La file à reprendre, depuis le fichier de l'artiste du catalogue : la
// chanson demandée, les 5 d'avant (pour « précédente ») et les suivantes,
// 50 en tout, au format de la page Musique.
export function queueFrom(fichier, rep) {
  const artist = debrouiller(fichier) // fichier scellé par la Musique : rendu en clair, entrées cachées retirées
  if (!artist || !Array.isArray(artist.songs)) return null
  // par son identifiant d'abord, le rang en secours
  const byId = rep.id ? artist.songs.findIndex((s) => s.id === rep.id) : -1
  const k = byId >= 0 ? byId : rep.k
  if (!artist.songs[k]) return null
  const from = Math.max(0, k - 5)
  const songs = artist.songs.slice(from, from + 50).map((s, j) => ({
    key: `${artist.slug}/${from + j}`, id: s.id, title: s.t, artist: artist.name, slug: artist.slug,
    year: s.y, released: s.re, album: s.al, genre: s.g, dur: s.d, cover: s.c, links: s.l ?? {},
  }))
  return { name: artist.name, i: k - from, pos: byId >= 0 || !rep.id ? rep.pos : 0, playing: true, songs }
}

// Un identifiant de vidéo YouTube, et rien d'autre : il part dans une adresse.
const YT_ID = /^[\w-]{11}$/
export const ytOf = (song) => (song && YT_ID.test(song.links?.youtube ?? '') ? song.links.youtube : null)

// Le rang de la prochaine chanson que la barre sait jouer, à partir de `from`
// dans le sens `step` (1 ou -1) ; -1 s'il n'y en a plus.
export function nextPlayable(songs, from, step = 1) {
  for (let k = from; k >= 0 && k < songs.length; k += step) {
    if (ytOf(songs[k])) return k
  }
  return -1
}

// La pochette : `yt` désigne la vignette de la vidéo, sinon une adresse https.
export function coverOf(song) {
  const id = ytOf(song)
  if (song?.cover === 'yt' && id) return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`
  return typeof song?.cover === 'string' && song.cover.startsWith('https://') ? song.cover : null
}
