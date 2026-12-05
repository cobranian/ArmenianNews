// Bornes des journaux de salle (database.rules.json) contre ce qu'écrivent
// vraiment les jeux (public/play/, copie de ../Games recopiée par
// `npm run jeux:sync`). Revue de sécurité du 5 déc. 2026 (F1) : les règles
// laissaient 100 000 entrées de 400 caractères par journal (~85 Mo par salle,
// créable par n'importe quel visiteur anonyme). Elles sont désormais serrées
// au plus près des clients — donc un jeu qui changerait son format d'action
// au prochain sync serait refusé par la base EN PRODUCTION, sans qu'aucun
// build ne s'en plaigne. Ce test le dit avant.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { encoderAction, MAX_ENTREE } from '../public/play/backgammon/js/remote.js'
import { actionSuivante } from '../public/play/echecs/js/remote.js'

const regles = JSON.parse(readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8'))
const salle = regles.rules.salles.$jeu.$code

function bornes(siege) {
  const n = salle[siege].j.$n
  const a = n.a['.validate']
  const echecs = Number(a.match(/\$jeu === 'echecs' && newData\.val\(\)\.length <= (\d+)/)?.[1])
  const backgammon = Number(a.match(/\$jeu === 'backgammon' && newData\.val\(\)\.length <= (\d+)/)?.[1])
  return { n: n['.validate'], echecs, backgammon }
}

test('les deux journaux ont les mêmes bornes', () => {
  assert.deepEqual(bornes('s1'), bornes('s2'))
  const b = bornes('s1')
  assert.ok(b.echecs > 0 && b.backgammon > 0, JSON.stringify(b))
})

test('numéro d’entrée : 0 à 2999, sans zéro de tête', () => {
  const re = new RegExp(bornes('s1').n.match(/\$n\.matches\(\/(.+?)\/\)/)[1])
  for (const n of ['0', '1', '9', '10', '99', '100', '999', '1000', '2000', '2999']) assert.ok(re.test(n), n)
  for (const n of ['3000', '9999', '10000', '99999', '01', '-1', '1.5', 'a', '']) assert.ok(!re.test(n), n)
})

test('backgammon : la plus longue action encodable tient dans la borne', () => {
  const pas = { depuis: 'barre', vers: 'sortie', de: 6 }
  const h32 = 'a'.repeat(32)
  const h64 = 'b'.repeat(64)
  const pires = [
    { a: 'J', t: [pas, pas, pas, pas] }, { a: 'V', s: h32, e: h64 }, { a: 'I', e: h64, c: h32 },
    { a: 'O', c: h32 }, { a: 'L', c: h32 },
  ].map((x) => encoderAction(x).length)
  const borne = bornes('s1').backgammon
  assert.ok(Math.max(...pires) <= borne, `${Math.max(...pires)} > ${borne}`)
  assert.ok(borne <= MAX_ENTREE, 'la borne des règles ne dépasse pas celle du client')
})

test('échecs : les formats d’action tiennent dans la borne', () => {
  const borne = bornes('s1').echecs
  const src = readFileSync(new URL('../public/play/echecs/js/remote.js', import.meta.url), 'utf8')
  // Si un de ces formats change au sync, revoir la borne des règles.
  assert.match(src, /const RE_COUP = \/\^\[a-h\]\[1-8\]\[a-h\]\[1-8\]\[qrbn\]\?\$\/;/)
  assert.match(src, /const RE_AUTRE = \/\^\(ra\|rd\|rr\|nd\|na\|nr\|xw\|xb\|tw\|tb\|tw!\|tb!\)\$\/;/)
  assert.match(src, /const RE_N = \/\^N\(\[1-9\]\\d\{0,3\}\)\$\/;/)
  for (const a of ['e7e8q', 'tw!', actionSuivante({ manche: 9998 })]) assert.ok(a.length <= borne, a)
})
