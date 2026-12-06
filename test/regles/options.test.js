// Les nœuds s1/etat et s2/etat des salles v2 : aucun jeu d'Arménie Info ne
// les écrit ni ne les lit (echecs et backgammon jouent par journaux,
// s<S>/j/<n>). Les règles les ferment donc par défaut ; l'option
// options/etatSieges (true, posée à la console ou par un compte admin,
// jamais par un client : la racine est en .write false) les rouvre.
// Ce fichier éprouve la base SANS l'option, puis avec.

const assert = require('node:assert');
const { before } = require('node:test');
const {
  test, HEURE, reglesDuDepot, poserRegles, rest, lire, poser, fusionner, code,
} = require('./outils.js');

const salle = (jeu, c) => `salles/${jeu}/${c}`;
const PARTAGE = { echecs: { cadence: 300 }, backgammon: { longueur: 3, videau: true, engage: 'ab'.repeat(32) } };
const noeud = () => ({ manche: 1, statut: 'enCours', prog: 0, pret: HEURE });
// Ce qu'écrit creerSalle de salle2.js, appelé comme les jeux l'appellent
// (partage seul) ou, avec `mien`, comme aucun jeu d'ici ne l'appelle.
function creation(jeu, uid, mien = null) {
  const s = {
    v: 2, jeu, creeLe: HEURE, siege1: uid,
    joueurs: { [uid]: { siege: 1, pseudo: '', enLigne: true } },
    partage: PARTAGE[jeu],
  };
  if (mien) s.s1 = { etat: mien };
  return s;
}
const entree = (uid) => ({ siege2: uid, [`joueurs/${uid}`]: { siege: 2, pseudo: '', enLigne: true } });

async function option(valeur) {
  const r = await rest('PUT', 'options', { qui: 'owner', corps: valeur === undefined ? null : { etatSieges: valeur } });
  assert.ok(r.ok, 'option : ' + JSON.stringify(r.val));
}

before(async () => {
  if (!process.env.FIREBASE_DATABASE_EMULATOR_HOST) return;
  await poserRegles(reglesDuDepot());
  const r = await rest('PUT', '', { qui: 'owner', corps: null });
  if (!r.ok) throw new Error('Impossible de vider la base : ' + JSON.stringify(r.val));
});

test('sans option : etat refusé à la création, la salle des jeux passe', async () => {
  await option(undefined);
  for (const jeu of ['echecs', 'backgammon']) {
    assert.ok(!(await poser(salle(jeu, code()), creation(jeu, 'hote', noeud()), 'hote')).ok, jeu + ' : avec s1/etat');
    assert.ok((await poser(salle(jeu, code()), creation(jeu, 'hote'), 'hote')).ok, jeu + ' : comme les jeux');
  }
});

test('sans option : ni l\'hôte ni l\'invité n\'écrivent leur etat ; les journaux passent', async () => {
  await option(undefined);
  const c = code();
  assert.ok((await poser(salle('echecs', c), creation('echecs', 'hote'), 'hote')).ok);
  assert.ok((await fusionner(salle('echecs', c), entree('ami'), 'ami')).ok, 'entrée de l\'invité');
  assert.ok(!(await poser(salle('echecs', c) + '/s1/etat', noeud(), 'hote')).ok, 's1/etat');
  assert.ok(!(await poser(salle('echecs', c) + '/s2/etat', noeud(), 'ami')).ok, 's2/etat');
  assert.strictEqual((await lire(salle('echecs', c) + '/s1')).val, null);
  assert.ok((await poser(salle('echecs', c) + '/s1/j/0', { a: 'e2e4', t: HEURE }, 'hote')).ok, 'journal de l\'hôte');
  assert.ok((await poser(salle('echecs', c) + '/s2/j/0', { a: 'e7e5', t: HEURE }, 'ami')).ok, 'journal de l\'invité');
});

test('option à false ou autre que true : etat toujours refusé', async () => {
  for (const v of [false, 'true', 1]) {
    await option(v);
    assert.ok(!(await poser(salle('echecs', code()), creation('echecs', 'hote', noeud()), 'hote')).ok, JSON.stringify(v));
  }
});

test('avec options/etatSieges = true : etat de nouveau admis', async () => {
  await option(true);
  try {
    const c = code();
    assert.ok((await poser(salle('echecs', c), creation('echecs', 'hote', noeud()), 'hote')).ok, 'création avec s1/etat');
    assert.ok((await fusionner(salle('echecs', c), entree('ami'), 'ami')).ok, 'entrée de l\'invité');
    assert.ok((await poser(salle('echecs', c) + '/s2/etat', noeud(), 'ami')).ok, 's2/etat');
  } finally {
    await option(undefined);
  }
});

test('l\'option ne s\'écrit ni ne se lit par un client', async () => {
  assert.ok(!(await rest('PUT', 'options/etatSieges', { qui: 'hote', corps: true })).ok, 'écriture');
  assert.ok(!(await rest('GET', 'options', { qui: 'hote' })).ok, 'lecture');
});
