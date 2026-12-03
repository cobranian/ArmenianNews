// « L'actualité en vidéo » : les lieux de la fiche deviennent coordonnées + libellés des 7 langues
// (Wikidata), et chaque lieu cherche sa photo libre (Commons, via P18). Aucune image IA, aucune
// photo de presse. Le réseau passe par fetchImpl ; la pause entre appels est injectable (tests).
import { getJson, api, fetchCommonsCandidates } from './culture-sources.mjs'
import { PROJ } from '../../video/scripts/actu-map.mjs'

const LANGS = ['fr', 'de', 'it', 'en', 'es', 'hy', 'ru']
const SEARCH_LANGS = ['fr', 'en', 'hy'] // le nom de la fiche est un exonyme français (R6)
const PAUSE_MS = 300 // Wikidata limite les rafales
const ARMENIA = 'Q399'
// Un pays n'a pas de photo qui le représente honnêtement (« Turquie » → une vue d'Istanbul).
const COUNTRY_CLASSES = ['Q6256', 'Q3624078'] // pays, État souverain

const realSleep = (ms) => new Promise((r) => setTimeout(r, ms))
const fold = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

// Le premier appel part tout de suite, chacun des suivants après une pause.
function paced(sleep = realSleep) {
  let first = true
  return async (fn) => {
    if (!first) await sleep(PAUSE_MS)
    first = false
    return fn()
  }
}

const claimIds = (e, p) => (e?.claims?.[p] ?? []).map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean)

async function getEntities(ids, props, languages, pace, fetchImpl) {
  const j = await pace(() =>
    getJson(
      api('www.wikidata.org', { action: 'wbgetentities', ids: ids.join('|'), props, languages: languages.join('|') }),
      fetchImpl,
    ),
  )
  return j?.entities ?? {}
}

// Code ISO 3 (P298) : celui du pays lui-même, sinon celui de son pays (P17) ; absent si Wikidata ne le dit pas.
// Le planisphère « situer » éclaire ce pays-là : jamais deviné depuis un nom.
// Rangs Wikidata : les énoncés `deprecated` sont ignorés, `preferred` passe avant `normal`.
const ranked = (e, p) => {
  const all = (e?.claims?.[p] ?? []).filter((c) => c.rank !== 'deprecated')
  return [...all.filter((c) => c.rank === 'preferred'), ...all.filter((c) => c.rank !== 'preferred')]
}
const isoOf = (e) => ranked(e, 'P298').map((c) => c.mainsnak?.datavalue?.value).find((v) => /^[A-Z]{3}$/.test(v ?? ''))
async function iso3Of(chosen, isCountry, pace, fetchImpl) {
  if (isCountry) return isoOf(chosen)
  const q = ranked(chosen, 'P17').map((c) => c.mainsnak?.datavalue?.value?.id).find(Boolean)
  if (!q) return undefined
  if (q === ARMENIA) return 'ARM'
  try {
    return isoOf((await getEntities([q], 'claims', ['en'], pace, fetchImpl))[q])
  } catch {
    return undefined // le code est un plus : un échec réseau ne fait pas perdre le lieu
  }
}

export async function resolvePlace({ name, province, country } = {}, fetchImpl = fetch, { sleep } = {}) {
  const pace = paced(sleep)
  for (const language of SEARCH_LANGS) {
    const s = await pace(() =>
      getJson(
        api('www.wikidata.org', { action: 'wbsearchentities', search: name, language, uselang: language, type: 'item', limit: '7' }),
        fetchImpl,
      ),
    )
    const ids = (s?.search ?? []).map((r) => r.id)
    if (!ids.length) continue
    const ents = await getEntities(ids, 'labels|descriptions|claims', LANGS, pace, fetchImpl)
    // Coordonnées exigées ; Arménie par défaut (un « country » explicite lève ce filtre).
    let cands = ids
      .map((id) => ents[id])
      .filter((e) => e?.claims?.P625 && (country || claimIds(e, 'P17').includes(ARMENIA)))
    // Un « country » explicite doit être celui du lieu (P17, ou le lieu lui-même) : sinon
    // « Téhéran » (Iran) devient Teheran, Illinois, et l'épingle tombe aux États-Unis (30 nov. 2026).
    if (country && cands.length) {
      const want = fold(country)
      const qs = [...new Set(cands.flatMap((e) => claimIds(e, 'P17')))]
      let cl = null
      try {
        cl = qs.length ? await getEntities(qs, 'labels', LANGS, pace, fetchImpl) : {}
      } catch {
        // Pays illisible (réseau) : un candidat unique est gardé, des homonymes ne se départagent pas.
      }
      const named = (e) => Object.values(e?.labels ?? {}).some((l) => fold(l.value) === want)
      if (cl) cands = cands.filter((e) => named(e) || claimIds(e, 'P17').some((q) => named(cl[q])))
      else if (cands.length > 1) cands = []
    }
    if (!cands.length) continue
    // R7 : l'ambiguïté se juge sur les candidats dont le libellé (langue de recherche) est EXACTEMENT le nom.
    const exact = cands.filter((e) => fold(e.labels?.[language]?.value) === fold(name))
    if (exact.length > 1 && !province) continue // homonymes sans province : jamais de choix au hasard
    const pool = exact.length ? exact : cands
    let chosen = pool[0]
    if (province && pool.length > 1) {
      const want = fold(province)
      const parents = [...new Set(pool.flatMap((e) => claimIds(e, 'P131')))]
      const pl = parents.length ? await getEntities(parents, 'labels', ['fr', 'en'], pace, fetchImpl) : {}
      const hit = (e) =>
        [
          ...Object.values(e.descriptions ?? {}).map((d) => d.value),
          ...claimIds(e, 'P131').flatMap((q) => Object.values(pl[q]?.labels ?? {}).map((l) => l.value)),
        ].some((t) => fold(t).includes(want))
      chosen = pool.find(hit)
      if (!chosen) continue // homonymes sans la province : langue suivante, puis null
    }
    const v = (l) => chosen.labels?.[l]?.value
    const labels = Object.fromEntries(LANGS.map((l) => [l, v(l) ?? v('en') ?? name]))
    const c = chosen.claims.P625[0].mainsnak.datavalue.value
    const image = chosen.claims.P18?.[0]?.mainsnak?.datavalue?.value
    const video = chosen.claims.P10?.[0]?.mainsnak?.datavalue?.value
    const isCountry = claimIds(chosen, 'P31').some((q) => COUNTRY_CLASSES.includes(q))
    const iso3 = await iso3Of(chosen, isCountry, pace, fetchImpl)
    return { name, qid: chosen.id, lat: c.latitude, lon: c.longitude, labels, ...(image ? { image } : {}), ...(video ? { video } : {}), ...(isCountry ? { isCountry: true } : {}), ...(iso3 ? { iso3 } : {}) }
  }
  return null
}

// Un lieu sans « country » doit être arménien ; s'il ne l'est pas, c'est peut-être un pays que le modèle
// n'a pas qualifié (« Ukraine ») : second essai comme pays, qui n'accepte qu'un vrai pays (isCountry).
export async function resolvePlaceOrCountry(p, fetchImpl = fetch, opts = {}) {
  const r = await resolvePlace(p, fetchImpl, opts)
  if (r || p?.country) return r
  const c = await resolvePlace({ ...p, country: p?.name }, fetchImpl, opts)
  return c?.isCountry ? c : null
}

// Une personne (humain) ou une chose (institution, bâtiment…) de la fiche → son image (P18) et sa vidéo (P10).
// Un mauvais visage est pire que pas de visage : le libellé doit être EXACTEMENT le nom (une chose accepte aussi
// ses alias : « OTSC ») ; des homonymes ne se départagent que si l'un écrase les autres (Pedro Sánchez :
// 103 Wikipédias, les autres 5 au plus) ; sinon aucun choix au hasard.
const HUMAN = 'Q5'
const FAME_MIN = 20 // pages Wikipédia au moins pour départager des homonymes
const FAME_RATIO = 5 // … et 5 fois plus que l'homonyme suivant
async function resolveEntity(name, human, fetchImpl, sleep) {
  const pace = paced(sleep)
  for (const language of SEARCH_LANGS) {
    const s = await pace(() =>
      getJson(api('www.wikidata.org', { action: 'wbsearchentities', search: name, language, uselang: language, type: 'item', limit: '7' }), fetchImpl),
    )
    const ids = (s?.search ?? []).map((r) => r.id)
    if (!ids.length) continue
    const ents = await getEntities(ids, human ? 'labels|claims|sitelinks' : 'labels|aliases|claims|sitelinks', LANGS, pace, fetchImpl)
    const fame = (e) => Object.keys(e?.sitelinks ?? {}).length
    const names = (e) => [...Object.values(e?.labels ?? {}), ...(human ? [] : Object.values(e?.aliases ?? {}).flat())].map((l) => fold(l.value))
    const isHuman = (e) => claimIds(e, 'P31').includes(HUMAN)
    const isCountry = (e) => claimIds(e, 'P31').some((q) => COUNTRY_CLASSES.includes(q))
    const exact = ids
      .map((id) => ents[id])
      .filter((e) => e && (human ? isHuman(e) : !isHuman(e) && !isCountry(e)) && names(e).includes(fold(name)))
      .sort((x, y) => fame(y) - fame(x))
    if (!exact.length) continue
    if (exact.length > 1 && !(fame(exact[0]) >= FAME_MIN && fame(exact[0]) >= FAME_RATIO * fame(exact[1]))) return null
    const e = exact[0]
    const file = (prop) => ranked(e, prop).map((c) => c.mainsnak?.datavalue?.value).find(Boolean)
    const image = file('P18')
    const video = file('P10')
    return image || video ? { name, qid: e.id, ...(image ? { image } : {}), ...(video ? { video } : {}) } : null
  }
  return null
}
export const resolvePerson = ({ name } = {}, fetchImpl = fetch, { sleep } = {}) => resolveEntity(name, true, fetchImpl, sleep)
export const resolveSubject = ({ name } = {}, fetchImpl = fetch, { sleep } = {}) => resolveEntity(name, false, fetchImpl, sleep)

export async function photosFor(places, fetchImpl = fetch, { max = 4, sleep, minWidth } = {}) {
  const pace = paced(sleep)
  const out = []
  for (const p of places) {
    if (out.length >= max) break
    if (!p.image || p.isCountry) continue // un pays : la scène montre son nom, pas une photo
    const found = await pace(() => fetchCommonsCandidates({ files: [p.image], limit: 3, ...(minWidth ? { minWidth } : {}) }, fetchImpl))
    const c = found.find((x) => !/^see above/i.test(x.author) && !/collage/i.test(x.file))
    if (c) out.push({ place: p.name, file: c.file, thumbUrl: c.thumbUrl, author: c.author, license: c.license, commonsUrl: c.commonsUrl })
  }
  return out
}

// Retire des scènes les lieux non résolus. Une carte ou des photos privées de tout lieu deviennent une scène « photos »
// sans lieu (image d'illustration, dessin ou titre seul), MAX_BARE au plus ; une comparaison garde ses valeurs.
const MAX_BARE = 2
const HOOKS = ['keyNumber', 'compare', 'map', 'locator']
export function applyPlaces(fiche, places) {
  const ok = new Set(places.map((p) => p.name))
  let scenes = []
  let bare = 0
  for (const s of fiche.scenes) {
    // Une scène sans lieux (photos sans lieu : elle recevra un fond illustré) passe telle quelle.
    if (!s.places || (s.template === 'photos' && !s.places.length)) {
      scenes.push(s)
      continue
    }
    const kept = s.places.filter((n) => ok.has(n))
    if (s.template === 'compare' && kept.length < 2) {
      const next = { ...s }
      delete next.places
      scenes.push(next)
      continue
    }
    if (!kept.length) {
      if (['map', 'photos', 'locator'].includes(s.template) && bare++ < MAX_BARE) scenes.push({ template: 'photos', factIds: s.factIds, places: [] })
      continue
    }
    const next = { ...s, places: kept }
    if (s.bubbles) next.bubbles = s.bubbles.filter((b) => ok.has(b.place))
    scenes.push(next)
  }
  // L'accroche perdue : la première scène qui peut ouvrir passe devant.
  const hook = scenes.findIndex((s) => HOOKS.includes(s.template))
  if (hook > 0) scenes = [scenes[hook], ...scenes.slice(0, hook), ...scenes.slice(hook + 1)]
  const problems = scenes.length < 5 ? ['trop peu de scènes après résolution des lieux'] : []
  return { fiche: { ...fiche, places: (fiche.places ?? []).filter((p) => ok.has(p.name)), scenes }, problems }
}

// Fenêtre du fond de carte (PROJ, video/scripts/actu-map.mjs), élargie de MAP_MARGIN degrés : au-delà,
// MapScene envoie la caméra hors de la carte (Quito, Chicago, Antalya).
export const MAP_MARGIN = 0.3
export function inMapWindow({ lat, lon } = {}, proj = PROJ, margin = MAP_MARGIN) {
  return (
    Number.isFinite(lat) && Number.isFinite(lon) &&
    lon >= proj.lon0 - margin && lon <= proj.lon1 + margin &&
    lat >= proj.lat0 - margin && lat <= proj.lat1 + margin
  )
}

// Une scène map dont un lieu (résolu) sort de la fenêtre devient une scène photos aux mêmes lieux, sans bulles.
export function mapsInWindow(fiche, places, proj = PROJ, margin = MAP_MARGIN) {
  const byName = new Map(places.map((p) => [p.name, p]))
  const scenes = fiche.scenes.map((s) => {
    if (s.template !== 'map') return s
    if ((s.places ?? []).every((n) => byName.has(n) && inMapWindow(byName.get(n), proj, margin))) return s
    const next = { ...s, template: 'photos' }
    delete next.bubbles
    return next
  })
  return { ...fiche, scenes }
}

// Au-delà de 3 lieux, le planisphère s'encombre : ceux qui sortent de la fenêtre passent avant les autres.
const LOCATOR_MAX = 3
const outsideFirst = (names, inside) => {
  const out = names.filter((n) => !inside(n))
  const keep = new Set((out.length ? out : names).slice(0, LOCATOR_MAX))
  return names.filter((n) => keep.has(n))
}

// Les photos que chaque scène montre vraiment : la règle du rendu (video/src/actu/templates/Photos.tsx,
// scenePhotos) — src, auteur et licence non vides, 4 au plus, dans l'ordre des lieux.
export function scenePhotoCounts(fiche) {
  return fiche.scenes.map((s) => {
    if (s.template !== 'photos' && s.template !== 'portrait') return 0
    const shown = (s.template === 'portrait' ? [s.person] : s.places ?? []).filter((p) => (fiche.photos ?? []).some((x) => x.place === p && x.src && x.author?.trim() && x.license?.trim()))
    return Math.min(4, shown.length)
  })
}

// Carte d'Arménie ou planisphère « situer », selon que les lieux tiennent dans la fenêtre du fond de carte :
//  - map dont un lieu sort de la fenêtre → locator (3 lieux au plus, sans bulles) ;
//  - locator dont tous les lieux sont dans la fenêtre → map ;
//  - aucun locator au final → la 1re scène photos sans photo dont un lieu est hors fenêtre en devient un.
// À passer APRÈS les photos (photoCounts, par scène) et AVANT les fonds illustrés.
export function placeScenes(fiche, places, photoCounts = [], proj = PROJ, margin = MAP_MARGIN) {
  const byName = new Map(places.map((p) => [p.name, p]))
  const inside = (n) => byName.has(n) && inMapWindow(byName.get(n), proj, margin)
  const toLocator = (s) => {
    const next = { ...s, template: 'locator', places: outsideFirst(s.places ?? [], inside) }
    delete next.bubbles
    return next
  }
  let scenes = fiche.scenes.map((s) => {
    if (s.template === 'map' && !(s.places ?? []).every(inside)) return toLocator(s)
    if (s.template === 'locator' && (s.places ?? []).every(inside)) return { ...s, template: 'map' }
    return s
  })
  if (!scenes.some((s) => s.template === 'locator')) {
    const i = scenes.findIndex((s, k) => s.template === 'photos' && !(photoCounts[k] > 0) && (s.places ?? []).some((n) => byName.has(n) && !inside(n)))
    if (i >= 0) scenes = scenes.map((s, k) => (k === i ? toLocator(s) : s))
  }
  return { ...fiche, scenes }
}
