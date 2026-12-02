// Garde : la fiche de « L'actualité en vidéo ». Logique pure, aucun réseau.
// Fixture : les élections locales du 29 nov. 2026, résumés RÉELS (test/fixtures/actu-elections-topic.json).
// Les citations sont des phrases arméniennes extraites par indice (sent), jamais retapées.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { TEMPLATES, THEMES, themeOf, fichePrompt, parseFiche } from '../scripts/lib/actu-fiche.mjs'

const topic = JSON.parse(readFileSync(new URL('./fixtures/actu-elections-topic.json', import.meta.url), 'utf8'))
const text = id => topic.articles.find(a => a.id === id).text
const sent = (id, i) => text(id).split('։').map(s => s.trim()).filter(Boolean)[i]

function valide() {
  return {
    title: 'Élections locales : 12 communes votent',
    sources: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }],
    facts: [
      { id: 'f1', text: "12 communes d'Arménie élisent leurs autorités locales dans 317 bureaux, pour 233 494 électeurs.", sourceId: 'a3', quote: sent('a3', 0) },
      { id: 'f2', text: "Achtarak compte le plus d'électeurs (49 000), Metsadzor le moins (73).", sourceId: 'a3', quote: sent('a3', 2) },
      { id: 'f3', text: "3 signalements de violations présumées ont été reçus par le 112 du ministère de l'Intérieur.", sourceId: 'a2', quote: sent('a2', 0) },
      { id: 'f4', text: '10 communes votent à la proportionnelle, 2 à la majoritaire.', sourceId: 'a2', quote: sent('a2', 4) },
      { id: 'f5', text: "Le Contrat civil n'a pas de concurrent à Achtarak.", sourceId: 'a3', quote: sent('a3', 3) },
    ],
    places: [
      { name: 'Achtarak', province: 'Aragatsotn' },
      { name: 'Metsadzor', province: 'Aragatsotn' },
    ],
    scenes: [
      { template: 'keyNumber', factIds: ['f1'], value: '233 494' },
      { template: 'map', factIds: ['f1', 'f2'], places: ['Achtarak', 'Metsadzor'], bubbles: [{ place: 'Achtarak', value: '49 000' }, { place: 'Metsadzor', value: '73' }] },
      { template: 'compare', factIds: ['f2'], values: ['49 000', '73'], places: ['Achtarak', 'Metsadzor'] },
      { template: 'keyNumber', factIds: ['f3'], value: '3' },
      { template: 'tally', factIds: ['f4'], values: ['10', '2'] },
      { template: 'photos', factIds: ['f5'], places: ['Achtarak'] },
    ],
  }
}
const parse = f => parseFiche(JSON.stringify(f), topic)
const casse = (mut, attendu) => {
  const f = valide()
  mut(f)
  const r = parse(f)
  assert.equal(r.fiche, null)
  assert.ok(r.problems.some(p => attendu.test(p)), `${attendu} introuvable dans ${JSON.stringify(r.problems)}`)
  return r
}

test('fixture : les phrases extraites existent', () => {
  for (const [id, i] of [['a3', 0], ['a3', 2], ['a3', 3], ['a2', 0], ['a2', 4]]) assert.ok(sent(id, i), `${id}[${i}]`)
})

test('fiche valide : aucun problème, fiche complète', () => {
  const r = parse(valide())
  assert.deepEqual(r.problems, [])
  assert.equal(r.fiche.key, 'elections-locales')
  assert.equal(r.fiche.rubric, topic.rubric)
  assert.equal(r.fiche.scenes.length, 6)
  assert.deepEqual(r.fiche.sources[0], { id: 'a1', url: topic.articles[0].url, source: 'armenpress' })
})

test('JSON entouré de ```json``` toléré', () => {
  const r = parseFiche('Voici :\n```json\n' + JSON.stringify(valide()) + '\n```', topic)
  assert.deepEqual(r.problems, [])
})

test('JSON illisible', () => {
  const r = parseFiche('pas du json', topic)
  assert.equal(r.fiche, null)
  assert.match(r.problems[0], /JSON illisible/)
})

test('citation absente du résumé', () => casse(f => { f.facts[0].quote = 'Une phrase inventée' }, /f1.*citation/))

test('citation : espaces normalisés', () => {
  const f = valide()
  f.facts[0].quote = sent('a3', 0).replace(/ /g, '  ')
  assert.deepEqual(parse(f).problems, [])
})

test('nombre inventé dans un fait', () => casse(f => { f.facts[0].text = f.facts[0].text.replace('233 494', '233 495') }, /f1.*233495/))

test('factId inexistant', () => casse(f => { f.scenes[0].factIds = ['f99'] }, /f99/))
test('scène sans fait', () => casse(f => { f.scenes[0].factIds = [] }, /scène 1.*aucun factId/))
test('4 scènes', () => casse(f => { f.scenes = f.scenes.slice(0, 4) }, /4 scènes/))
test('10 scènes', () => casse(f => { f.scenes = [...f.scenes, ...f.scenes.slice(0, 4)] }, /10 scènes/))
test('1re scène photos', () => casse(f => { f.scenes.reverse() }, /1re scène/))
test('valeur absente des faits', () => casse(f => { f.scenes[0].value = '999' }, /scène 1.*999/))
test('valeur non numérique', () => casse(f => { f.scenes[0].value = 'beaucoup' }, /scène 1.*pas un nombre/))
test('bulle : valeur et lieu contrôlés', () => {
  casse(f => { f.scenes[1].bubbles[0].value = '5000' }, /scène 2.*5000/)
  casse(f => { f.scenes[1].bubbles[0].place = 'Paris' }, /Paris/)
})
test('lieu inconnu dans une scène', () => casse(f => { f.scenes[5].places = ['Gyumri'] }, /Gyumri/))
test('compare à 3 valeurs', () => casse(f => { f.scenes[2].values = ['1', '2', '3'] }, /scène 3.*3 valeurs/))
test('sourceId inconnu', () => casse(f => { f.facts[0].sourceId = 'a9' }, /f1.*a9/))
test('titre trop long', () => casse(f => { f.title = 'x'.repeat(71) }, /titre trop long/))
test('moins de 3 faits avec nombre ou lieu', () => casse(f => {
  f.facts = f.facts.slice(0, 2)
  f.facts[1].text = 'Un fait sans chiffre ni lieu.'
  f.scenes = [f.scenes[0], f.scenes[5], f.scenes[0], f.scenes[5], f.scenes[0]]
}, /3 au moins/))

test('tous les problèmes sont rendus, pas le premier', () => {
  const f = valide()
  f.facts[0].quote = 'inventée'
  f.scenes[0].value = '999'
  assert.ok(parse(f).problems.length >= 2)
})

test('valeur : un nombre inventé ne passe jamais', () => {
  casse(f => { f.scenes[3].value = '3 sur 999' }, /scène 4.*999/)
  casse(f => { f.scenes[0].value = '233 494 sur 500 000' }, /scène 1.*500 000/)
  assert.deepEqual(parse(valide()).problems, [])
})

test('titre : nombre absent des faits rejeté', () => {
  casse(f => { f.title = 'Élections locales : 15 communes, 900 000 électeurs' }, /titre.*nombre|titre :/)
})

test('lieu : mot entier, accents ignorés', () => {
  const f = valide()
  f.facts = [f.facts[0], f.facts[1], { id: 'f3', text: 'Le vote se tient à Achtarak.', sourceId: 'a3', quote: sent('a3', 0) }, { id: 'f9', text: 'Le pays est Arménie.', sourceId: 'a3', quote: sent('a3', 0) }]
  f.places = [{ name: 'Achtarak' }, { name: 'Metsadzor' }]
  f.facts[0].text = 'Fait sans chiffre.'
  f.facts[1].text = 'Autre fait sans chiffre.'
  f.scenes = [{ template: 'photos', factIds: ['f3'], places: ['Achtarak'] }, ...Array(5).fill({ template: 'photos', factIds: ['f3'], places: ['Achtarak'] })]
  f.scenes[0] = { template: 'map', factIds: ['f3'], places: ['Achtarak'] }
  // seul f3 (Achtarak) compte : 1 fait < 3
  assert.ok(parse(f).problems.some(p => /1 fait/.test(p)))
  f.places.push({ name: 'Armé' })
  assert.ok(parse(f).problems.some(p => /1 fait/.test(p)), 'Armé ne doit pas valoir Arménie')
  f.places.push({ name: 'armenie' })
  assert.ok(parse(f).problems.some(p => /2 fait/.test(p)), 'armenie (sans accent) vaut Arménie')
})

test('fichePrompt : candidats, règles, exemple', () => {
  const m = fichePrompt(topic)
  assert.deepEqual(m.map(x => x.role), ['system', 'user'])
  for (const a of topic.articles) assert.ok(m[1].content.includes(a.id) && m[1].content.includes(a.text))
  for (const t of TEMPLATES) assert.ok(m[0].content.includes(t))
  assert.match(m[0].content, /EXACTEMENT/)
  assert.match(m[0].content, /chiffres/)
})

test('sceneStructureProblems : 5 à 9 scènes, accroche keyNumber | compare | map', async () => {
  const { sceneStructureProblems } = await import('../scripts/lib/actu-fiche.mjs')
  const mk = (...t) => t.map(template => ({ template }))
  assert.deepEqual(sceneStructureProblems(mk('map', 'tally', 'tally', 'photos', 'tally')), [])
  assert.equal(sceneStructureProblems(mk('map', 'tally', 'tally', 'photos')).length, 1)
  assert.equal(sceneStructureProblems(mk('photos', 'tally', 'tally', 'photos', 'tally')).length, 1)
  assert.equal(sceneStructureProblems(undefined).length, 1)
})

// Finding 4 : valeurs d'un compare / tally venues d'UN seul fait ; pas deux scènes sur les mêmes faits ou valeurs.
test('compare : valeurs tirées de deux faits différents → refus', () =>
  casse(f => { f.scenes[2] = { template: 'compare', factIds: ['f2', 'f3'], values: ['73', '3'] } }, /scène 3.*même fait/))
test('tally : valeurs tirées de deux faits différents → refus', () =>
  casse(f => { f.scenes[4] = { template: 'tally', factIds: ['f3', 'f4'], values: ['3', '10'] } }, /scène 5.*même fait/))
test('deux scènes sur le même ensemble de faits → refus', () =>
  casse(f => { f.scenes[5].factIds = ['f2', 'f1'] }, /scène 6.*mêmes faits que la scène 2/))
test('deux scènes au même gabarit et aux mêmes valeurs → refus', () =>
  casse(f => { f.scenes[3] = { template: 'keyNumber', factIds: ['f1', 'f3'], value: '233 494' } }, /scène 4.*mêmes valeurs que la scène 1/))

// Finding 5 : sources = déclarées ∪ sources des faits ; toutes les URL du sujet gardées.
test('sources : union des sources déclarées et des sources des faits', () => {
  const f = valide()
  f.sources = []
  const r = parse(f)
  assert.deepEqual(r.problems, [])
  assert.deepEqual(r.fiche.sources.map(s => s.id).sort(), ['a2', 'a3'])
  f.sources = [{ id: 'a1' }]
  assert.deepEqual(parse(f).fiche.sources.map(s => s.id), ['a1', 'a3', 'a2'])
})
test('articleUrls : toutes les URL du sujet', () => {
  assert.deepEqual(parse(valide()).fiche.articleUrls, topic.articles.map(a => a.url))
})

// Finding 6 : une citation trop courte ne prouve rien.
test('citation trop courte (« 12 ») → refus', () => {
  const f = valide()
  f.facts[3] = { ...f.facts[3], text: '12 communes votent.', quote: '12' }
  const r = parse(f)
  assert.equal(r.fiche, null)
  assert.ok(r.problems.some(p => /f4.*citation trop courte/.test(p)), JSON.stringify(r.problems))
})
test('citation : 5 mots arméniens suffisent, 25 caractères aussi', () => {
  const f = valide()
  f.facts[3] = { ...f.facts[3], text: '2 communes votent à la majoritaire.', quote: '10-ում համամասնական, 2-ում էլ մեծամասնական' }
  assert.ok(text('a2').includes(f.facts[3].quote))
  assert.deepEqual(parse(f).problems.filter(p => /trop courte/.test(p)), [])
})

test('thème : valide, inconnu, repli sur la rubrique', () => {
  const f = valide()
  f.theme = 'meteo'
  assert.equal(parse(f).fiche.theme, 'meteo')
  casse(f => { f.theme = 'astrologie' }, /thème inconnu/)
  const g = valide()
  const r = parseFiche(JSON.stringify(g), { ...topic, rubric: 'sports' })
  assert.equal(r.fiche.theme, 'sport')
  assert.equal(THEMES.length, 12)
})

test('places : toujours une liste sur map/photos', () => {
  const f = valide()
  delete f.scenes[5].places
  const r = parse(f)
  assert.deepEqual(r.problems, [])
  assert.deepEqual(r.fiche.scenes[5].places, [])
  casse(f => { f.scenes[5].places = 'Erevan' }, /places doit être une liste/)
})

test('themeOf : repli et priorité', () => {
  assert.equal(themeOf({ rubric: 'inconnue' }), 'societe')
  assert.equal(themeOf({ theme: 'sport', rubric: 'politique' }), 'sport')
})

// « situer » : le planisphère, 1 à 3 lieux, aucune valeur ; il peut ouvrir la vidéo.
test('locator : 1 lieu passe, 4 lieux refusés, accepté en accroche', async () => {
  assert.ok(TEMPLATES.includes('locator'))
  const { sceneStructureProblems } = await import('../scripts/lib/actu-fiche.mjs')
  assert.deepEqual(sceneStructureProblems([{ template: 'locator' }, ...Array(4).fill({ template: 'tally' })]), [])
  const f = valide()
  f.scenes[5] = { template: 'locator', factIds: ['f5'], places: ['Achtarak'] }
  assert.deepEqual(parse(f).problems, [])
  casse(g => { g.places.push({ name: 'Kapan' }, { name: 'Sevan' }); g.scenes[5] = { template: 'locator', factIds: ['f5'], places: ['Achtarak', 'Metsadzor', 'Kapan', 'Sevan'] } }, /scène 6.*locator.*1 à 3 lieux/)
  casse(g => { g.scenes[5] = { template: 'locator', factIds: ['f5'] } }, /scène 6.*locator.*1 à 3 lieux/)
})

// « d'après la source » : un seul fait, ni valeurs ni lieux, jamais en accroche ; les faits portent leur langue.
test('quote : 1 fait passe, 2 faits refusés, jamais en 1re scène, faits avec lang', () => {
  assert.ok(TEMPLATES.includes('quote'))
  const f = valide()
  f.scenes[5] = { template: 'quote', factIds: ['f5'] }
  const r = parse(f)
  assert.deepEqual(r.problems, [])
  assert.ok(r.fiche.facts.every(x => x.lang === 'hy'))
  casse(g => { g.scenes[5] = { template: 'quote', factIds: ['f5', 'f1'] } }, /scène 6.*quote.*1 fait/)
  casse(g => { g.scenes[5] = { template: 'quote', factIds: ['f5'], values: ['3'] } }, /scène 6.*quote.*sans valeur/)
  casse(g => { g.scenes[5] = { template: 'quote', factIds: ['f5'], places: ['Achtarak'] } }, /scène 6.*quote.*sans valeur/)
  casse(g => { g.scenes[0] = { template: 'quote', factIds: ['f1'] } }, /1re scène/)
})

// Portrait : la photo libre (Commons) d'une personne nommée par un fait cité ; jamais l'accroche.
const avecPortrait = f => {
  f.facts[4].text = "Le Contrat civil de Nikol Pachinian n'a pas de concurrent à Achtarak."
  f.people = [{ name: 'Nikol Pachinian' }]
  f.scenes.push({ template: 'portrait', factIds: ['f5', 'f1'], person: 'Nikol Pachinian' })
}
test('portrait : gabarit connu, personne listée et nommée par un fait cité', () => {
  assert.ok(TEMPLATES.includes('portrait'))
  const f = valide()
  avecPortrait(f)
  const r = parse(f)
  assert.deepEqual(r.problems, [])
  assert.deepEqual(r.fiche.people, [{ name: 'Nikol Pachinian' }])
  assert.equal(r.fiche.scenes.at(-1).person, 'Nikol Pachinian')
})
test('portrait : personne absente de people', () => casse(f => { avecPortrait(f); f.people = [] }, /portrait.*absente de people/))
test('portrait : personne qu’aucun fait cité ne nomme', () => casse(f => { avecPortrait(f); f.scenes.at(-1).factIds = ['f1'] }, /portrait.*aucun fait cité/))
test('portrait : jamais en 1re scène', () => casse(f => { avecPortrait(f); f.scenes.unshift(f.scenes.pop()) }, /1re scène|accroche/))
test('portrait : sans valeur ni lieu', () => casse(f => { avecPortrait(f); f.scenes.at(-1).places = ['Achtarak'] }, /portrait.*sans valeur ni lieu/))
test('fichePrompt mentionne people et le gabarit portrait', () => {
  const p = fichePrompt(topic)[0].content
  assert.match(p, /« people »/)
  assert.match(p, /portrait/)
})
test('portrait : 3 dans une fiche, refusé', () =>
  casse(f => {
    avecPortrait(f)
    f.scenes.push({ template: 'portrait', factIds: ['f5', 'f2'], person: 'Nikol Pachinian' }, { template: 'portrait', factIds: ['f5', 'f3'], person: 'Nikol Pachinian' })
  }, /3 portraits/))

// « subjects » : les choses qui illustrent le sujet (institutions, bâtiments…), seulement si un fait les nomme.
test('subjects : gardés s’ils sont nommés par un fait, 4 au plus, jamais un motif de refus', () => {
  const f = valide()
  f.facts[4].text = "Le Contrat civil n'a pas de concurrent à Achtarak, selon la Commission électorale centrale."
    f.subjects = [{ name: 'Commission électorale centrale (Arménie)', mention: 'Commission électorale centrale' }, { name: 'Assemblée nationale' }, { name: '' }, 'x']
  const r = parse(f)
  assert.deepEqual(r.problems, [])
  assert.deepEqual(r.fiche.subjects, [{ name: 'Commission électorale centrale (Arménie)', mention: 'Commission électorale centrale' }])
  const g = valide()
  g.facts[0].text += ' A B C D E'
  g.subjects = ['A', 'B', 'C', 'D', 'E'].map(name => ({ name }))
  assert.equal(parse(g).fiche.subjects.length, 4)
})
test('fichePrompt mentionne « subjects »', () => assert.match(fichePrompt(topic)[0].content, /« subjects »/))

test('isDateIn et withPercent : une date n’est pas un chiffre clé ; le « % » du fait est gardé', async () => {
  const { isDateIn, withPercent } = await import('../scripts/lib/actu-fiche.mjs')
  for (const [v, t] of [['3', 'une rencontre le 3 décembre'], ['2025', 'le vote de mars 2025'], ['2044', "prolongé jusqu'en 2044"], ['1929', 'pire que le krach de 1929']]) assert.ok(isDateIn(v, t), v)
  for (const [v, t] of [['27', '27 signalements'], ['2025', 'on compte 2025 électeurs'], ['350', 'compte 350 sièges'], ['2 000', 'en 2 000 endroits']]) assert.ok(!isDateIn(v, t), v)
  assert.equal(withPercent('78', 'participation de 78 %'), '78 %')
  assert.equal(withPercent('1,08', 'hausse de 1,08% à 643'), '1,08 %')
  assert.equal(withPercent('8', 'hausse de 78 %'), '8')
  assert.equal(withPercent('350', '350 sièges'), '350')
})

test('une date est refusée en chiffre clé comme en comparaison', () => {
  casse(f => { f.facts[3].text = '10 communes votent depuis 2012 et 2 le 4 mars.'; f.scenes[4].values = ['2', '2012'] }, /est une date, pas une grandeur/)
})

// Défaut du 1er déc. (Moscou) : f4 cite Peskov qui parle d'une rencontre avec Poutine → portrait de Poutine. La
// personne montrée doit être la PREMIÈRE personne nommée par un des faits cités (celle qui parle ou agit).
test('portrait : refusé si la personne n’est que mentionnée après une autre (qui parle)', () =>
  casse(f => {
    avecPortrait(f)
    f.facts[4].text = "Dmitri Peskov indique que le Contrat civil de Nikol Pachinian n'a pas de concurrent à Achtarak."
    f.people = [{ name: 'Nikol Pachinian' }, { name: 'Dmitri Peskov' }]
  }, /portrait.*Nikol Pachinian.*Dmitri Peskov/))

// Défaut du 1er déc. (Moscou) : « le 3 décembre » puis « la date a été modifiée du 3 au 2 décembre ».
test('dates : un fait qui donne une date qu’un autre fait corrige est refusé', async () => {
  const { staleDateProblems } = await import('../scripts/lib/actu-fiche.mjs')
  const facts = [
    { id: 'f1', text: 'Nikol Pachinian doit rencontrer Vladimir Poutine à Moscou le 3 décembre.' },
    { id: 'f2', text: 'La date de la visite a été modifiée du 3 au 2 décembre.' },
    { id: 'f3', text: 'Les 2 dirigeants se sont parlé le 30 novembre.' },
  ]
  const p = staleDateProblems(facts)
  assert.equal(p.length, 1)
  assert.match(p[0], /f1.*3 décembre.*f2.*2 décembre/)
  assert.deepEqual(staleDateProblems([facts[0], { id: 'f2', text: 'La visite est avancée au 2 décembre.' }]).length, 0)
  for (const t of ['reportée du 3 au 5 décembre', 'avancée du 3 au 1er décembre', 'déplacée du 3 décembre au 5 décembre']) {
    assert.equal(staleDateProblems([facts[0], { id: 'f2', text: `La visite est ${t}.` }]).length, 1, t)
  }
  casse(f => { f.facts.push({ ...facts[0], sourceId: 'a3', quote: sent('a3', 0) }, { ...facts[1], id: 'f7', sourceId: 'a3', quote: sent('a3', 0) }); f.facts[5].id = 'f6' }, /f6.*3 décembre/)
  assert.match(fichePrompt(topic)[0].content, /date.*corrig/i)
})

// Défaut du 1er déc. (métaux) : or 42 074 contre argent 509,82 en barres. Au-delà d'un rapport de 20, la petite barre
// n'est plus lisible : la scène devient un tally (deux chiffres, sans barre).
test('compare : valeurs d’ordres trop différents → tally ; rapport raisonnable → compare gardé', () => {
  const r = parse(valide())
  assert.deepEqual(r.problems, [])
  assert.equal(r.fiche.scenes[2].template, 'tally') // 49 000 contre 73
  const ok = valide()
  ok.scenes[4] = { template: 'compare', factIds: ['f4'], values: ['10', '2'] } // rapport 5
  assert.equal(parse(ok).fiche.scenes[4].template, 'compare')
  assert.match(fichePrompt(topic)[0].content, /compare.*même grandeur/i)
})
