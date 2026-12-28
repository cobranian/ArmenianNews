// Copie exacte de armenianmusicapp/maquette/src/coffre.js (dépôt du catalogue) : ne pas modifier ici.
// Ouvre les fichiers sous enveloppe (anti-copie, plan 2) : adresse et clé demandées au gardien, ou tirées du
// fichier de secours quand il ne répond pas, puis déchiffrement et décodage. Ce module n'importe que
// enveloppe.js et brouillage.js : il sert aussi, par copie, dans le site d'actualités.
import { debrouiller } from './brouillage.js'
import { adresse, cleFichier, dechiffrer, depuis64 } from './enveloppe.js'

// La seule erreur qui sort d'ici : rien ne permet d'ouvrir le fichier. Le message affiché est choisi par l'appelant.
export class CoffreFerme extends Error {}

// Le fichier demandé n'est pas celui que sert le paquet : sans doute refait depuis l'ouverture de la page.
class Perime extends Error {}
// Ni le gardien ni le secours ne donnent la clé de ce jour-là ; un jour plus récent peut encore marcher.
class SansSecours extends Perime {}

const poser = (f, ms) => {
  const id = setTimeout(f, ms)
  return () => clearTimeout(id)
}

// `lire(url, options)` : fetch. `relireJour()` : relit index.json sans cache et rend son jour.
// `maintenant()` (millisecondes) et `minuteur(f, ms) -> annuler` sont remplacés dans les tests.
export function creerCoffre({ base, gardien, jour, lire, relireJour, maintenant = Date.now, minuteur = poser, delaiMs = 4000 }) {
  let courant = jour
  const gardees = new Map() // « jour|nom » → { reponse: Promise<{a,k}>, fin }

  // La demande au gardien, coupée après `delaiMs`, réponse comprise.
  async function demander(nom, j) {
    const abandon = new AbortController()
    let annuler
    const tropTard = new Promise((_, rejeter) => {
      annuler = minuteur(() => {
        abandon.abort()
        rejeter(new Error('gardien trop lent'))
      }, delaiMs)
    })
    const reponse = (async () => {
      const r = await lire(`${gardien}/c?n=${encodeURIComponent(nom)}&j=${j}`, { signal: abandon.signal })
      if (!r.ok) throw new Error(`gardien : ${r.status}`)
      const { a, k, x } = await r.json()
      if (typeof a !== 'string' || typeof k !== 'string') throw new Error('gardien : réponse incomplète')
      return { a, k: depuis64(k), x }
    })()
    try {
      return await Promise.race([reponse, tropTard])
    } finally {
      annuler()
    }
  }

  // La réponse du gardien est gardée le temps qu'il indique ; un échec n'est pas gardé.
  function duGardien(nom, j) {
    const cle = `${j}|${nom}`
    let g = gardees.get(cle)
    if (!g || maintenant() >= g.fin) {
      g = { fin: Infinity }
      g.reponse = demander(nom, j).then(
        (rep) => {
          g.fin = maintenant() + (rep.x || 0) * 1000
          return rep
        },
        (e) => {
          gardees.delete(cle)
          throw e
        },
      )
      gardees.set(cle, g)
    }
    return g.reponse
  }

  // Repli : secours.json porte la clé du jour, d'où l'on tire l'adresse et la clé du fichier. Absent, l'hébergeur
  // peut rendre une page à sa place : illisible vaut absent.
  async function duSecours(nom, j) {
    const r = await lire(`${base}secours.json`, { cache: 'no-store' })
    const secours = r.ok ? await r.json().catch(() => null) : null
    if (secours?.j !== j) throw new SansSecours('secours absent ou d’un autre jour')
    const cleJour = depuis64(secours.k)
    return { a: await adresse(cleJour, nom), k: await cleFichier(cleJour, nom) }
  }

  async function dechiffre({ a, k }) {
    const r = await lire(`${base}s/${a}.bin`)
    if (r.status === 404) throw new Perime('fichier absent')
    if (!r.ok) throw new Error(`fichier : ${r.status}`)
    const octets = new Uint8Array(await r.arrayBuffer())
    // un échec du déchiffrement vaut aussi « paquet refait » : adresse absente rendue en page par l'hébergeur
    const clair = await dechiffrer(octets, k).catch(() => {
      throw new Perime('fichier illisible')
    })
    return debrouiller(JSON.parse(new TextDecoder().decode(clair)))
  }

  // Le doute profite à l'auditeur : toute réponse du gardien autre qu'une clé (panne, lenteur, refus) mène au secours.
  // `dernier` : le jour vient d'être relu ; si le gardien se trompe encore (autre secret), le secours tranche.
  async function tenter(nom, j, dernier = false) {
    let replie = false
    const cles = await duGardien(nom, j).catch(() => {
      replie = true
      return duSecours(nom, j)
    })
    try {
      return await dechiffre(cles)
    } catch (e) {
      if (!dernier || replie || !(e instanceof Perime)) throw e
      gardees.delete(`${j}|${nom}`)
      return dechiffre(await duSecours(nom, j))
    }
  }

  async function ouvrir(nom) {
    try {
      // contexte non sûr ou très vieux navigateur : rien à demander, on ne pourrait pas déchiffrer
      if (!globalThis.crypto?.subtle) throw new CoffreFerme('pas de crypto.subtle')
      // le jour de CETTE tentative : une autre ouverture peut relire le jour pendant qu'on attend
      const avant = courant
      try {
        return await tenter(nom, avant)
      } catch (e) {
        if (!(e instanceof Perime)) throw e
        // une seule reprise, avec le jour relu (déjà relu par une autre ouverture : on prend le sien)
        gardees.delete(`${avant}|${nom}`)
        if (courant === avant) courant = await relireJour()
        if (e instanceof SansSecours && courant === avant) throw e // le même jour donnerait la même réponse
        return await tenter(nom, courant, true)
      }
    } catch (e) {
      if (e instanceof CoffreFerme) throw e
      throw new CoffreFerme(e.message, { cause: e })
    }
  }

  return { ouvrir }
}
