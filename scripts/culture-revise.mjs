#!/usr/bin/env node
/**
 * Applique une consigne « /corrige » du propriétaire au fr.md d'un article.
 *
 *   node scripts/culture-revise.mjs <slug> --instruction consigne.md \
 *     --pr-body corps.md --out-body nouveau-corps.md --out-reply reponse.md
 *
 * Appelé par articles-revise.yml sur la branche de la PR. Relit les sources à
 * leur révision enregistrée, réécrit fr.md (date conservée), relance les
 * contrôles du brouillon, réécrit la section automatique du corps de PR — et
 * décoche « Faits vérifiés » : ce qui a été vérifié n'est plus ce qui est écrit.
 * Le texte de la vidéo (short.fr.json), s'il existe, est révisé dans le même
 * appel ; inutilisable, l'ancien n'est gardé que s'il reste fidèle à l'article
 * révisé, sinon il est supprimé — et la réponse le dit (reviseShort).
 *
 * Commentaire qui n'est pas une commande : sortie 0, aucun appel au modèle,
 * une réponse d'aide.
 * Panne du modèle : sortie 1, fr.md inchangé, réponse avec l'erreur.
 */
import { readFile, writeFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { parseReviseCommand, changedParagraphs, newAlerts, reviseReply, UNRECOGNIZED_REPLY } from './lib/culture-commands.mjs'
import { chatDraft } from './lib/culture-llm.mjs'
import {
  buildReviseMessages, parseArticleJson, eventFacts,
} from './lib/culture-prompts.mjs'
import { fetchEntity, refetchSources } from './lib/culture-sources.mjs'
import { loadUnesco } from './lib/culture-unesco.mjs'
import { draftSources } from './lib/culture-validate.mjs'
import { checksFacts, measuresOverlap } from './lib/culture-peopleofar.mjs'
import { entityTexts, editorialAlerts, verifyClaims, reviseShort } from './lib/culture-checks.mjs'
import { parseShortJson, shortHash, shortReference } from './lib/culture-short.mjs'
import { overlapRatio } from './lib/culture-overlap.mjs'
import { parseFrontMatter, serializeFrontMatter } from './lib/culture-markdown.mjs'
import { buildAutoSection, replaceAutoSection, isChecked, uncheck } from './lib/culture-pr.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIR = path.join(root, 'src/data/culture')
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    instruction: { type: 'string' },
    'pr-body': { type: 'string' },
    'out-body': { type: 'string' },
    'out-reply': { type: 'string' },
  },
})
const [slug] = positionals
for (const k of ['instruction', 'pr-body', 'out-body', 'out-reply'])
  if (!values[k]) throw new Error(`usage : culture-revise <slug> --${k} <fichier> (manquant)`)
// Le slug devient un chemin : la branche a déjà été filtrée, on refiltre ici.
if (!/^[a-z0-9-]+$/.test(slug ?? '')) throw new Error(`slug invalide : ${slug}`)

const instruction = parseReviseCommand(await readFile(values.instruction, 'utf-8'))
if (!instruction) {
  console.log('Pas de commande /corrige avec consigne : rien à faire.')
  await writeFile(values['out-reply'], UNRECOGNIZED_REPLY)
  process.exit(0)
}

const fail = async (message) => {
  console.error(`✗ révision : ${message}`)
  await writeFile(values['out-reply'], reviseReply({ error: message }))
  process.exit(1)
}

const base = path.join(DIR, slug)
const frPath = path.join(base, 'fr.md')
const frRaw = await readFile(frPath, 'utf-8')
const fr = parseFrontMatter(frRaw)
const shortPath = path.join(base, 'short.fr.json')
// Absent ou illisible : aucun Short n'est révisé (culture-check signale l'illisible).
const oldShort = parseShortJson(await readFile(shortPath, 'utf-8').catch(() => null))
const meta = JSON.parse(await readFile(path.join(base, 'meta.json'), 'utf-8'))
const prBody = await readFile(values['pr-body'], 'utf-8')

const warnings = []
const entity = meta.qid
  ? await fetchEntity(meta.qid).catch((e) => (warnings.push(`Wikidata indisponible (${e.message}).`), null))
  : null
// Wikipédia de/it ne servent qu'à leur traduction : la révision du français
// ne les lit pas, comme le brouillon ne les a pas lues.
const revisedFrom = draftSources(meta.sources ?? [])
const sources = await refetchSources(revisedFrom, { unesco: loadUnesco() })
const missing = revisedFrom.length - sources.length
if (missing > 0) warnings.push(`${missing} source(s) non relue(s) à leur révision : la vérification des faits est partielle.`)

let res
try {
  res = await chatDraft({
    messages: buildReviseMessages({ title: fr.data.title, description: fr.data.description, body: fr.body, instruction, entity, sources, short: oldShort }),
  })
} catch (e) {
  await fail(e.message)
}
const revised = parseArticleJson(res.text)
if (!revised) await fail(`réponse illisible (JSON attendu) — modèle ${res.model}`)
if (res.fellBack) warnings.push(`Révisé par le modèle de secours ${res.model} (Gemini indisponible).`)

// La vérification des faits est un contrôle, pas une condition : sa panne
// donne `null` (« vérifiez tout à la main »), jamais « rien à signaler ».
const haystack = [...sources.filter(checksFacts).map((s) => s.extract), ...(entity?.facts ?? []), ...eventFacts(meta.agendaEvent), ...entityTexts(entity)]
// La description est publiée (cartes, réseaux) : contrôlée comme le corps (F10).
const checkedText = `${revised.description ?? ''}\n\n${revised.body}`
const verdict = await verifyClaims({ body: checkedText, haystack, chat: chatDraft })
if (verdict.error) console.warn(`✗ claims : ${verdict.error}`)
warnings.push(...verdict.warnings)
const { unsupported } = verdict
const editorial = editorialAlerts(checkedText)
const overlap = overlapRatio(revised.body, sources.filter(measuresOverlap).map((s) => s.extract))

// Tout le front-matter est gardé (la date d'abord) ; seuls titre et description suivent la révision.
const frText = serializeFrontMatter({ ...fr.data, title: revised.title, description: revised.description }, revised.body)
await writeFile(frPath, frText)

// Les références du Short (shortReference), pas les .md bruts : le front-matter
// n'est pas l'article.
const video = reviseShort({ oldShort, returned: parseShortJson(res.text)?.short, oldText: shortReference({ title: fr.data.title, description: fr.data.description, body: fr.body }), newText: shortReference(revised) })
if (video.action === 'updated') await writeFile(shortPath, `${JSON.stringify(video.short, null, 2)}\n`)
if (video.action === 'deleted') {
  await rm(shortPath)
  console.warn(`✗ short supprimé : ${video.reason}`)
}

const auto = buildAutoSection({
  title: revised.title,
  description: revised.description,
  frBody: revised.body,
  meta: { ...meta, model: `${meta.model} ; révision : ${res.model}` },
  unsupported,
  editorial,
  overlap,
  warnings,
  short: video.action === 'none' ? oldShort : video.short,
  shortError: video.action === 'deleted' ? `texte supprimé à la révision, il ne correspondait plus à l’article (${video.reason})` : null,
})
const checked = isChecked(prBody)
let body = replaceAutoSection(prBody, auto)
if (checked) body = uncheck(body)
await writeFile(values['out-body'], body)
await writeFile(
  values['out-reply'],
  reviseReply({
    model: res.model,
    fellBack: res.fellBack,
    changed: changedParagraphs(fr.body, revised.body),
    alerts: newAlerts(prBody, unsupported?.facts ?? []),
    unchecked: checked,
    video: { ...video, same: video.action === 'updated' && shortHash(video.short) === shortHash(oldShort) },
  }),
)
console.log(`Révision de ${slug} appliquée (${res.model}).`)
