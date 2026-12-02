// « L'actualité en vidéo » dans les sept langues (décision de Nareg, 3 déc. 2026) : une vidéo VALIDÉE en français
// part d'elle-même dans les six autres langues. On traduit le texte fr validé, jamais les articles : un texte
// réécrit pourrait dire autre chose que celui qu'il a validé.
//
// Gardes d'une traduction, toutes avant la voix :
// - checkScript (scènes, libellés, longueurs, nombres soutenus par la fiche, alphabet, durée) ;
// - numberProblems : MÊMES nombres que le fr, scène par scène (un « 359,97 » devenu « 359,79 » est soutenu par
//   aucun fait… sauf si la fiche en contient un voisin ; la comparaison au fr ferme ce trou) ;
// - domainProblems : la fin cite la vitrine de la langue (armenianews.org en en/es/hy/ru) ;
// - la fidélité aux faits, vérifiée par un second appel (fidelityMessages, comme l'édition fr).
// Trois essais, chaque refus renvoyé au modèle avec ses raisons ; au-delà, la langue est sautée pour ce sujet.
import { SITES, ALL_LANGS } from '../../sites.config.js'
import { LANG_NAME, MAX_EYEBROW, MAX_QUOTE, MAX_TITLE, parseScript, checkScript } from './actu-script.mjs'
import { numbersIn } from './actu-numbers.mjs'
import { fidelityMessages, parseFidelity } from './actu-narration.mjs'
import { withFeedback } from './actu-feedback.mjs'

export const TRANSLATE_LANGS = ALL_LANGS.filter(l => l !== 'fr')

const DOMAINS = Object.values(SITES).map(s => new URL(s.host).hostname)

/** Le domaine (sans https) de la vitrine qui sert `lang`. */
export function domainFor(lang) {
  const site = Object.values(SITES).find(s => s.pages.some(p => p.lang === lang))
  if (!site) throw new Error(`langue sans vitrine : ${lang}`)
  return new URL(site.host).hostname
}

const sceneTexts = s => [s.spoken, s.eyebrow, s.title, ...(s.labels ?? []), s.quoteText ?? '']
const outroTexts = o => [o?.spoken ?? '', o?.kicker ?? '']

export function translatePrompt(fiche, places, frScript, lang) {
  const nom = LANG_NAME[lang] ?? lang
  const lieux = places.map(p => `- ${p.labels?.fr ?? p.name} : écrire « ${p.labels?.[lang] ?? p.name} »`).join('\n')
  // quoteText dépend de la langue de l'EXTRAIT, pas du français : un extrait en français a un quoteText vide en fr,
  // et doit en avoir un dans toutes les autres langues (refus du 3 déc. : « quoteText vide » ×6).
  const quotes = fiche.scenes
    .map((sc, i) => {
      if (sc.template !== 'quote') return null
      const fact = fiche.facts.find(f => f.id === sc.factIds?.[0])
      return fact?.lang && fact.lang !== lang
        ? `- scène ${i + 1} : quoteText OBLIGATOIRE = ce fait traduit en ${nom}, fidèle, ${MAX_QUOTE} caractères au plus : « ${fact.text} »`
        : `- scène ${i + 1} : quoteText = chaîne vide (l'extrait est déjà en ${nom})`
    })
    .filter(Boolean)
  return [
    {
      role: 'system',
      content:
        `Tu traduis en ${nom} le texte VALIDÉ d'une courte vidéo d'actualité verticale (texte dit et texte affiché).\n` +
        `Règles absolues :\n` +
        `- Traduction fidèle : rien d'ajouté, rien d'omis, aucun fait nouveau. Même nombre de scènes, dans le même ordre.\n` +
        `- Exactement les MÊMES nombres, en chiffres (jamais en lettres), à la notation de la langue (décimale à point en anglais, virgule ailleurs ; milliers séparés par une espace, ou une virgule en anglais).\n` +
        `- Phrases naturelles pour l'oreille d'un auditeur ${nom === 'arménien' ? 'arménophone' : 'natif'}, en écriture de la langue.\n` +
        `- Noms de lieux : exactement l'écriture donnée ci-dessous. Noms de personnes : la graphie usuelle de la langue.\n` +
        `- Le texte français cite « ${domainFor('fr')} » : écrire « ${domainFor(lang)} » à la place.\n` +
        `- eyebrow : ${MAX_EYEBROW} caractères AU PLUS, title : ${MAX_TITLE} au plus — raccourcir plutôt que dépasser.\n` +
        `- Grands nombres : la MÊME forme que le français — « 1 milliard 240 millions » devient « 1 billion 240 million » ou son équivalent, jamais « 1 240 000 000 ».\n` +
        `- Mêmes champs, de longueur comparable : spoken, eyebrow, title, labels (autant que le français), quoteText (voir « Citations » ; vide hors d'une scène quote).\n` +
        `Réponds par UN objet JSON de même forme que le texte français, sans autre texte.`,
    },
    {
      role: 'user',
      content:
        `Faits (seuls connus) :\n${fiche.facts.map(f => `- ${f.text}`).join('\n')}\n\nLieux :\n${lieux || '(aucun)'}\n` +
        (quotes.length ? `\nCitations :\n${quotes.join('\n')}\n` : '') +
        `\nTexte français validé :\n${JSON.stringify({ scenes: frScript.scenes, outro: frScript.outro }, null, 2)}`,
    },
  ]
}

// Lectures des nombres d'une suite de textes ; chaque nombre gardé avec sa forme écrite. Même découpage que RE
// (actu-numbers.mjs) : « 5, 6 » reste deux nombres, « 42 031 » un seul.
const NUM = /(?<!\d)(?:\d{1,3}(?:[ \u00a0\u202f\u2009'\u2019.,]\d{3})+(?!\d)|\d+[.,]\d+|\d+)/g
function numbers(texts) {
  const out = []
  for (const t of texts) for (const m of String(t ?? '').matchAll(NUM)) out.push({ shown: m[0], readings: numbersIn(m[0]) })
  return out
}
const covers = (a, b) => [...a.readings].some(r => b.some(x => x.readings.has(r)))

/** Les nombres d'une scène traduite doivent être ceux de la scène française, et réciproquement. */
export function numberProblems(frScript, script) {
  const problems = []
  const pairs = [
    ...frScript.scenes.map((s, i) => [`scène ${i + 1}`, sceneTexts(s), script.scenes?.[i] ? sceneTexts(script.scenes[i]) : []]),
    ['générique', outroTexts(frScript.outro), outroTexts(script.outro)],
  ]
  for (const [où, a, b] of pairs) {
    const nf = numbers(a)
    const nt = numbers(b)
    for (const n of nt) if (!covers(n, nf)) problems.push(`${où} : le nombre « ${n.shown} » n'est pas dans le texte français`)
    for (const n of nf) if (!covers(n, nt)) problems.push(`${où} : le nombre « ${n.shown} » du texte français a disparu`)
  }
  return problems
}

/** La fin cite la vitrine de la langue, jamais celle de l'autre. */
export function domainProblems(script, lang) {
  const own = domainFor(lang)
  const all = [...(script.scenes ?? []).flatMap(sceneTexts), ...outroTexts(script.outro)].join('\n')
  return DOMAINS.filter(d => d !== own && all.includes(d)).map(d => `« ${d} » cité : écrire « ${own} », la vitrine de cette langue`)
}

/** → { script, problems } ; problems vide = publiable. `ask(messages, temperature)` → texte du modèle. */
export async function translateScript({ fiche, places, frScript, lang, ask, tries = 3 }) {
  let problems = []
  let script = null
  for (let n = 0; n < tries; n++) {
    script = parseScript(await ask(withFeedback(translatePrompt(fiche, places, frScript, lang), problems), 0.2), fiche, lang)
    if (!script) {
      problems = ['réponse illisible : un objet JSON { scenes, outro } attendu']
      continue
    }
    problems = [...checkScript(script, fiche, places, lang), ...numberProblems(frScript, script), ...domainProblems(script, lang)]
    if (problems.length) continue
    // Le renvoi au site est la formule de fin de la maison, pas un fait : la vérification le connaît.
    const withSite = { ...fiche, facts: [...fiche.facts, { id: 'site', text: `Tous les détails sont sur ${domainFor(lang)}.` }] }
    problems = parseFidelity(await ask(fidelityMessages(withSite, script), 0), script)
    if (!problems.length) return { script, problems }
  }
  return { script, problems: problems.length ? problems : ['traduction impossible'] }
}

/** Ce qui reste à faire pour chaque langue : traduire (pas de script), faire la voix (pas de voice.<lang>.mp3). */
export function planLangs({ keys, langs, exists }) {
  return Object.fromEntries(
    langs.map(lang => [
      lang,
      {
        translate: keys.filter(k => !exists(`${k}/script.${lang}.json`)),
        voice: keys.filter(k => !exists(`${k}/voice.${lang}.mp3`)),
      },
    ]),
  )
}
