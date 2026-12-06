// Purge horaire des salles du mode ami (scripts/lib/salles-purge.mjs) : une
// salle de plus de 24 h, ou sans `creeLe` lisible, est effacée ; une salle
// plus jeune est gardée. Le seuil DOIT être celui du client
// (public/play/net/protocole.js) : un seuil plus court effacerait une partie
// encore jouable, un seuil plus long garderait des données que la
// confidentialité dit effacées.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { PEREMPTION_MS as CLIENT } from '../public/play/net/protocole.js'
import { PEREMPTION_MS, JEUX, sallesPerimees, codesAVerifier, urlSalles, SCOPES } from '../scripts/lib/salles-purge.mjs'

const H = 60 * 60 * 1000
const M = 60 * 1000
const MAINTENANT = Date.UTC(2026, 10, 11, 12)

test('le seuil est celui de protocole.js (24 h)', () => {
  assert.equal(PEREMPTION_MS, CLIENT)
  assert.equal(PEREMPTION_MS, 86_400_000)
})

test('sallesPerimees : 23 h 59 gardée, 24 h 01 effacée, sans creeLe effacée, non-objet ignoré', () => {
  const salles = {
    JEUNE2: { creeLe: MAINTENANT - (23 * H + 59 * M) },
    VIEIL2: { creeLe: MAINTENANT - (24 * H + 1 * M) },
    SANSCR: { jeu: 'echecs' },
    TEXTE2: { creeLe: '2026-11-01' },
    PRIMIT: 'pas un objet',
    NOMBRE: 42,
    NULLE2: null,
  }
  assert.deepEqual(sallesPerimees(salles, MAINTENANT).sort(), ['SANSCR', 'TEXTE2', 'VIEIL2'])
})

test('sallesPerimees : pile 24 h est gardée (même règle stricte que estPerimee)', () => {
  assert.deepEqual(sallesPerimees({ PILE24: { creeLe: MAINTENANT - PEREMPTION_MS } }, MAINTENANT), [])
})

test('sallesPerimees : base vide ou absente', () => {
  assert.deepEqual(sallesPerimees(null, MAINTENANT), [])
  assert.deepEqual(sallesPerimees(undefined, MAINTENANT), [])
  assert.deepEqual(sallesPerimees({}, MAINTENANT), [])
})

test('codesAVerifier : seuls les objets (shallow = true) hors du premier lot', () => {
  const shallow = { AAAAAA: true, BBBBBB: true, CCCCCC: 'texte', DDDDDD: 5 }
  assert.deepEqual(codesAVerifier(shallow, ['AAAAAA']), ['BBBBBB'])
  assert.deepEqual(codesAVerifier(null, []), [])
})

test('urlSalles : chemin, requête et namespace d’émulateur', () => {
  const prod = 'https://armenie-info-default-rtdb.europe-west1.firebasedatabase.app'
  assert.equal(urlSalles({ base: prod }, 'echecs', { shallow: 'true' }), `${prod}/salles/echecs.json?shallow=true`)
  const u = new URL(urlSalles({ base: 'http://127.0.0.1:9000', ns: 'armenie-info-default-rtdb' }, 'backgammon', { orderBy: '"creeLe"', endAt: '5' }))
  assert.equal(u.pathname, '/salles/backgammon.json')
  assert.equal(u.searchParams.get('orderBy'), '"creeLe"')
  assert.equal(u.searchParams.get('endAt'), '5')
  assert.equal(u.searchParams.get('ns'), 'armenie-info-default-rtdb')
  assert.equal(urlSalles({ base: prod + '/' }, 'echecs', {}, 'K7KQ4N/creeLe'), `${prod}/salles/echecs/K7KQ4N/creeLe.json`)
})

test('les deux jeux, et les portées OAuth de la Realtime Database', () => {
  assert.deepEqual(JEUX, ['echecs', 'backgammon'])
  assert.deepEqual(SCOPES, [
    'https://www.googleapis.com/auth/userinfo.email',
    'https://www.googleapis.com/auth/firebase.database',
  ])
})

test('database.rules.json indexe creeLe sous salles/$jeu', () => {
  const r = JSON.parse(readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8'))
  assert.deepEqual(r.rules.salles.$jeu['.indexOn'], ['creeLe'])
})

// La purge passe AVANT le contrôle de santé, pour qu'un échec (rôle IAM
// retiré, clé révoquée) remonte dans l'issue [sources-down] au lieu de ne
// vivre qu'au log. continue-on-error : elle ne retient jamais le déploiement.
test('hourly.yml : purge en continue-on-error, avant la santé qui lit son résultat', () => {
  const y = readFileSync(new URL('../.github/workflows/hourly.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  const p = y.indexOf('- name: Effacer les salles de jeu')
  const h = y.indexOf('- name: Contrôler la fraîcheur des sources')
  assert.ok(p > 0 && h > p, 'la purge précède la santé')
  const etape = y.slice(p, h)
  assert.match(etape, /id: purge\n/)
  assert.match(etape, /continue-on-error: true\n/)
  assert.match(etape, /FIREBASE_SERVICE_ACCOUNT: \$\{\{ secrets\.FIREBASE_SERVICE_ACCOUNT_PURGE \}\}/)
  assert.match(etape, /run: node scripts\/salles-purge\.mjs/)
  assert.doesNotMatch(etape, /echo[^\n]*FIREBASE_SERVICE_ACCOUNT/, 'le secret n’est jamais affiché')
  assert.match(y.slice(h), /PURGE_OUTCOME: \$\{\{ steps\.purge\.outcome \}\}/)
})

// Un secret mal formé : JSON.parse citerait un morceau de l'entrée dans son
// message (Node ≥ 20), donc un morceau de la clé privée au log public.
test('secret illisible : message générique, rien de l’entrée au log, code 1', () => {
  const script = fileURLToPath(new URL('../scripts/salles-purge.mjs', import.meta.url))
  for (const secret of ['{"private_key":"CLE-SECRETE-XYZ",', 'CLE-SECRETE-XYZ', '{"client_email":"CLE-SECRETE-XYZ"}']) {
    const env = { ...process.env, FIREBASE_SERVICE_ACCOUNT: secret, SALLES_BASE_URL: 'http://127.0.0.1:1' }
    delete env.SALLES_JETON
    const r = spawnSync(process.execPath, [script], { encoding: 'utf8', env })
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.match(r.stdout, /^✗ purge : secret du compte de service illisible$/m)
    assert.ok(!(r.stdout + r.stderr).includes('CLE-SECRETE-XYZ'), 'le secret a fuité')
  }
})

// Surface d'attaque du 6 déc. 2026 (F302) : le jeton OAuth2 du compte de
// service (admin de toute la base) ne part que vers la production. Une autre
// adresse sans SALLES_JETON est refusée AVANT tout échange de jeton.
test('SALLES_BASE_URL hors production sans SALLES_JETON : refus, aucun jeton', () => {
  const script = fileURLToPath(new URL('../scripts/salles-purge.mjs', import.meta.url))
  const secret = JSON.stringify({ client_email: 'purge@exemple.iam.gserviceaccount.com', private_key: 'pas-une-vraie-cle' })
  const env = { ...process.env, FIREBASE_SERVICE_ACCOUNT: secret, SALLES_BASE_URL: 'http://127.0.0.1:1' }
  delete env.SALLES_JETON
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8', env })
  assert.equal(r.status, 1, r.stdout + r.stderr)
  assert.match(r.stdout + r.stderr, /hors production sans SALLES_JETON/)
})

// purger() contre une fausse base (fetch injecté), qui répond comme l'API REST :
// shallow d'un jeu → { code: true } ; <code>/creeLe → le nombre ; shallow d'une
// salle → ses clés. Revue de sécurité du 5 déc. 2026 (F3) : le CONTENU d'une
// salle n'est jamais demandé — n'importe quel visiteur anonyme le remplit, et
// l'ancienne lecture triée rendait les vieilles salles entières, si bien que
// quelques salles gonflées faisaient échouer chaque passage. Un jeu en échec
// n'empêche plus l'autre d'être purgé. Un lot sans périmée ne coûte aucun PATCH,
// et le PATCH vise exactement salles/<jeu>.json.
function fausseBase(lots, { enPanne = [] } = {}) {
  const appels = []
  const f = async (url, init = {}) => {
    const u = new URL(url)
    const methode = init.method ?? 'GET'
    appels.push({ methode, chemin: u.pathname, requete: u.searchParams, corps: init.body ? JSON.parse(init.body) : undefined })
    const [, jeu, code, champ] = u.pathname.match(/^\/salles\/(\w+?)(?:\/(\w+?))?(?:\/(\w+))?\.json$/) ?? []
    if (enPanne.includes(jeu)) return new Response('panne', { status: 503 })
    if (methode !== 'GET') return new Response('{}', { status: 200 })
    const salles = lots[jeu] ?? {}
    const shallow = u.searchParams.get('shallow') === 'true'
    let corps
    if (!code) corps = shallow ? Object.fromEntries(Object.keys(salles).map((k) => [k, true])) : salles
    else if (champ) corps = salles[code]?.[champ] ?? null
    else {
      const s = salles[code] ?? null
      corps = shallow && s && typeof s === 'object' ? Object.fromEntries(Object.keys(s).map((k) => [k, true])) : s
    }
    return new Response(JSON.stringify(corps), { status: 200 })
  }
  return { appels, f }
}

// Aucune lecture ne rend le contenu d'une salle : seulement des listes de
// clés (shallow) et des creeLe.
function sansContenu(appels) {
  for (const a of appels.filter((x) => x.methode === 'GET')) {
    const ok = a.requete.get('shallow') === 'true' || /\/creeLe\.json$/.test(a.chemin)
    assert.ok(ok, `contenu téléchargé : ${a.chemin}?${a.requete}`)
    assert.equal(a.requete.get('orderBy'), null)
  }
}

test('purger : vieilles et sans creeLe effacées, jeunes gardées, contenu jamais lu', async () => {
  const { purger } = await import('../scripts/salles-purge.mjs')
  const lots = {
    echecs: {
      VIEIL1: { creeLe: MAINTENANT - 30 * H, s1: { j: { 0: { a: 'x'.repeat(16), t: 1 } } } },
      SANSCR: { jeu: 'echecs' },
      JEUNE1: { creeLe: MAINTENANT - (23 * H + 59 * M) },
      JEUNE2: { creeLe: MAINTENANT - H },
      PRIMIT: 'pas une salle',
    },
    backgammon: { VIEIL2: { creeLe: MAINTENANT - 25 * H } },
  }
  const { appels, f } = fausseBase(lots)
  const n = await purger({ base: 'https://exemple.test', jeton: 'x', maintenant: MAINTENANT, journal: () => {}, fetch: f })
  assert.equal(n, 3)
  sansContenu(appels)
  const patchs = appels.filter((a) => a.methode === 'PATCH')
  assert.deepEqual(patchs.map((p) => p.chemin), ['/salles/echecs.json', '/salles/backgammon.json'])
  assert.deepEqual(Object.keys(patchs[0].corps).sort(), ['SANSCR', 'VIEIL1'])
  assert.deepEqual(patchs[1].corps, { VIEIL2: null })
  for (const p of patchs) assert.ok(!('JEUNE1' in p.corps) && !('JEUNE2' in p.corps) && !('PRIMIT' in p.corps))
})

test('purger : rien à effacer, aucun PATCH', async () => {
  const { purger } = await import('../scripts/salles-purge.mjs')
  for (const lots of [{}, { echecs: { JEUNE1: { creeLe: MAINTENANT - H } }, backgammon: {} }]) {
    const { appels, f } = fausseBase(lots)
    assert.equal(await purger({ base: 'https://exemple.test', jeton: 'x', maintenant: MAINTENANT, journal: () => {}, fetch: f }), 0)
    assert.deepEqual(appels.filter((a) => a.methode !== 'GET'), [])
  }
})

test('purger : plafond de relecture, signalé au log, la suite au passage suivant', async () => {
  const { purger } = await import('../scripts/salles-purge.mjs')
  const lots = { echecs: { A: { creeLe: 1 }, B: { creeLe: 2 }, C: { creeLe: 3 } }, backgammon: {} }
  const { appels, f } = fausseBase(lots)
  const journal = []
  assert.equal(await purger({ base: 'https://exemple.test', jeton: 'x', maintenant: MAINTENANT, journal: (l) => journal.push(l), fetch: f, plafond: 2 }), 2)
  assert.ok(journal.some((l) => /purge\/echecs : 3 salles à relire, 1 restantes au passage suivant/.test(l)), journal.join('\n'))
  assert.equal(appels.filter((a) => /\/creeLe\.json$/.test(a.chemin)).length, 2)
})

test('purger : un jeu en panne n’empêche pas l’autre, et l’échec remonte', async () => {
  const { purger } = await import('../scripts/salles-purge.mjs')
  const lots = { echecs: { VIEIL1: { creeLe: 1 } }, backgammon: { VIEIL2: { creeLe: 1 } } }
  const { appels, f } = fausseBase(lots, { enPanne: ['echecs'] })
  const journal = []
  await assert.rejects(
    purger({ base: 'https://exemple.test', jeton: 'secret-x', maintenant: MAINTENANT, journal: (l) => journal.push(l), fetch: f }),
    (e) => /^echecs : GET \/salles\/echecs\.json : HTTP 503/.test(e.message) && e.total === 1 && !e.message.includes('secret-x'),
  )
  const patchs = appels.filter((a) => a.methode === 'PATCH')
  assert.deepEqual(patchs.map((p) => p.chemin), ['/salles/backgammon.json'])
  assert.ok(journal.some((l) => /^✗ purge\/echecs : /.test(l)), journal.join('\n'))
})

test('purger : une lecture de creeLe en échec n’empêche pas d’effacer les périmées déjà vues', async () => {
  const { purger } = await import('../scripts/salles-purge.mjs')
  const lots = { echecs: { VIEIL1: { creeLe: 1 }, CASSE1: { creeLe: 2 } }, backgammon: {} }
  const { appels, f: base } = fausseBase(lots)
  const f = (url, init) => (/CASSE1\/creeLe/.test(url) ? Promise.resolve(new Response('non', { status: 500 })) : base(url, init))
  await assert.rejects(
    purger({ base: 'https://exemple.test', jeton: 'x', maintenant: MAINTENANT, journal: () => {}, fetch: f }),
    (e) => /^echecs : GET \/salles\/echecs\/CASSE1\/creeLe\.json : HTTP 500/.test(e.message),
  )
  const patchs = appels.filter((a) => a.methode === 'PATCH')
  assert.deepEqual(patchs.map((p) => p.corps), [{ VIEIL1: null }])
})

