// Nombres canoniques d'un texte, base des contrôles de « L'actualité en vidéo » :
// chaque nombre montré doit exister dans la fiche, chaque nombre de la fiche dans un résumé source.
// Formes : entier sans séparateur (« 233494 »), décimale à point (« 1.973 »).
// Espace, insécable, fine et apostrophe sont toujours des milliers. Un groupe unique « 1,973 » /
// « 12.000 » est AMBIGU (milliers ou décimale) : on rend les deux lectures.
const SEP = ' \u00a0\u202f\u2009\'’'
const RE = new RegExp(
  String.raw`(?<!\d)(?:(\d{1,3}(?:[${SEP}.,]\d{3})+)(?!\d)|(\d+[.,]\d+)|(\d+))`,
  'g',
)

// Lectures d'UN nombre trouvé par RE : une seule, sauf le groupe unique ambigu qui en rend deux.
const noZeros = d => d.replace(/^0+(?=\d)/, '')
function readings(m) {
  if (m[1]) {
    const groups = m[1].split(new RegExp(`[${SEP}.,]`))
    groups[0] = noZeros(groups[0])
    const out = [groups.join('')]
    // un seul groupe séparé par . ou , : peut aussi être une décimale
    if (groups.length === 2 && /[.,]/.test(m[1])) out.push(`${groups[0]}.${groups[1]}`)
    return out
  }
  return [m[2] ? noZeros(m[2]).replace(',', '.') : noZeros(m[3])]
}

export function numbersIn(text) {
  const out = new Set()
  for (const m of String(text ?? '').matchAll(RE)) for (const r of readings(m)) out.add(r)
  return out
}

/** Nombres AMBIGUS (un seul groupe `\d{1,3}[.,]\d{3}` : « 233,494 », « 12.000 »), tels qu'écrits — milliers ou décimale ? */
export function ambiguousNumbers(text) {
  const out = []
  for (const m of String(text ?? '').matchAll(RE)) if (m[1] && readings(m).length === 2) out.push(m[0])
  return out
}

/** Les nombres de `text`, tels qu'écrits, dont AUCUNE lecture n'est dans `backed` (chaque nombre doit être couvert). */
export function unbackedNumbers(text, backed) {
  const out = []
  for (const m of String(text ?? '').matchAll(RE)) {
    if (!readings(m).some(r => backed.has(r))) out.push(m[0])
  }
  return out
}

// Nombres écrits EN LETTRES (« quinze », « twenty-one ») : le contrôle ne les voit pas, on les refuse (R8).
// « un/une/one » (articles) et « neuf » (aussi « new ») sont exclus ; million/milliard/mille/thousand…
// juste après un nombre en chiffres (« 3 millions ») sont des unités, pas des nombres.
const WORDS = {
  fr: 'deux trois quatre cinq six sept huit dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf vingt vingts trente quarante cinquante soixante septante huitante nonante cent cents mille million millions milliard milliards',
  en: 'two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million millions billion billions',
}
const UNITS = new Set(['million', 'millions', 'milliard', 'milliards', 'billion', 'billions', 'mille', 'thousand', 'hundred'])
const LEX = Object.fromEntries(Object.entries(WORDS).map(([l, w]) => [l, new Set(w.split(' '))]))
const foldWord = w => w.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function numberWords(text, lang) {
  const lex = LEX[lang]
  if (!lex) return []
  const out = []
  const s = String(text ?? '')
  for (const m of s.matchAll(/\p{L}+(?:-\p{L}+)*/gu)) {
    const w = foldWord(m[0])
    const parts = w.split('-')
    if (!parts.every(p => lex.has(p) || p === 'et' || p === 'un' || p === 'une' || p === 'one' || (lang === 'fr' && p === 'neuf'))) continue
    if (!parts.some(p => lex.has(p))) continue
    // unité collée à un nombre en chiffres juste avant
    if (parts.length === 1 && UNITS.has(w) && /\d\s*$/.test(s.slice(0, m.index))) continue
    out.push(m[0])
  }
  return out
}
