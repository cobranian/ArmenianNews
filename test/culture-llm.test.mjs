import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  chat, chatDraft, chatResilient, isUnavailable, isKeyRefused, explain, llmConfig, DEFAULT_BASE_URL, DEFAULT_MODEL,
  CULTURE_FALLBACK_MODELS, OPENROUTER_BASE_URL, resetFreeKeyState, geminiKeyCounts, CLAUDE_BASE_URL, CLAUDE_TRANSLATE_MODEL, chatTranslate, chatClaudeFirst,
} from '../scripts/lib/culture-llm.mjs'

const fake = (status, body, seen = {}) => async (url, init) => {
  seen.url = url; seen.init = init
  return { ok: status === 200, status, json: async () => body }
}

test('llmConfig : défauts Gemini, surcharges, clé dédiée prioritaire', () => {
  assert.deepEqual(llmConfig({ GEMINI_API_KEY: 'g' }), { baseUrl: DEFAULT_BASE_URL, model: DEFAULT_MODEL, apiKey: 'g' })
  assert.deepEqual(
    llmConfig({ ARTICLES_BASE_URL: 'https://openrouter.ai/api/v1', ARTICLES_MODEL: 'x', ARTICLES_API_KEY: 'a', GEMINI_API_KEY: 'g' }),
    { baseUrl: 'https://openrouter.ai/api/v1', model: 'x', apiKey: 'a' },
  )
})

test('llmConfig : pointé sur OpenRouter, la clé OpenRouter est prise, jamais la clé Gemini', () => {
  const env = { ARTICLES_BASE_URL: 'https://openrouter.ai/api/v1', OPENROUTER_API_KEY: 'o', GEMINI_API_KEY: 'g' }
  assert.equal(llmConfig(env).apiKey, 'o')
  assert.equal(llmConfig({ ...env, OPENROUTER_API_KEY: '' }).apiKey, '')
  assert.equal(llmConfig({ OPENROUTER_API_KEY: 'o', GEMINI_API_KEY: 'g' }).apiKey, 'g')
})

test('llmConfig : un point d’accès tiers ne reçoit jamais une clé de fournisseur', () => {
  const env = { GEMINI_API_KEY: 'g', OPENROUTER_API_KEY: 'o' }
  assert.equal(llmConfig({ ...env, ARTICLES_BASE_URL: 'https://api.anthropic.com/v1/' }).apiKey, '')
  assert.equal(llmConfig({ ...env, ARTICLES_BASE_URL: 'https://passerelle.example/openrouter.ai/v1' }).apiKey, '')
  assert.equal(llmConfig({ ...env, ARTICLES_BASE_URL: 'https://openrouter.ai.example/api/v1' }).apiKey, '')
  assert.equal(llmConfig({ ...env, ARTICLES_BASE_URL: 'https://api.anthropic.com/v1/', ARTICLES_API_KEY: 'a' }).apiKey, 'a')
  assert.equal(llmConfig({ ...env, ARTICLES_BASE_URL: DEFAULT_BASE_URL }).apiKey, 'g')
})

test('chat : URL composée, en-têtes, modèle réellement servi', async () => {
  const seen = {}
  const r = await chat({
    messages: [{ role: 'user', content: 'x' }], baseUrl: 'https://h/v1beta/openai', model: 'm', apiKey: 'k',
    fetchImpl: fake(200, { model: 'm-002', choices: [{ message: { content: 'ok' } }] }, seen),
  })
  assert.deepEqual(r, { text: 'ok', model: 'm-002' })
  assert.equal(seen.url, 'https://h/v1beta/openai/chat/completions')
  assert.equal(seen.init.headers.Authorization, 'Bearer k')
  assert.equal(JSON.parse(seen.init.body).model, 'm')
})

test('chat : 429, réponse vide, clé absente → erreur sans la clé', async () => {
  const args = { messages: [], baseUrl: 'https://h/', model: 'm', apiKey: 'SECRET' }
  await assert.rejects(chat({ ...args, fetchImpl: fake(429, {}) }), (e) => /HTTP 429/.test(e.message) && !e.message.includes('SECRET'))
  await assert.rejects(chat({ ...args, fetchImpl: fake(200, { choices: [{ message: { content: ' ' } }] }) }), /vide/)
  await assert.rejects(chat({ ...args, apiKey: '' }), /clé API absente/)
})

const httpErr = (status) => Object.assign(new Error(`HTTP ${status} (m)`), { status })

test('isUnavailable : 402/429/404/503/timeout oui, 401/400/réponse vide non', () => {
  for (const s of [402, 429, 404, 503, 500]) assert.equal(isUnavailable(httpErr(s)), true, String(s))
  assert.equal(isUnavailable(Object.assign(new Error('t'), { name: 'TimeoutError' })), true)
  assert.equal(isUnavailable(Object.assign(new Error('a'), { name: 'AbortError' })), true)
  for (const s of [400, 401, 403]) assert.equal(isUnavailable(httpErr(s)), false, String(s))
  assert.equal(isUnavailable(new Error('réponse vide (m)')), false)
  // Panne réseau, sans statut HTTP : undici lève TypeError « fetch failed ».
  assert.equal(isUnavailable(new TypeError('fetch failed')), true)
  for (const code of ['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN'])
    assert.equal(isUnavailable(Object.assign(new Error('x'), { cause: { code } })), true, code)
  assert.equal(isUnavailable(Object.assign(new Error('x'), { cause: { code: 'ERR_INVALID_URL' } })), false)
  assert.equal(isUnavailable(new TypeError('x is not a function')), false, 'un bug n’est pas une panne')
})

test('chat : l’erreur HTTP porte status', async () => {
  await assert.rejects(
    chat({ messages: [], baseUrl: 'https://h/', model: 'm', apiKey: 'k', fetchImpl: fake(503, {}) }),
    (e) => e.status === 503,
  )
})

test('CULTURE_FALLBACK_MODELS : ids :free sur OpenRouter', () => {
  assert.deepEqual(CULTURE_FALLBACK_MODELS, [
    'nvidia/nemotron-3.5-super-vl:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-31b-it:free',
  ])
  for (const m of CULTURE_FALLBACK_MODELS) assert.match(m, /:free$/, `${m} consommerait des crédits`)
  assert.equal(OPENROUTER_BASE_URL, 'https://openrouter.ai/api/v1/')
})

// Faux serveur : Gemini répond `geminiStatus`, OpenRouter sert le modèle demandé.
const router = (geminiStatus, calls = []) => async (url, init) => {
  const model = JSON.parse(init.body).model
  calls.push({ url, auth: init.headers.Authorization, model })
  if (url.includes('openrouter.ai')) {
    return { ok: true, status: 200, json: async () => ({ model, choices: [{ message: { content: 'repli' } }] }) }
  }
  return { ok: geminiStatus === 200, status: geminiStatus, json: async () => ({ choices: [{ message: { content: 'gemini' } }] }) }
}
const messages = [{ role: 'user', content: 'x' }]

test('chatDraft : Gemini 429 → premier repli OpenRouter avec la clé OpenRouter', async () => {
  const calls = []
  const r = await chatDraft({
    messages, env: { GEMINI_API_KEY: 'G_KEY', OPENROUTER_API_KEY: 'OR_KEY' }, fetchImpl: router(429, calls),
  })
  assert.equal(r.text, 'repli')
  assert.equal(r.model, CULTURE_FALLBACK_MODELS[0])
  assert.equal(r.fellBack, true)
  assert.equal(r.primaryError.status, 429)
  assert.equal(calls.length, 2)
  assert.match(calls[0].url, /generativelanguage/)
  assert.equal(calls[1].auth, 'Bearer OR_KEY')
  assert.match(calls[1].url, /^https:\/\/openrouter\.ai\/api\/v1\/chat\/completions$/)
})

// Le cas réel du 2 nov. 2026 : crédit prépayé Gemini à zéro.
test('chatDraft : Gemini 402 (crédit épuisé) → repli OpenRouter', async () => {
  const calls = []
  const r = await chatDraft({ messages, env: { GEMINI_API_KEY: 'G', OPENROUTER_API_KEY: 'OR' }, fetchImpl: router(402, calls) })
  assert.equal(r.fellBack, true)
  assert.equal(r.primaryError.status, 402)
})

test('chat : raisonnement coupé sur OpenRouter, jamais envoyé à Gemini', async () => {
  const seen = {}
  const ok = { choices: [{ message: { content: 'ok' } }] }
  await chat({ messages, baseUrl: OPENROUTER_BASE_URL, model: 'm', apiKey: 'k', fetchImpl: fake(200, ok, seen) })
  assert.deepEqual(JSON.parse(seen.init.body).reasoning, { enabled: false })
  await chat({ messages, baseUrl: DEFAULT_BASE_URL, model: 'm', apiKey: 'k', fetchImpl: fake(200, ok, seen) })
  assert.equal('reasoning' in JSON.parse(seen.init.body), false)
})

test('chatDraft : Gemini disponible → pas de repli', async () => {
  const r = await chatDraft({ messages, env: { GEMINI_API_KEY: 'G' }, fetchImpl: router(200) })
  assert.deepEqual(r, { text: 'gemini', model: DEFAULT_MODEL, fellBack: false, primaryError: null })
})

// Clé Gemini révoquée ou facturation coupée : le secours est un AUTRE
// fournisseur, avec sa propre clé — il peut répondre.
test('chatDraft : Gemini 401/403 → repli chez OpenRouter', async () => {
  for (const status of [401, 403]) {
    const r = await chatDraft({ messages, env: { GEMINI_API_KEY: 'G', OPENROUTER_API_KEY: 'OR' }, fetchImpl: router(status) })
    assert.equal(r.fellBack, true, String(status))
    assert.equal(r.primaryError.status, status)
  }
})

test('chatDraft : 401 quand le principal EST OpenRouter → rejette sans repli', async () => {
  const calls = []
  const fetchImpl = async (url) => {
    calls.push(url)
    return { ok: false, status: 401, json: async () => ({}) }
  }
  await assert.rejects(
    chatDraft({ messages, env: { ARTICLES_BASE_URL: OPENROUTER_BASE_URL, OPENROUTER_API_KEY: 'OR' }, fetchImpl }),
    (e) => e.status === 401,
  )
  assert.equal(calls.length, 1)
})

test('chatDraft : 400 (requête fautive) → rejette sans repli', async () => {
  const calls = []
  await assert.rejects(
    chatDraft({ messages, env: { GEMINI_API_KEY: 'G', OPENROUTER_API_KEY: 'OR' }, fetchImpl: router(400, calls) }),
    (e) => e.status === 400,
  )
  assert.equal(calls.length, 1)
})

test('chatResilient : sticky — après un repli, les appels suivants vont droit au secours', async () => {
  const calls = []
  const env = { GEMINI_API_KEY: 'G', OPENROUTER_API_KEY: 'OR' }
  const sticky = {}
  const a = await chatResilient({ messages, env, fetchImpl: router(402, calls), sticky })
  const b = await chatResilient({ messages, env, fetchImpl: router(402, calls), sticky })
  assert.equal(sticky.model, CULTURE_FALLBACK_MODELS[0])
  assert.equal(a.model, b.model, 'le même modèle pour toutes les langues')
  assert.equal(b.primaryError.status, 402)
  assert.equal(calls.filter((c) => c.url.includes('generativelanguage')).length, 1, 'Gemini mort n’est plus réessayé')
})

test('chatResilient : tout tombe → l’erreur porte la cause du PRINCIPAL', async () => {
  const fetchImpl = async (url) => ({ ok: false, status: url.includes('openrouter') ? 429 : 402, json: async () => ({}) })
  await assert.rejects(
    chatResilient({ messages, env: { GEMINI_API_KEY: 'G', OPENROUTER_API_KEY: 'OR' }, fetchImpl }),
    (e) => e.status === 429 && e.primaryError?.status === 402,
  )
})

test('explain : un 402 dit qu’il faut payer, pas « indisponible »', () => {
  assert.match(explain(httpErr(402)), /crédit épuisé.*recharg/)
  assert.match(explain(httpErr(401)), /clé refusée/)
  assert.match(explain(httpErr(403)), /clé refusée/)
  assert.match(explain(httpErr(429)), /quota/)
  assert.match(explain(httpErr(404)), /retiré/)
  assert.match(explain(httpErr(503)), /panne/)
  assert.equal(isKeyRefused(httpErr(403)), true)
  assert.equal(isKeyRefused(httpErr(402)), false)
})

test('chatDraft : sans OPENROUTER_API_KEY → rejette l’erreur Gemini', async () => {
  const calls = []
  await assert.rejects(
    chatDraft({ messages, env: { GEMINI_API_KEY: 'G' }, fetchImpl: router(429, calls) }),
    (e) => e.status === 429,
  )
  assert.equal(calls.length, 1)
})

test('chatDraft : replis indisponibles → suivant ; tout échoue → dernière erreur', async () => {
  const calls = []
  const f = async (url, init) => {
    const model = JSON.parse(init.body).model
    calls.push(model)
    if (!url.includes('openrouter.ai') || model !== CULTURE_FALLBACK_MODELS.at(-1)) return { ok: false, status: 404, json: async () => ({}) }
    return { ok: true, status: 200, json: async () => ({ model, choices: [{ message: { content: 'deux' } }] }) }
  }
  const env = { GEMINI_API_KEY: 'G', OPENROUTER_API_KEY: 'OR' }
  const r = await chatDraft({ messages, env, fetchImpl: f })
  assert.equal(r.model, CULTURE_FALLBACK_MODELS.at(-1))
  assert.deepEqual(calls.slice(1), CULTURE_FALLBACK_MODELS)
  const down = async () => ({ ok: false, status: 429, json: async () => ({}) })
  await assert.rejects(chatDraft({ messages, env, fetchImpl: down }), (e) => e.status === 429 && /google\/gemma/.test(e.message))
})

test('chat : réponse vide → empty, finish_reason dans le message', async () => {
  const args = { messages: [], baseUrl: 'https://h/', model: 'm', apiKey: 'k' }
  await assert.rejects(
    chat({ ...args, fetchImpl: fake(200, { choices: [{ message: { content: null }, finish_reason: 'content_filter' }] }) }),
    (e) => e.empty === true && /finish_reason=content_filter/.test(e.message),
  )
})

test('chatDraft : Gemini rend une réponse vide → repli OpenRouter', async () => {
  const calls = []
  const f = async (url, init) => {
    const model = JSON.parse(init.body).model
    calls.push(url)
    if (!url.includes('openrouter.ai')) return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '' }, finish_reason: 'stop' }] }) }
    return { ok: true, status: 200, json: async () => ({ model, choices: [{ message: { content: 'repli' } }] }) }
  }
  const r = await chatDraft({ messages, env: { GEMINI_API_KEY: 'G', OPENROUTER_API_KEY: 'OR' }, fetchImpl: f })
  assert.deepEqual({ ...r, primaryError: undefined }, { text: 'repli', model: CULTURE_FALLBACK_MODELS[0], fellBack: true, primaryError: undefined })
  assert.equal(r.primaryError.empty, true)
  assert.equal(calls.length, 2)
})

test('culture-translate n’importe pas chatDraft (traduction : Gemini seul)', async () => {
  const src = await readFile(new URL('../scripts/culture-translate.mjs', import.meta.url), 'utf-8')
  assert.doesNotMatch(src, /chatDraft/)
})

// --- Clé Gemini gratuite d'abord, payante en débordement (spec du 21 déc. 2026).
// `byKey` : un faux serveur qui répond selon la clé reçue. Une valeur est un
// statut, ou un corps complet pour un 200.
const OK = { model: 'm', choices: [{ message: { content: 'ok' } }] }
const byKey = (table, calls = []) => async (url, init) => {
  const auth = init.headers.Authorization
  calls.push({ url, auth, body: init.body })
  const r = table[auth.replace('Bearer ', '')]
  const status = typeof r === 'number' ? r : (r.status ?? 200)
  return { ok: status === 200, status, json: async () => (typeof r === 'number' ? {} : (r.body ?? r)), text: async () => r.raw ?? '' }
}
const two = { messages, baseUrl: DEFAULT_BASE_URL, model: 'm', apiKey: 'FREE_K', paidKey: 'PAID_K' }

test('llmConfig : clé gratuite d’abord, payante en paidKey', () => {
  assert.deepEqual(llmConfig({ GEMINI_FREE_API_KEY: 'f', GEMINI_API_KEY: 'g' }),
    { baseUrl: DEFAULT_BASE_URL, model: DEFAULT_MODEL, apiKey: 'f', paidKey: 'g' })
  assert.deepEqual(llmConfig({ GEMINI_FREE_API_KEY: 'f' }), { baseUrl: DEFAULT_BASE_URL, model: DEFAULT_MODEL, apiKey: 'f' })
})

test('llmConfig : hors Gemini ou clé dédiée, jamais de clé gratuite ni de paidKey', () => {
  const env = { GEMINI_FREE_API_KEY: 'f', GEMINI_API_KEY: 'g', OPENROUTER_API_KEY: 'o' }
  for (const extra of [{ ARTICLES_BASE_URL: 'https://openrouter.ai/api/v1' }, { ARTICLES_BASE_URL: 'https://tiers.example/v1' }, { ARTICLES_API_KEY: 'a' }]) {
    const c = llmConfig({ ...env, ...extra })
    assert.ok(!('paidKey' in c) && c.apiKey !== 'f', JSON.stringify(extra))
  }
})

test('chat : gratuite 429 → un essai payant, même requête, key: paid', async () => {
  resetFreeKeyState()
  const calls = []
  const r = await chat({ ...two, fetchImpl: byKey({ FREE_K: 429, PAID_K: OK }, calls) })
  assert.deepEqual(r, { text: 'ok', model: 'm', key: 'paid' })
  assert.deepEqual(calls.map((c) => c.auth), ['Bearer FREE_K', 'Bearer PAID_K'])
  assert.equal(calls[0].body, calls[1].body)
  assert.equal(calls[0].url, calls[1].url)
})

test('chat : gratuite refusée (401, 403, API_KEY_INVALID) → payante', async () => {
  for (const refus of [401, 403, { status: 400, raw: 'API_KEY_INVALID' }]) {
    resetFreeKeyState()
    const r = await chat({ ...two, fetchImpl: byKey({ FREE_K: refus, PAID_K: OK }) })
    assert.equal(r.key, 'paid', JSON.stringify(refus))
  }
})

test('chat : après un refus, les appels suivants vont droit à la payante', async () => {
  resetFreeKeyState()
  const calls = []
  const fetchImpl = byKey({ FREE_K: 429, PAID_K: OK }, calls)
  await chat({ ...two, fetchImpl })
  calls.length = 0
  const r = await chat({ ...two, fetchImpl })
  assert.equal(r.key, 'paid')
  assert.deepEqual(calls.map((c) => c.auth), ['Bearer PAID_K'])
})

test('chat : gratuite OK → key: free, un seul appel', async () => {
  resetFreeKeyState()
  const calls = []
  const r = await chat({ ...two, fetchImpl: byKey({ FREE_K: OK, PAID_K: 500 }, calls) })
  assert.deepEqual(r, { text: 'ok', model: 'm', key: 'free' })
  assert.equal(calls.length, 1)
})

test('chat : gratuite 429 puis payante 429 → erreur status 429, sans aucune clé dans le message', async () => {
  resetFreeKeyState()
  await assert.rejects(chat({ ...two, fetchImpl: byKey({ FREE_K: 403, PAID_K: 429 }) }),
    (e) => e.status === 429 && !/FREE_K|PAID_K/.test(e.message))
})

test('chat : réponse vide sur la gratuite → empty, pas d’essai payant', async () => {
  resetFreeKeyState()
  const calls = []
  await assert.rejects(chat({ ...two, fetchImpl: byKey({ FREE_K: { choices: [{ message: { content: ' ' } }] }, PAID_K: OK }, calls) }), (e) => e.empty === true)
  assert.equal(calls.length, 1)
})

// Mesuré le 21 déc. 2026 : la clé gratuite rend 503 « high demand » sur
// Gemini 3.8 Flash à CHAQUE essai (12 sur 12) pendant que la payante répond.
// L'offre gratuite passe après les clients payants : un 5xx gratuit n'est pas
// une panne du service.
test('chat : gratuite 503 → payante, et la gratuite est écartée 60 s', async () => {
  resetFreeKeyState()
  let t = 0
  const now = () => t
  const calls = []
  const fetchImpl = byKey({ FREE_K: 503, PAID_K: OK }, calls)
  assert.equal((await chat({ ...two, now, fetchImpl })).key, 'paid')
  assert.equal((await chat({ ...two, now, fetchImpl })).key, 'paid')
  assert.deepEqual(calls.map((c) => c.auth), ['Bearer FREE_K', 'Bearer PAID_K', 'Bearer PAID_K'])
  t += 61_000
  assert.equal((await chat({ ...two, now, fetchImpl: byKey({ FREE_K: OK, PAID_K: OK }) })).key, 'free')
})

test('chat : gratuite hors délai (sans statut) → pas d’essai payant, le budget de l’appelant n’est pas doublé', async () => {
  resetFreeKeyState()
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push(init.headers.Authorization)
    throw Object.assign(new Error('délai'), { name: 'TimeoutError' })
  }
  await assert.rejects(chat({ ...two, fetchImpl }), (e) => e.name === 'TimeoutError')
  assert.equal(calls.length, 1)
})

test('chatResilient : gratuite 429 + payante 429 → repli OpenRouter', async () => {
  resetFreeKeyState()
  const calls = []
  const r = await chatResilient({
    messages, env: { GEMINI_FREE_API_KEY: 'FREE_K', GEMINI_API_KEY: 'PAID_K', OPENROUTER_API_KEY: 'OR_K' },
    fetchImpl: byKey({ FREE_K: 429, PAID_K: 429, OR_K: OK }, calls),
  })
  assert.equal(r.fellBack, true)
  assert.equal(r.primaryError.status, 429)
  assert.deepEqual(calls.map((c) => c.auth), ['Bearer FREE_K', 'Bearer PAID_K', 'Bearer OR_K'])
})

// Un workflow qui porterait la clé payante sans la gratuite paierait tout,
// en silence. video.yml (voix, TTS) reste sur la seule clé payante.
test('tout workflow de texte qui porte GEMINI_API_KEY porte aussi GEMINI_FREE_API_KEY', async () => {
  const { readdir } = await import('node:fs/promises')
  const dir = new URL('../.github/workflows/', import.meta.url)
  const files = (await readdir(dir)).filter((f) => f.endsWith('.yml') && f !== 'video.yml')
  let seen = 0
  for (const f of files) {
    const yml = await readFile(new URL(f, dir), 'utf8')
    const paid = yml.split('GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}').length - 1
    const free = yml.split('GEMINI_FREE_API_KEY: ${{ secrets.GEMINI_FREE_API_KEY }}').length - 1
    assert.equal(free, paid, f)
    seen += paid
  }
  assert.ok(seen >= 8, 'les workflows de texte ont disparu ?')
})

// --- Relecture du 21 déc. 2026 : trois défauts corrigés.
test('chat : un 429 gratuit n’écarte la clé gratuite que 60 s (quota à la minute)', async () => {
  resetFreeKeyState()
  let t = 1_000_000
  const now = () => t
  const calls = []
  await chat({ ...two, now, fetchImpl: byKey({ FREE_K: 429, PAID_K: OK }) })
  t += 59_000
  assert.equal((await chat({ ...two, now, fetchImpl: byKey({ FREE_K: OK, PAID_K: OK }, calls) })).key, 'paid')
  t += 2_000
  assert.equal((await chat({ ...two, now, fetchImpl: byKey({ FREE_K: OK, PAID_K: OK }, calls) })).key, 'free')
})

test('chat : une clé gratuite refusée (401) reste écartée tout le processus', async () => {
  resetFreeKeyState()
  let t = 0
  const now = () => t
  await chat({ ...two, now, fetchImpl: byKey({ FREE_K: 401, PAID_K: OK }) })
  t += 3_600_000
  const calls = []
  assert.equal((await chat({ ...two, now, fetchImpl: byKey({ FREE_K: OK, PAID_K: OK }, calls) })).key, 'paid')
  assert.equal(calls.length, 1)
})

// Google peut refuser un projet sans facturation par un 400 qui n'est pas
// « clé invalide » (FAILED_PRECONDITION, région). La payante tranche.
test('chat : gratuite 400 et payante OK → payante, et la gratuite est écartée', async () => {
  resetFreeKeyState()
  const calls = []
  const fetchImpl = byKey({ FREE_K: { status: 400, raw: 'FAILED_PRECONDITION' }, PAID_K: OK }, calls)
  assert.equal((await chat({ ...two, fetchImpl })).key, 'paid')
  calls.length = 0
  await chat({ ...two, fetchImpl })
  assert.deepEqual(calls.map((c) => c.auth), ['Bearer PAID_K'])
})

test('chat : gratuite 400 et payante 400 (requête fautive) → erreur 400, la gratuite reste essayée', async () => {
  resetFreeKeyState()
  await assert.rejects(chat({ ...two, fetchImpl: byKey({ FREE_K: 400, PAID_K: 400 }) }), (e) => e.status === 400)
  assert.equal((await chat({ ...two, fetchImpl: byKey({ FREE_K: OK, PAID_K: OK }) })).key, 'free')
})

test('llmConfig : une clé collée avec un saut de ligne est nettoyée', () => {
  const c = llmConfig({ GEMINI_FREE_API_KEY: ' f\n', GEMINI_API_KEY: 'g\r\n' })
  assert.equal(c.apiKey, 'f')
  assert.equal(c.paidKey, 'g')
})

test('geminiKeyCounts : compte les appels servis par chaque clé', async () => {
  resetFreeKeyState()
  await chat({ ...two, fetchImpl: byKey({ FREE_K: OK, PAID_K: OK }) })
  await chat({ ...two, fetchImpl: byKey({ FREE_K: 429, PAID_K: OK }) })
  await chat({ ...two, fetchImpl: byKey({ FREE_K: OK, PAID_K: OK }) })
  assert.deepEqual(geminiKeyCounts(), { free: 1, paid: 2 })
})

// L'API Claude refuse le réglage : « `temperature` is deprecated for this
// model » (HTTP 400, mesuré le 21 déc. 2026). Les autres le reçoivent toujours.
test('chat : pas de temperature vers l’API Claude, toujours vers les autres', async () => {
  const bodies = []
  const fetchImpl = async (u, init) => {
    bodies.push(JSON.parse(init.body))
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 })
  }
  const m = [{ role: 'user', content: 'x' }]
  await chat({ baseUrl: CLAUDE_BASE_URL, model: 'claude-haiku-5-5', apiKey: 'k', temperature: 0.2, messages: m, fetchImpl })
  await chat({ baseUrl: 'https://x.test/v1/', model: 'm', apiKey: 'k', temperature: 0.2, messages: m, fetchImpl })
  assert.equal('temperature' in bodies[0], false)
  assert.equal(bodies[1].temperature, 0.2)
})

// Traductions Culture : Claude Opus d'abord (banc du 21 déc. 2026 : 6
// traductions hy/ru sur 6 passent les gardes, noms propres restitués), payé
// par le crédit API de l'abonnement Max. Ce n'est PAS un repli : `fellBack`
// reste faux, l'article est fusionné d'office comme avec Gemini.
const hostReply = (table, calls = []) => async (url, init) => {
  const host = new URL(url).host
  calls.push(host)
  const r = table[host]
  return typeof r === 'number' ? new Response('{}', { status: r }) : new Response(JSON.stringify({ model: JSON.parse(init.body).model, choices: [{ message: { content: r } }] }), { status: 200 })
}
const tEnv = { GEMINI_API_KEY: 'g', OPENROUTER_API_KEY: 'o', ANTHROPIC_API_KEY: 'c' }

test('chatTranslate : Opus d’abord, Gemini n’est pas appelé, pas un repli', async () => {
  const calls = []
  const r = await chatTranslate({ messages, env: tEnv, sticky: {}, fetchImpl: hostReply({ 'api.anthropic.com': 'opus' }, calls) })
  assert.deepEqual(calls, ['api.anthropic.com'])
  assert.equal(r.text, 'opus')
  assert.equal(r.model, CLAUDE_TRANSLATE_MODEL)
  assert.equal(r.fellBack, false)
})

test('chatTranslate : Claude refusé (crédit épuisé, clé expirée) → Gemini pour cette langue ET les suivantes', async () => {
  const calls = []
  const sticky = {}
  const fetchImpl = hostReply({ 'api.anthropic.com': 401, 'generativelanguage.googleapis.com': 'gemini' }, calls)
  const a = await chatTranslate({ messages, env: tEnv, sticky, fetchImpl })
  const b = await chatTranslate({ messages, env: tEnv, sticky, fetchImpl })
  assert.deepEqual(calls, ['api.anthropic.com', 'generativelanguage.googleapis.com', 'generativelanguage.googleapis.com'])
  assert.equal(a.text, 'gemini')
  assert.equal(a.fellBack, false, 'Gemini reste un modèle principal')
  assert.equal(b.text, 'gemini')
})

test('chatTranslate : sans clé Claude, c’est chatResilient tel quel', async () => {
  const calls = []
  const r = await chatTranslate({ messages, env: { GEMINI_API_KEY: 'g' }, sticky: {}, fetchImpl: hostReply({ 'generativelanguage.googleapis.com': 'gemini' }, calls) })
  assert.deepEqual(calls, ['generativelanguage.googleapis.com'])
  assert.equal(r.text, 'gemini')
})

test('chatTranslate : une fois replié sur le secours :free, Claude n’est plus tenté', async () => {
  const calls = []
  const sticky = { model: 'nvidia/nemotron-3.5-super-vl:free', primaryError: Object.assign(new Error('x'), { status: 402 }) }
  const r = await chatTranslate({ messages, env: tEnv, sticky, fetchImpl: hostReply({ 'openrouter.ai': 'secours' }, calls) })
  assert.deepEqual(calls, ['openrouter.ai'])
  assert.equal(r.fellBack, true)
})

test('workflows : tout job qui traduit la Culture reçoit ANTHROPIC_API_KEY', async () => {
  for (const f of ['articles-merged', 'articles-publish', 'articles-translate']) {
    const y = await readFile(new URL(`../.github/workflows/${f}.yml`, import.meta.url), 'utf8')
    assert.match(y, /ANTHROPIC_API_KEY: \$\{\{ secrets\.ANTHROPIC_API_KEY \}\}/, f)
  }
})

// Brouillon Culture : même chaîne que les traductions (essai du 21 déc. 2026
// sur Minas Avétissian : noms francisés, ton sobre, 108 s contre 277 s). Seule
// la RÉDACTION y passe ; contrôle des faits, Short, idées et /corrige restent
// sur Gemini, non jugés sur Opus.
test('brouillon Culture : rédigé par chatClaudeFirst, et articles.yml reçoit la clé', async () => {
  assert.equal(chatTranslate, chatClaudeFirst)
  const src = await readFile(new URL('../scripts/culture-draft.mjs', import.meta.url), 'utf8')
  assert.match(src, /chatClaudeFirst\(\{ messages: buildDraftMessages\(/)
  assert.equal((src.match(/chatClaudeFirst\(/g) ?? []).length, 1, 'la rédaction seule')
  const y = await readFile(new URL('../.github/workflows/articles.yml', import.meta.url), 'utf8')
  assert.match(y, /ANTHROPIC_API_KEY: \$\{\{ secrets\.ANTHROPIC_API_KEY \}\}/)
})
