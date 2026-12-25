// Traduit le texte du Short d'un article dans une langue (Task 5 de la vidéo
// automatique). Pas d'accès disque : le modèle (`chat`, chatResilient en
// production) est injecté, l'appelant écrit le fichier.
//
// Rend { short, model, fellBack } où short = { facts, outroTitle, ytTitle,
// ytLead, sourceHash, model } — sans `music` : la piste est celle du short
// français. Lève une Error en clair si la réponse est illisible, refusée par
// la garde d'alphabet ou non conforme à validateShort (contre l'article de la
// langue : tout nombre du short doit s'y lire).
import { buildShortTranslateMessages } from './culture-prompts.mjs'
import { parseShortJson, validateShort, shortHash, needSpoken } from './culture-short.mjs'
import { translationScriptProblem } from './brief-script.mjs'

// `requireSpoken` : needSpoken(shortFr, date du fr.md), calculé par l'appelant.
// Par défaut, exigé seulement si le Short français en porte : la traduction d'un
// article ancien, sans voix, n'a pas à inventer de phrase dite.
export async function translateShort({ lang, shortFr, articleText, chat, sticky = null, requireSpoken = needSpoken(shortFr) }) {
  const res = await chat({ sticky, temperature: 0.2, messages: buildShortTranslateMessages({ lang, short: shortFr, articleText, spoken: requireSpoken }) })
  const parsed = parseShortJson(res.text)
  if (!parsed) throw new Error('réponse illisible (JSON attendu)')
  const { facts, outroTitle, ytTitle, ytLead, ytQuestion } = parsed
  const short = { facts, outroTitle, ytTitle, ytLead }
  if (typeof shortFr?.ytQuestion === 'string' && shortFr.ytQuestion.trim() !== '') {
    if (typeof ytQuestion !== 'string' || ytQuestion.trim() === '') throw new Error(`ytQuestion manquant (\`${res.model}\`) : la question au spectateur n'est pas traduite`)
    short.ytQuestion = ytQuestion
  }
  const errors = validateShort(short, { lang, articleText, requireSpoken })
  if (errors.length) throw new Error(`short non conforme (\`${res.model}\`) : ${errors.join(' ; ')}`)
  const texts = [...short.facts.flatMap((f) => [f.eyebrow, f.title, f.text, f.spoken ?? '']), short.outroTitle, short.ytTitle, short.ytLead, short.ytQuestion ?? '']
  const script = translationScriptProblem(texts.join('\n'), lang)
  if (script) throw new Error(`garde d'alphabet (\`${res.model}\`) : ${script} — vidéo non écrite`)
  return { short: { ...short, sourceHash: shortHash(shortFr), model: res.model }, model: res.model, fellBack: Boolean(res.fellBack) }
}
