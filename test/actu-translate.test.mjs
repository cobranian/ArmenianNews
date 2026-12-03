// Garde : une vidéo d'actualité VALIDÉE en français part d'elle-même dans les six autres langues
// (décision de Nareg, 3 déc. 2026). La traduction part du texte fr validé, jamais des articles : mêmes scènes,
// mêmes nombres scène par scène, le domaine de la vitrine de la langue, et la fidélité aux faits vérifiée.
// Aucun réseau : le modèle est simulé.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { TRANSLATE_LANGS, domainFor, translatePrompt, numberProblems, domainProblems, translateScript, planLangs } from '../scripts/lib/actu-translate.mjs'

const fiche = {
  title: 'Taux de change',
  facts: [
    { id: 'f1', text: 'Le dollar est fixé à 359,97 drams, en baisse de 0,07 dram.' },
    { id: 'f2', text: "L'or vaut 42 031 drams le gramme." },
  ],
  scenes: [
    { template: 'keyNumber', value: '359,97', factIds: ['f1'] },
    { template: 'keyNumber', value: '42 031', factIds: ['f2'] },
  ],
}
const places = [{ name: 'Erevan', labels: { fr: 'Erevan', en: 'Yerevan', ru: 'Ереван' } }]
// Assez long pour la fenêtre de durée (35 à 75 s) dans toutes les langues.
const pad = 'La Banque centrale publie ces cours chaque jour ouvrable pour les banques et les bureaux de change du pays entier.'
const fr = {
  lang: 'fr',
  scenes: [
    { spoken: `Le dollar est fixé à 359,97 drams, en baisse de 0,07 dram. ${pad}`, eyebrow: 'Dollar', title: 'Le dollar recule', labels: ['359,97 drams'], quoteText: '' },
    { spoken: `L'or vaut 42 031 drams le gramme. ${pad} ${pad}`, eyebrow: 'Or', title: "Le cours de l'or", labels: ['42 031 drams'], quoteText: '' },
  ],
  outro: { spoken: 'Tous les détails sont sur armenieinfo.ch.', kicker: 'Arménie Info' },
}
const padEn = 'The Central Bank publishes these rates every working day for banks and exchange offices across the whole country.'
const en = (over = {}) => ({
  scenes: [
    { spoken: `The dollar is set at 359.97 drams, down 0.07 dram. ${padEn} ${padEn}`, eyebrow: 'Dollar', title: 'The dollar slips', labels: ['359.97 drams'], quoteText: '' },
    { spoken: `Gold is worth 42,031 drams a gram. ${padEn} ${padEn} ${padEn}`, eyebrow: 'Gold', title: 'Gold price', labels: ['42,031 drams'], quoteText: '' },
  ],
  outro: { spoken: 'All the details are on armenianews.org.', kicker: 'Armenia News' },
  ...over,
})

test('les six autres langues, et le domaine de la vitrine de chacune', () => {
  assert.deepEqual([...TRANSLATE_LANGS].sort(), ['de', 'en', 'es', 'hy', 'it', 'ru'])
  assert.equal(domainFor('en'), 'armenianews.org')
  assert.equal(domainFor('hy'), 'armenianews.org')
  assert.equal(domainFor('de'), 'armenieinfo.ch')
  assert.equal(domainFor('fr'), 'armenieinfo.ch')
})

test('le prompt part du texte fr validé, nomme la langue, les lieux et le domaine', () => {
  const m = translatePrompt(fiche, places, fr, 'en')
  const all = m.map(x => x.content).join('\n')
  assert.match(all, /anglais/)
  assert.match(all, /Le dollar est fixé à 359,97 drams/)
  assert.match(all, /Yerevan/)
  assert.match(all, /armenianews\.org/)
  assert.match(all, /armenieinfo\.ch/, 'le domaine du texte fr est nommé, pour être remplacé')
  assert.match(all, /28 caractères AU PLUS/, 'les longueurs maximales sont dites')
})

test('nombres : mêmes nombres que le fr, scène par scène, quelle que soit la notation', () => {
  assert.deepEqual(numberProblems(fr, en()), [])
  const changed = en()
  changed.scenes[0].spoken = changed.scenes[0].spoken.replace('359.97', '359.79')
  assert.ok(numberProblems(fr, changed).some(p => /scène 1/.test(p) && /359\.79/.test(p)))
  const dropped = en()
  dropped.scenes[1].labels = ['drams']
  dropped.scenes[1].spoken = dropped.scenes[1].spoken.replace('42,031 ', '')
  assert.ok(numberProblems(fr, dropped).some(p => /scène 2/.test(p) && /42 031/.test(p)), 'un nombre du fr perdu est signalé')
})

test('domaine : la fin cite la vitrine de la langue, jamais celle du voisin', () => {
  assert.deepEqual(domainProblems(en(), 'en'), [])
  const wrong = en({ outro: { spoken: 'All the details are on armenieinfo.ch.', kicker: '' } })
  assert.equal(domainProblems(wrong, 'en').length, 1)
})

const okFidelity = '{"erreurs":[]}'

test('traduction : un essai propre passe du premier coup, fidélité vérifiée', async () => {
  const calls = []
  const ask = async (messages) => {
    calls.push(messages)
    return calls.length === 1 ? JSON.stringify(en()) : okFidelity
  }
  const r = await translateScript({ fiche, places, frScript: fr, lang: 'en', ask })
  assert.deepEqual(r.problems, [])
  assert.equal(r.script.lang, 'en')
  assert.equal(r.script.scenes[0].title, 'The dollar slips')
  assert.equal(calls.length, 2, 'une traduction + une vérification de fidélité')
  assert.match(calls[1][1].content, /Tous les détails sont sur armenianews\.org/, 'le renvoi au site est un fait connu de la vérification')
})

test('traduction : un nombre faux est renvoyé au modèle avec la raison, puis corrigé', async () => {
  const bad = en()
  bad.scenes[0].spoken = bad.scenes[0].spoken.replace('359.97', '360')
  const replies = [JSON.stringify(bad), JSON.stringify(en()), okFidelity]
  const prompts = []
  const ask = async (messages) => {
    prompts.push(messages.at(-1).content)
    return replies.shift()
  }
  const r = await translateScript({ fiche, places, frScript: fr, lang: 'en', ask })
  assert.deepEqual(r.problems, [])
  assert.match(prompts[1], /REFUSÉE/)
  assert.match(prompts[1], /360/)
})

test('traduction : trois essais ratés = refus, rien de publiable', async () => {
  const bad = en({ scenes: [en().scenes[0]] })
  const ask = async () => JSON.stringify(bad)
  const r = await translateScript({ fiche, places, frScript: fr, lang: 'en', ask })
  assert.ok(r.problems.length)
})

test('traduction : infidèle aux faits = renvoyée, puis refusée si elle le reste', async () => {
  const ask = async (messages) => (/vérifies un texte radio/.test(messages[0].content) ? '{"erreurs":[{"phrase":0,"raison":"cause inventée"}]}' : JSON.stringify(en()))
  const r = await translateScript({ fiche, places, frScript: fr, lang: 'en', ask })
  assert.ok(r.problems.some(p => /infidèle/.test(p)))
})

test('plan : seules les étapes manquantes, langue par langue', () => {
  const have = new Set(['k1/script.en.json', 'k1/voice.en.mp3', 'k2/script.en.json'])
  const plan = planLangs({ keys: ['k1', 'k2'], langs: ['en', 'ru'], exists: f => have.has(f) })
  assert.deepEqual(plan.en, { translate: [], voice: ['k2'] })
  assert.deepEqual(plan.ru, { translate: ['k1', 'k2'], voice: ['k1', 'k2'] })
})

test('câblage : actu-publish fr lance les autres langues, sauf --no-translate ou --dry', () => {
  const src = readFileSync(new URL('../scripts/actu-publish.mjs', import.meta.url), 'utf8')
  assert.match(src, /actu-langs\.mjs/)
  assert.match(src, /--no-translate/)
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.scripts['actu:langs'], 'node scripts/actu-langs.mjs')
})
