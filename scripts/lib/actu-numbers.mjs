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

export function numbersIn(text) {
  const out = new Set()
  for (const m of String(text ?? '').matchAll(RE)) {
    if (m[1]) {
      const groups = m[1].split(new RegExp(`[${SEP}.,]`))
      out.add(groups.join(''))
      // un seul groupe séparé par . ou , : peut aussi être une décimale
      if (groups.length === 2 && /[.,]/.test(m[1])) out.add(`${groups[0]}.${groups[1]}`)
    } else if (m[2]) out.add(m[2].replace(',', '.'))
    else out.add(m[3])
  }
  return out
}
