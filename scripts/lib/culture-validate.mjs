// UNE validation, deux usages (spec §3.5) :
//   - culture-check (PR) : toute erreur fait échouer le contrôle ;
//   - le build : les erreurs sont des avertissements, et seules les langues
//     de `langs` sont publiées. Le déploiement horaire ne casse jamais à cause
//     d'un article.
// Une erreur est BLOQUANTE (langs vide) quand publier serait fautif : pas de
// source à citer, licence d'image refusée, fichiers image absents, français
// illisible. Une traduction absente ou périmée retire seulement sa langue.
// Une NOTE n'est jamais bloquante : elle concerne une langue facultative
// (de, it), que culture-check imprime sans échouer.
import { ALL_LANGS, CULTURE_SLUG, CULTURE_RUBRICS, CULTURE_RUBRIC_SLUG_SET, CULTURE_RESERVED_SLUG_SET } from '../../sites.config.js'
import { parseFrontMatter, bodyHash, contentProblems } from './culture-markdown.mjs'
import { isFreeLicense } from './culture-license.mjs'
import { validateShort, shortHash, parseShortJson, shortReference, shortReferenceOf, needSpoken } from './culture-short.mjs'

// TRANSLATED : toutes les langues que culture-translate produit depuis le
// français. de et it y sont FACULTATIVES (spec 2026-10-23, « Culture de/it ») :
// une langue que personne ne relit ne retient jamais un texte relu. Absentes,
// périmées ou invalides, elles vont dans `notes`, jamais dans `errors` — ni
// culture-check ni la PR fr/en/hy/ru n'en dépendent. REQUIRED garde la règle
// d'avant.
export const OPTIONAL = ['de', 'it', 'es']
export const TRANSLATED = ALL_LANGS.filter((l) => l !== 'fr')
export const REQUIRED = TRANSLATED.filter((l) => !OPTIONAL.includes(l))
// La note d'une langue facultative simplement pas encore traduite : le cas
// normal d'un article antérieur à de/it, que le build ne répète pas au log.
export const ABSENT_NOTE = 'absent (traduction facultative)'
// La note d'un Short simplement pas encore rédigé : le cas normal des articles
// antérieurs aux vidéos, que le build ne répète pas au log.
export const SHORT_ABSENT = /^short\.\w+\.json absent : pas de vidéo/

// Les pages Wikipédia de/it (sitelinks du qid) ne servent QU'À leur
// traduction : nom en usage et contrôle de recouvrement. Le brouillon
// français n'en a rien lu — elles ne sont donc citées que sur la page de leur
// langue, et jamais rendues au modèle qui rédige ou révise le français.
const translationOnly = (s) => (s?.kind ?? 'wikipedia') === 'wikipedia' && OPTIONAL.includes(s?.lang)
export const pageSources = (sources, lang) => sources.filter((s) => !translationOnly(s) || s.lang === lang)
export const draftSources = (sources) => sources.filter((s) => !translationOnly(s))
const DATE = /^\d{4}-\d{2}-\d{2}$/
const nonEmpty = (v) => typeof v === 'string' && v.trim() !== ''

// La règle « aucun lien » sur tout ce qu'une langue publie : titre,
// description (cartes, réseaux, moteurs) et corps (F2/F10, 5 déc. 2026).
export function linkProblems({ title, description, body }) {
  return [
    ...contentProblems(title).map((p) => `titre : ${p}`),
    ...contentProblems(description).map((p) => `description : ${p}`),
    ...contentProblems(body).map((p) => `texte : ${p}`),
  ]
}

function parseLang(text) {
  const { data, body } = parseFrontMatter(text)
  if (!nonEmpty(data.title)) throw new Error('title vide')
  if (!nonEmpty(data.description)) throw new Error('description vide')
  if (data.description.length > 160)
    throw new Error(`description de ${data.description.length} caractères (160 au plus)`)
  if (!DATE.test(data.date ?? '')) throw new Error('date AAAA-MM-JJ attendue')
  if (!body) throw new Error('corps vide')
  return {
    title: data.title.trim(),
    description: data.description.trim(),
    date: data.date,
    body,
    sourceHash: data.sourceHash ?? null,
    model: data.model ?? null,
  }
}

// L'événement d'agenda est rendu tel quel dans la page (lien + date) : il
// n'est retenu que s'il est sain, sinon il est tenu pour ABSENT — jamais une
// exception, puisque le build horaire écrit ces pages (un `date` numérique
// faisait lever `ev.date.slice`), jamais un href non https (`javascript:`).
export function validEvent(ev) {
  if (!ev || typeof ev !== 'object') return null
  if (!nonEmpty(ev.title)) return null
  if (typeof ev.url !== 'string' || !ev.url.startsWith('https://')) return null
  // AAAA-MM-JJ en tête : la page en tire la date longue par `slice(0, 10)`.
  if (typeof ev.date !== 'string' || !DATE.test(ev.date.slice(0, 10))) return null
  if (!Number.isFinite(new Date(ev.date).getTime())) return null
  if (ev.location != null && typeof ev.location !== 'string') return { ...ev, location: null }
  return ev
}

// Les cibles des liens Markdown `](…)` d'un corps.
export function linkTargets(body) {
  return new Set([...String(body ?? '').matchAll(/\]\(([^)\s]*)[^)]*\)/g)].map((m) => m[1]))
}

export function chosenImage(meta) {
  const c = Array.isArray(meta?.candidates) ? meta.candidates : []
  return Number.isInteger(meta?.imageChoice) ? (c[meta.imageChoice] ?? null) : null
}

// Les Shorts d'un article (spec vidéo auto). Même partage que les .md : fr et
// en/hy/ru en erreur, de/it/es en note ; un Short absent n'est jamais qu'une
// note (l'article se publie sans vidéo). Si la vidéo d'une langue est DÉJÀ en
// ligne (`videos[slug][lang]`), toute erreur devient une note : la republier
// est hors sujet. `out` ne retient que les Shorts sans aucune erreur.
// Chaque Short se lit contre shortReference de SON article (titre,
// description, corps) — jamais le .md brut, dont le front-matter (sourceHash,
// model, date) blanchissait n'importe quel nombre.
// `frShort` : le Short français qui sert de RÉFÉRENCE aux traductions. Vidéo
// française en ligne, il le reste malgré ses notes : sans lui, toutes les
// autres langues disparaissaient en silence de `out`.
function checkShorts({ slug, texts, shorts, videos, langs, errors, notes }) {
  const out = {}
  const published = (l) => Boolean(videos?.[slug]?.[l])
  const parse = (raw) => (raw == null ? null : parseShortJson(raw))
  // `spoken` est exigé selon l'article FRANÇAIS, pour toutes les langues :
  // needSpoken (sa date, ou un Short français qui porte déjà sa phrase dite),
  // le même verdict que culture-translate.
  const frDate = langs.fr?.date ?? (() => { try { return parseFrontMatter(texts?.fr).data.date } catch { return undefined } })()
  const refOf = (l) => (langs[l] ? shortReference(langs[l]) : shortReferenceOf(texts?.[l]))

  const frRaw = shorts?.fr ?? null
  const frShort = parse(frRaw)
  const requireSpoken = needSpoken(frShort, frDate)
  let frRef = null
  if (frRaw == null) notes.push('short.fr.json absent : pas de vidéo')
  else {
    const problems = frShort ? validateShort(frShort, { lang: 'fr', articleText: refOf('fr'), requireSpoken }) : ['JSON illisible']
    const report = published('fr') ? notes : errors
    for (const p of problems) report.push(`short.fr.json : ${p}`)
    if (!problems.length) out.fr = frShort
    if (!problems.length || (published('fr') && frShort)) frRef = frShort
  }

  for (const l of TRANSLATED) {
    const raw = shorts?.[l] ?? null
    if (raw == null) {
      notes.push(`short.${l}.json absent : pas de vidéo ${l}`)
      continue
    }
    const t = parse(raw)
    // Sans français lisible il n'y a rien à comparer : l'erreur du français suffit.
    if (!frShort && t) continue
    const report = published(l) || OPTIONAL.includes(l) ? notes : errors
    let problems
    if (!t) problems = ['JSON illisible']
    else if (t.sourceHash !== shortHash(frShort)) problems = ['traduction périmée']
    else problems = validateShort(t, { lang: l, articleText: refOf(l), requireSpoken })
    for (const p of problems) report.push(`short.${l}.json : ${p}`)
    // La langue de l'article doit elle-même être publiable.
    if (!problems.length && langs[l] && frRef) out[l] = t
  }
  return { out, frRef }
}

// Une rubrique absente ou inconnue n'est qu'une note : l'article reste publié,
// sous « Tous les articles » seulement. La relecture se fait au téléphone, sans
// moyen d'éditer meta.json : une erreur bloquerait toute publication.
export function validateArticle({ slug, meta, texts, images, shorts, videos }) {
  if (!CULTURE_SLUG.test(slug ?? '')) return { errors: [`slug invalide : ${slug}`], notes: [], langs: {}, shorts: {}, frShort: null }
  // /culture/<rubrique>/ et /culture/<article>/ sont au même niveau : un article
  // dont le slug vaut un slug de rubrique (dans n'importe quelle langue)
  // serait écrasé par la page filtrée. Même règle pour la page Vidéos.
  if (CULTURE_RUBRIC_SLUG_SET.has(slug))
    return { errors: [`slug « ${slug} » réservé à une rubrique Culture`], notes: [], langs: {}, shorts: {}, frShort: null }
  if (CULTURE_RESERVED_SLUG_SET.has(slug))
    return { errors: [`slug « ${slug} » réservé à la page Vidéos de Culture`], notes: [], langs: {}, shorts: {}, frShort: null }
  const fatal = []
  const errors = []
  if (!meta || meta.slug !== slug) fatal.push('meta.json absent, illisible ou de slug incohérent')
  const sources = Array.isArray(meta?.sources)
    ? meta.sources.filter((s) => typeof s?.url === 'string' && s.url.startsWith('https://'))
    : []
  if (!sources.length) fatal.push('meta.json : aucune source https à citer')
  const img = meta?.image ?? null
  if (img) {
    if (!isFreeLicense(img.license)) fatal.push(`licence d'image refusée : ${img.license ?? '(aucune)'}`)
    if (!nonEmpty(img.author) || !nonEmpty(img.commonsUrl)) fatal.push('image sans auteur ou sans lien Commons')
    if (!images?.webp || !images?.jpg) fatal.push('image déclarée mais image.webp / image.jpg absents')
  }
  if ((chosenImage(meta)?.commonsUrl ?? null) !== (img?.commonsUrl ?? null))
    errors.push("image changée (imageChoice) — reposez l'étiquette « traduire »")
  if (meta?.agendaEvent != null && !validEvent(meta.agendaEvent))
    errors.push('meta.json : agendaEvent invalide (ignoré)')

  let fr
  try {
    if (texts?.fr == null) throw new Error('absent')
    fr = parseLang(texts.fr)
  } catch (e) {
    fatal.push(`fr.md : ${e.message}`)
  }
  // Aucun lien, aucune URL, aucun HTML dans le français : BLOQUANT. Ni la PR
  // (GitHub cache commentaires et cibles de liens) ni la consigne au modèle ne
  // suffisaient à le garantir ; le site les publierait, liens cliquables.
  if (fr) for (const p of linkProblems(fr)) fatal.push(`fr.md : ${p} — aucun lien ni HTML (retirez-le)`)
  if (fatal.length) return { errors: [...fatal, ...errors], notes: [], langs: {}, shorts: {}, frShort: null }

  const langs = { fr }
  const hash = bodyHash(fr.body)
  const frLinks = linkTargets(fr.body)
  const notes = []
  if (!CULTURE_RUBRICS.includes(meta.rubrique))
    notes.push(`meta.json : rubrique ${meta.rubrique == null ? 'absente' : `inconnue (${meta.rubrique})`} — une parmi ${CULTURE_RUBRICS.join(', ')}`)
  for (const l of TRANSLATED) {
    const optional = OPTIONAL.includes(l)
    const report = optional ? notes : errors
    if (texts?.[l] == null) {
      report.push(optional ? `${l}.md ${ABSENT_NOTE}` : `${l}.md absent — posez l'étiquette « traduire »`)
      continue
    }
    let t
    try {
      t = parseLang(texts[l])
    } catch (e) {
      report.push(`${l}.md : ${e.message}`)
      continue
    }
    if (t.sourceHash !== hash) {
      report.push(`${l}.md : traduction périmée — reposez l'étiquette « traduire »`)
      continue
    }
    const bad = linkProblems(t)
    if (bad.length) {
      report.push(`${l}.md : ${bad.join(' ; ')} — aucun lien ni HTML`)
      continue
    }
    // Une traduction ne publie aucun lien que le français relu ne porte pas :
    // un lien inventé par le modèle n'a été vu par personne.
    if ([...linkTargets(t.body)].some((u) => !frLinks.has(u))) {
      report.push(`${l}.md : liens absents du français relu`)
      continue
    }
    langs[l] = t
  }
  const { out: publishable, frRef } = checkShorts({ slug, texts, shorts, videos, langs, errors, notes })
  // `frShort` : la référence des traductions (et la piste, `music`), même
  // quand la vidéo française, déjà en ligne, n'est plus dans `shorts`.
  return { errors, notes, langs, shorts: publishable, frShort: frRef }
}

// La case « Faits vérifiés » cochée, hors de la section du robot : définie
// dans culture-checkbox.mjs, sans dépendance, pour qu'articles-publish.yml la
// lise sur la branche de base.
export { FACTS_CHECKED, factsChecked } from './culture-checkbox.mjs'
