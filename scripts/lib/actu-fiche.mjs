// La fiche de « L'actualité en vidéo » : faits sourcés + plan de scènes. Logique pure, aucun réseau.
// Le CLI envoie fichePrompt() au modèle et repasse sa réponse par parseFiche(), qui ne croit rien :
// chaque citation doit exister mot pour mot dans un résumé, chaque nombre d'un fait dans sa citation,
// chaque nombre affiché dans les faits. Toutes les anomalies sont rendues (en français), pas la première.
import { numbersIn, unbackedNumbers } from './actu-numbers.mjs'

export const TEMPLATES = ['keyNumber', 'map', 'photos', 'tally', 'compare', 'locator', 'quote', 'portrait']

// Le thème visuel du sujet : liste fermée, dans cet ordre.
export const THEMES = ['politique', 'diplomatie', 'securite', 'societe', 'economie', 'culture', 'sport', 'sante', 'meteo', 'sciences', 'elections', 'diaspora']

// Repli quand le modèle ne donne pas de thème : la rubrique du sujet.
export const RUBRIC_THEME = {
  armenie: 'societe',
  politique: 'politique',
  economie: 'economie',
  monde: 'diplomatie',
  societe: 'societe',
  diaspora: 'diaspora',
  culture: 'culture',
  sports: 'sport',
  opinion: 'politique',
}

/** Thème de la fiche : le sien s'il est connu, sinon celui de sa rubrique, sinon « societe ». */
export function themeOf(fiche) {
  if (THEMES.includes(fiche?.theme)) return fiche.theme
  return RUBRIC_THEME[fiche?.rubric] ?? 'societe'
}

// Espaces repliés, guillemets et apostrophes typographiques ramenés au droit ; la casse compte.
const norm = s =>
  String(s ?? '')
    .replace(/[‘’‚′`]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()

const EXEMPLE = {
  title: 'Titre factuel en français, 70 caractères au plus',
  theme: 'politique',
  sources: [{ id: 'a1' }, { id: 'a3' }],
  facts: [
    {
      id: 'f1',
      text: 'Fait en français, nombres en chiffres.',
      sourceId: 'a1',
      quote: 'Phrase EXACTE copiée du résumé de a1, dans sa langue.',
    },
  ],
  places: [{ name: 'Achtarak', province: 'Aragatsotn' }],
  people: [{ name: 'Nikol Pachinian' }],
  subjects: [{ name: 'Assemblée nationale (Arménie)', mention: 'Assemblée nationale' }],
  scenes: [
    { template: 'keyNumber', factIds: ['f1'], value: '233 494' },
    { template: 'map', factIds: ['f2'], places: ['Achtarak'], bubbles: [{ place: 'Achtarak', value: '49 000' }] },
    { template: 'photos', factIds: ['f5'], places: ['Achtarak'] },
    { template: 'tally', factIds: ['f3'], values: ['10', '2'] },
    { template: 'compare', factIds: ['f2', 'f4'], values: ['49 000', '73'], places: ['Achtarak', 'Metsadzor'] },
    { template: 'portrait', factIds: ['f6'], person: 'Nikol Pachinian' },
  ],
}

export function fichePrompt(topic) {
  const liste = topic.articles
    .map(a => `${a.id} [${a.source}, ${a.lang}] ${a.title}\n  Résumé : ${a.text}`)
    .join('\n')
  return [
    {
      role: 'system',
      content:
        "Tu prépares la FICHE d'une courte vidéo d'actualité : des faits sourcés, puis un plan de scènes. " +
        "Tu n'utilises QUE les résumés fournis : aucune connaissance extérieure, aucun nombre ni nom qui n'y figure.\n" +
        'Règles :\n' +
        "- Chaque fait : « text » en FRANÇAIS, « sourceId » (id d'un article ci-dessous), « quote » = phrase copiée EXACTEMENT du résumé de cet article, dans sa langue, sans la modifier ni la traduire.\n" +
        '- Chaque « text » se comprend SEUL, sans les autres : ni pronom, ni « cette adhésion », ni sigle non expliqué ; qui (avec sa fonction si la source la donne), quoi, où, quand.\n' +
        '- Noms arméniens en français, toujours de la même façon : « Pachinian » (jamais Pashinyan), « Erevan », « Gumri ».\n' +
        '- Chaque nombre de « text » doit figurer, avec les MÊMES chiffres, dans « quote ». Écris tous les nombres en chiffres (« 12 », jamais « douze »).\n' +
        "- « places » : lieux cités par les résumés, nom tel qu'écrit dans tes faits français (exonyme français : « Achtarak », « Erevan »), « province » si les sources la donnent, « country » seulement si ce n'est pas l'Arménie.\n" +
        `- Scènes : de 5 à 9, gabarits parmi ${TEMPLATES.join(', ')}. La 1re scène (l'accroche) est keyNumber, compare, map ou locator.\n` +
        '- Chaque scène cite au moins un fait (factIds). Chaque « value » / « values » / « bubbles[].value » est un nombre présent dans les faits cités ; « places » ne contient que des noms de « places ». tally : 2 ou 3 values ; compare : exactement 2.\n' +
        "- tally et compare : toutes les « values » viennent d'UN SEUL et même fait cité (des grandeurs comparables, mesurées ensemble).\n" +
        '- Deux scènes ne citent jamais le même ensemble de factIds, et deux scènes du même gabarit ne montrent jamais les mêmes valeurs.\n' +
        "- « people » : personnes nommées dans tes faits français, nom complet tel qu'écrit (« Nikol Pachinian »), jamais un titre seul (« le Premier ministre »).\n" +
        "- « subjects » : 4 au plus, les choses précises qui illustrent le sujet et que tes faits nomment : institution, bâtiment, organisation, entreprise, monument « name » = le titre exact de son article Wikipédia français, sans ambiguïté (« Assemblée nationale (Arménie) », « Bourse de Francfort »), « mention » = la forme employée dans ton fait (« Assemblée nationale », « OTSC ») ; jamais une notion vague (« l'économie »), ni une personne, ni un lieu déjà dans « places ».\n" +
        "- Gabarit portrait : la photo d'UNE personne de « people » (« person »), qu'un des faits cités nomme ; il cite des faits qu'aucune autre scène ne cite (même ensemble de factIds interdit) ; sans « value », « values » ni « places » ; jamais en 1re scène ; 2 au plus par fiche.\n" +
        "- Gabarit quote (« d'après la source ») : cite EXACTEMENT 1 fait, sans « value », « values » ni « places » ; jamais en 1re scène ; à réserver à un propos ou une formulation de la source qui vaut d'être montrée.\n" +
        '- « quote » : une phrase entière (5 mots ou 25 caractères au moins), jamais un nombre seul.\n' +
        `- « theme » : un seul parmi ${THEMES.join(', ')} : le thème visuel du sujet.
` +
        '- Les valeurs de keyNumber, compare et tally sont des quantités (avec leur « % » le cas échéant), jamais une date ni une année.\n' +
        '- Au moins 3 faits contiennent un nombre ou un lieu. « title » : français, 70 caractères au plus.\n' +
        'Réponds uniquement par du JSON de cette forme (exemple) :\n' +
        JSON.stringify(EXEMPLE),
    },
    { role: 'user', content: `Sujet : ${topic.label}\nRubrique : ${topic.rubric}\n\nArticles :\n${liste}` },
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

// Insensible à la casse et aux accents, sur mots entiers (« Armé » n'est pas dans « Arménie »).
const fold = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
export function mentions(text, name) {
  const esc = fold(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, 'u').test(fold(text))
}

const MONTHS = 'janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre'
/** La valeur est une date dans ce texte : un jour (« 3 décembre ») ou une année (« mars 2025 », « en 1995 »). */
export function isDateIn(value, text) {
  const v = str(value).trim()
  if (/^\d{1,2}$/.test(v)) return new RegExp(`(?<!\\d)${v}(er)? (${MONTHS})`, 'i').test(text)
  if (/^(1[89]|20)\d\d$/.test(v)) return new RegExp(`(${MONTHS}|en|de|depuis|jusqu'en|année|krach de|d'ici)\\s+${v}(?!\\s?[%\\d])`, 'iu').test(text)
  return false
}
/** « 78 » → « 78 % » quand les faits cités l'écrivent ainsi. */
export function withPercent(value, text) {
  const v = str(value).trim()
  if (!/^\d+([.,]\d+)?$/.test(v)) return value
  return new RegExp(`(?<![\\d.,])${v.replace('.', '\\.')}\\s?%`).test(text) ? `${v} %` : value
}

/** Contrôle de structure seul (nombre de scènes, accroche) : resservi après applyPlaces. */
export function sceneStructureProblems(scenes) {
  const problems = []
  const sc = Array.isArray(scenes) ? scenes : []
  if (sc.length < 5 || sc.length > 9) problems.push(`${sc.length} scènes (5 à 9 attendues)`)
  if (sc[0] && !['keyNumber', 'compare', 'map', 'locator'].includes(sc[0].template)) {
    problems.push(`la 1re scène est « ${sc[0].template} » : l'accroche doit être keyNumber, compare, map ou locator`)
  }
  return problems
}

// Une citation doit être une phrase : 5 mots (lettres de toute écriture, chiffres) ou 25 caractères au moins.
export const MIN_QUOTE_WORDS = 5
export const MIN_QUOTE_CHARS = 25
export function quoteTooShort(quote) {
  const q = norm(quote)
  const words = q.match(/[\p{L}\p{N}]+/gu) ?? []
  return words.length < MIN_QUOTE_WORDS && [...q].length < MIN_QUOTE_CHARS
}

const arr = x => (Array.isArray(x) ? x : [])
const str = x => (typeof x === 'string' ? x : '')

/** Réponse du modèle → { fiche | null, problems[] } ; fiche null dès qu'un problème existe. */
export function parseFiche(reply, topic) {
  const data = parseJson(reply)
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { fiche: null, problems: ["JSON illisible : la réponse n'est pas un objet JSON"] }
  }
  const problems = []
  const byId = new Map(topic.articles.map(a => [a.id, a]))

  const title = str(data.title).trim()
  if (!title) problems.push('titre absent')
  else if ([...title].length > 70) problems.push(`titre trop long (${[...title].length} caractères, 70 au plus)`)

  const rawTheme = str(data.theme).trim()
  if (rawTheme && !THEMES.includes(rawTheme)) problems.push(`thème inconnu : « ${rawTheme} » (attendu : ${THEMES.join(', ')})`)

  // Sources : celles que le modèle déclare, PLUS celle de chaque fait (ajoutées plus bas).
  const sources = []
  const addSource = a => {
    if (!sources.some(s => s.id === a.id)) sources.push({ id: a.id, url: a.url, source: a.source })
  }
  for (const s of arr(data.sources)) {
    const a = byId.get(s?.id)
    if (!a) problems.push(`source ${s?.id} : ce n'est pas un article du sujet`)
    else addSource(a)
  }

  const facts = []
  const factNums = new Map()
  for (const f of arr(data.facts)) {
    const id = str(f?.id)
    const text = str(f?.text).trim()
    const quote = str(f?.quote)
    const a = byId.get(f?.sourceId)
    if (!id || !text || !quote.trim()) {
      problems.push(`fait ${id || '?'} : id, texte ou citation manquant`)
      continue
    }
    if (factNums.has(id)) problems.push(`fait ${id} : id en double`)
    if (!a) problems.push(`fait ${id} : sourceId ${f?.sourceId} inconnu`)
    else if (!norm(a.text).includes(norm(quote))) {
      problems.push(`fait ${id} : la citation n'est pas dans le résumé de ${a.id}`)
    }
    if (a) addSource(a)
    if (quoteTooShort(quote)) {
      problems.push(`fait ${id} : citation trop courte (« ${norm(quote)} ») — ${MIN_QUOTE_WORDS} mots ou ${MIN_QUOTE_CHARS} caractères au moins`)
    }
    const qn = numbersIn(quote)
    const own = numbersIn(text)
    for (const n of own) {
      if (!qn.has(n)) problems.push(`fait ${id} : le nombre ${n} n'est pas dans la citation`)
    }
    factNums.set(id, own)
    facts.push({ id, text, sourceId: str(f.sourceId), quote, lang: a?.lang })
  }

  const places = arr(data.places)
    .filter(p => str(p?.name).trim())
    .map(p => {
      const o = { name: p.name.trim() }
      if (str(p.province).trim()) o.province = p.province.trim()
      if (str(p.country).trim()) o.country = p.country.trim()
      return o
    })
  const placeNames = new Set(places.map(p => p.name))
  const people = arr(data.people)
    .filter(p => str(p?.name).trim())
    .map(p => ({ name: p.name.trim() }))
  const personNames = new Set(people.map(p => p.name))
  // Une chose qu'aucun fait ne nomme serait une image hors sujet : écartée sans refuser la fiche.
  const subjects = arr(data.subjects)
    .filter(p => str(p?.name).trim())
    .map(p => ({ name: p.name.trim(), ...(str(p.mention).trim() ? { mention: p.mention.trim() } : {}) }))
    .filter(p => facts.some(f => mentions(f.text, p.mention ?? p.name)))
    .slice(0, 4)
  const factText = new Map(facts.map(f => [f.id, f.text]))

  const withSignal = facts.filter(f => {
    if (numbersIn(f.text).size) return true
    return places.some(p => mentions(f.text, p.name))
  }).length
  if (withSignal < 3) problems.push(`seulement ${withSignal} fait(s) avec un nombre ou un lieu (3 au moins)`)

  const scenes = arr(data.scenes)
  problems.push(...sceneStructureProblems(scenes))

  // Chaque nombre de v doit être couvert (une des lectures d'un nombre ambigu suffit).
  const checkValue = (label, v, nums) => {
    if (!numbersIn(v).size) problems.push(`${label} : « ${v} » n'est pas un nombre`)
    else if (unbackedNumbers(v, nums).length) problems.push(`${label} : le nombre « ${v} » n'est dans aucun fait cité`)
  }
  if (title) {
    const all = new Set()
    for (const s of factNums.values()) for (const n of s) all.add(n)
    if (unbackedNumbers(title, all).length) problems.push(`titre : un nombre de « ${title} » n'est dans aucun fait`)
  }
  const checkPlaces = (label, names) => {
    for (const n of arr(names)) if (!placeNames.has(n)) problems.push(`${label} : lieu « ${n} » absent de places`)
  }

  // Une scène map/photos a toujours une liste de lieux : absente → [], autre chose qu'une liste → problème.
  const outScenes = scenes.map((sc, i) => {
    if (!sc || typeof sc !== 'object') return sc
    if (sc.places === undefined || sc.places === null) {
      return ['map', 'photos', 'locator'].includes(sc.template) ? { ...sc, places: [] } : sc
    }
    if (!Array.isArray(sc.places) || sc.places.some(p => typeof p !== 'string')) {
      problems.push(`scène ${i + 1} (${sc.template}) : places doit être une liste de noms`)
    }
    return sc
  })

  const seenFacts = new Map()
  const seenValues = new Map()
  scenes.forEach((sc, i) => {
    const label = `scène ${i + 1} (${sc?.template})`
    if (!TEMPLATES.includes(sc?.template)) {
      problems.push(`${label} : gabarit inconnu`)
      return
    }
    const ids = arr(sc.factIds)
    if (!ids.length) problems.push(`${label} : aucun factId`)
    const nums = new Set()
    for (const id of ids) {
      if (!factNums.has(id)) problems.push(`${label} : fait ${id} inexistant`)
      else for (const n of factNums.get(id)) nums.add(n)
    }
    if (sc.template === 'keyNumber') {
      checkValue(`${label} value`, sc.value, nums)
      if (ids.some(id => isDateIn(sc.value, factText.get(id) ?? ''))) problems.push(`${label} : « ${sc.value} » est une date, pas un chiffre clé`)
    }
    if (sc.template === 'tally' || sc.template === 'compare') {
      const vs = arr(sc.values)
      const ok = sc.template === 'compare' ? vs.length === 2 : vs.length >= 2 && vs.length <= 3
      if (!ok) problems.push(`${label} : ${vs.length} valeurs`)
      vs.forEach(v => checkValue(`${label} values`, v, nums))
      for (const v of vs) if (ids.some(id => isDateIn(v, factText.get(id) ?? ''))) problems.push(`${label} : « ${v} » est une date, pas une grandeur`)
      // Des grandeurs comparables : toutes les valeurs d'UN même fait cité (pas « 45 secondes » contre « 29 novembre »).
      const fromOne = ids.some(id => factNums.has(id) && vs.every(v => numbersIn(v).size && !unbackedNumbers(v, factNums.get(id)).length))
      if (vs.length && !fromOne) problems.push(`${label} : les valeurs doivent toutes venir d'un même fait cité`)
    }
    // Pas de doublon : ni le même ensemble de faits, ni le même gabarit aux mêmes valeurs.
    const factKey = [...new Set(ids)].sort().join('|')
    if (factKey && seenFacts.has(factKey)) problems.push(`${label} : mêmes faits que la scène ${seenFacts.get(factKey)}`)
    else if (factKey) seenFacts.set(factKey, i + 1)
    const shown = sc.template === 'keyNumber' ? [sc.value] : sc.template === 'tally' || sc.template === 'compare' ? arr(sc.values) : null
    if (shown) {
      const valueKey = `${sc.template}:${shown.map(v => [...numbersIn(v)].sort().join('+')).join('|')}`
      if (seenValues.has(valueKey)) problems.push(`${label} : mêmes valeurs que la scène ${seenValues.get(valueKey)}`)
      else seenValues.set(valueKey, i + 1)
    }
    if (sc.template === 'map') {
      for (const b of arr(sc.bubbles)) {
        checkValue(`${label} bulle`, b?.value, nums)
        checkPlaces(label, [b?.place])
      }
    }
    if (sc.template === 'quote') {
      if (new Set(ids).size !== 1) problems.push(`${label} : quote cite exactement 1 fait (${new Set(ids).size})`)
      if (sc.value !== undefined || sc.values !== undefined || sc.bubbles !== undefined || arr(sc.places).length) problems.push(`${label} : quote est sans valeur ni lieu`)
    }
    if (sc.template === 'portrait') {
      const who = str(sc.person).trim()
      if (!who) problems.push(`${label} : portrait sans « person »`)
      else if (!personNames.has(who)) problems.push(`${label} : portrait, personne « ${who} » absente de people`)
      else if (!ids.some(id => mentions(factText.get(id) ?? '', who))) problems.push(`${label} : portrait, « ${who} » n'est nommée par aucun fait cité`)
      if (sc.value !== undefined || sc.values !== undefined || sc.bubbles !== undefined || arr(sc.places).length) problems.push(`${label} : portrait est sans valeur ni lieu`)
    }
    if (sc.template === 'locator' && (arr(sc.places).length < 1 || arr(sc.places).length > 3)) problems.push(`${label} : locator demande de 1 à 3 lieux (${arr(sc.places).length})`)
    if (sc.places) checkPlaces(label, sc.places)
  })

  const nPortraits = scenes.filter(sc => sc?.template === 'portrait').length
  if (nPortraits > 2) problems.push(`${nPortraits} portraits (2 au plus)`)

  if (problems.length) return { fiche: null, problems }
  return {
    fiche: {
      key: topic.key,
      rubric: topic.rubric,
      title,
      theme: THEMES.includes(rawTheme) ? rawTheme : themeOf({ rubric: topic.rubric }),
      sources,
      // Tout le groupe d'articles, même ceux qu'aucun fait ne cite : usedToday les écarte des passes suivantes.
      articleUrls: topic.articles.map(a => a.url).filter(Boolean),
      facts,
      places,
      people,
      subjects,
      scenes: outScenes.map(sc => {
        const said = arr(sc?.factIds).map(id => factText.get(id) ?? '').join(' ')
        if (sc?.template === 'keyNumber') return { ...sc, value: withPercent(sc.value, said) }
        return sc?.template === 'tally' || sc?.template === 'compare' ? { ...sc, values: arr(sc.values).map(v => withPercent(v, said)) } : sc
      }),
    },
    problems: [],
  }
}
