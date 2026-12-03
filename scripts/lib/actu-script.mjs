// Le texte d'UNE langue de « L'actualité en vidéo » : prompt, lecture de la réponse, contrôles.
// Rien n'est relu par un humain avant publication : checkScript est la dernière garde. Logique pure, aucun réseau.
// Aucun nombre dit ou affiché qui ne soit dans la fiche ; aucun alphabet de travers ; durée tenue.
import { ambiguousNumbers, numberWords, numbersIn, unbackedNumbers } from './actu-numbers.mjs'
import { translationScriptProblem } from './brief-script.mjs'
import { NARRATION_RULES } from './actu-narration.mjs'
import { mentions, sceneStructureProblems } from './actu-fiche.mjs'

// Débit de la voix, en caractères DITS (spokenLength) par seconde. fr : 46 voix du 30 nov. 2026 ; les six autres
// langues : les 19 voix traduites acceptées du 2 déc. (écart à la mesure ≤ 12 %, « taux de change » compris, que
// l'ancien compte brut refusait à 18-34 % : ses nombres à virgule se disent longuement dans toutes les langues).
export const RATE = { fr: 17.9, en: 16.2, es: 16.9, de: 16.8, it: 16.8, hy: 16.6, ru: 15.6 }
const DEFAULT_RATE = 15.5
export const MIN_S = 35
export const MAX_S = 75
export const MAX_EYEBROW = 28
export const MAX_TITLE = 60
export const MAX_QUOTE = 140

export const LANG_NAME = { fr: 'français', de: 'allemand', it: 'italien', en: 'anglais', es: 'espagnol', hy: 'arménien', ru: 'russe' }
const rate = lang => RATE[lang] ?? DEFAULT_RATE

// Longueur DITE : « 1,08% » compte 5 caractères et se dit en 30. Poids ajustés (avec RATE.fr) sur 46 voix
// françaises du 30 nov. 2026 (erreur type 8,6 % → 5 %), appliqués à toutes les langues depuis le 3 déc. : un
// « 359,97 » se dit aussi en lettres en anglais ou en russe (voix refusées à 30 % quand seul le fr les comptait).
export function spokenLength(text) {
  const n = [...String(text)].length
  const count = re => (String(text).match(re) ?? []).length
  return n + 2.5 * count(/\d/g) + 4 * count(/%/g) + 6 * count(/\d[.,]\d/g)
}

// Nombre de pastilles que chaque gabarit attend.
function expectedLabels(sc) {
  switch (sc?.template) {
    case 'keyNumber': return 1
    case 'compare': return 2
    case 'tally': return Array.isArray(sc.values) ? sc.values.length : 0
    default: return 0 // map, photos, locator : aucune pastille
  }
}

// Le fait d'une scène « quote » vient-il d'un article dans une AUTRE langue que la vidéo ? (lang absente : non.)
function quoteEtrangere(sc, fiche, lang) {
  const l = fiche.facts.find(f => f.id === sc?.factIds?.[0])?.lang
  return Boolean(l) && l !== lang
}

export function scriptPrompt(fiche, places, lang) {
  const nom = LANG_NAME[lang] ?? lang
  const lieux = places.map(p => `- ${p.name} : écrire « ${p.labels?.[lang] ?? p.name} »`).join('\n')
  const scenes = fiche.scenes
    .map((sc, i) => {
      const faits = (sc.factIds ?? []).map(id => fiche.facts.find(f => f.id === id)?.text).filter(Boolean).join(' / ')
      const detail = [sc.value && `valeur ${sc.value}`, sc.values && `valeurs ${sc.values.join(' | ')}`, sc.places && `lieux ${sc.places.join(', ')}`, sc.person && `personne ${sc.person}, à nommer dans la phrase dite`]
        .filter(Boolean)
        .join(' ; ')
      const q = sc.template === 'quote' ? (quoteEtrangere(sc, fiche, lang) ? ' [quoteText à écrire]' : ' [quoteText vide]') : ''
      return `${i + 1}. ${sc.template}${detail ? ` (${detail})` : ''}${q} — ${faits}`
    })
    .join('\n')
  const faits = fiche.facts.map(f => `- ${f.text}`).join('\n')
  const exemple = {
    scenes: [{ spoken: '…', eyebrow: '…', title: '…', labels: ['…'], quoteText: '' }],
    outro: { spoken: '…', kicker: '…' },
  }
  return [
    {
      role: 'system',
      content:
        `Tu écris le texte dit et affiché d'une courte vidéo d'actualité verticale, en ${nom}.\n` +
        `Règles absolues :\n` +
        `- Aucun fait, nombre ou nom qui ne soit dans la fiche ci-dessous.\n` +
        `- Tous les nombres en CHIFFRES (jamais en lettres), tels que dans la fiche.\n` +
        `- Phrases pour l'oreille : courtes, une idée chacune, pas de parenthèses ni de sigles.\n` +
        `- La première phrase est l'accroche.\n` +
        NARRATION_RULES +
        `- Noms de lieux : exactement l'écriture donnée ci-dessous.\n` +
        `- Durée dite visée : ${MIN_S} à ${MAX_S} secondes, soit ${Math.round(MIN_S * rate(lang))} à ${Math.round(MAX_S * rate(lang))} caractères en tout.\n` +
        `- Par scène : spoken (la phrase dite), eyebrow (${MAX_EYEBROW} caractères au plus), title (${MAX_TITLE} au plus), labels (keyNumber 1 libellé, compare 2, tally autant que de valeurs, map, photos, locator, quote et portrait aucun).\n` +
        `- Scène quote : l'extrait original est affiché par la vidéo ; « quoteText » = le fait cité, en ${nom}, fidèle et sans rien ajouter (une phrase, ${MAX_QUOTE} caractères au plus) quand la scène porte [quoteText à écrire], chaîne vide quand elle porte [quoteText vide] ; chaîne vide pour toute autre scène. labels : aucun.\n` +
        `- outro : spoken (la phrase finale) et kicker (ligne du générique).\n` +
        `Réponds par UN objet JSON, sans autre texte : ${JSON.stringify(exemple)}`,
    },
    {
      role: 'user',
      content: `Titre : ${fiche.title}\n\nFaits :\n${faits}\n\nLieux :\n${lieux || '(aucun)'}\n\nScènes (${fiche.scenes.length}, une entrée par scène, dans l'ordre) :\n${scenes}`,
    },
  ]
}

function parseJson(reply) {
  const s = String(reply ?? '')
  const m = s.match(/```(?:json)?\s*([\s\S]*?)```/)
  try {
    return JSON.parse((m ? m[1] : s).trim())
  } catch {
    return null
  }
}

const str = x => (typeof x === 'string' ? x.trim() : '')

/** Réponse du modèle → Script, ou null si elle est illisible. Le nombre de scènes n'est PAS contrôlé ici : checkScript. */
export function parseScript(reply, fiche, lang) {
  const data = parseJson(reply)
  if (!data || typeof data !== 'object' || !Array.isArray(data.scenes) || !data.scenes.length) return null
  if (!data.outro || typeof data.outro !== 'object') return null
  // La virgule décimale partout sauf en anglais (les sources écrivent « 84.88 % », « 470.27 drams ») ; jamais une
  // date « 30.11.2026 » ni « 1.216 ». Milliers d'un entier de 5 chiffres et plus : « 42074 » → « 42 074 » (une année reste).
  const txt = v =>
    lang === 'en'
      ? str(v)
      : str(v)
          .replace(/(?<![\d.,])(\d+)\.(\d{1,2})(?![\d]|[.,]\d)/g, '$1,$2')
          .replace(/(?<![\d.,\u00a0])\d{5,}(?![\d]|[.,]\d)/g, n => n.replace(/\B(?=(\d{3})+$)/g, '\u00a0'))
  const scenes = data.scenes.map(sc => ({
    spoken: txt(sc?.spoken),
    eyebrow: txt(sc?.eyebrow),
    title: txt(sc?.title),
    labels: Array.isArray(sc?.labels) ? sc.labels.map(txt) : [],
    quoteText: txt(sc?.quoteText),
  }))
  return { lang, scenes, outro: { spoken: txt(data.outro.spoken), kicker: txt(data.outro.kicker) } }
}

/** Problèmes (en français) d'un script ; liste vide = publiable. */
export function checkScript(script, fiche, places, lang) {
  const problems = []
  const sc = script?.scenes ?? []
  if (sc.length !== fiche.scenes.length) problems.push(`${sc.length} scènes pour une fiche à ${fiche.scenes.length}`)

  const backed = new Set()
  for (const f of fiche.facts) for (const n of numbersIn(f.text)) backed.add(n)
  const noter = (où, texte, champ = où) => {
    if (['fr', 'de', 'it', 'es'].includes(lang)) {
      for (const n of ambiguousNumbers(texte)) problems.push(`${où} : nombre ambigu « ${n} » — écrire 233 494 (espace) ou 1,9 (décimale courte)`)
    }
    for (const w of numberWords(texte, lang)) problems.push(`${où} : nombre en lettres « ${w} » — écrire en chiffres`)
    for (const n of unbackedNumbers(texte, backed)) problems.push(`${champ} : le nombre « ${n} » n'est dans aucun fait de la fiche`)
  }

  sc.forEach((s, i) => {
    const où = `scène ${i + 1}`
    if (!s.spoken) problems.push(`${où} : texte dit vide`)
    if ([...s.eyebrow].length > MAX_EYEBROW) problems.push(`${où} : surtitre trop long (${[...s.eyebrow].length} caractères, ${MAX_EYEBROW} au plus)`)
    if ([...s.title].length > MAX_TITLE) problems.push(`${où} : titre trop long (${[...s.title].length} caractères, ${MAX_TITLE} au plus)`)
    if (fiche.scenes[i]) {
      const attendu = expectedLabels(fiche.scenes[i])
      if (s.labels.length !== attendu) problems.push(`${où} : ${s.labels.length} libellé(s) pour ${attendu} attendu(s)`)
    }
    // Portrait : la personne montrée est nommée à l'écran ou dans la voix (défaut du 1er déc. : Poutine sous « Peskov »).
    // Français seulement : la fiche écrit le nom à la française (« Pachinian »), que l'anglais écrit
    // « Pashinyan » et l'allemand « Paschinjan » (revue finale du plan 3, #3).
    const who = fiche.scenes[i]?.template === 'portrait' ? String(fiche.scenes[i].person ?? '') : ''
    if (who && lang === 'fr') {
      const nom = who.split(/\s+/).at(-1)
      if (![s.spoken, s.title, s.eyebrow].some(t => mentions(t, nom))) problems.push(`${où} : portrait de « ${who} », que ni la phrase dite ni le titre ne nomment`)
    }
    noter(où, s.spoken, `${où} (dit)`)
    noter(où, s.eyebrow, `${où} (surtitre)`)
    noter(où, s.title, `${où} (titre)`)
    noter(où, s.labels.join(' '), `${où} (libellés)`)
    const quoteText = s.quoteText ?? ''
    if (fiche.scenes[i]?.template === 'quote') {
      if (quoteEtrangere(fiche.scenes[i], fiche, lang) && !quoteText) problems.push(`${où} : quoteText vide, or l'extrait est dans une autre langue que la vidéo`)
      if (!quoteEtrangere(fiche.scenes[i], fiche, lang) && quoteText) problems.push(`${où} : quoteText doit être vide, l'extrait est dans la même langue que la vidéo`)
    } else if (quoteText) problems.push(`${où} : quoteText doit être vide hors d'une scène quote`)
    if ([...quoteText].length > MAX_QUOTE) problems.push(`${où} : quoteText trop long (${[...quoteText].length} caractères, ${MAX_QUOTE} au plus)`)
    noter(où, quoteText, `${où} (quoteText)`)
  })
  const outro = script?.outro ?? { spoken: '', kicker: '' }
  if (!outro.spoken) problems.push('générique : texte dit vide')
  noter('générique', outro.spoken, 'générique (dit)')
  noter('générique', outro.kicker, 'générique (ligne)')

  const dit = [...sc.map(s => s.spoken), outro.spoken].join(' ')
  const tout = [...sc.flatMap(s => [s.spoken, s.eyebrow, s.title, ...s.labels, s.quoteText ?? '']), outro.spoken, outro.kicker].join('\n')
  const alphabet = translationScriptProblem(tout, lang)
  if (alphabet) problems.push(`alphabet : ${alphabet}`)

  const secondes = spokenLength(dit, lang) / rate(lang)
  if (secondes < MIN_S) problems.push(`texte trop court : ${Math.round(secondes)} s estimées, ${MIN_S} au moins`)
  else if (secondes > MAX_S) problems.push(`texte trop long : ${Math.round(secondes)} s estimées, ${MAX_S} au plus`)
  return problems
}

/**
 * Les gardes de contenu, repassées sur ce qui est sur disque juste avant la voix et le rendu : un sujet
 * écrit avant qu'une règle n'existe (ex. R10, « 233,494 ») ne doit être ni dit ni rendu. fiche.places = lieux résolus.
 */
export function gateProblems(script, fiche, lang) {
  return [...sceneStructureProblems(fiche?.scenes), ...checkScript(script, fiche, fiche?.places ?? [], lang)]
}
