// Copie exacte de armenianmusicapp/maquette/src/brouillage.js (dépôt du catalogue) : ne pas modifier ici.
// Brouillage des identifiants de plateforme dans les fichiers de données publiés (anti-copie, 2026-12-28).
// Le catalogue reste en clair dans le dépôt ; scripts/sceller.mjs brouille le paquet à publier, la page décode
// à l'arrivée (getJSON de data.js). Ce module n'importe rien : il sert tel quel dans le navigateur, dans Node
// et, par copie, dans le site d'actualités (barre musicale).
//
// Ce n'est pas un chiffrement : la clé voyage dans le fichier. Le but est qu'aucun identifiant ne se lise en
// clair, et que le codage change à chaque publication.
//
// Sont codées, à toute profondeur : chaque valeur chaîne d'un objet rangé sous la clé « l » (les liens), et
// toute valeur chaîne rangée sous la clé « id » (l'identifiant d'une chanson contient celui de la plateforme),
// et les pochettes dont l'adresse contient un identifiant (voir IMAGES).
// Enveloppe : { "~b": clé, "v": [empreintes des entrées à cacher], "d": données }.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const RANG = Object.fromEntries([...ALPHABET].map((c, i) => [c, i]))

function fnv(texte) {
  let h = 0x811c9dc5
  for (const o of new TextEncoder().encode(texte)) {
    h ^= o
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

// Empreinte courte d'un texte pour une clé donnée (entrées à cacher).
export const empreinte = (texte, cle) => fnv(`${cle}|${texte}`).toString(36)

// Le même flux pour chaque valeur : une même valeur en clair donne la même valeur codée dans tout le paquet.
function masque(octets, cle) {
  let a = fnv(cle)
  const out = new Uint8Array(octets.length)
  for (let i = 0; i < octets.length; i++) {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    out[i] = octets[i] ^ (((t ^ (t >>> 14)) >>> 0) & 255)
  }
  return out
}

function vers64(octets) {
  let s = ''
  for (let i = 0; i < octets.length; i += 3) {
    const n = (octets[i] << 16) | ((octets[i + 1] ?? 0) << 8) | (octets[i + 2] ?? 0)
    s += ALPHABET[n >> 18] + ALPHABET[(n >> 12) & 63]
    if (i + 1 < octets.length) s += ALPHABET[(n >> 6) & 63]
    if (i + 2 < octets.length) s += ALPHABET[n & 63]
  }
  return s
}

function depuis64(s) {
  const out = new Uint8Array(Math.floor((s.length * 3) / 4))
  for (let i = 0, j = 0; i < s.length; i += 4) {
    const n = (RANG[s[i]] << 18) | ((RANG[s[i + 1]] ?? 0) << 12) | ((RANG[s[i + 2]] ?? 0) << 6) | (RANG[s[i + 3]] ?? 0)
    if (j < out.length) out[j++] = n >> 16
    if (j < out.length) out[j++] = (n >> 8) & 255
    if (j < out.length) out[j++] = n & 255
  }
  return out
}

const coder = (texte, cle) => '~' + vers64(masque(new TextEncoder().encode(texte), cle))
const decoder = (code, cle) => new TextDecoder().decode(masque(depuis64(code.slice(1)), cle))

// Pochettes (clés « cover », « c », « img ») : codées seulement quand leur adresse est fabriquée à partir d'un
// identifiant (vignette YouTube, image d'Internet Archive). Une valeur codée commence par « ~ ».
const IMAGES = ['cover', 'c', 'img']
const REVELE = /ytimg\.com\/vi\/|archive\.org\/services\/img\//

// Copie des données où `f` a remplacé chaque valeur à coder ; `garder(objet décodé)` dit si une entrée de
// tableau reste (les entrées cachées sont retirées au décodage).
function parcourir(x, f, garder, image) {
  if (Array.isArray(x)) {
    const out = x.map((v) => parcourir(v, f, garder, image))
    return garder ? out.filter(garder) : out
  }
  if (!x || typeof x !== 'object') return x
  const out = {}
  for (const [k, v] of Object.entries(x)) {
    if (k === 'id' && typeof v === 'string') out[k] = f(v)
    else if (IMAGES.includes(k) && typeof v === 'string') out[k] = image(v)
    else if (k === 'l' && v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = Object.fromEntries(Object.entries(v).map(([s, w]) => [s, typeof w === 'string' ? f(w) : parcourir(w, f, garder, image)]))
    } else out[k] = parcourir(v, f, garder, image)
  }
  return out
}

// `caches` : les « id » en clair des entrées à cacher (chansons témoins).
export function brouiller(donnees, cle, caches = []) {
  const image = (v) => (REVELE.test(v) || v.startsWith('~') ? coder(v, cle) : v)
  return { '~b': cle, v: caches.map((id) => empreinte(id, cle)), d: parcourir(donnees, (v) => coder(v, cle), null, image) }
}

// Rend les données en clair, sans les entrées cachées. Un fichier non scellé est rendu tel quel.
export function debrouiller(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json) || typeof json['~b'] !== 'string') return json
  const cle = json['~b']
  const caches = new Set(json.v || [])
  const garder = caches.size
    ? (o) => !(o && typeof o === 'object' && typeof o.id === 'string' && caches.has(empreinte(o.id, cle)))
    : null
  return parcourir(json.d, (v) => decoder(v, cle), garder, (v) => (v.startsWith('~') ? decoder(v, cle) : v))
}

// Lecture d'une réponse de fetch : erreur HTTP rejetée avec l'adresse, fichier scellé rendu en clair.
export async function lireReponse(r, url) {
  if (!r.ok) throw new Error(`${url} : ${r.status}`)
  return debrouiller(await r.json())
}
