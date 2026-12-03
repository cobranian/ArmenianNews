// Garde : la narration (l'audio prime) — ni formule creuse, ni répétition, ni sigle opaque, à la rédaction.
import test from 'node:test'
import assert from 'node:assert/strict'
import { editMessages, overlap, styleProblems } from '../scripts/lib/actu-narration.mjs'
import { scriptPrompt } from '../scripts/lib/actu-script.mjs'

const s = (lines, outro) => ({ scenes: lines.map((spoken) => ({ spoken })), outro: { spoken: outro } })

test('styleProblems : les défauts entendus le 30 novembre', () => {
  const p = styleProblems(s(
    ['La Télévision publique a célébré son 70e anniversaire lors d’un événement officiel.', 'À Metsamor, Contrat civil a obtenu 85,28 % des suffrages face à la FRA.', 'Pour ce scrutin décisif, la participation atteint 78 %.'],
    'La Télévision publique a célébré son 70e anniversaire lors d’un événement.',
  ), 'fr')
  assert.ok(p.some((x) => /répète scène 1/.test(x)))
  assert.ok(p.some((x) => /sigle « FRA »/.test(x)))
  assert.ok(p.some((x) => /scrutin décisif/.test(x)))
  assert.ok(styleProblems(s(['Une information nouvelle.'], 'Retrouvez tous les faits sur notre chaîne.'), 'fr').length)
})
test('styleProblems : un bon texte passe, les autres langues ne sont pas jugées', () => {
  assert.deepEqual(styleProblems(s(['Le Premier ministre arménien Nikol Pachinian juge la base russe de Gumri inutile.', 'L’accord qui l’autorise court jusqu’en 2044.'], 'Il doit se rendre en Russie le 3 décembre.'), 'fr'), [])
  assert.deepEqual(styleProblems(s(['Abonnez-vous'], 'FRA'), 'ru'), [])
})
test('overlap : phrases courtes ignorées', () => assert.equal(overlap('Oui, 12 %', 'Oui, 12 %'), 0))
test('les règles d’écoute sont dans la rédaction et dans la relecture', () => {
  const fiche = { title: 'T', facts: [{ id: 'f1', text: 'Fait' }], scenes: [{ template: 'quote', factIds: ['f1'] }] }
  assert.match(scriptPrompt(fiche, [], 'fr')[0].content, /n'a QUE le son/)
  assert.match(editMessages(fiche, s(['a'], 'b'), 'fr', 'français')[0].content, /rédacteur en chef/)
})

test('parseFidelity : phrases infidèles en clair, réponse illisible = problème', async () => {
  const { parseFidelity } = await import('../scripts/lib/actu-narration.mjs')
  const x = s(['a', 'b'], 'c')
  assert.deepEqual(parseFidelity('{"erreurs":[]}', x), [])
  assert.match(parseFidelity('{"erreurs":[{"phrase":2,"raison":"pourrait → attendue"},{"phrase":9}]}', x)[0], /phrase de fin : infidèle/)
  assert.equal(parseFidelity('{"erreurs":[{"phrase":9}]}', x).length, 0)
  assert.equal(parseFidelity('euh', x).length, 1)
})
test('polish : garde la version fidèle, refuse si rien n’est fidèle', async () => {
  const { polish } = await import('../scripts/lib/actu-narration.mjs')
  const { withFeedback } = await import('../scripts/lib/actu-feedback.mjs')
  const fiche = { title: 'T', facts: [{ text: 'Vox pourrait entrer au gouvernement.' }] }
  const bad = s(['Vox est attendu au gouvernement.'], 'Fin.')
  const good = s(['Vox pourrait entrer au gouvernement espagnol.'], 'La décision n’est pas connue.')
  const run = (answers) => polish({ fiche, script: bad, lang: 'fr', langName: 'français', ask: async () => answers.shift() ?? '{"erreurs":[{"phrase":0,"raison":"x"}]}', parse: (t) => ({ bad, good })[t] ?? null, check: () => [], withFeedback })
  const ok = await run(['bad', '{"erreurs":[{"phrase":0,"raison":"certitude"}]}', 'good', '{"erreurs":[]}'])
  assert.deepEqual([ok.script, ok.problems], [good, []])
  const no = await run(['bad', '{"erreurs":[{"phrase":0}]}', 'bad', '{"erreurs":[{"phrase":0}]}', 'bad', '{"erreurs":[{"phrase":0}]}'])
  assert.ok(no.problems.length)
})

test('styleProblems : une liste de noms est refusée à la rédaction', () => {
  assert.ok(styleProblems(s(['Ruben Rubinyan a remis des cadeaux à Tatev Danielyan, Armen Pahlavuni, Shahen Sardaryan et Nora Hunanyan.'], 'Fin.'), 'fr').some((x) => /trop de noms/.test(x)))
})

test('polish : seule la phrase de fin est infidèle → elle est remplacée par un renvoi au site, le sujet passe', async () => {
  const { polish } = await import('../scripts/lib/actu-narration.mjs')
  const { withFeedback } = await import('../scripts/lib/actu-feedback.mjs')
  const good = s(['Le dram est stable.'], 'Ces chiffres fixent la valeur des devises.')
  const go = (bad) => polish({ fiche: { title: 'T', facts: [] }, script: good, lang: 'fr', langName: 'français', ask: async (m, t) => (t === 0 ? bad : 'x'), parse: () => good, check: () => [], withFeedback })
  const r = await go('{"erreurs":[{"phrase":1,"raison":"généralité"}]}')
  assert.deepEqual(r.problems, [])
  assert.equal(r.script.outro.spoken, 'Tous les détails sont sur armenieinfo.ch.')
  assert.equal(r.script.scenes[0].spoken, 'Le dram est stable.')
  assert.ok((await go('{"erreurs":[{"phrase":0,"raison":"faux"},{"phrase":1,"raison":"généralité"}]}')).problems.length)
})
