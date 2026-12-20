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
