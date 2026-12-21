// Le tableau de bord de la publication (scripts/lib/publication-check.mjs,
// social-check.yml). Né le 2 nov. 2026 : le crédit Gemini était à zéro, et le
// propriétaire l'a appris en dernier. Ce qui est gardé ici : un crédit épuisé
// est dit comme une facture, une alerte notifie UNE fois, une panne sans
// secours est bloquante, et chaque workflow d'articles relance le tableau en
// cas d'échec.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  checkModels,
  checkWorkflows,
  checkPullRequests,
  checkTranslations,
  checkSocial,
  checkDeadlines,
  lastOutcome,
  renderDashboard,
  notification,
  previousAlertKeys,
  alertKeys,
  DASHBOARD_TITLE,
  checkScraper,
  scrapeFailures,
  checkVideos,
  checkYoutubeQueue,
  checkVideoCatchup,
  VIDEO_LATE_DAYS,
  reelCounts,
} from '../scripts/lib/publication-check.mjs'
import { retryUpload } from '../scripts/lib/youtube.mjs'

const now = new Date('2026-11-02T12:00:00Z')
const gemini402 = { label: 'Gemini', model: 'gemini-flash-latest', ok: false, status: 402, explain: 'Gemini : crédit épuisé (HTTP 402) — rechargez' }

test('Gemini 402 avec un secours vivant : à faire, avec l’action « recharger »', () => {
  const rows = checkModels({ primary: gemini402, fallbacks: [{ model: 'a:free', ok: true }] })
  const p = rows.find((r) => r.key.startsWith('llm-primary'))
  assert.equal(p.level, 'faire')
  assert.match(p.action, /Recharger le crédit/)
})

test('Gemini 402 et aucun secours : bloquant', () => {
  const rows = checkModels({ primary: gemini402, fallbacks: [{ model: 'a:free', ok: false, explain: 'x' }] })
  assert.equal(rows.find((r) => r.key.startsWith('llm-primary')).level, 'bloquant')
})

test('Gemini vivant mais plus aucun secours : à faire', () => {
  const rows = checkModels({ primary: { label: 'Gemini', model: 'g', ok: true }, fallbacks: [{ model: 'a:free', ok: false, explain: 'x' }] })
  assert.equal(rows.find((r) => r.key === 'llm-no-fallback').level, 'faire')
})

test('lastOutcome : ignore skipped/cancelled ; un run en cours avec un job en échec compte', () => {
  const runs = [
    { status: 'in_progress', failedJob: false },
    { status: 'completed', conclusion: 'skipped' },
    { status: 'completed', conclusion: 'failure', created_at: 't', html_url: 'u' },
  ]
  assert.equal(lastOutcome(runs).conclusion, 'failure')
  assert.equal(lastOutcome([{ status: 'in_progress', failedJob: true, created_at: 't', html_url: 'u' }]).conclusion, 'failure')
  assert.equal(lastOutcome([]), null)
})

test('checkWorkflows : un brouillon sans succès depuis 48 h est signalé', () => {
  const rows = checkWorkflows({ 'articles.yml': { conclusion: 'failure', at: '2026-11-02T03:00:00Z', url: 'u' } }, { now, lastDraftSuccess: '2026-10-30T03:00:00Z' })
  assert.ok(rows.some((r) => r.key === 'wf-draft-failure' && r.level === 'faire'))
  assert.ok(rows.some((r) => r.key === 'draft-stale'))
})

test('checkPullRequests : une PR qui attend plus de 3 jours devient une action', () => {
  const pr = (n, d) => ({ number: n, title: `Culture : T${n}`, created_at: d, html_url: `u${n}` })
  const rows = checkPullRequests([pr(1, '2026-11-01T00:00:00Z'), pr(2, '2026-10-25T00:00:00Z')], now)
  assert.equal(rows[0].level, 'info')
  assert.equal(rows[1].level, 'faire')
})

test('checkTranslations : traductions manquantes et faites par un secours', () => {
  const art = (slug, langs) => ({ slug, langs })
  const rows = checkTranslations([art('a', { fr: {}, en: { model: 'gemini' } }), art('b', { fr: {}, en: { model: 'x/y:free' } })], ['en', 'de'])
  assert.ok(rows.some((r) => r.key === 'tr-missing-de' && /2 article/.test(r.text)))
  assert.ok(rows.some((r) => r.key === 'tr-fallback' && /b\/en/.test(r.text)))
})

test('checkSocial : simulation, compte mort, clé sans droit, envoi abandonné', () => {
  const rows = checkSocial({
    live: false,
    accounts: [{ channel: 'facebook-ch', problem: 'HTTP 401' }, { channel: 'telegram-ch', who: 'x' }],
    tokens: [{ secret: 'FB_PAGE_TOKEN_CH', channels: ['facebook-ch'], expiresAt: null, missing: ['pages_manage_posts'], problem: 'droits manquants' }],
    failures: [{ channel: 'instagram-hy', id: 'culture:duduk', attempts: 3, error: 'refus', abandoned: true }],
  })
  const lv = Object.fromEntries(rows.map((r) => [r.key, r.level]))
  assert.equal(lv['social-not-live'], 'bloquant')
  assert.equal(lv['acct-facebook-ch'], 'bloquant')
  assert.equal(lv['token-FB_PAGE_TOKEN_CH'], 'bloquant')
  assert.equal(lv['abandon-instagram-hy-culture:duduk'], 'faire')
  assert.match(rows.find((r) => r.key.startsWith('abandon')).action, /social-post\.mjs retry --channel instagram-hy --item culture:duduk/)
})

test('checkSocial : « attendent une clé valide » seulement si la clé est encore refusée', () => {
  const auth = (channel) => ({ channel, id: 'reel:ani', attempts: 0, error: 'session invalidated', auth: true })
  const rows = checkSocial({
    live: true,
    accounts: [{ channel: 'facebook-ch', problem: 'HTTP 401' }, { channel: 'facebook-org' }, { channel: 'instagram-de' }],
    tokens: [{ secret: 'FB_PAGE_TOKEN_DE', channels: ['instagram-de'], expiresAt: null, problem: 'clé expirée' }],
    failures: [auth('facebook-ch'), auth('facebook-org'), auth('instagram-de')],
  })
  const text = (k) => rows.find((r) => r.key === k).text
  assert.match(text('auth-wait-facebook-ch'), /attendent une clé valide/)
  assert.match(text('auth-wait-instagram-de'), /attendent une clé valide/)
  assert.doesNotMatch(text('auth-wait-facebook-org'), /attendent une clé valide/)
  assert.match(text('auth-wait-facebook-org'), /la clé marche/)
})

test('checkDeadlines : 30 jours avant, l’échéance devient une action ; passée, bloquante', () => {
  const list = [{ key: 'k', what: 'Jeton', date: '2026-11-20', how: 'renouveler' }]
  assert.equal(checkDeadlines(now, list)[0].level, 'faire')
  assert.equal(checkDeadlines(new Date('2026-12-01'), list)[0].level, 'bloquant')
  assert.equal(checkDeadlines(new Date('2026-01-01'), list)[0].level, 'ok')
})

const sections = (rows) => [{ title: 'S', rows }]

test('notification : une alerte nouvelle notifie, la même ne notifie plus', () => {
  const s = sections([{ key: 'llm-primary-402', level: 'faire', text: 'crédit', action: 'payer' }])
  const body = renderDashboard(s, { now })
  assert.deepEqual(previousAlertKeys(body), ['llm-primary-402'])
  assert.match(notification(s, []), /1 nouvelle\(s\) alerte/)
  assert.equal(notification(s, previousAlertKeys(body)), null)
})

test('previousAlertKeys lit le DERNIER marqueur, celui que pose renderDashboard', () => {
  const body = renderDashboard(sections([{ key: 'k', level: 'faire', text: 't', action: 'a' }]), { now })
  assert.deepEqual(previousAlertKeys(`- <!-- alertes: forge|autre -->\n${body}`), ['k'])
  assert.deepEqual(previousAlertKeys(body), ['k'])
  assert.deepEqual(previousAlertKeys(''), [])
})

test('notification : retour au vert annoncé une fois', () => {
  const green = sections([{ key: 'x', level: 'ok', text: 'ok' }])
  assert.match(notification(green, ['llm-primary-402']), /levées/)
  assert.equal(notification(green, []), null)
})

test('renderDashboard : en-tête, liste d’actions, marqueur d’alertes', () => {
  const s = sections([
    { key: 'b', level: 'bloquant', text: 'compte mort', action: 'recoller la clé' },
    { key: 'i', level: 'info', text: 'note' },
  ])
  const body = renderDashboard(s, { now })
  assert.match(body, /^## 🔴 1 problème/)
  assert.match(body, /- \[ \] 🔴 recoller la clé/)
  assert.deepEqual(alertKeys(s), ['b'])
  assert.match(renderDashboard(sections([{ key: 'o', level: 'ok', text: 'ok' }]), { now }), /^## ✅ Tout est en ordre/)
})

test('le workflow trouve l’issue par le même titre que la bibliothèque', () => {
  const y = readFileSync('.github/workflows/social-check.yml', 'utf8').replace(/\r\n/g, '\n')
  assert.ok(y.includes(`--title "${DASHBOARD_TITLE}"`))
  assert.match(y, /startswith\("\[tableau-de-bord\]"\)/)
  assert.ok(DASHBOARD_TITLE.startsWith('[tableau-de-bord]'))
  assert.match(y, /--author app\/github-actions/, 'dépôt public : seule l’issue du robot compte')
  assert.match(y, /cron: '17 2 \* \* \*'/, 'avant le brouillon de 03:00')
  for (const k of ['GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'SOCIAL_LIVE']) assert.ok(y.includes(`${k}: \${{`), k)
})

test('chaque workflow d’articles relance le tableau de bord en cas d’échec', () => {
  for (const f of ['articles.yml', 'articles-publish.yml', 'articles-translate.yml', 'articles-backfill.yml', 'hourly.yml']) {
    const y = readFileSync(`.github/workflows/${f}`, 'utf8').replace(/\r\n/g, '\n')
    assert.match(y, /gh workflow run social-check\.yml --ref main/, f)
    assert.match(y, /actions: write/, `${f} : permission de lancer un workflow`)
  }
})

test('checkScraper : instantané frais, sources fraîches, scrape sans échec → tout vert', () => {
  const rows = checkScraper({ generatedAt: '2026-11-02T11:23:00Z', problems: [], tracked: 30, failures: {}, now })
  assert.deepEqual(rows.map((r) => r.level), ['ok', 'ok', 'ok'])
  assert.match(rows[0].text, /37 min/)
})

test('checkScraper : instantané vieux de plus de 3 h → le scrape horaire ne tourne plus', () => {
  const [r] = checkScraper({ generatedAt: '2026-11-02T07:00:00Z', failures: {}, now })
  assert.equal(r.level, 'faire')
  assert.equal(r.key, 'scrape-stale')
  assert.match(r.action, /GH_TOKEN/)
})

test('checkScraper : une source figée devient une action, à clé stable par source', () => {
  const p = '**armenieinfotv** : article le plus récent il y a 4 j (seuil 4 j)'
  const rows = checkScraper({ generatedAt: '2026-11-02T11:23:00Z', problems: [p], failures: {}, now })
  const src = rows.find((r) => r.key.startsWith('src-'))
  assert.equal(src.key, 'src-armenieinfotv')
  assert.equal(src.level, 'faire')
  assert.ok(!rows.some((r) => r.key === 'src-ok'))
  // La même source sous une autre durée garde la même clé : pas de nouvelle notification.
  const again = checkScraper({ generatedAt: '2026-11-02T11:23:00Z', problems: [p.replace('4 j (', '5 j (')], failures: {}, now })
  assert.equal(again.find((r) => r.key.startsWith('src-')).key, 'src-armenieinfotv')
})

test('checkScraper : les échecs partiels sont une info, jamais une alerte', () => {
  const rows = checkScraper({ generatedAt: '2026-11-02T11:23:00Z', failures: { armradio: 3, asbarez: 1 }, now })
  const r = rows.find((x) => x.key === 'scrape-partial')
  assert.equal(r.level, 'info')
  assert.match(r.text, /armradio ×3, asbarez ×1/)
  assert.equal(checkScraper({ generatedAt: '2026-11-02T11:23:00Z', failures: null, now }).at(-1).level, 'info')
})

test('scrapeFailures : compte les ✗ par source, ignore la synthèse « santé »', () => {
  const log = [
    '2026-11-03T15:24:33Z   ✓ armenieinfotv/armenie (10, 10 datés)',
    '2026-11-03T15:24:40Z   ✗ armradio/news: 403 [Just a moment…]',
    '2026-11-03T15:24:41Z   ✗ armradio/politics: 403',
    '2026-11-03T15:30:05Z   ✗ résumé/hy: alphabet — https://x',
    '2026-11-03T15:31:54Z ✗ santé : 1 problème(s)',
  ].join('\n')
  assert.deepEqual(scrapeFailures(log), { armradio: 2, 'résumé': 1 })
  // Dans un journal de job, seule l'étape du scrape compte : un test qui cite
  // « ✗ au log » ou un script d'alerte qui affiche « grep '✗' » n'est pas une panne.
  const job = [
    '##[group]Run npm test',
    '✔ summarizeAgenda : une réponse vide laisse un ✗ au log',
    '##[group]Run npm run scrape',
    '  ✗ armradio/news: 403',
    '##[group]Run node scripts/health.mjs',
    '✗ brief/hy: alphabet',
  ].join('\n')
  assert.deepEqual(scrapeFailures(job), { armradio: 1 })
})

// Les Shorts : un retard par langue est une file (info) ; un article sans
// AUCUN Short après VIDEO_LATE_DAYS est une action — l'oubli des Mékhitaristes.
const art = (slug, date) => ({ slug, date })
const vid = { youtube: 'b-WvRlj1DdU' }

test('checkVideos : les comptes par langue sont une info tant que la file n’est pas vide', () => {
  const rows = checkVideos({ articles: [art('ani', '2026-10-20')], videos: { ani: { fr: vid } }, langs: ['fr', 'de'], now })
  assert.equal(rows[0].level, 'info')
  assert.match(rows[0].text, /fr 1\/1 · de 0\/1/)
  assert.equal(rows.length, 1)
})

test('checkVideos : toutes les langues complètes → vert', () => {
  const rows = checkVideos({ articles: [art('ani', '2026-10-20')], videos: { ani: { fr: vid, de: vid } }, langs: ['fr', 'de'], now })
  assert.equal(rows[0].level, 'ok')
})

test('checkVideos : un article sans aucun Short devient une action après le délai, pas avant', () => {
  const old = new Date(now.getTime() - VIDEO_LATE_DAYS * 86_400_000).toISOString().slice(0, 10)
  const rows = checkVideos({ articles: [art('mekhitaristes', old), art('neuf', now.toISOString().slice(0, 10))], videos: {}, langs: ['fr'], now })
  const late = rows.find((r) => r.key === 'yt-none-mekhitaristes')
  assert.equal(late.level, 'faire')
  assert.match(late.action, /mekhitaristes/)
  assert.equal(rows.find((r) => r.key === 'yt-none-neuf').level, 'info')
})

// Les Reels : une ligne par compte Facebook/Instagram, Reels partis / Reels
// prêts dans sa langue. Ni « seed » ni « abandonné » ne comptent pour partis.
test('checkSocial : une ligne Reels par compte', () => {
  const rows = checkSocial({ live: true, accounts: [], tokens: [], failures: [], reels: [{ channel: 'facebook-ch', posted: 3, total: 23 }] })
  const row = rows.find((r) => r.key === 'reels-facebook-ch')
  assert.equal(row.level, 'info')
  assert.match(row.text, /\*\*facebook-ch\*\* : Reels 3\/23/)
  assert.ok(!checkSocial({ live: true, accounts: [], tokens: [], failures: [] }).some((r) => r.key.startsWith('reels-')))
})

test('reelCounts : Facebook et Instagram seulement, horodatages ISO seulement', () => {
  const channels = [
    { id: 'facebook-ch', platform: 'facebook', lang: 'fr' },
    { id: 'instagram-org', platform: 'instagram', lang: 'en' },
    { id: 'bluesky-ch', platform: 'bluesky', lang: 'fr' },
  ]
  const items = [
    { id: 'reel:a', kind: 'reel', lang: 'fr' },
    { id: 'reel:b', kind: 'reel', lang: 'fr' },
    { id: 'reel:a', kind: 'reel', lang: 'en' },
    { id: 'culture:a', kind: 'culture', lang: 'fr' },
  ]
  const ledger = {
    channels: {
      'facebook-ch': { posted: { 'reel:a': '2026-11-06T10:23:00.000Z', 'reel:b': 'abandonné 2026-11-06T10:00:00Z', 'reel:c': 'seed', 'culture:a': '2026-11-01T00:00:00Z' } },
    },
  }
  assert.deepEqual(reelCounts({ ledger, items, channels }), [
    { channel: 'facebook-ch', posted: 1, total: 2 },
    { channel: 'instagram-org', posted: 0, total: 1 },
  ])
})

// --- La file YouTube
const it = (slug, lang, addedAt = '2026-11-01T00:00:00Z') => ({ slug, lang, asset: 'x', title: 't', description: 'd', addedAt })
const led = (posted = {}, failed = {}) => ({ version: 1, posted, failed })
const yt = (o) => checkYoutubeQueue({ queue: { version: 1, items: [] }, ledger: led(), auto: '1', now, ...o })

test('checkYoutubeQueue : sans YOUTUBE_AUTO, la file à téléverser en séance est une info', () => {
  const rows = yt({ auto: undefined, queue: { items: [it('ani', 'fr'), it('ani', 'de'), it('vieux', 'en')] }, ledger: led({ 'vieux:en': { at: 'x', id: 'abcdefghijk' } }) })
  const r = rows.find((x) => x.key === 'yt-queue-manual')
  assert.equal(r.level, 'info')
  assert.match(r.text, /^2 vidéo\(s\) à téléverser en séance \(Chrome\)/)
  assert.match(r.text, /ani\/fr/)
  assert.doesNotMatch(r.text, /vieux/)
  assert.equal(yt({ queue: { items: [it('ani', 'fr')] } }).some((x) => x.key === 'yt-queue-manual'), false)
})

test('checkYoutubeQueue : file trop longue ou trop vieille devient une action', () => {
  const many = Array.from({ length: 15 }, (_, i) => it(`s${i}`, 'fr', '2026-11-02T00:00:00Z'))
  assert.equal(yt({ queue: { items: many } }).find((x) => x.key === 'yt-queue-late').level, 'faire')
  const ok = yt({ queue: { items: many.slice(0, 14) } })
  assert.equal(ok.some((x) => x.key === 'yt-queue-late'), false)
  const old = yt({ queue: { items: [it('a', 'fr', '2026-10-25T00:00:00Z')] } })
  assert.match(old.find((x) => x.key === 'yt-queue-late').text, /8 j/)
  assert.equal(yt({ queue: { items: [it('a', 'fr', '2026-10-28T12:00:00Z')] } }).some((x) => x.key === 'yt-queue-late'), false)
})

test('checkYoutubeQueue : un envoi abandonné donne la commande retry', () => {
  const rows = yt({ ledger: led({}, { 'ani:fr': { attempts: 3, last: '2026-11-02T00:00:00Z', error: 'HTTP 400' }, 'b:de': { attempts: 2, last: 'x', error: 'e' } }) })
  const r = rows.find((x) => x.key === 'yt-abandoned-ani:fr')
  assert.equal(r.level, 'faire')
  assert.match(r.action, /youtube-post\.mjs retry ani:fr/)
  assert.equal(rows.some((x) => x.key === 'yt-abandoned-b:de'), false)
})

test('checkYoutubeQueue : un jeton refusé donne la commande youtube-auth, une alerte par langue', () => {
  const f = { attempts: 0, last: '2026-11-02T00:00:00Z', error: 'jeton : invalid_grant' }
  const rows = yt({ ledger: led({}, { 'a:hy': f, 'b:hy': f, 'c:ru': f }) })
  const auth = rows.filter((x) => x.key.startsWith('yt-auth-'))
  assert.deepEqual(auth.map((x) => x.key), ['yt-auth-hy', 'yt-auth-ru'])
  assert.equal(auth[0].action, 'Recoller le jeton YouTube hy : `node scripts/youtube-auth.mjs --lang hy`')
})

test('checkYoutubeQueue : une vidéo restée privée signale l’audit non accordé', () => {
  const rows = yt({ ledger: led({ 'ani:fr': { at: 'x', id: 'abcdefghijk', private: true } }) })
  const r = rows.find((x) => x.key === 'yt-private')
  assert.equal(r.level, 'faire')
  assert.match(r.text, /Audit YouTube non accordé/)
})

test('checkYoutubeQueue : un envoi incertain demande vérification (mark ou retry --drop)', () => {
  const rows = yt({ ledger: led({}, { 'ani:fr': { uncertain: true, last: 'x', error: 'e' } }) })
  assert.match(rows.find((x) => x.key === 'yt-uncertain-ani:fr').action, /mark ani fr .*retry ani:fr --drop/)
})

// Revue du 20 nov. 2026 : trois lignes qui restaient vraies après les faits.
test('checkYoutubeQueue : une vidéo déjà dans culture-videos.json (videos:add) n’est plus en attente', () => {
  const videos = { ani: { fr: { youtube: 'abcdefghijk' } } }
  const rows = yt({ auto: undefined, videos, queue: { items: [it('ani', 'fr'), it('ani', 'de')] } })
  assert.match(rows.find((x) => x.key === 'yt-queue-manual').text, /^1 vidéo\(s\) .*ani\/de$/)
  const old = [it('ani', 'fr', '2026-10-01T00:00:00Z')]
  assert.equal(yt({ videos, queue: { items: old } }).some((x) => x.key === 'yt-queue-late'), false)
})

test('checkYoutubeQueue : jeton recollé — un envoi réussi APRÈS le refus éteint « refusé »', () => {
  const f = { attempts: 0, last: '2026-11-02T00:00:00Z', error: 'jeton : invalid_grant' }
  // Un envoi de l'API réussi le lendemain : le jeton marche.
  const ok = { at: '2026-11-03T10:00:00.000Z', id: 'abcdefghijk', api: true }
  const rows = yt({ ledger: led({ 'z:hy': ok }, { 'a:hy': f, 'b:hy': f }) })
  assert.equal(rows.some((x) => x.key === 'yt-auth-hy'), false)
  assert.match(rows.find((x) => x.key === 'yt-auth-ok-hy').text, /2 envoi\(s\) refusé\(s\) jadis .*le jeton marche/)
  // Un `mark` (envoi à la main) ne prouve rien du jeton ; un succès ANTÉRIEUR non plus.
  assert.ok(yt({ ledger: led({ 'z:hy': { at: '2026-11-03T10:00:00.000Z', id: 'abcdefghijk' } }, { 'a:hy': f }) }).some((x) => x.key === 'yt-auth-hy'))
  assert.ok(yt({ ledger: led({ 'z:hy': { ...ok, at: '2026-11-01T10:00:00.000Z' } }, { 'a:hy': f }) }).some((x) => x.key === 'yt-auth-hy'))
})

test('checkYoutubeQueue : une vidéo privée abandonnée (retry --drop) ne réclame plus l’audit', () => {
  const priv = { 'ani:fr': { at: '2026-11-02T00:00:00.000Z', id: 'abcdefghijk', api: true, private: true } }
  const dropped = retryUpload(led(priv), 'ani:fr', { drop: true, now })
  assert.equal(yt({ ledger: dropped }).some((x) => x.key === 'yt-private'), false)
})

test('checkWorkflows : un échec de video.yml lève son alerte', () => {
  const rows = checkWorkflows({ 'video.yml': { conclusion: 'failure', at: '2026-11-02T00:00:00Z', url: 'u' } }, { now })
  assert.ok(rows.some((r) => r.key === 'wf-video-failure' && r.level === 'faire'))
})

// Le rattrapage : une langue à Short publiable, ni en ligne ni en file, n'a
// plus aucun chemin vers YouTube (dispatch annulé, Short traduit plus tard…).
const shortsOf = (...langs) => ({ shorts: Object.fromEntries(langs.map((l) => [l, { ok: true }])) })
test('checkVideoCatchup : une langue prête, ni en ligne ni en file → action avec la commande', () => {
  const rows = checkVideoCatchup({
    articles: [{ slug: 'ani', result: shortsOf('fr', 'en', 'hy') }],
    videos: { ani: { fr: { id: 'x' } } },
    queue: { items: [{ slug: 'ani', lang: 'en' }] },
  })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].key, 'yt-catchup-ani', 'clé stable par article, sans les langues')
  assert.equal(rows[0].level, 'faire')
  assert.match(rows[0].text, /\(hy\)$/)
  assert.equal(rows[0].action, '`! gh workflow run video.yml --ref main -f slug=ani`')
})
test('checkVideoCatchup : tout en ligne ou en file → rien', () => {
  const rows = checkVideoCatchup({
    articles: [{ slug: 'ani', result: shortsOf('fr', 'en') }, { slug: 'vide', result: shortsOf() }],
    videos: { ani: { fr: { id: 'x' } } },
    queue: { items: [{ slug: 'ani', lang: 'en' }] },
  })
  assert.deepEqual(rows, [])
})
test('checkVideoCatchup : un video.yml en cours n’a pas encore inscrit son travail → rien', () => {
  const rows = checkVideoCatchup({ articles: [{ slug: 'ani', result: shortsOf('fr') }], videos: {}, queue: { items: [] }, rendering: true })
  assert.deepEqual(rows, [])
})

// --- La clé Gemini gratuite (21 déc. 2026) : épuisée, rien ne casse, la
// facture remonte. Le tableau de bord est le seul endroit qui le dit.
const vivant = { primary: { label: 'Gemini', model: 'g', ok: true }, fallbacks: [{ model: 'a:free', ok: true }] }

test('clé gratuite qui répond : ligne ok', () => {
  const row = checkModels({ ...vivant, free: { ok: true } }).find((r) => r.key === 'llm-free')
  assert.deepEqual(row, { key: 'llm-free', level: 'ok', text: 'Gemini gratuit répond — la part payante se lit au log : « gemini : N appels gratuits, M payants »' })
})

test('clé gratuite en 429 : à faire, la clé payante paie', () => {
  const row = checkModels({ ...vivant, free: { ok: false, status: 429, explain: 'Gemini gratuit : quota atteint (HTTP 429)' } }).find((r) => r.key === 'llm-free-429')
  assert.equal(row.level, 'faire')
  assert.match(row.text, /quota gratuit atteint/)
  assert.match(row.text, /clé payante/)
  assert.equal(row.action, 'Lire le quota sur aistudio.google.com/rate-limit (projet gratuit)')
})

test('clé gratuite refusée (401/403) : à faire, vérifier GEMINI_FREE_API_KEY', () => {
  for (const status of [401, 403]) {
    const row = checkModels({ ...vivant, free: { ok: false, status, explain: 'Gemini gratuit : clé refusée' } }).find((r) => r.key === `llm-free-${status}`)
    assert.equal(row.level, 'faire')
    assert.match(row.action, /GEMINI_FREE_API_KEY/)
    assert.match(row.text, /clé payante/)
  }
})

test('sans clé gratuite : aucune ligne de plus', () => {
  assert.deepEqual(checkModels({ ...vivant, free: undefined }), checkModels(vivant))
  assert.ok(!checkModels(vivant).some((r) => r.key.startsWith('llm-free')))
})

test('clé gratuite injoignable (délai, sans statut) : info, sans annoncer un repli payant qui n’a pas lieu', () => {
  const row = checkModels({ ...vivant, free: { ok: false, explain: 'Gemini gratuit : injoignable (délai dépassé)' } }).find((r) => r.key.startsWith('llm-free'))
  assert.equal(row.level, 'info')
  assert.doesNotMatch(row.text, /clé payante/)
})
