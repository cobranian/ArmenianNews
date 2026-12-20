// Les renvois du site vers la page Musique (20 déc. 2026) : le bloc « À
// écouter » de l'accueil et le lien « Écouter cet artiste » des articles et de
// l'agenda. Tout vient de /musique-app/music/une.json, écrit chaque jour par le
// catalogue (scripts/build_web_data.py, write_une) :
//   { recent: [{slug, a, t, c, d}], jour: {"MM-JJ": [[slug, "b"|"d", année]]},
//     artists: {slug: [nom, pochette]}, names: [[nom, slug]] }
//
// Lu APRÈS le montage, côté client seulement : rien de tout cela n'est
// prérendu, donc rien ne peut faire diverger l'hydratation — et une page
// Musique absente du déploiement (une.json en 404) ne casse rien : les blocs
// ne paraissent pas.
//
// Module plat, sans React ni DOM : testé dans test/music-une.test.mjs.
export const UNE_URL = '/musique-app/music/une.json'

let pending = null
export function loadUne(fetchFn = globalThis.fetch) {
  pending ??= fetchFn(UNE_URL)
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => (d && Array.isArray(d.names) && Array.isArray(d.recent) && d.jour && d.artists ? d : null))
    .catch(() => null)
  return pending
}

// Comparaison sans accents ni casse ; tout ce qui n'est ni lettre ni chiffre
// devient une espace, et le texte est encadré d'espaces : « mots entiers ».
export const fold = (s) =>
  ` ${String(s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `

// Le premier artiste du catalogue cité EN ENTIER dans un titre (prénom et nom :
// `names` ne contient que des noms d'au moins deux mots). Le plus long gagne :
// « Djivan Gasparyan Jr » avant « Djivan Gasparyan ».
export function findArtist(title, names) {
  const hay = fold(title)
  let best = null
  for (const [name, slug] of names) {
    const needle = fold(name)
    if (needle.length > 4 && hay.includes(needle) && (!best || needle.length > best.len)) best = { name, slug, len: needle.length }
  }
  return best && { name: best.name, slug: best.slug }
}

const mmdd = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// « Ce jour-là » : les artistes nés ou disparus aujourd'hui ; s'il n'y en a
// pas, ceux des six jours suivants. `today` dit lequel des deux cas.
export function pickDays(jour, artists, now = new Date(), max = 3) {
  const out = []
  for (let k = 0; k < 7 && out.length < max; k++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k)
    for (const [slug, kind, year] of jour[mmdd(d)] ?? []) {
      const a = artists[slug]
      if (a && out.length < max) out.push({ slug, name: a[0], cover: a[1], kind, year, ago: d.getFullYear() - year, today: k === 0 })
    }
    if (k === 0 && out.length) break
  }
  return out
}
