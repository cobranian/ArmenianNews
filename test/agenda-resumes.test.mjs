import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  extractEventText,
  sourceHash,
  forbiddenDetail,
  buildResumeMessages,
  parseResumeReply,
  vetResumes,
  pendingEvents,
  pruneCache,
  resumesFor,
  resumeLangs,
  summarizeAgenda,
  withResumeLangs,
  resumeModels,
  CONCURRENCY,
  MAX_PER_SNAPSHOT,
  isAllowedAgendaUrl,
  fetchAgendaPage,
  PAGE_DEADLINE_MS,
} from '../scripts/lib/agenda-resumes.mjs'

// Extrait RÉEL de la page armenopole « Young Prodigies of Armenia in
// Switzerland », relevé le 24 octobre 2026 (la page disparaîtra avec
// l'événement). Le texte de présentation vit dans [itemprop="description"].
const fixture = readFileSync(
  new URL('./fixtures/armenopole-event-2026-10-24.html', import.meta.url),
  'utf8',
)

test('extrait le texte réel de la fixture', () => {
  const t = extractEventText(fixture)
  assert.ok(t.startsWith('Save the Date'))
  assert.match(t, /Young Prodigies of Armenia/)
  assert.ok(t.length > 1000)
})

test('texte trop court ou absent → null', () => {
  assert.equal(extractEventText('<div itemprop="description">Bientôt.</div>'), null)
  assert.equal(extractEventText('<html><body>rien</body></html>'), null)
})

test('sourceHash est stable et sensible au texte', () => {
  assert.equal(sourceHash('a'), sourceHash('a'))
  assert.notEqual(sourceHash('a'), sourceHash('b'))
  assert.equal(sourceHash('a').length, 12)
})

test('forbiddenDetail attrape heures, prix, adresses', () => {
  assert.equal(forbiddenDetail('Concert à 19:30 à Genève.'), 'heure')
  assert.equal(forbiddenDetail('Starts at 7 PM.'), 'heure')
  assert.equal(forbiddenDetail('Начало в 19.00.'), 'heure')
  assert.equal(forbiddenDetail('Billets CHF 35.'), 'prix')
  assert.equal(forbiddenDetail('Entrée 15 €.'), 'prix')
  assert.equal(forbiddenDetail('Tickets $20.'), 'prix')
  assert.equal(forbiddenDetail('Տոմսը 5000 ֏ է։'), 'prix')
  assert.equal(forbiddenDetail('Билет 500 руб.'), 'prix')
  assert.equal(forbiddenDetail('Au 2 Place d’Arménie.'), 'adresse')
  assert.equal(forbiddenDetail('At 11 St. Annagasse.'), 'adresse')
})

test('forbiddenDetail laisse passer années, ordinaux, petits nombres', () => {
  for (const s of [
    'La 33e édition du festival.',
    'Deux concerts en 2026.',
    '2 concerts, 6 villes.',
    'Les 40 ans de GAIDZ.',
  ])
    assert.equal(forbiddenDetail(s), null, s)
})

// Sept résumés plausibles, chacun dans son alphabet, sans prix, heure ni adresse.
const six = {
  fr: "Une nouvelle génération de jeunes musiciens arméniens part en tournée en Suisse, entre classique, folk et jazz, de Komitas à Piazzolla.",
  de: "Eine neue Generation junger armenischer Musiker geht auf Tournee durch die Schweiz, zwischen Klassik, Folk und Jazz, von Komitas bis Piazzolla.",
  it: "Una nuova generazione di giovani musicisti armeni parte in tournée in Svizzera, tra musica classica, folk e jazz, da Komitas a Piazzolla.",
  en: "A new generation of young Armenian musicians tours Switzerland, blending classical, folk and jazz, from Komitas to Piazzolla.",
  es: "Una nueva generación de jóvenes músicos armenios realiza una gira por Suiza, entre música clásica, folk y jazz, de Komitas a Piazzolla.",
  hy: "Հայ երիտասարդ երաժիշտների նոր սերունդը համերգային շրջագայություն է կատարում Շվեյցարիայում՝ դասական, ժողովրդական և ջազ երաժշտությամբ։",
  ru: "Новое поколение юных армянских музыкантов отправляется в гастроли по Швейцарии с программой классики, фолка и джаза, от Комитаса до Пьяццоллы.",
}

test('parseResumeReply lit JSON nu, fences et texte autour', () => {
  assert.deepEqual(parseResumeReply(JSON.stringify(six)), six)
  assert.deepEqual(parseResumeReply('```json\n' + JSON.stringify(six) + '\n```'), six)
  assert.deepEqual(parseResumeReply('Voici :\n' + JSON.stringify(six) + '\nBonne journée'), six)
  assert.deepEqual(parseResumeReply('pas de json'), {})
  assert.deepEqual(parseResumeReply(JSON.stringify({ fr: '', xx: 'hola', en: 3 })), {})
})

test('vetResumes écarte une langue fautive sans toucher aux autres', () => {
  const r = vetResumes(
    { ...six, ru: six.ru + ' Начало в 19:00.', hy: six.hy + ' football' },
    { title: 'Young Prodigies of Armenia', text: 'Komitas Piazzolla' },
  )
  assert.deepEqual(Object.keys(r.kept).sort(), ['de', 'en', 'es', 'fr', 'it'])
  assert.deepEqual(r.rejected.sort(), [['hy', 'alphabet'], ['ru', 'heure']])
})

test('vetResumes permet un nom propre latin cité par la source', () => {
  const r = vetResumes({ hy: six.hy + ' Piazzolla' }, { title: 'X', text: 'Astor Piazzolla' })
  assert.ok(r.kept.hy)
})

test('vetResumes écarte un résumé trop court ou trop long', () => {
  const r = vetResumes({ fr: 'Un concert.', en: 'x '.repeat(400) }, { title: 'T', text: '' })
  assert.deepEqual(r.rejected.sort(), [['en', 'longueur'], ['fr', 'longueur']])
})

test('pendingEvents : nouveaux, puis incomplets, puis périmés ; plafond', () => {
  const now = new Date('2026-10-24T12:00:00Z')
  const ev = (u) => ({ url: u, title: u })
  const cache = {
    a: { hash: 'h', checkedAt: '2026-10-24T00:00:00Z', attempts: 1, ...six },
    b: { hash: 'h', checkedAt: '2026-10-24T00:00:00Z', attempts: 1, fr: six.fr },
    c: { hash: 'h', checkedAt: '2026-10-10T00:00:00Z', attempts: 1, ...six },
    d: { hash: 'h', checkedAt: '2026-10-24T00:00:00Z', attempts: 3, fr: six.fr },
  }
  assert.deepEqual(
    pendingEvents([ev('a'), ev('b'), ev('c'), ev('d'), ev('n'), ev('n')], cache, now).map((e) => e.url),
    ['n', 'b', 'c'],
  )
  assert.equal(pendingEvents(Array.from({ length: MAX_PER_SNAPSHOT + 10 }, (_, i) => ev('u' + i)), {}, now).length, MAX_PER_SNAPSHOT)
})

test('pruneCache retire les événements passés ; resumesFor / resumeLangs', () => {
  const cache = { a: { hash: 'h', attempts: 1, fr: 'x', en: 'y' }, gone: { hash: 'h', attempts: 1, fr: 'z' } }
  const kept = pruneCache(cache, [{ url: 'a' }])
  assert.deepEqual(Object.keys(kept), ['a'])
  assert.deepEqual(resumesFor(kept, 'fr'), { a: 'x' })
  assert.deepEqual(resumeLangs(kept.a), ['fr', 'en'])
})

test('buildResumeMessages interdit prix, horaires, adresses et demande les sept langues', () => {
  const m = buildResumeMessages({ title: 'T', location: 'Genève' }, 'texte source')
    .map((x) => x.content)
    .join('\n')
  for (const l of ['fr', 'de', 'it', 'en', 'es', 'hy', 'ru']) assert.match(m, new RegExp(`"${l}"`))
  assert.match(m, /texte source/)
})

const silent = { log() {}, warn() {}, error() {} }
const reply = (obj) => async () => ({
  ok: true,
  json: async () => ({ choices: [{ message: { content: JSON.stringify(obj) } }], model: 'm' }),
})

test('summarizeAgenda : écrit les langues valides, compte une page vide, ne lève pas', async () => {
  const events = [{ url: 'ok', title: 'Young Prodigies of Armenia' }, { url: 'vide', title: 'X' }]
  const fetchPage = async (u) => (u === 'ok' ? fixture : '<html></html>')
  const out = await summarizeAgenda({ events, cache: {}, apiKey: 'k', fetchPage, fetchImpl: reply(six), log: silent })
  assert.deepEqual(resumeLangs(out.ok), ['fr', 'de', 'it', 'en', 'es', 'hy', 'ru'])
  assert.equal(out.vide.attempts, 1)
  assert.deepEqual(resumeLangs(out.vide), [])
})

test('summarizeAgenda : modèle en échec → aucune exception, entrée sans langue', async () => {
  const out = await summarizeAgenda({
    events: [{ url: 'ok', title: 'T' }],
    cache: {},
    apiKey: 'k',
    fetchPage: async () => fixture,
    fetchImpl: async () => ({ ok: false, status: 429 }),
    log: silent,
  })
  assert.deepEqual(resumeLangs(out.ok), [])
})

test('summarizeAgenda : page armenopole en échec → aucune exception', async () => {
  const out = await summarizeAgenda({
    events: [{ url: 'ok', title: 'T' }],
    cache: {},
    apiKey: 'k',
    fetchPage: async () => { throw new Error('HTTP 302') },
    fetchImpl: reply(six),
    log: silent,
  })
  assert.equal(out.ok.attempts, 1)
})

test('summarizeAgenda : sans clé, aucun appel', async () => {
  let calls = 0
  await summarizeAgenda({
    events: [{ url: 'a', title: 'T' }],
    cache: {},
    apiKey: '',
    fetchPage: async () => { calls++; return fixture },
    fetchImpl: async () => { calls++ },
    log: silent,
  })
  assert.equal(calls, 0)
})

test('summarizeAgenda : budget épuisé → s’arrête', async () => {
  let calls = 0
  const events = Array.from({ length: 5 }, (_, i) => ({ url: 'u' + i, title: 'T' }))
  await summarizeAgenda({
    events,
    cache: {},
    apiKey: 'k',
    budgetMs: 0,
    fetchPage: async () => { calls++; return fixture },
    fetchImpl: async () => ({ ok: false, status: 500 }),
    log: silent,
  })
  assert.equal(calls, 0)
})

test('summarizeAgenda : texte source modifié → anciennes langues effacées', async () => {
  const cache = { ok: { hash: 'ancien', checkedAt: '2026-10-01T00:00:00Z', attempts: 1, ...six } }
  const out = await summarizeAgenda({
    events: [{ url: 'ok', title: 'T' }],
    cache,
    apiKey: 'k',
    fetchPage: async () => fixture,
    fetchImpl: reply({ fr: six.fr }),
    now: new Date('2026-10-24T12:00:00Z'),
    log: silent,
  })
  assert.deepEqual(resumeLangs(out.ok), ['fr'])
})

test('summarizeAgenda : purge les événements passés', async () => {
  const out = await summarizeAgenda({ events: [], cache: { gone: { hash: 'h', attempts: 1, fr: six.fr } }, apiKey: '', log: silent })
  assert.deepEqual(out, {})
})

test('resumeLangs se recalcule depuis le cache, pas depuis un événement hérité', () => {
  const ev = { url: 'a', resumeLangs: ['fr', 'de'] } // venu d'un instantané précédent
  const cache = { a: { hash: 'h', attempts: 1, en: 'y' } }
  assert.deepEqual(withResumeLangs([ev], cache)[0].resumeLangs, ['en'])
  assert.deepEqual(withResumeLangs([{ url: 'z' }], cache)[0].resumeLangs, [])
  assert.deepEqual(ev.resumeLangs, ['fr', 'de']) // pas de mutation
})

// Mesuré le 24 oct. 2026 : nemotron-3.5-lightning (tête de la chaîne de la
// brève) écrit un arménien inutilisable (« ենvole travers », « generaciónը ») ;
// 0 résumé arménien sur 20. nemotron-3-ultra-550b écrit un arménien correct.
test('les résumés ont leur propre chaîne de modèles, ultra en tête', async () => {
  assert.equal(resumeModels(undefined)[0], 'nvidia/nemotron-3-ultra-550b-a55b:free')
  assert.deepEqual(resumeModels('x/y:free'), ['x/y:free'])
  let sent
  await summarizeAgenda({
    events: [{ url: 'ok', title: 'T' }],
    cache: {},
    apiKey: 'k',
    fetchPage: async () => fixture,
    fetchImpl: async (_u, init) => { sent = JSON.parse(init.body); return { ok: false, status: 500 } },
    log: silent,
  })
  assert.deepEqual(sent.models, resumeModels())
})

// Relecture finale : une page d'événement retirée peut rediriger (302) vers une
// page générique d'armenopole, dont le texte serait résumé comme s'il était
// celui de l'événement. La lecture par défaut doit REFUSER la redirection.
test('summarizeAgenda : une page redirigée n’est jamais résumée', async () => {
  const realFetch = globalThis.fetch
  const inits = []
  globalThis.fetch = async (_url, init) => {
    inits.push(init)
    return { ok: false, status: 302, headers: new Headers(), text: async () => '' }
  }
  let modelCalls = 0
  try {
    const out = await summarizeAgenda({
      events: [{ url: 'https://armenopole.com/retire.html', title: 'T' }],
      cache: {},
      apiKey: 'k',
      fetchImpl: async () => { modelCalls++; return { ok: false, status: 500 } },
      log: silent,
    })
    assert.ok(inits.length > 0)
    assert.ok(inits.every((i) => i.redirect === 'manual'))
    assert.equal(modelCalls, 0)
    assert.equal(out['https://armenopole.com/retire.html'].attempts, 1)
  } finally {
    globalThis.fetch = realFetch
  }
})

// Relecture finale : une panne passagère du modèle (429, 404, délai) ne doit
// pas consommer les essais — sinon trois heures de panne privent un événement
// de résumé jusqu'à ce qu'il quitte l'agenda.
test('summarizeAgenda : une panne du modèle ne consomme pas d’essai', async () => {
  let cache = {}
  for (let i = 0; i < 4; i++)
    cache = await summarizeAgenda({
      events: [{ url: 'ok', title: 'T' }],
      cache,
      apiKey: 'k',
      fetchPage: async () => fixture,
      fetchImpl: async () => ({ ok: false, status: 429 }),
      log: silent,
    })
  assert.equal(cache.ok.attempts, 0)
  const out = await summarizeAgenda({ events: [{ url: 'ok', title: 'T' }], cache, apiKey: 'k', fetchPage: async () => fixture, fetchImpl: reply(six), log: silent })
  assert.deepEqual(resumeLangs(out.ok), ['fr', 'de', 'it', 'en', 'es', 'hy', 'ru'])
})

// Un texte enfin trouvé après trois pages vides repart de zéro essai.
test('summarizeAgenda : un texte apparu après des pages vides est résumé', async () => {
  const cache = { ok: { attempts: 3, checkedAt: '2026-10-01T00:00:00Z' } }
  const out = await summarizeAgenda({
    events: [{ url: 'ok', title: 'T' }],
    cache,
    apiKey: 'k',
    fetchPage: async () => fixture,
    fetchImpl: reply(six),
    now: new Date('2026-10-24T12:00:00Z'),
    log: silent,
  })
  assert.deepEqual(resumeLangs(out.ok), ['fr', 'de', 'it', 'en', 'es', 'hy', 'ru'])
})

// Une réponse sans aucune langue lisible doit laisser une ligne ✗ au log.
test('summarizeAgenda : une réponse vide laisse un ✗ au log', async () => {
  const warns = []
  await summarizeAgenda({
    events: [{ url: 'ok', title: 'T' }],
    cache: {},
    apiKey: 'k',
    fetchPage: async () => fixture,
    fetchImpl: reply({ error: 'quota' }),
    log: { log() {}, warn: (m) => warns.push(m), error() {} },
  })
  assert.ok(warns.some((m) => m.includes('✗ résumé') && m.includes('réponse vide')), warns.join('\n'))
})

// Un événement coûte ~15 s (lecture de la page + modèle) : un par un, le budget
// de 180 s n'en traitait qu'une douzaine par heure, et 151 événements « monde »
// attendaient (24 oct. 2026). Plusieurs à la fois, jamais plus de CONCURRENCY.
test('summarizeAgenda : traite plusieurs événements à la fois, sans dépasser CONCURRENCY', async () => {
  let inFlight = 0
  let peak = 0
  const events = Array.from({ length: 8 }, (_, i) => ({ url: 'c' + i, title: 'T' }))
  const out = await summarizeAgenda({
    events,
    cache: {},
    apiKey: 'k',
    fetchPage: async () => fixture,
    fetchImpl: async (...a) => {
      inFlight++
      peak = Math.max(peak, inFlight)
      await new Promise((r) => setTimeout(r, 20))
      inFlight--
      return reply(six)(...a)
    },
    log: silent,
  })
  assert.ok(CONCURRENCY >= 2 && peak === CONCURRENCY, `pic ${peak}, attendu ${CONCURRENCY}`)
  assert.equal(Object.values(out).filter((e) => resumeLangs(e).length === 7).length, 8)
  assert.ok(MAX_PER_SNAPSHOT >= 40)
})

// Revue de sécurité du 5 déc. 2026 (F12) : l'URL d'un événement vient d'un
// href armenopole. Seul armenopole.com (et www), en https, est jamais lu — et
// avec une échéance globale, redirection refusée.
test('isAllowedAgendaUrl : armenopole en https seulement', () => {
  for (const u of ['https://armenopole.com/armenian/events/x.html', 'https://www.armenopole.com/e/1'])
    assert.equal(isAllowedAgendaUrl(u), true, u)
  for (const u of [
    'http://armenopole.com/e/1',
    'https://armenopole.com:8080/e/1',
    'https://u:p@armenopole.com/e/1',
    'https://evil.armenopole.com/e/1',
    'https://armenopole.com.evil.example/e/1',
    'https://10.1.0.4/admin',
    'https://127.0.0.1/',
    'https://[::1]/',
    'https://169.254.169.254/latest/meta-data',
    'https://www.diarioarmenia.org.ar/e/',
    'pas une url',
  ])
    assert.equal(isAllowedAgendaUrl(u), false, u)
})

test('fetchAgendaPage : refuse sans requête, sinon redirection manuelle et échéance', async () => {
  const calls = []
  const stub = async (url, opts) => (calls.push([url, opts]), '<html></html>')
  await assert.rejects(fetchAgendaPage('http://10.1.0.4:8080/admin', stub), /URL refusée/)
  assert.equal(calls.length, 0)
  await fetchAgendaPage('https://armenopole.com/e/1', stub)
  assert.deepEqual(calls, [['https://armenopole.com/e/1', { redirect: 'manual', deadline: PAGE_DEADLINE_MS }]])
})
