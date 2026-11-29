// La fiche de « L'actualité en vidéo » : faits sourcés + plan de scènes. Logique pure, aucun réseau.
// Le CLI envoie fichePrompt() au modèle et repasse sa réponse par parseFiche(), qui ne croit rien :
// chaque citation doit exister mot pour mot dans un résumé, chaque nombre d'un fait dans sa citation,
// chaque nombre affiché dans les faits. Toutes les anomalies sont rendues (en français), pas la première.
import { numbersIn } from './actu-numbers.mjs'

export const TEMPLATES = ['keyNumber', 'map', 'photos', 'tally', 'compare']

// Espaces repliés, guillemets et apostrophes typographiques ramenés au droit ; la casse compte.
const norm = s =>
  String(s ?? '')
    .replace(/[‘’‚′`]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()

const EXEMPLE = {
  title: 'Titre factuel en français, 70 caractères au plus',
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
  scenes: [
    { template: 'keyNumber', factIds: ['f1'], value: '233 494' },
    { template: 'map', factIds: ['f1'], places: ['Achtarak'], bubbles: [{ place: 'Achtarak', value: '49 000' }] },
    { template: 'photos', factIds: ['f1'], places: ['Achtarak'] },
    { template: 'tally', factIds: ['f1'], values: ['10', '2'] },
    { template: 'compare', factIds: ['f1'], values: ['49 000', '73'], places: ['Achtarak', 'Metsadzor'] },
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
        '- Chaque nombre de « text » doit figurer, avec les MÊMES chiffres, dans « quote ». Écris tous les nombres en chiffres (« 12 », jamais « douze »).\n' +
        "- « places » : lieux cités par les résumés, nom tel qu'écrit dans tes faits français (exonyme français : « Achtarak », « Erevan »), « province » si les sources la donnent, « country » seulement si ce n'est pas l'Arménie.\n" +
        `- Scènes : de 5 à 9, gabarits parmi ${TEMPLATES.join(', ')}. La 1re scène (l'accroche) est keyNumber, compare ou map.\n` +
        '- Chaque scène cite au moins un fait (factIds). Chaque « value » / « values » / « bubbles[].value » est un nombre présent dans les faits cités ; « places » ne contient que des noms de « places ». tally : 2 ou 3 values ; compare : exactement 2.\n' +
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

// Nombres d'un texte groupés par lecture : « 1,973 » rend {'1973','1.973'}, un seul nombre à deux lectures.
function numberGroups(text) {
  const set = numbersIn(text)
  const joined = new Set()
  const groups = []
  for (const n of set) {
    const j = /^\d{1,3}\.\d{3}$/.test(n) ? n.replace('.', '') : null
    if (j && set.has(j)) {
      joined.add(j)
      groups.push([n, j])
    }
  }
  for (const n of set) if (!joined.has(n) && !groups.some(g => g[0] === n)) groups.push([n])
  return groups
}

// Insensible à la casse et aux accents, sur mots entiers (« Armé » n'est pas dans « Arménie »).
const fold = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
function mentions(text, name) {
  const esc = fold(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, 'u').test(fold(text))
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

  const sources = []
  for (const s of arr(data.sources)) {
    const a = byId.get(s?.id)
    if (!a) problems.push(`source ${s?.id} : ce n'est pas un article du sujet`)
    else sources.push({ id: a.id, url: a.url, source: a.source })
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
    const qn = numbersIn(quote)
    const own = numbersIn(text)
    for (const n of own) {
      if (!qn.has(n)) problems.push(`fait ${id} : le nombre ${n} n'est pas dans la citation`)
    }
    factNums.set(id, own)
    facts.push({ id, text, sourceId: str(f.sourceId), quote })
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

  const withSignal = facts.filter(f => {
    if (numbersIn(f.text).size) return true
    return places.some(p => mentions(f.text, p.name))
  }).length
  if (withSignal < 3) problems.push(`seulement ${withSignal} fait(s) avec un nombre ou un lieu (3 au moins)`)

  const scenes = arr(data.scenes)
  if (scenes.length < 5 || scenes.length > 9) problems.push(`${scenes.length} scènes (5 à 9 attendues)`)
  if (scenes[0] && !['keyNumber', 'compare', 'map'].includes(scenes[0].template)) {
    problems.push(`la 1re scène est « ${scenes[0].template} » : l'accroche doit être keyNumber, compare ou map`)
  }

  // Chaque nombre de v doit être couvert (une des lectures d'un nombre ambigu suffit).
  const checkValue = (label, v, nums) => {
    const gs = numberGroups(v)
    if (!gs.length) problems.push(`${label} : « ${v} » n'est pas un nombre`)
    else if (!gs.every(g => g.some(n => nums.has(n)))) problems.push(`${label} : le nombre « ${v} » n'est dans aucun fait cité`)
  }
  if (title) {
    const all = new Set()
    for (const s of factNums.values()) for (const n of s) all.add(n)
    if (!numberGroups(title).every(g => g.some(n => all.has(n)))) problems.push(`titre : un nombre de « ${title} » n'est dans aucun fait`)
  }
  const checkPlaces = (label, names) => {
    for (const n of arr(names)) if (!placeNames.has(n)) problems.push(`${label} : lieu « ${n} » absent de places`)
  }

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
    if (sc.template === 'keyNumber') checkValue(`${label} value`, sc.value, nums)
    if (sc.template === 'tally' || sc.template === 'compare') {
      const vs = arr(sc.values)
      const ok = sc.template === 'compare' ? vs.length === 2 : vs.length >= 2 && vs.length <= 3
      if (!ok) problems.push(`${label} : ${vs.length} valeurs`)
      vs.forEach(v => checkValue(`${label} values`, v, nums))
    }
    if (sc.template === 'map') {
      for (const b of arr(sc.bubbles)) {
        checkValue(`${label} bulle`, b?.value, nums)
        checkPlaces(label, [b?.place])
      }
    }
    if (sc.places) checkPlaces(label, sc.places)
  })

  if (problems.length) return { fiche: null, problems }
  return {
    fiche: { key: topic.key, rubric: topic.rubric, title, sources, facts, places, scenes },
    problems: [],
  }
}
