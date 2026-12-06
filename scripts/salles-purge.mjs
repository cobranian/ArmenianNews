// Purge horaire des salles du mode ami : efface de la Realtime Database
// `armenie-info-default-rtdb` les salles de plus de 24 h, et celles sans
// `creeLe` lisible. La partie pure est dans scripts/lib/salles-purge.mjs.
//
//   node scripts/salles-purge.mjs        (hourly.yml, étape « Effacer les salles de jeu »)
//
// Identité : un compte de service réservé à la purge (secret
// FIREBASE_SERVICE_ACCOUNT_PURGE, passé en FIREBASE_SERVICE_ACCOUNT),
// qui doit porter le rôle « Firebase Realtime Database Admin » sur
// `armenie-info`. Sans ce rôle, la base répond 401/403 : le seul signe est
// « ✗ purge » au log, et la ligne « effacement des salles » de l'issue
// [sources-down]. Code de sortie 1 en cas d'échec — l'étape est en
// continue-on-error, le déploiement n'est jamais retenu.
//
// Contre l'émulateur (essai à la main, test/regles/purge.test.js) :
//   SALLES_BASE_URL=http://127.0.0.1:9000 SALLES_NS=armenie-info-default-rtdb \
//   SALLES_JETON=owner node scripts/salles-purge.mjs
// SALLES_JETON remplace l'échange OAuth2 (« owner » = administrateur de
// l'émulateur). Le jeton ne part que dans l'en-tête Authorization, jamais
// dans une URL ni au log.
import { pathToFileURL } from 'node:url'
import { parseServiceAccount, jwtAssertion, TOKEN_URL } from './lib/gsc.mjs'
import { JEUX, SCOPES, BASE_PROD, sallesPerimees, codesAVerifier, urlSalles } from './lib/salles-purge.mjs'

const DELAI = 30_000

async function jetonOAuth(sa) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwtAssertion(sa, undefined, SCOPES.join(' ')),
    }),
    signal: AbortSignal.timeout(DELAI),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.access_token) throw new Error(`jeton refusé : HTTP ${res.status} ${body.error ?? ''} ${body.error_description ?? ''}`.trim())
  return body.access_token
}


// Au plus PLAFOND salles relues par jeu et par passage, tirées au hasard ; le
// reste attend le passage suivant. PARALLELE lectures de creeLe à la fois.
export const PLAFOND = 2000
const PARALLELE = 10

function melanger(t) {
  for (let i = t.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [t[i], t[j]] = [t[j], t[i]]
  }
  return t
}

// cible : { base, ns? } ; rend le nombre de salles effacées.
//
// Le CONTENU d'une salle n'est JAMAIS téléchargé (revue de sécurité du
// 5 déc. 2026, F3) : n'importe quel visiteur anonyme écrit dans une salle, et
// l'API REST ne sait pas choisir les champs. L'ancienne lecture triée
// (`orderBy="creeLe"&endAt=…&limitToFirst=500`) rendait les vieilles salles
// ENTIÈRES en une réponse : quelques salles gonflées en tête du tri, et chaque
// passage échouait (délai, taille), pour toujours — rien n'étant effacé, elles
// restaient les plus vieilles. D'où : la liste des codes (shallow, des clés
// seulement), puis creeLe seul pour chaque code (un nombre). Et un jeu en
// échec n'empêche plus l'autre d'être purgé : l'erreur est rapportée à la
// fin (code 1, « ✗ purge »), après que chaque jeu a eu sa chance.
export async function purger({
  base = BASE_PROD, ns, jeton, maintenant = Date.now(), journal = console.log,
  fetch: f = globalThis.fetch, plafond = PLAFOND,
} = {}) {
  const appel = async (methode, url, corps) => {
    const res = await f(url, {
      method: methode,
      headers: { authorization: `Bearer ${jeton}`, 'content-type': 'application/json' },
      body: corps === undefined ? undefined : JSON.stringify(corps),
      signal: AbortSignal.timeout(DELAI),
    })
    const texte = await res.text()
    if (!res.ok) {
      const e = new Error(`${methode} ${new URL(url).pathname} : HTTP ${res.status} ${texte.slice(0, 200)}`)
      e.statut = res.status
      e.texte = texte
      throw e
    }
    return texte ? JSON.parse(texte) : null
  }
  const cible = { base, ns }
  let total = 0
  const echecs = []
  for (const jeu of JEUX) {
    try {
      // 1. Les codes périmés, sans rien télécharger d'autre que creeLe. Une
      // lecture en échec arrête la relecture du jeu (`echec`), mais les codes
      // déjà reconnus périmés sont effacés d'abord : le passage n'est pas perdu.
      const { codes, echec } = await salleParSalle(appel, cible, jeu, maintenant, plafond, journal)

      // 2. Un PATCH à null par paquet de 200 codes.
      for (let i = 0; i < codes.length; i += 200) {
        const corps = Object.fromEntries(codes.slice(i, i + 200).map((c) => [c, null]))
        await appel('PATCH', urlSalles(cible, jeu), corps)
        total += Math.min(200, codes.length - i)
      }
      if (codes.length) journal(`· purge/${jeu} : ${codes.length} salle(s) effacée(s)`)
      if (echec) throw echec
    } catch (e) {
      journal(`✗ purge/${jeu} : ${e.message}`)
      echecs.push(`${jeu} : ${e.message}`)
    }
  }
  if (echecs.length) {
    const e = new Error(echecs.join(' ; '))
    e.total = total
    throw e
  }
  return total
}

// La liste des codes (shallow : des clés, jamais le contenu), puis creeLe
// seul pour chacun — tirés au hasard et plafonnés, pour que des jeunes
// relues à chaque passage ne bloquent pas le reste. sallesPerimees tranche :
// une jeune n'est jamais effacée.
async function salleParSalle(appel, cible, jeu, maintenant, plafond, journal) {
  const shallow = await appel('GET', urlSalles(cible, jeu, { shallow: 'true' }))
  const aVerifier = melanger(codesAVerifier(shallow, []))
  if (aVerifier.length > plafond) {
    journal(`· purge/${jeu} : ${aVerifier.length} salles à relire, ${aVerifier.length - plafond} restantes au passage suivant`)
  }
  const file = aVerifier.slice(0, plafond)
  const codes = []
  let echec = null
  const ouvrier = async () => {
    while (!echec && file.length) {
      const code = file.shift()
      try {
        const creeLe = await appel('GET', urlSalles(cible, jeu, {}, `${code}/creeLe`))
        // creeLe vide : salle sans horodatage, ou enfant primitif (que le
        // shallow du parent rend aussi `true`, mesuré sur l'émulateur) —
        // le shallow de l'enfant tranche : un objet rend {clé: true}.
        const salle = creeLe === null ? await appel('GET', urlSalles(cible, jeu, { shallow: 'true' }, code)) : { creeLe }
        codes.push(...sallesPerimees({ [code]: salle }, maintenant))
      } catch (e) {
        echec ??= e
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLELE, file.length) }, ouvrier))
  return { codes, echec }
}

// Le secret est une clé privée : un JSON.parse en échec citerait un morceau
// de l'entrée dans son message. Message générique, rien de l'entrée.
function compteDeService(brut) {
  let sa
  try {
    sa = parseServiceAccount(brut)
  } catch {
    throw new Error('secret du compte de service illisible')
  }
  if (!sa) throw new Error('FIREBASE_SERVICE_ACCOUNT absent')
  return sa
}

async function main() {
  const base = process.env.SALLES_BASE_URL || BASE_PROD
  let jeton = process.env.SALLES_JETON
  if (!jeton) {
    const sa = compteDeService(process.env.FIREBASE_SERVICE_ACCOUNT)
    // Le jeton OAuth2 de ce compte (« Realtime Database Admin » : il contourne
    // les règles de toute la base) ne part que vers la base de production.
    // SALLES_BASE_URL (l'émulateur) va avec SALLES_JETON : sans lui, on
    // refuse plutôt que d'envoyer un vrai jeton à une autre adresse.
    if (base.replace(/\/+$/, '') !== BASE_PROD) {
      throw new Error('SALLES_BASE_URL hors production sans SALLES_JETON : le jeton du compte de service ne part que vers la base de production')
    }
    jeton = await jetonOAuth(sa)
  }
  const n = await purger({ base, ns: process.env.SALLES_NS || undefined, jeton })
  console.log(`purge : ${n} salle(s) effacée(s)`)
}


if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => {
    console.log(`✗ purge : ${e.message}`)
    process.exitCode = 1
  })
}
