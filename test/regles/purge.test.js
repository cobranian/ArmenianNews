// La purge horaire des salles (scripts/salles-purge.mjs) contre l'émulateur :
// les vraies requêtes REST (liste shallow des codes, creeLe salle par salle,
// PATCH à null), avec les règles du dépôt. Depuis la revue de sécurité du
// 5 déc. 2026 (F3), plus de lecture triée par creeLe : elle rendait les
// vieilles salles ENTIÈRES, et quelques salles gonflées par un visiteur
// faisaient échouer chaque passage. « Bearer owner » tient lieu du jeton
// OAuth2 du compte de service (administrateur de l'émulateur). Sauté sans
// émulateur, comme le reste de ce dossier.

const assert = require('node:assert');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { before } = require('node:test');
const { test, EMU, NS, JOUR, reglesDuDepot, poserRegles, vider, lire, poser, code } = require('./outils.js');

const SCRIPT = path.join(__dirname, '..', '..', 'scripts', 'salles-purge.mjs');
const H = 60 * 60 * 1000;

before(async () => {
  if (!process.env.FIREBASE_DATABASE_EMULATOR_HOST) return;
  await poserRegles(reglesDuDepot());
  await vider();
});

const salleV2 = (jeu, creeLe) => ({
  v: 2, jeu, creeLe, siege1: 'hote',
  joueurs: { hote: { siege: 1, pseudo: '', enLigne: true } },
});

// Prépare, pour chaque jeu : une vieille (25 h), une limite (23 h 59), une
// jeune (1 h), une sans creeLe, une à creeLe texte, et un enfant primitif.
async function semer() {
  const maintenant = Date.now();
  const plan = {};
  for (const jeu of ['echecs', 'backgammon']) {
    const p = { vieille: code(), limite: code(), jeune: code(), sans: code(), texte: code(), primitif: code() };
    const ok = async (r) => { if (!r.ok) throw new Error('préparation : ' + JSON.stringify(r.val)); };
    await ok(await poser(`salles/${jeu}/${p.vieille}`, salleV2(jeu, maintenant - 25 * H), 'owner'));
    await ok(await poser(`salles/${jeu}/${p.limite}`, salleV2(jeu, maintenant - JOUR + 60 * 1000), 'owner'));
    await ok(await poser(`salles/${jeu}/${p.jeune}`, salleV2(jeu, maintenant - H), 'owner'));
    const sans = salleV2(jeu, 0); delete sans.creeLe;
    await ok(await poser(`salles/${jeu}/${p.sans}`, sans, 'owner'));
    await ok(await poser(`salles/${jeu}/${p.texte}`, salleV2(jeu, '2026-11-01'), 'owner'));
    await ok(await poser(`salles/${jeu}/${p.primitif}`, 'pas une salle', 'owner'));
    plan[jeu] = p;
  }
  return { maintenant, plan };
}

async function etat(jeu) { return (await lire(`salles/${jeu}`)).val || {}; }

// Relues une par une, les salles à creeLe texte sont effacées aussi : 3 par
// jeu (vieille, sans creeLe, creeLe texte), 6 en tout.
test('purger : efface vieille, sans creeLe et creeLe texte ; garde jeune, 23 h 59 et le primitif', async () => {
  const { purger } = await import(pathToFileURL(SCRIPT).href);
  const { maintenant, plan } = await semer();
  const journal = [];
  const n = await purger({ base: 'http://' + EMU, ns: NS, jeton: 'owner', maintenant, journal: (l) => journal.push(l) });
  assert.strictEqual(n, 6, journal.join('\n'));
  for (const [jeu, p] of Object.entries(plan)) {
    const reste = await etat(jeu);
    for (const k of ['vieille', 'sans', 'texte']) assert.ok(!(p[k] in reste), `${jeu} : ${k} non effacée`);
    for (const k of ['limite', 'jeune', 'primitif']) assert.ok(p[k] in reste, `${jeu} : ${k} effacée à tort`);
  }
  // Second passage : plus rien à effacer.
  assert.strictEqual(await purger({ base: 'http://' + EMU, ns: NS, jeton: 'owner', maintenant, journal: () => {} }), 0);
  await vider();
});

// Un fetch espion : les requêtes, dans l'ordre, et le corps des réponses.
function espion() {
  const urls = [];
  const corps = [];
  const f = async (url, init) => {
    urls.push(`${(init && init.method) || 'GET'} ${new URL(url).pathname}${new URL(url).search}`);
    const res = await fetch(url, init);
    corps.push(await res.clone().text());
    return res;
  };
  return { urls, corps, f };
}

// F3 : une vieille salle gonflée (journal plein) ne passe jamais dans une
// réponse — seulement des clés (shallow) et des creeLe.
test('purger : le contenu d’une salle n’est jamais téléchargé', async () => {
  const { purger } = await import(pathToFileURL(SCRIPT).href);
  const { maintenant, plan } = await semer();
  const gonflee = { ...salleV2('echecs', maintenant - 25 * H), s1: { j: { 0: { a: 'MARQUEUR-CONTENU', t: 1 } } } };
  const g = code();
  const r = await poser(`salles/echecs/${g}`, gonflee, 'owner');
  assert.ok(r.ok, 'préparation : ' + JSON.stringify(r.val));
  const { urls, corps, f } = espion();
  const n = await purger({ base: 'http://' + EMU, ns: NS, jeton: 'owner', maintenant, journal: () => {}, fetch: f });
  assert.strictEqual(n, 7);
  for (const u of urls.filter((x) => x.startsWith('GET '))) {
    assert.ok(/[?&]shallow=true/.test(u) || /\/creeLe\.json/.test(u), 'lecture de contenu : ' + u);
    assert.ok(!/orderBy/.test(u), 'lecture triée : ' + u);
  }
  for (const c of corps) {
    assert.ok(!c.includes('MARQUEUR-CONTENU'), 'le journal a été téléchargé');
    // Le shallow d'une salle sans creeLe rend ses clés (joueurs: true…) ;
    // une salle téléchargée rendrait aussi leur contenu (pseudo, siege).
    assert.ok(!c.includes('"pseudo"') && !c.includes('"hote"'), 'une salle a été téléchargée');
  }
  assert.ok(!(g in await etat('echecs')), 'la salle gonflée est effacée');
  assert.ok(plan.echecs.jeune in await etat('echecs'), 'la jeune est gardée');
  await vider();
});

test('purger : relecture plafonnée par passage, tirée au hasard', async () => {
  const { purger } = await import(pathToFileURL(SCRIPT).href);
  const { maintenant, plan } = await semer();
  const journal = [];
  // Plafond de 2 : 6 codes par jeu à relire (le primitif compris), 2 seulement par passage.
  const n1 = await purger({ base: 'http://' + EMU, ns: NS, jeton: 'owner', maintenant, journal: (l) => journal.push(l), plafond: 2 });
  assert.ok(journal.some((l) => /restantes au passage suivant/.test(l)), journal.join('\n'));
  assert.ok(n1 <= 4, `plafond dépassé : ${n1} effacées en un passage (2 lectures par jeu au plus)`);
  // Les codes relus sont tirés au hasard : les jeunes, gardées, ne bloquent
  // pas indéfiniment les mêmes places du plafond.
  let total = n1;
  for (let i = 0; i < 60 && total < 6; i++) total += await purger({ base: 'http://' + EMU, ns: NS, jeton: 'owner', maintenant, journal: () => {}, plafond: 2 });
  assert.strictEqual(total, 6, 'au fil des passages, les 6 périmées sont effacées');
  for (const [jeu, p] of Object.entries(plan)) {
    const reste = await etat(jeu);
    for (const k of ['limite', 'jeune', 'primitif']) assert.ok(p[k] in reste, `${jeu} : ${k} effacée à tort`);
  }
  await vider();
});

test('le script en ligne de commande : « purge : N salle(s) effacée(s) », code 0', async () => {
  await semer();
  const r = spawnSync(process.execPath, [SCRIPT], {
    encoding: 'utf8',
    env: { ...process.env, SALLES_BASE_URL: 'http://' + EMU, SALLES_NS: NS, SALLES_JETON: 'owner', FIREBASE_SERVICE_ACCOUNT: '' },
  });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^purge : 6 salle\(s\) effacée\(s\)$/m);
  await vider();
});

test('le script en échec : « ✗ purge », code 1, jamais de jeton au log', async () => {
  // L'émulateur prend tout « Bearer » pour un administrateur : l'échec se
  // provoque par une base injoignable (port 1).
  const r = spawnSync(process.execPath, [SCRIPT], {
    encoding: 'utf8',
    env: { ...process.env, SALLES_BASE_URL: 'http://127.0.0.1:1', SALLES_NS: NS, SALLES_JETON: 'jeton-secret-de-test', FIREBASE_SERVICE_ACCOUNT: '' },
  });
  assert.strictEqual(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /^✗ purge : /m);
  assert.ok(!(r.stdout + r.stderr).includes('jeton-secret-de-test'), 'le jeton a fuité au log');
});
