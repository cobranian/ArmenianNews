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
function readings(m) {
  if (m[1]) {
    const groups = m[1].split(new RegExp(`[${SEP}.,]`))
    const out = [groups.join('')]
    // un seul groupe séparé par . ou , : peut aussi être une décimale
    if (groups.length === 2 && /[.,]/.test(m[1])) out.push(`${groups[0]}.${groups[1]}`)
    return out
  }
  return [m[2] ? m[2].replace(',', '.') : m[3]]
}

export function numbersIn(text) {
  const out = new Set()
  for (const m of String(text ?? '').matchAll(RE)) for (const r of readings(m)) out.add(r)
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
