// « L'actualité en vidéo » : graphique d'une scène, déduit de ses SEULS faits (aucune donnée extérieure, aucune
// courbe inventée). anneau = une part (participation, voix) ; flèche = une hausse ou une baisse ; hémicycle = des
// sièges sur un total donné par la fiche. Dans le doute : null, la scène garde sa photo ou son dessin.
const UP = /hausse|progress|augment|gagn|grimp|bond|accr|croissance/i
const DOWN = /baiss|recul|chut|perd|rédui|diminu|ralenti/i
const SHARE = /participation|des voix|des suffrages|de suffrages|des électeurs|des votes/i
const SEATS = '(?:sièges?|mandats?|députés)'

const num = (v) => Number(String(v).replace(/\s|\u00a0|\u202f/g, '').replace(',', '.').replace('%', ''))
const esc = (v) => String(v).replace(/\s*%$/, '').split(/[.,]/).map((x) => x.replace(/[^\d\s]/g, '')).join('[.,]')

/** Les mots autour de la valeur dans le fait : [avant, après], ou null. */
export function around(value, text) {
  const m = new RegExp(`(?<![\\d.,])${esc(value)}(?![\\d]|[.,]\\d)`).exec(text ?? '')
  return m ? [text.slice(Math.max(0, m.index - 70), m.index), text.slice(m.index + m[0].length, m.index + m[0].length + 45)] : null
}

function totalSeats(facts) {
  for (const f of facts) {
    const m = new RegExp(`(?:compte|composé[e]? de|total de|sur(?: un total de)?)\\s+(\\d{2,4})\\s+${SEATS}`, 'i').exec(f.text)
    if (m) return Number(m[1])
  }
  return null
}

export function chartFor(scene, facts = []) {
  const cited = (scene.factIds ?? []).map((id) => facts.find((f) => f.id === id)?.text ?? '')
  const isSeats = (v) => /^\d{1,4}$/.test(String(v).trim()) && cited.some((t) => new RegExp(`^\\s*${SEATS}`, 'i').test(around(v, t)?.[1] ?? ''))
  const total = totalSeats(facts)
  if (scene.template === 'compare' && total && scene.values.every(isSeats) && scene.values.reduce((a, v) => a + num(v), 0) <= total) return { kind: 'seats', total, parts: scene.values.map(num) }
  if (scene.template !== 'keyNumber') return null
  if (total && isSeats(scene.value) && num(scene.value) <= total) return { kind: 'seats', total, parts: [num(scene.value)] }
  if (!/%$/.test(String(scene.value).trim())) return null
  for (const t of cited) {
    const a = around(scene.value, t)
    if (!a) continue
    const near = `${a[0]} ${a[1]}`
    const up = UP.test(near)
    const down = DOWN.test(near)
    if (SHARE.test(near) && !up && !down && num(scene.value) <= 100) return { kind: 'ring', value: num(scene.value) }
    if (up !== down) return { kind: 'trend', dir: up ? 'up' : 'down' }
  }
  return null
}
