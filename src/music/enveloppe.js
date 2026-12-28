// Copie exacte de armenianmusicapp/maquette/src/enveloppe.js (dépôt du catalogue) : ne pas modifier ici.
// Chiffrement des fichiers de données publiés (anti-copie, plan 2) : AES-256-GCM, avec des clés et des noms de
// fichier dérivés du secret maître et du jour du paquet par HMAC-SHA256. Le brouillage (brouillage.js) reste dessous.
// Ce module n'importe rien : il sert tel quel dans le navigateur, dans Node, dans le gardien (Worker Cloudflare)
// et, par copie, dans le site d'actualités. Tout passe par crypto.subtle, donc tout est asynchrone.

const enOctets = (texte) => new TextEncoder().encode(texte)

async function hmac(cle, message) {
  const k = await crypto.subtle.importKey('raw', cle, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enOctets(message)))
}

// `jour` : index.json.built (AAAA-MM-JJ). `nom` : artists/<slug>, themes, recent, 78, archives.
export const cleDuJour = (secret, jour) => hmac(enOctets(secret), `jour|${jour}`)
export const cleFichier = (cleJour, nom) => hmac(cleJour, `cle|${nom}`)
export async function adresse(cleJour, nom) {
  const h = await hmac(cleJour, `adr|${nom}`)
  return [...h.subarray(0, 16)].map((o) => o.toString(16).padStart(2, '0')).join('')
}

// Un fichier chiffré : 12 octets de vecteur aléatoire, puis le chiffré avec son étiquette.
const VECTEUR = 12
const cleAes = (cle, usage) => crypto.subtle.importKey('raw', cle, 'AES-GCM', false, [usage])

export async function chiffrer(octets, cle) {
  const iv = crypto.getRandomValues(new Uint8Array(VECTEUR))
  const chiffre = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cleAes(cle, 'encrypt'), octets)
  const out = new Uint8Array(VECTEUR + chiffre.byteLength)
  out.set(iv)
  out.set(new Uint8Array(chiffre), VECTEUR)
  return out
}

// Rejette si la clé est fausse ou le fichier altéré.
export async function dechiffrer(octets, cle) {
  const iv = octets.subarray(0, VECTEUR)
  const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await cleAes(cle, 'decrypt'), octets.subarray(VECTEUR))
  return new Uint8Array(clair)
}

// base64url, sans « = » (clés dans les réponses JSON).
export function vers64(octets) {
  let binaire = ''
  for (const o of octets) binaire += String.fromCharCode(o)
  return btoa(binaire).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

export const depuis64 = (texte) => Uint8Array.from(atob(texte.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
