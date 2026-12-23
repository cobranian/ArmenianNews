#!/usr/bin/env node
// Le tableau de bord de la publication (social-check.yml, deux fois par jour
// et après chaque échec d'un workflow d'articles). Prend les mesures, puis
// écrit le texte de l'issue épinglée et, s'il y a du neuf, le commentaire qui
// notifie. Ne publie RIEN, nulle part : il lit.
//
//   node scripts/publication-check.mjs --body <issue.md> --comment <comment.md> [--previous <ancien-corps.md>]
//
// Variables : GEMINI_API_KEY, GEMINI_FREE_API_KEY, OPENROUTER_API_KEY (et ARTICLES_*), les secrets
// des réseaux, SOCIAL_LIVE, GH_TOKEN et GITHUB_REPOSITORY (API GitHub).
// Chaque mesure échoue seule : une API muette devient une ligne du tableau,
// jamais un tableau absent.
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { ALL_LANGS, feedUrl } from '../sites.config.js'
import { loadCulture, articleSlugs, readArticle } from './lib/culture-load.mjs'
import { validateArticle } from './lib/culture-validate.mjs'
import { checkPause } from './lib/culture-pause.mjs'
import { sonderTout } from './radio-check.mjs'
import { chat, llmConfig, explain, CULTURE_FALLBACK_MODELS, OPENROUTER_BASE_URL } from './lib/culture-llm.mjs'
import { checkAccounts } from './lib/account-check.mjs'
import { parseServiceAccount, jwtAssertion, listUrl, TOKEN_URL, INSPECT_URL, inspectBody, inspectionState, sitemapUrls } from './lib/gsc.mjs'
import { SITES } from '../sites.config.js'
import { CHANNELS, ledgerFailures, redact, reelItems } from './lib/social.mjs'
import { readReels } from './lib/reels-add.mjs'
import { WHATSAPP_CHANNELS } from './lib/linkedin-pending.mjs'
import { checkNews, checkClassify, checkAgenda, staleHours } from './lib/health.mjs'
import {
  checkModels,
  checkWorkflows,
  checkPullRequests,
  checkTranslations,
  checkSocial,
  reelCounts,
  checkManual,
  checkDeadlines,
  checkRadios,
  checkFeeds,
  checkVideos,
  checkYoutubeQueue,
  checkVideoCatchup,
  checkIndexing,
  checkIndexCoverage,
  checkScraper,
  scrapeFailures,
  lastOutcome,
  renderDashboard,
  notification,
  previousAlertKeys,
  WATCHED_WORKFLOWS,
} from './lib/publication-check.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { values } = parseArgs({ options: { body: { type: 'string' }, comment: { type: 'string' }, previous: { type: 'string' } } })
if (!values.body) throw new Error('usage : publication-check --body <fichier> [--comment <fichier>] [--previous <fichier>]')
const env = process.env
const now = new Date()

// L'issue est PUBLIQUE : aucune valeur secrète n'y entre, même par le message
// d'une erreur inattendue. Toute valeur d'au moins 6 caractères d'une
// variable au nom de secret est masquée.
const SECRET_NAME = /KEY|TOKEN|PASSWORD|SECRET|ACCOUNT|HANDLE|CHAT|PAGE_ID|USER_ID|AUTHOR/
const secretValues = Object.entries(env).filter(([k]) => SECRET_NAME.test(k)).map(([, v]) => v)
const clean = (t) => redact(t, secretValues)

// Une mesure qui lève devient une ligne « à faire » : mieux vaut une alerte
// lisible qu'un tableau qui se tait.
async function guarded(title, fn) {
  try {
    return { title, rows: await fn() }
  } catch (e) {
    return { title, rows: [{ key: `crash-${title}`, level: 'faire', text: `Mesure impossible : ${e.message}`, action: 'Lire le journal du tableau de bord' }] }
  }
}

// --- Modèles : un appel minuscule à chacun (quelques jetons).
const PING = [{ role: 'user', content: 'Réponds par le seul mot : OK' }]
async function probe(cfg) {
  try {
    const r = await chat({ ...cfg, messages: PING, temperature: 0, timeoutMs: 60_000 })
    return { ok: true, model: r.model }
  } catch (e) {
    return { ok: false, status: e.status, explain: explain(e, cfg.label) }
  }
}
async function models() {
  const cfg = llmConfig(env)
  const label = /openrouter\.ai/.test(cfg.baseUrl) ? 'OpenRouter (principal)' : 'Gemini'
  // Deux clés Gemini : chacune est sondée SEULE. La sonde gratuite ne doit pas
  // retomber sur la payante (elle dirait toujours « ok »), et le « principal »
  // reste la clé payante, celle dont la panne arrête tout.
  const { paidKey, ...freeCfg } = cfg
  const free = paidKey ? await probe({ ...freeCfg, label: 'Gemini gratuit' }) : undefined
  const primary = { label, model: cfg.model, ...(await probe({ ...freeCfg, ...(paidKey ? { apiKey: paidKey } : {}), label })) }
  const fallbacks = []
  for (const model of CULTURE_FALLBACK_MODELS) {
    if (!env.OPENROUTER_API_KEY) {
      fallbacks.push({ model, ok: false, explain: 'OPENROUTER_API_KEY absente' })
      continue
    }
    fallbacks.push({ model, ...(await probe({ baseUrl: OPENROUTER_BASE_URL, model, apiKey: env.OPENROUTER_API_KEY, label: 'OpenRouter' })) })
  }
  return checkModels({ primary, fallbacks, free })
}

// --- GitHub
const repo = env.GITHUB_REPOSITORY || 'cobranian/ArmenianNews'
async function gh(pathname) {
  const res = await fetch(`https://api.github.com/repos/${repo}${pathname}`, {
    headers: { accept: 'application/vnd.github+json', ...(env.GH_TOKEN ? { authorization: `Bearer ${env.GH_TOKEN}` } : {}) },
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) throw new Error(`GitHub ${pathname} : HTTP ${res.status}`)
  return res.json()
}
// Publication et traduction tournent sur les PR : un échec sur une PR déjà
// fusionnée ou fermée n'appelle plus aucune action (et la fusion elle-même
// déclenche un run sans job, rouge — mesuré le 2 nov. 2026, PR #124).
const PR_WORKFLOWS = new Set(['articles-publish.yml', 'articles-translate.yml'])
async function workflows(openBranches) {
  const outcomes = {}
  let lastDraftSuccess = null
  for (const file of WATCHED_WORKFLOWS) {
    let { workflow_runs: runs = [] } = await gh(`/actions/workflows/${file}/runs?per_page=15`)
    if (PR_WORKFLOWS.has(file)) runs = runs.filter((r) => openBranches.has(r.head_branch))
    // Un run en cours : a-t-il déjà un job en échec ?
    for (const r of runs.filter((x) => x.status !== 'completed').slice(0, 2)) {
      const { jobs = [] } = await gh(`/actions/runs/${r.id}/jobs`)
      r.failedJob = jobs.some((j) => j.conclusion === 'failure')
    }
    outcomes[file] = lastOutcome(runs)
    if (file === 'articles.yml') lastDraftSuccess = runs.find((r) => r.conclusion === 'success')?.created_at ?? null
  }
  return checkWorkflows(outcomes, { now, lastDraftSuccess })
}
async function articleRows() {
  const prs = (await gh('/pulls?state=open&per_page=100')).filter(
    (p) => p.head?.ref?.startsWith('culture/') && p.head?.repo?.full_name === repo,
  )
  // Le statut culture-check de la tête : la traduction finit verte même en
  // échec (continue-on-error), c'est ce statut qui dit la vérité.
  for (const p of prs) {
    const { statuses = [] } = await gh(`/commits/${p.head.sha}/status`)
    p.check = statuses.find((x) => x.context === 'culture-check') ?? null
  }
  const open = new Set(prs.map((p) => p.head.ref))
  const rows = [...checkPause(now), ...checkPullRequests(prs, now), ...(await workflows(open))]
  return [...rows, ...checkTranslations(await articles(), others)]
}

// --- Données du dépôt (lues dans les mesures : une lecture qui casse devient
// une ligne, pas un tableau absent).
const quiet = { warn() {}, log() {} }
let cache = null
const articles = async () => (cache ??= await loadCulture(path.join(root, 'src/data/culture'), quiet))
const others = ALL_LANGS.filter((l) => l !== 'fr')

async function social() {
  const ledger = JSON.parse(await readFile(path.join(root, 'src/data/social-posted.json'), 'utf8'))
  const { accounts, tokens } = await checkAccounts(env, { now })
  const items = reelItems(await articles(), await readReels(path.join(root, 'src/data/reels.json')))
  const reels = reelCounts({ ledger, items, channels: CHANNELS })
  return checkSocial({ live: env.SOCIAL_LIVE === '1', accounts, tokens, failures: ledgerFailures(ledger), reels })
}
// Google : une vraie connexion, en LECTURE seule (liste des sitemaps).
let googleToken = null
async function googleAccess() {
  const sa = parseServiceAccount(env.GSC_SERVICE_ACCOUNT)
  if (!sa) return null
  const tok = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwtAssertion(sa) }),
    signal: AbortSignal.timeout(30_000),
  })
  const t = await tok.json().catch(() => ({}))
  if (!t.access_token) return Object.keys(SITES).map((site) => ({ site, ok: false, error: `clé refusée par Google (HTTP ${tok.status} ${t.error ?? ''})` }))
  googleToken = t.access_token
  const out = []
  for (const [site, cfg] of Object.entries(SITES)) {
    const res = await fetch(listUrl(cfg.host), { headers: { authorization: `Bearer ${t.access_token}` }, signal: AbortSignal.timeout(30_000) })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) out.push({ site, ok: false, error: `accès refusé à la propriété (HTTP ${res.status})` })
    else out.push({ site, ok: true, lastSubmitted: (body.sitemap ?? []).map((m) => m.lastSubmitted).filter(Boolean).sort().at(-1) ?? null })
  }
  return out
}

// Ce que Google a indexé : chaque URL du sitemap EN LIGNE passée à l'API
// d'inspection (lecture seule). ~1 000 appels pour les deux vitrines, par 6 à
// la fois. Le quota (2 000 par jour et par propriété) tient deux passages
// planifiés et un passage sur échec ; au-delà Google répond 429, et la ligne
// dit « non mesurée » au lieu de mentir.
const INSPECT_PARALLEL = 6
async function inspect(host, url) {
  const res = await fetch(INSPECT_URL, {
    method: 'POST',
    headers: { authorization: `Bearer ${googleToken}`, 'content-type': 'application/json' },
    body: JSON.stringify(inspectBody(host, url)),
    signal: AbortSignal.timeout(60_000),
  })
  if (!res.ok) throw new Error(res.status === 429 ? 'quota du jour atteint' : `HTTP ${res.status}`)
  return inspectionState(await res.json())
}
async function googleCoverage(access) {
  if (!access || !googleToken) return null
  const out = []
  for (const [site, cfg] of Object.entries(SITES)) {
    if (!access.find((a) => a.site === site)?.ok) continue
    try {
      const sm = await fetch(`${new URL(cfg.host).origin}/sitemap.xml`, { signal: AbortSignal.timeout(30_000) })
      if (!sm.ok) throw new Error(`sitemap HTTP ${sm.status}`)
      const urls = sitemapUrls(await sm.text())
      if (!urls.length) throw new Error('sitemap vide')
      const missing = []
      let next = 0
      let failed = null
      await Promise.all(
        Array.from({ length: INSPECT_PARALLEL }, async () => {
          while (next < urls.length && !failed) {
            const url = urls[next++]
            try {
              const r = await inspect(cfg.host, url)
              if (!r.indexed) missing.push({ url, state: r.state })
            } catch (e) {
              failed = e
            }
          }
        }),
      )
      if (failed) throw failed
      missing.sort((a, b) => a.url.localeCompare(b.url))
      out.push({ site, total: urls.length, missing })
    } catch (e) {
      out.push({ site, error: e.name === 'TimeoutError' ? 'délai dépassé' : e.message })
    }
  }
  return out
}
async function indexing() {
  const access = await googleAccess()
  const coverage = await googleCoverage(access)
  for (const c of coverage ?? []) for (const m of c.missing ?? []) console.log(`hors index  ${m.url}  (${m.state})`)
  return [...checkIndexing({ google: access }), ...checkIndexCoverage(coverage, now)]
}

// --- Le scrape horaire : les données du dépôt (le checkout est `main`, où le
// job horaire commite chaque instantané) et le journal du dernier scrape.
const data = async (f) => JSON.parse(await readFile(path.join(root, 'src/data', f), 'utf8'))
// Le journal brut d'un job : l'API répond par une redirection vers un lien
// signé (fetch la suit, et ne renvoie pas l'en-tête d'autorisation ailleurs).
async function jobLog(jobId) {
  const res = await fetch(`https://api.github.com/repos/${repo}/actions/jobs/${jobId}/logs`, {
    headers: { accept: 'application/vnd.github+json', ...(env.GH_TOKEN ? { authorization: `Bearer ${env.GH_TOKEN}` } : {}) },
    signal: AbortSignal.timeout(60_000),
  })
  if (!res.ok) throw new Error(`journal du job ${jobId} : HTTP ${res.status}`)
  return res.text()
}
// Le dernier run horaire qui a SCRAPÉ : un push sur main rebâtit sans scraper.
async function lastScrapeLog() {
  const { workflow_runs: runs = [] } = await gh('/actions/workflows/hourly.yml/runs?status=completed&per_page=20')
  const run = runs.find((r) => r.event === 'schedule' || r.event === 'workflow_dispatch')
  if (!run) return { failures: {}, logUrl: '' }
  const { jobs = [] } = await gh(`/actions/runs/${run.id}/jobs`)
  const job = jobs.find((j) => j.name === 'snapshot') ?? jobs[0]
  return { failures: scrapeFailures(await jobLog(job.id)), logUrl: run.html_url }
}
async function scraper() {
  const news = await data('news.json')
  const problems = [
    ...checkNews(news, now),
    ...checkClassify(news, await data('rubric-cache.json').catch(() => ({}))),
    ...checkAgenda(await data('agenda.json'), now),
  ]
  let tracked = 0
  for (const [source, v] of Object.entries(news)) {
    if (source === 'generatedAt') continue
    for (const lang of Array.isArray(v) ? ['-'] : Object.keys(v ?? {})) if (staleHours(source, lang) !== null) tracked++
  }
  const log = await lastScrapeLog().catch(() => ({ failures: null, logUrl: '' }))
  return checkScraper({ generatedAt: (await data('meta.json')).generatedAt, problems, tracked, ...log, now })
}

// Les radios, sondées d'ici (la CI). Une station muette est re-sondée une fois
// après 5 s : un hoquet passager ne doit pas notifier.
async function radios() {
  const first = await sonderTout()
  const again = first.filter((r) => !r.vivant && !r.offAir)
  if (again.length) {
    await new Promise((ok) => setTimeout(ok, 5000))
    const retry = new Map((await sonderTout(again.map(({ id, url, offAir }) => ({ id, url, offAir })))).map((r) => [r.id, r]))
    return checkRadios(first.map((r) => retry.get(r.id) ?? r))
  }
  return checkRadios(first)
}

// Les flux RSS tels que la production les sert (un par langue). Une panne de
// réseau devient une ligne « injoignable », jamais une section absente.
async function feeds() {
  const list = await Promise.all(
    ALL_LANGS.map(async (lang) => {
      const url = feedUrl(lang)
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(15_000) })
        return { lang, url, status: r.status, body: await r.text() }
      } catch {
        return { lang, url, status: 0, body: '' }
      }
    }),
  )
  return checkFeeds(list, now)
}

async function manual() {
  return checkManual({ whatsappChannels: WHATSAPP_CHANNELS.filter((c) => c.url).length })
}

async function videos() {
  const list = JSON.parse(await readFile(path.join(root, 'src/data/culture-videos.json'), 'utf8'))
  const queue = await data('youtube-queue.json')
  const ledger = await data('youtube-posted.json')
  return [
    ...checkVideos({ articles: await articles(), videos: list, langs: ALL_LANGS, now }),
    ...checkYoutubeQueue({ queue, ledger, auto: env.YOUTUBE_AUTO, now, videos: list }),
    ...checkVideoCatchup({ articles: await shortResults(list), videos: list, queue, rendering: await videoRendering() }),
  ]
}
// Chaque article et ses Shorts publiables (validateArticle, comme video.yml).
async function shortResults(videos) {
  const dir = path.join(root, 'src/data/culture')
  const out = []
  for (const slug of await articleSlugs(dir)) out.push({ slug, result: validateArticle({ ...(await readArticle(dir, slug)), videos }) })
  return out
}
// Un video.yml en cours ou en attente n'a pas encore inscrit son travail. Sans
// accès à l'API (poste local), on tient le rendu pour fini.
async function videoRendering() {
  try {
    const { workflow_runs: runs = [] } = await gh('/actions/workflows/video.yml/runs?per_page=5')
    return runs.some((r) => r.status !== 'completed')
  } catch {
    return false
  }
}

const sections = [
  await guarded('🤖 Rédaction et traduction', models),
  await guarded('📰 Articles', articleRows),
  await guarded('🛰️ Sources (scrape horaire)', scraper),
  await guarded('📣 Réseaux (envoi automatique : Facebook, Instagram, Telegram, Bluesky)', social),
  await guarded('📡 Flux RSS', feeds),
  await guarded('📻 Radios', radios),
  await guarded('🎬 Vidéos', videos),
  await guarded('✋ Publication à la main', manual),
  await guarded('🔎 Référencement', indexing),
  await guarded('📅 Échéances', async () => checkDeadlines(now)),
]

for (const sec of sections) for (const r of sec.rows) {
  r.text = clean(r.text)
  if (r.action) r.action = clean(r.action)
}

const runUrl = env.GITHUB_RUN_ID ? `${env.GITHUB_SERVER_URL}/${repo}/actions/runs/${env.GITHUB_RUN_ID}` : ''
await writeFile(values.body, renderDashboard(sections, { now, runUrl }))
let previous = ''
if (values.previous) previous = await readFile(values.previous, 'utf8').catch(() => '')
const note = notification(sections, previousAlertKeys(previous))
if (values.comment && note) await writeFile(values.comment, `${note}\n\n${runUrl}\n`)
for (const s of sections) for (const r of s.rows) console.log(`${r.level.padEnd(8)} ${r.text}`)
