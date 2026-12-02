// Garde : le texte d'une langue de « L'actualité en vidéo » (dernière garde avant publication automatique).
// Fixture : le script français validé des élections locales du 29 nov. 2026 (9 lignes : 8 scènes + générique),
// face à test/fixtures/actu-elections-fiche.json. Aucun réseau.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { RATE, MIN_S, MAX_S, MAX_QUOTE, scriptPrompt, parseScript, checkScript } from '../scripts/lib/actu-script.mjs'

const lire = n => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), 'utf8')
const fiche = JSON.parse(lire('actu-elections-fiche.json'))
const lignes = lire('actu-elections-script.fr.txt').split('\n').map(l => l.trim()).filter(Boolean)
const places = [{ name: 'Achtarak', qid: 'Q1', lat: 40, lon: 44, labels: { fr: 'Achtarak', ru: 'Аштарак' } }]

// surtitre, titre et libellés par scène (affichés à l'écran)
const HABILLAGE = [
  { eyebrow: 'Élections locales', title: 'Un scrutin local', labels: ['électeurs aux urnes'] },
  { eyebrow: '12 communes', title: 'Du nord au Syunik', labels: [] },
  { eyebrow: 'Bureaux de vote', title: 'Ouverts de 8 h à 20 h', labels: ['bureaux de vote'] },
  { eyebrow: '2 scrutins', title: 'Listes ou candidats', labels: ['communes à listes', 'communes à candidats'] },
  { eyebrow: 'Les écarts', title: 'Achtarak contre Metsadzor', labels: ['électeurs à Achtarak', 'électeurs à Metsadzor'] },
  { eyebrow: 'Le Contrat civil', title: 'Sans adversaire', labels: [] },
  { eyebrow: 'Duels serrés', title: 'Kapan, Sevan, Spitak', labels: [] },
  { eyebrow: 'Signalements', title: 'Un vote multiple', labels: ['signalements'] },
]
const fr = () => ({
  lang: 'fr',
  scenes: lignes.slice(0, -1).map((spoken, i) => ({ spoken, ...HABILLAGE[i], labels: [...HABILLAGE[i].labels], quoteText: '' })),
  outro: { spoken: lignes.at(-1), kicker: 'Dépouillement dès 20 h' },
})

test('fixture : 8 scènes + générique, durée dans la fenêtre', () => {
  assert.equal(lignes.length, 9)
  assert.equal(fiche.scenes.length, 8)
  const n = [...lignes.join(' ')].length / RATE.fr
  assert.ok(n >= MIN_S && n <= MAX_S, `${n} s`)
})

test('le script français des élections passe', () => {
  assert.deepEqual(checkScript(fr(), fiche, places, 'fr'), [])
})

test('R8 : un nombre en lettres est refusé dans chaque champ', () => {
  const champs = [
    s => (s.scenes[1].spoken = s.scenes[1].spoken.replace('12', 'Quinze')),
    s => (s.scenes[3].spoken = s.scenes[3].spoken.replace('10', 'mille')),
    s => (s.scenes[0].eyebrow = 'Deux scrutins'),
    s => (s.scenes[0].title = 'Les trois urnes'),
    s => (s.scenes[3].labels[0] = 'dix listes'),
    s => (s.outro.spoken += ' Vingt questions.'),
    s => (s.outro.kicker = 'Dès huit heures'),
  ]
  for (const mut of champs) {
    const s = fr()
    mut(s)
    const p = checkScript(s, fiche, places, 'fr')
    assert.ok(p.some(x => /nombre en lettres « .+ » — écrire en chiffres/.test(x)), JSON.stringify(p))
  }
  const s = fr()
  s.scenes[1].spoken = s.scenes[1].spoken.replace('12', 'Quinze')
  assert.ok(checkScript(s, fiche, places, 'fr').some(x => x.startsWith('scène 2 : nombre en lettres « Quinze »')))
})

test('R10 : nombre ambigu refusé en fr/de/it/es, pas en en/ru/hy', () => {
  const avec = (lang, texte) => {
    const s = fr()
    s.lang = lang
    s.scenes[0].spoken = texte
    return checkScript(s, fiche, places, lang)
  }
  const amb = p => p.filter(x => /nombre ambigu/.test(x))
  const p = avec('fr', 'En Arménie, 233,494 citoyens votent aujourd’hui pour leurs élus locaux.')
  assert.ok(p.some(x => x.startsWith('scène 1 : nombre ambigu « 233,494 » — écrire 233 494 (espace) ou 1,9 (décimale courte)')), JSON.stringify(p))
  assert.deepEqual(amb(avec('fr', '233 494 citoyens votent aujourd’hui.')), [])
  assert.deepEqual(amb(avec('fr', '1,5 million de drams.')), [])
  assert.deepEqual(amb(avec('en', '233,494 voters')), [])
  for (const l of ['de', 'it', 'es']) assert.equal(amb(avec(l, '233,494 x')).length, 1, l)
  const t = fr()
  t.scenes[2].title = '12.000'
  t.outro.kicker = '1,973'
  const q = amb(checkScript(t, fiche, places, 'fr'))
  assert.equal(q.length, 2, JSON.stringify(q))
})

test('un nombre absent de la fiche est cité', () => {
  const s = fr()
  s.scenes[0].spoken = s.scenes[0].spoken.replace('233 494', '233 495')
  const p = checkScript(s, fiche, places, 'fr')
  assert.ok(p.some(x => x.includes('scène 1') && x.includes('233 495')), JSON.stringify(p))
})

test('un nombre inventé dans un titre, un libellé ou le générique est refusé', () => {
  const s = fr()
  s.scenes[1].title = '99 communes'
  s.scenes[3].labels[0] = '77 listes'
  s.outro.kicker = 'Dès 21 h'
  const p = checkScript(s, fiche, places, 'fr')
  assert.ok(p.some(x => x.includes('scène 2') && x.includes('99')), JSON.stringify(p))
  assert.ok(p.some(x => x.includes('scène 4') && x.includes('77')), JSON.stringify(p))
  assert.ok(p.some(x => x.includes('générique') && x.includes('21')), JSON.stringify(p))
})

test('texte de 200 caractères : trop court', () => {
  const s = fr()
  s.scenes.forEach(x => (x.spoken = 'Mots.'))
  s.outro.spoken = 'x'.repeat(200 - 5 * 8 - 8) // 8 espaces de jonction
  assert.equal([...[...s.scenes.map(x => x.spoken), s.outro.spoken].join(' ')].length, 200)
  const p = checkScript(s, fiche, places, 'fr')
  assert.ok(p.some(x => /trop court/.test(x)), JSON.stringify(p))
})

test('texte trop long', () => {
  const s = fr()
  s.outro.spoken = 'Une phrase de plus. '.repeat(80)
  assert.ok(checkScript(s, fiche, places, 'fr').some(x => /trop long/.test(x)))
})

test('russe avec 20 % de latin : la raison de translationScriptProblem', () => {
  const cyr = 'Сегодня в Армении проходят местные выборы. '.repeat(25)
  const lat = 'the quick brown fox jumps over the lazy dog. '.repeat(6)
  const s = {
    lang: 'ru',
    scenes: fiche.scenes.map(sc => ({
      spoken: cyr.slice(0, 120),
      eyebrow: '',
      title: '',
      labels: Array.from({ length: sc.template === 'keyNumber' ? 1 : sc.template === 'compare' ? 2 : sc.template === 'tally' ? sc.values.length : 0 }, () => 'Аштарак'),
    })),
    outro: { spoken: lat, kicker: '' },
  }
  const p = checkScript(s, fiche, places, 'ru')
  assert.ok(p.some(x => /^alphabet : \d+ % de lettres hors de l'alphabet attendu/.test(x)), JSON.stringify(p))
})

test('6 scènes pour une fiche à 8 : problème', () => {
  const s = fr()
  s.scenes.length = 6
  assert.ok(checkScript(s, fiche, places, 'fr').some(x => x.includes('6 scènes pour une fiche à 8')))
})

test('surtitre > 28 et titre > 60 caractères', () => {
  const s = fr()
  s.scenes[0].eyebrow = 'x'.repeat(29)
  s.scenes[0].title = 'x'.repeat(61)
  const p = checkScript(s, fiche, places, 'fr')
  assert.ok(p.some(x => /surtitre trop long/.test(x)) && p.some(x => /titre trop long/.test(x)))
})

test('libellés : le nombre dépend du gabarit', () => {
  const s = fr()
  s.scenes[0].labels = []
  s.scenes[4].labels = ['un seul']
  const p = checkScript(s, fiche, places, 'fr')
  assert.ok(p.some(x => x.includes('scène 1') && /libellé/.test(x)))
  assert.ok(p.some(x => x.includes('scène 5') && /libellé/.test(x)))
})

test('parseScript : JSON, bloc ```json```, illisible', () => {
  const obj = fr()
  const rep = JSON.stringify({ scenes: obj.scenes, outro: obj.outro })
  assert.deepEqual(parseScript('```json\n' + rep + '\n```', fiche, 'fr'), obj)
  assert.equal(parseScript('pas du json', fiche, 'fr'), null)
  assert.equal(parseScript('{"scenes":[]}', fiche, 'fr'), null)
  assert.equal(parseScript('[1]', fiche, 'fr'), null)
})

test('scriptPrompt : règles, lieux localisés, une ligne par scène', () => {
  const m = scriptPrompt(fiche, places, 'ru')
  assert.deepEqual(m.map(x => x.role), ['system', 'user'])
  assert.match(m[0].content, /CHIFFRES/)
  assert.match(m[0].content, /accroche/)
  assert.match(m[1].content, /Аштарак/)
  assert.equal([...m[1].content.matchAll(/^\d+\. /gm)].length, 8)
  assert.match(m[1].content, /233 494/)
})

// Finding 1 : la voix et le rendu repassent les gardes de contenu sur ce qui est sur disque.
test('gateProblems : fiche + script sains → aucun problème', async () => {
  const { gateProblems } = await import('../scripts/lib/actu-script.mjs')
  assert.deepEqual(gateProblems(fr(), { ...fiche, places }, 'fr'), [])
})
test('gateProblems : un script écrit avant R10 (« 233,494 ») est refusé', async () => {
  const { gateProblems } = await import('../scripts/lib/actu-script.mjs')
  const s = fr()
  s.scenes[0].spoken = s.scenes[0].spoken.replace(/233 494/, '233,494')
  assert.notEqual(s.scenes[0].spoken, fr().scenes[0].spoken)
  assert.ok(gateProblems(s, { ...fiche, places }, 'fr').some(p => /ambigu.*233,494/.test(p)))
})
test('gateProblems : structure de la fiche contrôlée (4 scènes, accroche photos)', async () => {
  const { gateProblems } = await import('../scripts/lib/actu-script.mjs')
  const f = { ...fiche, places, scenes: [{ template: 'photos', factIds: ['f1'], places: ['Achtarak'] }, ...fiche.scenes.slice(1, 4)] }
  const p = gateProblems(fr(), f, 'fr')
  assert.ok(p.some(x => /4 scènes/.test(x)) && p.some(x => /1re scène/.test(x)), JSON.stringify(p))
})

test('locator : aucun libellé attendu', () => {
  const f = { ...fiche, scenes: fiche.scenes.map((sc, i) => (i === 1 ? { template: 'locator', factIds: sc.factIds, places: ['Achtarak'] } : sc)) }
  assert.deepEqual(checkScript(fr(), f, places, 'fr'), [])
  const s = fr()
  s.scenes[1].labels = ['intrus']
  assert.ok(checkScript(s, f, places, 'fr').some(x => /libellé/.test(x)))
})

// « d'après la source » : quoteText = le fait en grand, dans la langue de la vidéo, quand l'extrait est étranger.
const avecQuote = (lang, quoteText) => {
  const f = structuredClone(fiche)
  f.facts[4].lang = lang
  f.scenes[5] = { template: 'quote', factIds: [f.facts[4].id] }
  const s = fr()
  s.scenes[5].labels = []
  s.scenes[5].quoteText = quoteText
  return { f, s }
}
test('quote : fait étranger exige quoteText, fait de la langue le refuse', () => {
  let { f, s } = avecQuote('ru', "Le Contrat civil n'a pas de concurrent à Achtarak.")
  assert.deepEqual(checkScript(s, f, places, 'fr'), [])
  ;({ f, s } = avecQuote('ru', ''))
  assert.ok(checkScript(s, f, places, 'fr').some(p => /scène 6.*quoteText.*vide/.test(p)))
  ;({ f, s } = avecQuote('fr', 'Un texte de trop.'))
  assert.ok(checkScript(s, f, places, 'fr').some(p => /scène 6.*quoteText.*même langue/.test(p)))
  ;({ f, s } = avecQuote('fr', ''))
  assert.deepEqual(checkScript(s, f, places, 'fr'), [])
})
test('quote : quoteText passe par les gardes de nombres et d\'alphabet', () => {
  let { f, s } = avecQuote('ru', 'Le Contrat civil recueille 999 voix.')
  assert.ok(checkScript(s, f, places, 'fr').some(p => /999/.test(p)))
  ;({ f, s } = avecQuote('ru', 'Le Contrat civil vote dix fois.'))
  assert.ok(checkScript(s, f, places, 'fr').some(p => /dix/.test(p)))
  ;({ f, s } = avecQuote('ru', 'Le Contrat civil sans concurrent à Ашtарак.'))
  assert.ok(checkScript(s, f, places, 'fr').some(p => /alphabet/.test(p)))
})
test('parseScript lit quoteText ; scriptPrompt le demande pour les scènes quote', () => {
  const { f } = avecQuote('ru', 'x')
  const rep = JSON.stringify({ scenes: [{ spoken: 'a', eyebrow: '', title: '', labels: [], quoteText: ' Bonjour ' }, { spoken: 'b' }], outro: { spoken: 'c', kicker: 'd' } })
  const p = parseScript(rep, f, 'fr')
  assert.equal(p.scenes[0].quoteText, 'Bonjour')
  assert.equal(p.scenes[1].quoteText, '')
  const m = scriptPrompt(f, places, 'fr')
  assert.ok(m[0].content.includes('quoteText'))
  assert.ok(m[1].content.includes('quote'))
})

test('quoteText : plafonné à MAX_QUOTE caractères, limite dite au modèle', () => {
  const ok = 'Le Contrat civil recueille la majorité à Achtarak. '.repeat(2).slice(0, MAX_QUOTE).trim()
  let { f, s } = avecQuote('ru', ok)
  assert.ok(!checkScript(s, f, places, 'fr').some(p => /trop long/.test(p)))
  ;({ f, s } = avecQuote('ru', ok + ' Le Contrat civil recueille la majorité à Achtarak encore.'))
  assert.ok(checkScript(s, f, places, 'fr').some(p => /scène 6.*quoteText trop long.*140/.test(p)))
  assert.ok(scriptPrompt(f, places, 'fr')[0].content.includes(`${MAX_QUOTE} caractères au plus`))
})

test('parseScript : « 84.88 % » devient « 84,88 % » partout sauf en anglais ; heures, dates et milliers intacts', async () => {
  const { parseScript: parse } = await import('../scripts/lib/actu-script.mjs')
  const reply = JSON.stringify({ scenes: [{ spoken: 'Il a réuni 84.88 % des voix le 30.11.2026, 1.216 bulletins.', eyebrow: 'Score', title: '90.10% à Kapan', labels: ['5.2 %'], quoteText: '' }], outro: { spoken: 'Fin à 3.5 %.', kicker: 'k' } })
  const fr = parse(reply, {}, 'fr')
  assert.equal(fr.scenes[0].spoken, 'Il a réuni 84,88 % des voix le 30.11.2026, 1.216 bulletins.')
  assert.equal(fr.scenes[0].title, '90,10% à Kapan')
  assert.deepEqual(fr.scenes[0].labels, ['5,2 %'])
  assert.equal(fr.outro.spoken, 'Fin à 3,5 %.')
  assert.match(parse(reply, {}, 'en').scenes[0].spoken, /84\.88 %/)
})

// Défaut du 1er déc. (taux de change) : « 470.27 drams », « 0.06 dram », « 42074 drams » à l'écran et dans la voix.
test('parseScript : virgule décimale hors pourcentages, milliers séparés (5 chiffres et plus) ; dates et années intactes', () => {
  const reply = JSON.stringify({ scenes: [{ spoken: 'La livre baisse de 0.06 dram à 470.27 drams ; l\'or atteint 42074 drams, 1250000 en 2025, le 30.11.2026.', eyebrow: '', title: 'Or à 42074 drams', labels: ['360.06'], quoteText: '' }], outro: { spoken: 'Fin.', kicker: 'k' } })
  const fr = parseScript(reply, {}, 'fr')
  assert.equal(fr.scenes[0].spoken, 'La livre baisse de 0,06 dram à 470,27 drams ; l\'or atteint 42\u00a0074 drams, 1\u00a0250\u00a0000 en 2025, le 30.11.2026.')
  assert.equal(fr.scenes[0].title, 'Or à 42\u00a0074 drams')
  assert.deepEqual(fr.scenes[0].labels, ['360,06'])
  assert.match(parseScript(reply, {}, 'en').scenes[0].spoken, /470\.27 drams.*42074/)
})

// Défaut du 1er déc. (Moscou) : portrait de Poutine sous une phrase qui ne le nomme pas (« les précisions de Peskov »).
test('portrait : la personne montrée doit être nommée dans la phrase dite ou le titre (écritures latines)', () => {
  const f = structuredClone(fiche)
  f.people = [{ name: 'Nikol Pachinian' }]
  const i = f.scenes.findIndex(s => s.template === 'photos')
  f.scenes[i] = { ...f.scenes[i], template: 'portrait', person: 'Nikol Pachinian' }
  delete f.scenes[i].places
  const s = fr()
  assert.ok(checkScript(s, f, places, 'fr').some(p => new RegExp(`scène ${i + 1}.*Pachinian`).test(p)))
  s.scenes[i].title = 'Le choix de Pachinian'
  assert.ok(!checkScript(s, f, places, 'fr').some(p => /Pachinian/.test(p)))
  assert.ok(!checkScript({ ...fr(), lang: 'hy' }, f, places, 'hy').some(p => /Pachinian/.test(p)))
})

// Revue finale #3 : la fiche écrit le nom à la française ; seul le script fr peut être confronté à cette graphie.
test('portrait : en anglais, « Pashinyan » n’est pas refusé faute de « Pachinian »', () => {
  const f = structuredClone(fiche)
  f.people = [{ name: 'Nikol Pachinian' }]
  const i = f.scenes.findIndex(s => s.template === 'photos')
  f.scenes[i] = { ...f.scenes[i], template: 'portrait', person: 'Nikol Pachinian' }
  delete f.scenes[i].places
  const s = { ...fr(), lang: 'en' }
  s.scenes[i].spoken = 'Nikol Pashinyan spoke.'
  assert.ok(!checkScript(s, f, places, 'en').some(p => /portrait de/.test(p)))
})
