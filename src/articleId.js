// L'identifiant public d'un article : 10 caractères [0-9a-z] dérivés de son URL.
//
// Module JS PLAT, sans import : le même calcul tourne dans Node (génération des
// pages résumé) et dans le navigateur (liens de l'accueil) et doit donner le
// même résultat — d'où un FNV-1a 64 bits en BigInt, déterministe, plutôt que
// `crypto` (absent ou asynchrone côté navigateur).
const OFFSET = 0xcbf29ce484222325n
const PRIME = 0x100000001b3n
const MASK = 0xffffffffffffffffn

export function articleId(url) {
  let h = OFFSET
  for (const byte of new TextEncoder().encode(String(url))) {
    h ^= BigInt(byte)
    h = (h * PRIME) & MASK
  }
  // 2^64 tient en 13 chiffres base 36 : on complète à gauche puis on tronque.
  return h.toString(36).padStart(10, '0').slice(0, 10)
}
