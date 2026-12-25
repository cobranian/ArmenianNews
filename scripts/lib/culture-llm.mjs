//
// Un client MINIMAL pour tout point d'accès compatible OpenAI (/chat/completions).
// Gemini par défaut (offre gratuite) ; Claude, OpenRouter ou OmniRoute en
// changeant deux variables, sans code — voir la spec, « Pourquoi Gemini Flash ».
// La clé n'est jamais écrite dans un message d'erreur ni dans un log.
export const DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/'
export const DEFAULT_MODEL = 'gemini-flash-latest'
export const LLM_TIMEOUT_MS = 180000
// L'API Claude, par son point d'accès compatible OpenAI. Payée par le crédit
// API de l'abonnement Max (100 $/mois, perdu s'il n'est pas dépensé) : aucun
// moyen de paiement n'est enregistré, un crédit épuisé REFUSE, il ne facture pas.
// Haiku : titres de/it seulement — en hy/ru il mêle les alphabets
// (« կosmopolitism », « Чанаghчи », banc du 21 déc. 2026).
export const CLAUDE_BASE_URL = 'https://api.anthropic.com/v1/'
export const CLAUDE_TITLE_MODEL = 'claude-haiku-5-5'
// Opus : traductions Culture. Banc du 21 déc. 2026, 3 articles en hy et ru :
// 6 sur 6 passent la garde d'alphabet, « Չանախչի » restitué (Sonnet écrivait
// « Շանաղչի »), ponctuation arménienne. ~0,12 $ la traduction.
export const CLAUDE_TRANSLATE_MODEL = 'claude-opus-5-5'
export function claudeConfig(env = process.env) {
  const apiKey = (env.ANTHROPIC_API_KEY ?? '').trim()
  return apiKey ? { apiKey, model: CLAUDE_TITLE_MODEL, baseUrl: CLAUDE_BASE_URL } : null
}

// La clé suit le point d'accès : pointé sur OpenRouter (ARTICLES_BASE_URL), le
// job prend OPENROUTER_API_KEY, le secret que la brève utilise déjà — sinon
// l'en-tête partirait avec une clé Gemini et OpenRouter répondrait 401.
//
// Une clé de fournisseur ne part que vers l'HÔTE de ce fournisseur, comparé
// au nom d'hôte analysé (jamais à une sous-chaîne de l'URL). Pointé ailleurs
// (Claude, une passerelle…), aucune clé de fournisseur n'est prise : il faut
// ARTICLES_API_KEY, sinon l'appel échoue sur « clé API absente » (et le repli
// OpenRouter prend le relais) au lieu d'envoyer la clé Gemini à un tiers.
const GEMINI_HOST = 'generativelanguage.googleapis.com'
const OPENROUTER_HOST = 'openrouter.ai'
function providerOf(baseUrl) {
  let host
  try {
    host = new URL(baseUrl).hostname.toLowerCase()
  } catch {
    return null
  }
  if (host === GEMINI_HOST) return 'gemini'
  if (host === OPENROUTER_HOST || host.endsWith(`.${OPENROUTER_HOST}`)) return 'openrouter'
  return null
}

//
// DEUX clés Gemini (21 déc. 2026) : GEMINI_FREE_API_KEY vient d'un projet
// Google SANS facturation (offre gratuite, même modèle), GEMINI_API_KEY du
// projet payant. La gratuite est essayée d'abord ; `paidKey` n'existe que
// lorsque les deux sont là, et `chat` s'en sert si la gratuite est refusée.
// Le piège : quota gratuit épuisé, rien ne casse — la facture remonte.
export function llmConfig(env = process.env) {
  const baseUrl = env.ARTICLES_BASE_URL || DEFAULT_BASE_URL
  const provider = providerOf(baseUrl)
  const gemini = provider === 'gemini' && !env.ARTICLES_API_KEY
  // trim : un secret collé avec un saut de ligne fait lever fetch (en-tête
  // invalide) AVANT tout appel — la clé gratuite aurait coupé tout le texte.
  const free = gemini ? (env.GEMINI_FREE_API_KEY ?? '').trim() : ''
  const providerKey = (provider === 'openrouter' ? env.OPENROUTER_API_KEY : provider === 'gemini' ? env.GEMINI_API_KEY : '')?.trim()
  return {
    baseUrl,
    model: env.ARTICLES_MODEL || DEFAULT_MODEL,
    apiKey: env.ARTICLES_API_KEY || free || providerKey || '',
    ...(free && providerKey ? { paidKey: providerKey } : {}),
  }
}

// La clé gratuite écartée, et jusqu'à quand. Un 429 peut n'être qu'un quota
// À LA MINUTE : 60 s, puis on la réessaie — l'écarter pour tout le passage
// ferait payer un scrape entier pour une rafale. Une clé REFUSÉE (401, 403, ou
// tout 4xx que la payante, elle, n'a pas rendu) l'est pour le processus.
export const FREE_COOLDOWN_MS = 60_000
let freeOffUntil = 0
const counts = { free: 0, paid: 0 }
let warned = false
export const resetFreeKeyState = () => { freeOffUntil = 0; counts.free = 0; counts.paid = 0; warned = false }
export const geminiKeyCounts = () => ({ ...counts })
// La part payante, une ligne par processus : c'est elle qu'on lit au log pour
// savoir si le quota gratuit tient (gh run view <id> --log | grep "gemini :").
process.on('exit', () => {
  if (counts.free + counts.paid) console.warn(`gemini : ${counts.free} appels gratuits, ${counts.paid} payants`)
})

export async function chat({ paidKey, now = Date.now, ...opts }) {
  if (!paidKey) return chatOnce(opts)
  let refusal = null
  if (now() >= freeOffUntil) {
    try {
      const r = await chatOnce(opts)
      counts.free++
      return { ...r, key: 'free' }
    } catch (e) {
      // Tout statut HTTP change de clé ; un délai ou une réponse vide, non
      // (ils seraient les mêmes sur la payante, et le délai doublerait le
      // budget de l'appelant). Un 400 : Google refuse parfois ainsi un projet
      // sans facturation — c'est la payante qui tranche. Un 5xx : l'offre
      // gratuite passe après les clients payants ; le 21 déc. 2026 elle a
      // rendu 503 « high demand » 12 fois sur 12 pendant que la payante
      // répondait.
      if (typeof e?.status !== 'number') throw e
      refusal = e
      if (e.status === 429 || e.status >= 500) freeOffUntil = now() + FREE_COOLDOWN_MS
      else if (isKeyRefused(e)) freeOffUntil = Infinity
      if (!warned) console.warn(`gemini : clé gratuite refusée (HTTP ${e.status}) → clé payante`)
      warned = true
    }
  }
  const r = await chatOnce({ ...opts, apiKey: paidKey })
  // La payante répond là où la gratuite rendait un 4xx : la requête était
  // bonne, c'est la clé gratuite qui est refusée.
  if (refusal && refusal.status !== 429 && refusal.status < 500) freeOffUntil = Infinity
  counts.paid++
  return { ...r, key: 'paid' }
}

async function chatOnce({
  messages, baseUrl, model, apiKey, fetchImpl = fetch, timeoutMs = LLM_TIMEOUT_MS, temperature = 0.4,
}) {
  if (!apiKey) throw new Error('clé API absente (GEMINI_API_KEY ou OPENROUTER_API_KEY selon ARTICLES_BASE_URL, ARTICLES_API_KEY pour tout autre point d’accès)')
  const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    // Sur OpenRouter, le raisonnement est coupé comme pour la brève et le
    // classement : allumé, nemotron-3-ultra dépassait le délai de 180 s même
    // sur un paragraphe (mesuré le 2 nov. 2026). Gemini ne reçoit rien de plus.
    // L'API Claude refuse `temperature` (HTTP 400, « deprecated for this model »).
    body: JSON.stringify({
      model,
      ...(/api\.anthropic\.com/.test(baseUrl) ? {} : { temperature }),
      messages,
      ...(/openrouter\.ai/.test(baseUrl) ? { reasoning: { enabled: false } } : {}),
    }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) {
    // Gemini répond 400 (et non 401) à une clé invalide : « API_KEY_INVALID ».
    // Le corps n'entre jamais dans le message (il pourrait citer la requête).
    let keyInvalid = false
    if (res.status === 400) {
      const raw = await res.text?.().catch(() => '')
      keyInvalid = /API_KEY_INVALID|API key not valid|API key expired/i.test(raw ?? '')
    }
    throw Object.assign(new Error(`HTTP ${res.status} (${model})`), { status: res.status, keyInvalid })
  }
  const body = await res.json()
  const text = body?.choices?.[0]?.message?.content
  if (typeof text !== 'string' || !text.trim()) {
    // finish_reason dit POURQUOI (filtre de contenu, plafond de jetons…) :
    // sans lui, la panne du 26 oct. 2026 était muette sur sa cause.
    const why = body?.choices?.[0]?.finish_reason
    throw Object.assign(new Error(`réponse vide (${model}${why ? `, finish_reason=${why}` : ''})`), { empty: true })
  }
  return { text, model: body?.model || model }
}

// Les modèles de SECOURS, rédaction ET traduction. Modèles :free d'OpenRouter.
// Ils se retirent (404) : voir CLAUDE.md, « modèles :free se retirent » — les
// relire dans /api/v1/models le cas échéant, et le tableau de bord
// (scripts/publication-check.mjs) les sonde deux fois par jour. Ordre mesuré
// le 2 nov. 2026 (Gemini en 402, crédit prépayé à zéro) : super-vl a rendu 400
// mots de français accentué, en JSON, en 9 s ; ultra dépassait 180 s,
// raisonnement coupé ou non ; les deux gemma répondaient 429 (« rate-limited
// upstream »). inkling:free répond 403 hors des « harnais agentiques ».
//
// La traduction s'en sert depuis le 2 nov. 2026 : sans repli, un crédit Gemini
// épuisé bloquait TOUTE publication (aucune traduction en/hy/ru, donc aucune
// fusion). Elle reste « collée » au premier modèle qui répond (voir
// `sticky`) : un modèle qui changerait d'une langue à l'autre ferait diverger
// le ton des éditions. Et chaque traduction passe la garde d'alphabet
// (culture-translate.mjs), parce que ces modèles écrivent du latin en arménien.
export const CULTURE_FALLBACK_MODELS = [
  'nvidia/nemotron-3.5-super-vl:free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'google/gemma-4-31b-it:free',
]
export const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1/'

// « Le service ne répond pas » (402, 429, 404, 5xx, délai, réseau coupé) — par
// opposition à une requête fautive, que changer de modèle ne réparerait pas.
// 402 : crédit prépayé Gemini épuisé — le brouillon du 2 nov. 2026 est mort sur
// « HTTP 402 (gemini-flash-latest) » sans essayer le moindre repli. La réponse
// vide est à part (voir chatResilient).
const NETWORK_CODES = new Set(['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN'])
export function isUnavailable(err) {
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') return true
  // Sans statut : undici lève TypeError « fetch failed », la cause porte le code.
  if (err instanceof TypeError && /fetch failed/.test(err.message)) return true
  if (NETWORK_CODES.has(err?.cause?.code)) return true
  const s = err?.status
  return s === 402 || s === 429 || s === 404 || (typeof s === 'number' && s >= 500)
}

// 401/403 : la CLÉ est refusée (révoquée, expirée, facturation coupée — Google
// rend parfois 403 PERMISSION_DENIED pour un projet sans facturation). Changer
// de modèle chez le même fournisseur n'y peut rien ; changer de FOURNISSEUR,
// avec une autre clé, si. D'où deux questions distinctes.
export const isKeyRefused = (err) => err?.status === 401 || err?.status === 403 || err?.keyInvalid === true

// Ce que le propriétaire doit FAIRE, en clair. Un 402 était annoncé
// « Gemini indisponible, traduction reportée », comme une panne passagère —
// c'était une facture à payer, et personne ne l'a su à temps (2 nov. 2026).
export const GEMINI_BILLING_URL = 'https://aistudio.google.com/'
export function explain(err, provider = 'Gemini') {
  const s = err?.status
  if (s === 402) return `${provider} : crédit épuisé (HTTP 402) — rechargez le crédit prépayé (${GEMINI_BILLING_URL} → Facturation)`
  if (isKeyRefused(err)) return `${provider} : clé refusée (HTTP ${s}) — clé invalide, révoquée, expirée ou facturation désactivée`
  if (s === 429) return `${provider} : quota atteint (HTTP 429) — passager, ou plafond du forfait`
  if (s === 404) return `${provider} : modèle introuvable (HTTP 404) — retiré par le fournisseur`
  if (typeof s === 'number' && s >= 500) return `${provider} : panne du service (HTTP ${s})`
  if (err?.empty) return `${provider} : réponse vide (${err.message})`
  if (isUnavailable(err)) return `${provider} : injoignable (${err?.message ?? 'délai dépassé'})`
  return `${provider} : ${err?.message ?? String(err)}`
}

// Un appel qui survit à la panne du fournisseur principal. Rend
// { text, model, fellBack, primaryError } — `primaryError` dit POURQUOI le
// principal a été quitté, pour que la PR et le tableau de bord le disent.
//
// `sticky` (objet mutable, partagé entre appels d'un même run) : après un
// premier repli, les appels suivants vont DIRECTEMENT au modèle de secours qui
// a répondu — même ton dans toutes les langues, et pas 180 s perdues à chaque
// langue sur un principal déjà mort.
export async function chatResilient({ messages, temperature, env = process.env, fetchImpl, sticky = null } = {}) {
  const cfg = llmConfig(env)
  const extra = { messages, temperature, fetchImpl }
  const fallbackOk = Boolean(env.OPENROUTER_API_KEY)
  const viaFallback = async (model) => chat({ ...extra, baseUrl: OPENROUTER_BASE_URL, model, apiKey: env.OPENROUTER_API_KEY })

  // Le modèle retenu d'abord ; s'il sature à son tour (429, délai), les
  // autres — mieux vaut un ton qui change qu'une langue qui manque.
  if (sticky?.model) {
    const order = [sticky.model, ...CULTURE_FALLBACK_MODELS.filter((m) => m !== sticky.model)]
    let last
    for (const model of order) {
      try {
        const r = await viaFallback(model)
        return { ...r, fellBack: true, primaryError: sticky.primaryError }
      } catch (e) {
        last = e
        if (!(isUnavailable(e) || e.empty)) break
      }
    }
    throw Object.assign(last, { primaryError: sticky.primaryError })
  }
  let first
  try {
    const r = await chat({ ...cfg, ...extra })
    return { ...r, fellBack: false, primaryError: null }
  } catch (e) {
    first = e
  }
  // Une réponse VIDE se replie aussi : Gemini en rendait une à chaque essai
  // sur un sujet (David de Sassoun, 26 oct. 2026). Un autre modèle n'a pas les
  // mêmes filtres. Une clé refusée se replie si le secours est un AUTRE
  // fournisseur (sa clé à lui peut marcher).
  const otherProvider = !/openrouter\.ai/.test(cfg.baseUrl)
  const canFall = isUnavailable(first) || first.empty || (isKeyRefused(first) && otherProvider) || /clé API absente/.test(first.message)
  if (!canFall || !fallbackOk) throw first
  let last = first
  for (const model of CULTURE_FALLBACK_MODELS) {
    try {
      const r = await viaFallback(model)
      if (sticky) Object.assign(sticky, { model, primaryError: first })
      return { ...r, fellBack: true, primaryError: first }
    } catch (e) {
      last = e
      if (!(isUnavailable(e) || e.empty)) throw e
    }
  }
  throw Object.assign(last, { primaryError: first })
}

// Les traductions Culture : Claude Opus d'abord, puis chatResilient (Gemini,
// puis le secours :free). Opus est un modèle PRINCIPAL, pas un repli :
// `fellBack` reste faux et l'article se fusionne d'office. Refusé une fois
// (crédit du mois épuisé, clé expirée, panne), il est écarté pour le reste du
// run — `sticky.claudeOff` — et le signe est « ✗ claude » au log. Une fois le
// run replié sur le secours (`sticky.model`), il n'est plus tenté : un seul
// ton par run.
export async function chatClaudeFirst({ messages, temperature, env = process.env, fetchImpl, sticky = null, log = console } = {}) {
  const key = (env.ANTHROPIC_API_KEY ?? '').trim()
  if (key && !sticky?.model && !sticky?.claudeOff) {
    try {
      const r = await chat({ messages, temperature, fetchImpl, baseUrl: CLAUDE_BASE_URL, model: CLAUDE_TRANSLATE_MODEL, apiKey: key })
      return { ...r, model: CLAUDE_TRANSLATE_MODEL, fellBack: false, primaryError: null }
    } catch (err) {
      log.warn(`  ✗ claude: ${explain(err, 'Claude')} — Gemini prend la relève`)
      if (sticky) sticky.claudeOff = true
    }
  }
  return chatResilient({ messages, temperature, env, fetchImpl, sticky })
}

// Les traductions Culture l’appellent sous ce nom ; le brouillon, sous l’autre.
export const chatTranslate = chatClaudeFirst

// Nom historique, gardé pour les appelants de la rédaction.
export const chatDraft = (opts) => chatResilient(opts)
