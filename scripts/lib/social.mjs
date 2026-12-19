// Publication automatique sur les réseaux : la partie PURE (aucun réseau).
// L'envoi est dans social-send.mjs, l'orchestration dans scripts/social-post.mjs.
//
// Trois règles de sécurité tiennent tout le module :
//
// 1. AU PLUS UNE FOIS. Le registre (src/data/social-posted.json) est écrit et
//    poussé AVANT l'envoi. Un run interrompu au milieu perd au pire une
//    publication ; il n'en double jamais une. Sur un compte de marque, un
//    doublon se voit bien plus qu'un oubli.
//    Mais un échec que la plateforme A DIT (« Media ID is not available »,
//    une clé refusée) n'est pas un doute : rien n'est parti. Depuis le 2 nov.
//    2026, `settle` retire ces articles du registre et les note dans
//    `failed` ; le run suivant les retente, MAX_ATTEMPTS fois au plus. Avant,
//    chacun était perdu pour de bon, et il fallait éditer le registre à la
//    main (PR #125).
// 2. JAMAIS D'ARCHIVE. Un canal absent du registre (nouveau, ou registre
//    effacé) est d'abord AMORCÉ : tout ce qui existe déjà y est marqué « vu »,
//    rien n'est publié. Sans cela, brancher un compte publierait d'un coup les
//    treize articles Culture et toutes les brèves. Exception : les Reels ne
//    sont JAMAIS amorcés — un canal reçoit le catalogue de Reels un par jour.
// 3. AUCUN TEXTE LIBRE. Tout ce qui part vient de fichiers déjà en ligne
//    (titre, description, URL), assemblé par gabarit. Aucun modèle ne rédige
//    un message, et la brève (synthèse automatique non relue) n'est publiée
//    que si SOCIAL_KINDS la demande.
import { SITES, siteOf, briefUrl, cultureUrl, cultureImagePath } from '../../sites.config.js'
import { BRIEF_STRINGS } from '../../src/briefStrings.js'
import { longDate } from './brief-links.mjs'
import { createHmac, randomBytes } from 'node:crypto'
import { creditedShortImages, cleanCredit } from './culture-short-credits.mjs'
import { shortQuestion } from './culture-short.mjs'
import { ACTU_VIDEO_HOST } from './actu-videos.mjs'

// Un canal = un compte sur une plateforme, pour UNE langue. Les noms sont ceux
// des secrets GitHub : un canal n'est actif que si TOUS ses secrets sont posés.
const ACCOUNTS = {
  facebook: (s) => ({ pageId: `FB_PAGE_ID_${s}`, token: `FB_PAGE_TOKEN_${s}` }),
  // Instagram passe par le jeton de la Page Facebook à laquelle il est lié.
  instagram: (s) => ({ userId: `IG_USER_ID_${s}`, token: `FB_PAGE_TOKEN_${s}` }),
  linkedin: (s) => ({ author: `LINKEDIN_AUTHOR_${s}`, token: `LINKEDIN_TOKEN_${s}` }),
  x: (s) => ({
    apiKey: `X_API_KEY_${s}`,
    apiSecret: `X_API_SECRET_${s}`,
    accessToken: `X_ACCESS_TOKEN_${s}`,
    accessSecret: `X_ACCESS_SECRET_${s}`,
  }),
  bluesky: (s) => ({ handle: `BLUESKY_HANDLE_${s}`, password: `BLUESKY_APP_PASSWORD_${s}` }),
  telegram: (s) => ({ token: `TELEGRAM_BOT_TOKEN_${s}`, chat: `TELEGRAM_CHAT_${s}` }),
}

// Un jeu de comptes par langue. ch et org gardent leurs anciens noms (le
// registre et les secrets en dépendent) : fr et en, langues de tête des deux
// vitrines, ont toutes les plateformes. Les autres langues (comptes ouverts à
// partir du 31 oct. 2026) n'ont que les quatre réseaux branchés en automatique
// — LinkedIn n'a pas d'API pour ce site, X a été refusé. Un compte se branche
// en posant ses secrets ; tant qu'il en manque un, le canal est ignoré.
const LANG_PLATFORMS = ['facebook', 'instagram', 'bluesky', 'telegram']
const ACCOUNT_SETS = [
  { key: 'ch', lang: 'fr', platforms: Object.keys(ACCOUNTS) },
  { key: 'org', lang: 'en', platforms: Object.keys(ACCOUNTS) },
  { key: 'de', lang: 'de', platforms: LANG_PLATFORMS },
  { key: 'it', lang: 'it', platforms: LANG_PLATFORMS },
  { key: 'es', lang: 'es', platforms: LANG_PLATFORMS },
  { key: 'hy', lang: 'hy', platforms: LANG_PLATFORMS },
  { key: 'ru', lang: 'ru', platforms: LANG_PLATFORMS },
]
const CHANNEL_LANGS = ACCOUNT_SETS.map((a) => a.lang)

export const CHANNELS = ACCOUNT_SETS.flatMap(({ key, lang, platforms }) =>
  platforms.map((platform) => ({
    id: `${platform}-${key}`,
    platform,
    siteId: siteOf(lang),
    lang,
    env: ACCOUNTS[platform](key.toUpperCase()),
  })),
)

export function secretNames() {
  return [...new Set(CHANNELS.flatMap((c) => Object.values(c.env)))].sort()
}

// Les identifiants d'un canal, ou null s'il en manque un.
export function credentials(channel, env) {
  const out = {}
  for (const [k, name] of Object.entries(channel.env)) {
    const v = env[name]?.trim()
    if (!v) return null
    out[k] = v
  }
  return out
}

export const KINDS = ['culture', 'brief', 'reel']

export function parseKinds(raw) {
  const kinds = String(raw ?? 'culture')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const bad = kinds.filter((k) => !KINDS.includes(k))
  if (bad.length) throw new Error(`SOCIAL_KINDS inconnu : ${bad.join(', ')} (attendu : ${KINDS.join(', ')})`)
  return kinds
}

// --- Ce qu'on peut publier -------------------------------------------------

const BRIEF_TOPICS = 3

export function briefItems(briefs) {
  const out = []
  for (const lang of CHANNEL_LANGS)
    for (const b of briefs[lang] ?? [])
      out.push({
        id: `brief:${b.date}`,
        kind: 'brief',
        lang,
        date: b.date,
        url: briefUrl(lang, b.date),
        title: `${BRIEF_STRINGS[lang].title}, ${longDate(lang, b.date)}`,
        description: b.topics
          .slice(0, BRIEF_TOPICS)
          .map((t) => `• ${t.title.trim()}`)
          .join('\n'),
        image: null,
      })
  return out
}

// Les annonces (src/data/social-announcements.json) : textes écrits à la
// main et relus avant d'être commités. Elles ne sont PAS dans KINDS, donc le
// job horaire ne les publie jamais : elles partent seulement par
// `social-post.mjs test --item annonce:<slug>` (social-test.yml), canal par
// canal. Image : la carte de partage de la vitrine.
export function announceItems(list) {
  const out = []
  for (const a of list)
    for (const lang of CHANNEL_LANGS) {
      const t = a.langs[lang]
      if (!t) continue
      const site = SITES[siteOf(lang)]
      if (!t.url.startsWith(site.host + '/')) throw new Error(`annonce ${a.slug} (${lang}) : URL hors de ${site.host}`)
      out.push({
        id: `annonce:${a.slug}`,
        kind: 'annonce',
        lang,
        date: null,
        url: t.url,
        title: t.title,
        description: t.description,
        cta: t.cta ?? null,
        image: { url: site.host + site.ogImage, width: 1200, height: 630, author: null, license: null },
      })
    }
  return out
}

export function cultureItems(articles) {
  const out = []
  for (const a of articles)
    for (const lang of CHANNEL_LANGS) {
      const t = a.langs[lang]
      if (!t) continue
      out.push({
        id: `culture:${a.slug}`,
        kind: 'culture',
        lang,
        date: a.date,
        url: cultureUrl(lang, a.slug),
        title: t.title,
        description: t.description,
        image: a.image
          ? {
              url: SITES[siteOf(lang)].host + cultureImagePath(a.slug, 'jpg'),
              width: Number(a.image.width) || 0,
              height: Number(a.image.height) || 0,
              author: a.image.author ?? null,
              license: a.image.license ?? null,
            }
          : null,
      })
    }
  return out
}

// Les Reels : les Shorts Culture en musique, servis depuis le bucket R2 public
// des vidéos d'actualité, sous reels/ (une vidéo par langue n'a rien à faire
// dans le dépôt ni dans dist/). Jusqu'au 18 déc. 2026 ils venaient de la
// release GitHub `reels-1`, illisible une fois le dépôt privé : Facebook et
// Instagram y auraient trouvé un 404.
// `reels` (src/data/reels.json) : { [slug]: { [lang]: { asset, music } } }.
// Un Reel n'existe que si l'article ET sa vidéo existent dans la langue :
// URL, titre, description et image sont ceux de l'article, jamais réécrits
// — sauf pour une variante (champ `article`, voir variantReels).
export const REEL_BASE = `${ACTU_VIDEO_HOST}/reels/`

export function reelItems(articles, reels) {
  const metaOf = new Map(articles.map((a) => [a.slug, a.meta]))
  const shortsOf = new Map(articles.map((a) => [a.slug, a.shorts]))
  return cultureItems(articles).flatMap((it) => {
    const slug = it.id.slice('culture:'.length)
    const r = reels?.[slug]?.[it.lang]
    if (!r) return []
    // Les autres photos de la vidéo (une par fait) : celles que l'écran
    // crédite (culture-short-credits.mjs). Absentes : la légende d'avant.
    const more = creditedShortImages(metaOf.get(slug)).map(({ author, license }) => ({ author: author ?? null, license: license ?? null }))
    return [{ ...it, id: `reel:${slug}`, kind: 'reel', question: shortQuestion(shortsOf.get(slug)?.[it.lang], it.lang), video: { url: REEL_BASE + r.asset, music: r.music }, ...(more.length ? { moreImages: more } : {}) }]
  }).concat(variantReels(articles, reels))
}

// Un Short HORS FILE (video/src/erebuni-rome/) : un autre récit sur la photo
// d'un article, sous sa propre clé — l'article a déjà son Reel sous son slug.
// Entrée : { asset, music, article, title, description, date }. L'URL et
// l'image restent celles de l'article (le Reel y renvoie) ; le titre, la
// description et la date sont ceux du Short. Sans son article dans la
// langue, rien : un Reel ne renvoie jamais vers une page absente.
function variantReels(articles, reels) {
  const base = new Map(cultureItems(articles).map((it) => [`${it.id.slice('culture:'.length)}/${it.lang}`, it]))
  return Object.entries(reels ?? {}).flatMap(([key, langs]) =>
    Object.entries(langs).flatMap(([lang, r]) => {
      if (!r.article) return []
      const it = base.get(`${r.article}/${lang}`)
      if (!it) return []
      return [{
        ...it,
        id: `reel:${key}`,
        kind: 'reel',
        question: shortQuestion(null, lang),
        date: r.date ?? it.date,
        title: r.title ?? it.title,
        description: r.description ?? it.description,
        video: { url: REEL_BASE + r.asset, music: r.music },
      }]
    }),
  )
}

// Le jour civil à Erevan (UTC+4, sans heure d'été) : c'est lui qui borne
// « un Reel par jour », pas le jour UTC du runner.
export function yerevanDay(iso) {
  return new Date(Date.parse(iso) + 4 * 3_600_000).toISOString().slice(0, 10)
}

// Instagram refuse une image hors de 4:5 à 1,91:1 — et un post sans image.
export function fitsInstagram(image) {
  if (!image?.width || !image?.height) return false
  const r = image.width / image.height
  return r >= 0.8 && r <= 1.91
}

export function supports(platform, item) {
  // Un Reel est une vidéo : seuls Facebook et Instagram en publient, et
  // l'image n'y joue aucun rôle.
  if (item.kind === 'reel') return platform === 'facebook' || platform === 'instagram'
  // Instagram ne reçoit PLUS d'image, seulement des Reels (consigne du 16 nov.
  // 2026) : un article Culture y part en vidéo, le jour où son Reel passe.
  // `fitsInstagram` reste pour les annonces envoyées à la main.
  return platform !== 'instagram'
}

// --- Le plan ---------------------------------------------------------------

export const MAX_PER_RUN = 2
// Trois essais, une heure d'écart : de quoi passer une panne passagère de la
// plateforme, pas de quoi publier en boucle un post qu'elle refuse.
export const MAX_ATTEMPTS = 3
// L'heure d'écart n'était qu'une intention : les runs de push (un par fusion)
// renvoient eux aussi, et les trois essais d'un Reel partaient en 25 min
// (12 nov. 2026 : 20:32, 20:35, 20:57) — une seule mauvaise passe de Meta
// suffisait à l'abandonner. Un échec sûr attend donc ce délai avant de
// repartir. 50 min et non 60 : le run horaire suivant (déclenché à :23, pas à
// la seconde près) doit toujours le trouver mûr.
export const RETRY_GAP_MS = 50 * 60_000
const ripe = (f, now) => !f || f.uncertain || !(now - Date.parse(f.last) < RETRY_GAP_MS)
// Une clé refusée (mot de passe changé, session révoquée, clé expirée) est la
// panne du COMPTE, pas de l'élément : elle ne compte aucun essai. Avant
// (10 nov. 2026), chaque heure brûlait les trois essais d'un Reel puis passait
// au suivant — 136 éléments abandonnés sur les 14 comptes Meta en quelques
// jours. Lu sur le texte de l'erreur, donc valable aussi pour les échecs déjà
// inscrits au registre : ils repartent seuls une fois la clé recollée.
// Le tableau de bord signale déjà la clé (« Recoller la clé »).
export function isAuthFailure(error) {
  return /Error validating access token|Invalid OAuth access token|session has been invalidated|access token has expired/i.test(String(error ?? ''))
}
const attemptsOf = (f) => (f && !isAuthFailure(f.error) ? (f.attempts ?? 0) : 0)

// Une brève de la veille vaut encore d'être partagée ; au-delà, c'est du passé.
const BRIEF_MAX_AGE_DAYS = 1

// Un Reel dont l'article a moins de cette limite passe avant le catalogue
// ancien : l'article qui vient de paraître est celui qu'on veut montrer.
export const FRESH_REEL_DAYS = 7

function ageDays(date, now) {
  return (Date.parse(now.toISOString().slice(0, 10)) - Date.parse(date)) / 86_400_000
}

// Ne réordonne QUE les Reels : ils occupent leurs positions d'origine, les
// articles et les brèves gardent les leurs. Parmi les Reels, les articles neufs
// d'abord (le plus récent en tête), puis l'ordre de date ancien.
function orderReels(list, now) {
  const slots = list.flatMap((it, i) => (it.kind === 'reel' ? [i] : []))
  const rank = (it) => (ageDays(it.date, now) <= FRESH_REEL_DAYS ? 0 : 1)
  const reels = slots.map((i) => list[i]).sort((a, b) =>
    rank(a) - rank(b)
    || (rank(a) === 0 ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date))
    || a.id.localeCompare(b.id))
  const out = [...list]
  slots.forEach((slot, k) => { out[slot] = reels[k] })
  return out
}

export function emptyLedger() {
  return { version: 1, channels: {} }
}

// Inscrit à la main qu'un élément est parti (un Reel d'essai envoyé par
// `social-post.mjs test`, hors registre — sinon le robot le republierait).
// Rend un NOUVEAU registre. Refuse : canal inconnu, canal sans entrée (il
// serait amorcé au prochain plan, ce n'est pas à `mark` d'en créer une), et un
// horodatage ISO déjà posé. « seed » et « abandonné … » s'écrasent.
export function markPosted(ledger, channel, id, at = new Date().toISOString()) {
  if (!CHANNELS.some((c) => c.id === channel)) throw new Error(`canal inconnu : ${channel}`)
  const entry = ledger?.channels?.[channel]
  if (!entry) throw new Error(`${channel} n'a pas encore d'entrée au registre (le prochain plan l'amorcera) : rien à inscrire`)
  const had = entry.posted?.[id]
  if (typeof had === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(had)) throw new Error(`${channel} : ${id} est déjà parti (${had})`)
  const next = structuredClone(ledger)
  next.channels[channel].posted[id] = at
  return next
}

// Rend { ledger, posts, seeded } sans muter le registre reçu.
export function plan({ items, channels, ledger, kinds, now = new Date(), max = MAX_PER_RUN }) {
  const next = structuredClone(ledger ?? emptyLedger())
  next.channels ??= {}
  const stamp = now.toISOString()
  const posts = []
  const seeded = []
  for (const ch of channels) {
    const mine = items.filter((it) => it.lang === ch.lang)
    const entry = next.channels[ch.id]
    if (!entry) {
      // Amorçage : TOUT ce qui existe, tous types confondus — activer la brève
      // plus tard ne doit pas non plus vider l'archive sur ce compte. Et dans
      // TOUTES les langues : l'id (`culture:<slug>`) est commun aux langues, et
      // une traduction de/it/es rattrapée après coup ferait sinon passer un
      // article ancien pour neuf (revue du 1er nov. 2026). Pas de règle de date :
      // un article garde la date de son brouillon, souvent antérieure à sa
      // publication.
      // Sauf les Reels : ils partent un par jour, donc un compte neuf peut
      // rattraper sans rafale les Shorts déjà tournés.
      next.channels[ch.id] = {
        seededAt: stamp,
        posted: Object.fromEntries(items.filter((it) => it.kind !== 'reel').map((it) => [it.id, 'seed'])),
      }
      seeded.push(ch.id)
      continue
    }
    const failed = entry.failed ?? {}
    // Un Reel par jour d'Erevan et par compte. Compte tout horodatage ISO du
    // jour — y compris un envoi incertain, que `settle` laisse au registre ;
    // un échec sûr en est retiré, et son Reel repart donc le jour même.
    // Ni « seed » ni « abandonné … » ne commencent par un chiffre.
    const today = yerevanDay(stamp)
    let reelDone = Object.entries(entry.posted).some(
      ([id, v]) => id.startsWith('reel:') && /^\d{4}-\d{2}-\d{2}T/.test(v) && yerevanDay(v) === today,
    )
    const candidates = mine
      .filter((it) => !(it.id in entry.posted))
      .filter((it) => attemptsOf(failed[it.id]) < MAX_ATTEMPTS)
      .filter((it) => ripe(failed[it.id], now))
      .filter((it) => kinds.includes(it.kind))
      .filter((it) => supports(ch.platform, it))
      .filter((it) => it.kind !== 'brief' || ageDays(it.date, now) <= BRIEF_MAX_AGE_DAYS)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    const fresh = orderReels(candidates, now)
      // Avant le plafond : un Reel écarté ne doit pas prendre la place d'un
      // article.
      .filter((it) => it.kind !== 'reel' || (!reelDone && (reelDone = true)))
      .slice(0, max)
    for (const it of fresh) {
      entry.posted[it.id] = stamp
      posts.push({ channel: ch.id, item: it })
    }
  }
  return { ledger: next, posts, seeded }
}

// Après l'envoi : un échec SÛR (la plateforme a refusé, ou rien n'était encore
// parti) sort du registre — le run suivant le retente — et entre dans
// `failed`, avec le nombre d'essais ; un succès efface son échec passé.
// Un échec INCERTAIN (délai, coupure, 5xx sur l'appel qui publie) et un envoi
// prévu sans résultat (run interrompu) RESTENT au registre : jamais de
// doublon. Ils sont notés `uncertain`, et le tableau de bord demande de
// vérifier sur le compte.
// `results` : [{ channel, id, ok, uncertain?, error? }] ; `planned` : les
// envois du plan, [{ channel, item: { id } }].
// Rend un NOUVEAU registre.
export function settle(ledger, results, now = new Date(), planned = []) {
  const next = structuredClone(ledger ?? emptyLedger())
  next.channels ??= {}
  const seen = new Set(results.map((r) => `${r.channel} ${r.id}`))
  // Seulement ce que le registre marque « parti » : si le plan n'a pas pu être
  // poussé, rien n'est parti et il n'y a rien à vérifier.
  const missing = planned
    .filter((p) => !seen.has(`${p.channel} ${p.item.id}`))
    .filter((p) => p.item.id in (next.channels[p.channel]?.posted ?? {}))
    .map((p) => ({ channel: p.channel, id: p.item.id, ok: false, uncertain: true, error: 'aucun résultat : run interrompu pendant l’envoi' }))
  for (const r of [...results, ...missing]) {
    const entry = next.channels[r.channel]
    if (!entry) continue
    if (r.ok) {
      if (entry.failed) delete entry.failed[r.id]
      if (entry.failed && !Object.keys(entry.failed).length) delete entry.failed
      continue
    }
    entry.failed ??= {}
    const error = String(r.error ?? '').slice(0, 300)
    if (r.uncertain) {
      entry.failed[r.id] = { uncertain: true, last: now.toISOString(), error }
      continue
    }
    delete entry.posted[r.id]
    if (isAuthFailure(error)) {
      entry.failed[r.id] = { attempts: 0, last: now.toISOString(), error }
      continue
    }
    const attempts = attemptsOf(entry.failed[r.id]) + 1
    entry.failed[r.id] = { attempts, last: now.toISOString(), error }
  }
  return next
}

// Les articles qu'un canal a renoncé à publier (MAX_ATTEMPTS échecs), et ceux
// qui attendent un nouvel essai. Lu par le tableau de bord.
export function ledgerFailures(ledger) {
  const out = []
  for (const [channel, entry] of Object.entries(ledger?.channels ?? {}))
    for (const [id, f] of Object.entries(entry.failed ?? {}))
      out.push({ channel, id, ...f, auth: isAuthFailure(f.error), abandoned: !f.uncertain && attemptsOf(f) >= MAX_ATTEMPTS })
  return out.sort((a, b) => a.channel.localeCompare(b.channel) || a.id.localeCompare(b.id))
}

// --- Les textes ------------------------------------------------------------

const STRINGS = {
  // `colon` : espace avant les deux-points en français ; en arménien, le
  // « but » (՝) — le deux-points latin s'y lirait comme un point final (։).
  fr: { colon: ' : ', read: 'Article complet', bio: 'lien dans la bio', image: 'Image', tags: '#Arménie #CultureArménienne' },
  en: { colon: ': ', read: 'Full article', bio: 'link in bio', image: 'Image', tags: '#Armenia #ArmenianCulture' },
  de: { colon: ': ', read: 'Ganzer Artikel', bio: 'Link in der Bio', image: 'Bild', tags: '#Armenien #ArmenischeKultur' },
  it: { colon: ': ', read: 'Articolo completo', bio: 'link nella bio', image: 'Immagine', tags: '#Armenia #CulturaArmena' },
  es: { colon: ': ', read: 'Artículo completo', bio: 'enlace en la bio', image: 'Imagen', tags: '#Armenia #CulturaArmenia' },
  hy: { colon: '՝ ', read: 'Ամբողջական հոդվածը', bio: 'հղումը՝ պրոֆիլում', image: 'Լուսանկարը', tags: '#Հայաստան #ՀայկականՄշակույթ' },
  ru: { colon: ': ', read: 'Читать полностью', bio: 'ссылка в профиле', image: 'Фото', tags: '#Армения #АрмянскаяКультура' },
}

const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const graphemes = (s) => [...seg.segment(s)].map((x) => x.segment)

export function truncate(text, max) {
  const g = graphemes(text)
  if (g.length <= max) return text
  return g.slice(0, max - 1).join('').trimEnd() + '…'
}

// Le décompte de X : une URL vaut 23, un caractère hors des plages latines,
// arméniennes ou cyrilliques (CJK, emoji) vaut 2.
const X_URL = 23
const X_MAX = 280
function xWeight(text) {
  let n = 0
  for (const ch of text) {
    const c = ch.codePointAt(0)
    const light =
      c <= 0x10ff || (c >= 0x2000 && c <= 0x200d) || (c >= 0x2010 && c <= 0x201f) || (c >= 0x2032 && c <= 0x2037)
    n += light ? 1 : 2
  }
  return n
}

function fitX(text, budget) {
  if (xWeight(text) <= budget) return text
  const g = graphemes(text)
  while (g.length && xWeight(g.join('') + '…') > budget) g.pop()
  return g.join('').trimEnd() + '…'
}

// LinkedIn lit le champ `commentary` en « little text format » : ces
// caractères non échappés tronquent le post ou le font refuser.
export function escapeLittleText(s) {
  return s.replace(/[\\|{}@[\]()<>#*_~]/g, (c) => `\\${c}`)
}

function credit(item, s) {
  // Un Reel à plusieurs images crédite chacune, une ligne par photo, dans
  // l'ordre de la vidéo.
  const lines = [item.image, ...(item.moreImages ?? [])]
    // Texte Commons, éditable par tous : nettoyé (cleanCredit) avant de
    // partir sous le nom du site — ni lien, ni @mention, ni #hashtag.
    .map((img) => img && { author: cleanCredit(img.author), license: cleanCredit(img.license) })
    .filter((img) => img?.author || img?.license)
    .map((img) => `${s.image}${s.colon}${[img.author, img.license].filter(Boolean).join(', ')}`)
  return [...new Set(lines)].join('\n') || null
}

// Chaque lien publié dit de quel réseau il vient : sans ce marqueur, GA4
// range ces visites en « direct » ou « referral » mêlés, et rien ne permet de
// savoir quel réseau vaut l'effort. Le canonical des pages ignore la query,
// donc rien ne change pour l'indexation. Instagram n'a pas de lien cliquable
// dans un post (« lien dans la bio ») : son texte reste nu.
export function tagged(url, platform, medium = 'social') {
  const u = new URL(url)
  u.searchParams.set('utm_source', platform)
  u.searchParams.set('utm_medium', medium)
  return u.toString()
}

export function compose(platform, item) {
  const s = STRINGS[item.lang]
  if (!s) throw new Error(`pas de gabarit social en ${item.lang}`)
  const head = `${item.title}\n\n${item.description}`
  const reel = item.kind === 'reel'
  if (platform !== 'instagram') item = { ...item, url: tagged(item.url, platform, reel ? 'reel' : 'social') }
  switch (platform) {
    case 'facebook':
      if (reel) {
        const tail = [credit(item, s), item.video.music].filter(Boolean).join('\n')
        return { videoUrl: item.video.url, description: [head, reel ? item.question : null, item.url, tail].filter(Boolean).join('\n\n') }
      }
      return { message: head, link: item.url }
    case 'linkedin':
      return {
        commentary: escapeLittleText(truncate(head, 2900)),
        url: item.url,
        title: truncate(item.title, 200),
        description: truncate(item.description, 250),
      }
    case 'x': {
      const budget = X_MAX - X_URL - 2
      const withDesc = `${item.title}\n\n${item.description}`
      const body = xWeight(withDesc) <= budget ? withDesc : fitX(item.title, budget)
      return { text: `${body}\n\n${item.url}` }
    }
    case 'bluesky':
      return {
        // La carte de lien porte déjà le titre : quand titre + texte dépassent
        // 300, on garde le texte entier plutôt que d'en couper la fin.
        text: graphemes(head).length <= 300 ? head : truncate(item.description, 300),
        lang: item.lang,
        embed: { uri: item.url, title: truncate(item.title, 300), description: truncate(item.description, 300) },
        // Sans vignette, la carte de lien Bluesky n'est qu'un cadre de texte.
        // Une brève n'a pas d'image : elle prend la carte de partage du site.
        thumbUrl: item.image?.url ?? SITES[siteOf(item.lang)].host + SITES[siteOf(item.lang)].ogImage,
      }
    case 'telegram':
      return { text: `${head}\n\n${item.url}` }
    case 'instagram': {
      const link = `${item.cta ?? s.read}${s.colon}${item.url.replace(/^https:\/\//, '')} (${s.bio})`
      const rest = [reel ? item.question : null, link, credit(item, s), reel ? item.video.music : null, s.tags].filter(Boolean)
      let caption = [head, ...rest].join('\n\n')
      if (reel && graphemes(caption).length > 2200) {
        // La question doit survivre : on raccourcit la description de tête,
        // jamais la fin de la légende.
        const room = 2200 - graphemes([`${item.title}\n\n`, ...rest.map((x) => `\n\n${x}`)].join('')).length
        caption = [`${item.title}\n\n${truncate(item.description, Math.max(room, 1))}`, ...rest].join('\n\n')
      }
      caption = truncate(caption, 2200)
      return reel ? { videoUrl: item.video.url, caption } : { imageUrl: item.image.url, caption }
    }
    default:
      throw new Error(`plateforme inconnue : ${platform}`)
  }
}

// --- OAuth 1.0a (X) --------------------------------------------------------

const pct = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

// `params` : les paramètres de requête ou de formulaire à signer. Un corps JSON
// (l'API v2 de X) n'en fait pas partie.
export function oauth1Header({ method, url, params = {} }, creds, { nonce, timestamp } = {}) {
  const oauth = {
    oauth_consumer_key: creds.apiKey,
    oauth_nonce: nonce ?? randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(timestamp ?? Math.floor(Date.now() / 1000)),
    oauth_token: creds.accessToken,
    oauth_version: '1.0',
  }
  const all = { ...params, ...oauth }
  const paramStr = Object.keys(all)
    .map((k) => [pct(k), pct(String(all[k]))])
    .sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : 1) : a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join('&')
  const base = [method.toUpperCase(), pct(url), pct(paramStr)].join('&')
  const key = `${pct(creds.apiSecret)}&${pct(creds.accessSecret)}`
  const signature = createHmac('sha1', key).update(base).digest('base64')
  const fields = { ...oauth, oauth_signature: signature }
  return (
    'OAuth ' +
    Object.keys(fields)
      .sort()
      .map((k) => `${pct(k)}="${pct(fields[k])}"`)
      .join(', ')
  )
}

// Retire toute valeur secrète d'un message avant de l'écrire au log : une
// API qui renvoie la requête dans son erreur ne doit pas publier le jeton.
export function redact(text, secrets) {
  let out = String(text)
  for (const v of secrets) if (v && v.length >= 6) out = out.split(v).join('***')
  return out
}
