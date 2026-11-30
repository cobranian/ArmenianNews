// Garde : candidats, regroupement et choix des sujets de « L'actualité en vidéo ».
// Logique pure (aucun réseau, aucun modèle) : le prompt part au modèle ailleurs,
// sa réponse revient ici par parseClusters, qui ne fait confiance à aucun id.
import test from 'node:test'
import assert from 'node:assert/strict'
import { candidates, clusterPrompt, parseClusters, rankTopics } from '../scripts/lib/actu-topics.mjs'

const day = {
  'https://x/1': { title: 'T1', source: 'armenpress', lang: 'fr', rubric: 'politique', resumes: { en: 'EN', fr: 'FR un' } },
  'https://x/2': { title: 'T2', source: 'civilnet', lang: 'ru', rubric: 'monde', resumes: { fr: 'FR deux' } },
  'https://x/3': { title: 'T3', source: 'newsam', lang: 'en', rubric: 'sports' },
  'https://x/4': { title: 'T4', source: 'newsam', lang: 'en', rubric: 'sports', resumes: {} },
}

test('candidates : omet les entrées sans résumé, langue de l\'article d\'abord', () => {
  const c = candidates(day)
  assert.equal(c.length, 2)
  assert.deepEqual(c.map(x => x.id), ['a1', 'a2'])
  assert.equal(c[0].text, 'FR un')
  assert.equal(c[1].text, 'FR deux')
  assert.equal(c[0].url, 'https://x/1')
})

test('parseClusters : tolère ```json, ignore les ids inconnus, jette les groupes vides', () => {
  const c = candidates(day)
  const r = parseClusters('```json\n{"clusters":[{"ids":["a1","zz"],"label":"X"},{"ids":["zz"],"label":"Y"}]}\n```', c)
  assert.deepEqual(r, [{ ids: ['a1'], label: 'X', armenie: false }])
  assert.deepEqual(parseClusters('pas du json', c), [])
})

function cand(id, source, rubric, text = 'x') {
  return { id, url: 'u' + id, source, lang: 'fr', rubric, title: id, text }
}

test('rankTopics : plus de sources distinctes d\'abord', () => {
  const cs = [cand('a1', 's1', 'politique'), cand('a2', 's1', 'politique'), cand('a3', 's1', 'monde'), cand('a4', 's2', 'monde'), cand('a5', 's3', 'monde')]
  const t = rankTopics([{ ids: ['a1', 'a2'], label: 'Un' }, { ids: ['a3', 'a4', 'a5'], label: 'Trois' }], cs)
  assert.deepEqual(t.map(x => x.label), ['Trois', 'Un'])
  assert.equal(t[0].rubric, 'monde')
  assert.equal(t[0].articles.length, 3)
})

test('rankTopics : égalité départagée par les nombres', () => {
  const cs = [cand('a1', 's1', 'monde', 'rien'), cand('a2', 's2', 'monde', '12 et 45 et 7')]
  const t = rankTopics([{ ids: ['a1'], label: 'A' }, { ids: ['a2'], label: 'B' }], cs)
  assert.deepEqual(t.map(x => x.label), ['B', 'A'])
})

test('rankTopics : perRubric et max', () => {
  const cs = []
  const cl = []
  for (let i = 1; i <= 5; i++) { cs.push(cand('p' + i, 's' + i, 'politique')); cl.push({ ids: ['p' + i], label: 'Pol ' + i }) }
  cs.push(cand('s1', 'z', 'sports')); cl.push({ ids: ['s1'], label: 'Sport' })
  const t = rankTopics(cl, cs, { perRubric: 3 })
  assert.equal(t.filter(x => x.rubric === 'politique').length, 3)
  assert.equal(t.filter(x => x.rubric === 'sports').length, 1)
  assert.equal(rankTopics(cl, cs, { max: 2, perRubric: 3 }).length, 2)
})

test('rankTopics : key ASCII ≤ 48, non vide même en arménien/russe', () => {
  const cs = [cand('a1', 's', 'monde'), cand('a2', 's', 'monde'), cand('a3', 's', 'monde')]
  const t = rankTopics([
    { ids: ['a1'], label: 'Élections locales à Genève : ' + 'très long '.repeat(10) },
    { ids: ['a2'], label: 'Ընտրություններ' },
    { ids: ['a3'], label: 'Выборы' },
  ], cs)
  for (const x of t) assert.match(x.key, /^[a-z0-9]+(-[a-z0-9]+)*$/)
  assert.ok(t.every(x => x.key.length <= 48))
  assert.ok(t.find(x => x.label.startsWith('Élections')).key.startsWith('elections-locales-a-geneve'))
  assert.equal(new Set(t.map(x => x.key)).size, 3)
})

test('clusterPrompt : contient les ids, les libellés déjà faits, le format', () => {
  const c = candidates(day)
  const m = clusterPrompt(c, ['Élections locales'])
  const user = m.find(x => x.role === 'user').content
  assert.match(user, /Élections locales/)
  for (const x of c) assert.ok(user.includes(x.id))
  assert.match(m.map(x => x.content).join('\n'), /"clusters"/)
})

test('dedupeClusters : un article réclamé deux fois ne reste que dans le premier groupe', async () => {
  const { dedupeClusters } = await import('../scripts/lib/actu-topics.mjs')
  const r = dedupeClusters([
    { ids: ['a1', 'a2'], label: 'A' },
    { ids: ['a2', 'a3'], label: 'B' },
    { ids: ['a1'], label: 'C' },
  ])
  assert.deepEqual(r, [{ ids: ['a1', 'a2'], label: 'A' }, { ids: ['a3'], label: 'B' }])
})

test('clusterPrompt : les mises à jour d\'un événement forment un seul groupe, suites des sujets faits exclues', () => {
  const sys = clusterPrompt(candidates(day), ['X'])[0].content
  assert.match(sys, /mises à jour successives d'UN événement forment UN SEUL groupe/)
  assert.match(sys, /par événement, jamais par angle/)
  assert.match(sys, /exclut aussi ses suites/)
})

test('usedToday / withoutUsed : URLs des fiches du jour retirées des candidats, clés réservées', async () => {
  const { usedToday, withoutUsed } = await import('../scripts/lib/actu-topics.mjs')
  const u = usedToday([{ key: 'k1', fiche: { sources: [{ url: 'https://x/1' }] } }, { key: 'k2', fiche: {} }])
  assert.deepEqual([...u.keys], ['k1', 'k2'])
  assert.deepEqual([...u.urls], ['https://x/1'])
  assert.deepEqual(withoutUsed(candidates(day), u.urls).map(c => c.url), ['https://x/2'])
})

test('usedToday : toutes les URL du groupe (articleUrls), même celles qu’aucun fait ne cite', async () => {
  const { usedToday } = await import('../scripts/lib/actu-topics.mjs')
  const u = usedToday([{ key: 'k1', fiche: { sources: [{ url: 'https://x/1' }], articleUrls: ['https://x/1', 'https://x/3'] } }])
  assert.deepEqual([...u.urls].sort(), ['https://x/1', 'https://x/3'])
})

test('candidates : lang suit la clé qui a fourni le texte (résumé de repli dans une autre langue)', () => {
  const c = candidates({
    'https://x/5': { title: 'T5', source: 'civilnet', lang: 'ru', rubric: 'monde', resumes: { fr: 'FR cinq' } },
    'https://x/6': { title: 'T6', source: 'armenpress', lang: 'fr', rubric: 'monde', resumes: { fr: 'FR six', en: 'EN six' } },
  })
  assert.deepEqual(c.map(x => x.lang), ['fr', 'fr'])
  assert.equal(c[0].text, 'FR cinq')
})

// Décision du 30 nov. 2026 : les sujets arméniens d'abord, équilibrés entre les rubriques, 2 sujets étrangers au plus.
const many = (spec) => {
  const cs = []
  const cl = []
  spec.forEach(([label, rubric, armenie, nSources], i) => {
    const ids = Array.from({ length: nSources }, (_, k) => `${i}-${k}`)
    ids.forEach((id, k) => cs.push(cand(id, `s${k}`, rubric)))
    cl.push({ ids, label, armenie })
  })
  return (opts) => rankTopics(cl, cs, opts).map((t) => t.label)
}
test('rankTopics : un sujet arménien passe avant un sujet étranger plus couvert', () => {
  assert.deepEqual(many([['Trump', 'monde', false, 5], ['Erevan', 'societe', true, 1]])(), ['Erevan', 'Trump'])
})
test('rankTopics : au plus 2 sujets étrangers, même s’il reste de la place', () => {
  assert.deepEqual(many([['M1', 'monde', false, 3], ['M2', 'economie', false, 2], ['M3', 'sports', false, 1], ['A', 'culture', true, 1]])(), ['A', 'M1', 'M2'])
})
test('rankTopics : une rubrique à la fois, la plus couverte d’abord', () => {
  const run = many([['P1', 'politique', true, 5], ['P2', 'politique', true, 4], ['P3', 'politique', true, 3], ['C1', 'culture', true, 2], ['S1', 'sports', true, 1]])
  assert.deepEqual(run(), ['P1', 'C1', 'S1', 'P2', 'P3'])
  assert.deepEqual(run({ max: 3 }), ['P1', 'C1', 'S1'])
})
test('parseClusters : « armenie » du modèle, à défaut déduit des textes', () => {
  const cs = [{ id: 'a1', title: 'Wall Street', text: 'Hausse des indices.' }, { id: 'a2', title: 'Ереван', text: 'В Армении прошли выборы.' }]
  const got = parseClusters(JSON.stringify({ clusters: [{ ids: ['a1'], label: 'Bourse' }, { ids: ['a2'], label: 'Scrutin' }, { ids: ['a2'], label: 'Autre', armenie: false }] }), cs)
  assert.deepEqual(got.map((c) => c.armenie), [false, true, false])
})
test('clusterPrompt demande si le sujet concerne l’Arménie ou la diaspora', () => {
  assert.match(clusterPrompt([]).map((m) => m.content).join(''), /"armenie":true/)
})
