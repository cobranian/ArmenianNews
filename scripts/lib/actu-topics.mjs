// Candidats et choix des sujets de « L'actualité en vidéo ». Logique pure : aucun réseau, aucun modèle.
// Le CLI envoie clusterPrompt() au modèle et repasse sa réponse par parseClusters(), qui ne fait
// confiance à aucun id : un id inventé est ignoré, un groupe vidé est jeté.
import { numbersIn } from './actu-numbers.mjs'

/** Un jour d'article-resumes → candidats {id:'a1'…}. Texte dans la langue de l'article, sinon le premier ; sans résumé = omis. */
export function candidates(day) {
  const out = []
  for (const [url, e] of Object.entries(day ?? {})) {
    const r = e?.resumes ?? {}
    // `lang` suit la clé qui a fourni le texte : un résumé de repli est dans SA langue, pas celle de l'article.
    const key = r[e?.lang] ? e.lang : Object.keys(r).find((k) => r[k])
    const text = key && r[key]
    if (!text) continue
    out.push({ id: `a${out.length + 1}`, url, source: e.source, lang: key, rubric: e.rubric, title: e.title, text })
  }
  return out
}

export function clusterPrompt(cands, done = []) {
  const liste = cands.map(c => `${c.id} [${c.source}, ${c.rubric}] ${c.title} — ${c.text}`).join('\n')
  const deja = done.length ? `Sujets déjà traités aujourd'hui (à exclure) :\n${done.map(d => `- ${d}`).join('\n')}\n\n` : ''
  return [
    {
      role: 'system',
      content:
        'Tu regroupes des articles de presse qui décrivent le MÊME fait, le même jour. ' +
        "Les mises à jour successives d'UN événement forment UN SEUL groupe : ouverture, décomptes horaires, participation, incidents, résultats, réactions — regroupe par événement, jamais par angle. " +
        "Un événement déjà traité aujourd'hui (libellés ci-dessous) exclut aussi ses suites. " +
        "Un article peut n'appartenir à aucun groupe. N'invente aucun id : n'utilise que ceux de la liste. " +
        'Donne à chaque groupe un libellé court et factuel, en français. ' +
        '« armenie » vaut true si le fait concerne l\'Arménie, des Arméniens ou la diaspora arménienne, false si seule la source est arménienne. ' +
        'Réponds uniquement par du JSON : {"clusters":[{"ids":["a1","a7"],"label":"…","armenie":true}]}',
    },
    { role: 'user', content: `${deja}Articles :\n${liste}` },
  ]
}

const ARMENIAN = /armén|armen|erevan|yerevan|հայաստան|հայկական|հայերի|երևան|армен|армян|ереван/i

/** Réponse du modèle → [{ids, label, armenie}] ; « armenie » absent = déduit des textes ; tolère ```json, ignore les ids inconnus, jette les groupes vides. */
export function parseClusters(reply, cands) {
  const known = new Map(cands.map(c => [c.id, c]))
  let data
  try {
    const m = String(reply ?? '').match(/```(?:json)?\s*([\s\S]*?)```/)
    data = JSON.parse((m ? m[1] : String(reply ?? '')).trim())
  } catch {
    return []
  }
  if (!Array.isArray(data?.clusters)) return []
  const out = []
  for (const c of data.clusters) {
    const ids = [...new Set((Array.isArray(c?.ids) ? c.ids : []).filter(i => known.has(i)))]
    const label = typeof c?.label === 'string' ? c.label.trim() : ''
    const armenie = typeof c?.armenie === 'boolean' ? c.armenie : ARMENIAN.test([label, ...ids.flatMap(i => [known.get(i).title, known.get(i).text])].join(' '))
    if (ids.length && label) out.push({ ids, label, armenie })
  }
  return out
}

function slug(label) {
  return String(label)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-')
    .slice(0, 48).replace(/^-+|-+$/g, '')
}

function topRubric(articles) {
  const n = new Map()
  for (const a of articles) n.set(a.rubric, (n.get(a.rubric) ?? 0) + 1)
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0][0]
}

/** Tour à tour, le premier de chaque rubrique, puis le deuxième… (la liste reçue est déjà classée). */
function byTurns(list) {
  const rank = new Map()
  const turn = list.map(t => {
    const n = rank.get(t.rubric) ?? 0
    rank.set(t.rubric, n + 1)
    return n
  })
  return list.map((t, i) => [turn[i], i, t]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2])
}

/**
 * Groupes → sujets : les arméniens (ou de la diaspora) d'abord, une rubrique à la fois ; puis `maxWorld` sujets étrangers au plus.
 * Dans chaque rubrique : sources distinctes ↓, puis nombres ↓ ; au plus perRubric par rubrique, max au total.
 */
export function rankTopics(clusters, cands, { max = 10, perRubric = 3, maxWorld = 2 } = {}) {
  const byId = new Map(cands.map(c => [c.id, c]))
  const topics = []
  for (const cl of clusters) {
    const articles = cl.ids.map(i => byId.get(i)).filter(Boolean)
    if (!articles.length) continue
    const nums = new Set()
    for (const a of articles) for (const n of numbersIn(a.text)) nums.add(n)
    topics.push({
      label: cl.label,
      rubric: topRubric(articles),
      articles,
      armenie: cl.armenie !== false,
      _s: new Set(articles.map(a => a.source)).size,
      _n: nums.size,
    })
  }
  topics.sort((a, b) => b._s - a._s || b._n - a._n)
  const used = new Map()
  const keys = new Set()
  const out = []
  const ordered = [...byTurns(topics.filter(t => t.armenie)), ...byTurns(topics.filter(t => !t.armenie))]
  let world = 0
  for (const t of ordered) {
    if (out.length >= max) break
    if (!t.armenie && world >= maxWorld) continue
    if ((used.get(t.rubric) ?? 0) >= perRubric) continue
    used.set(t.rubric, (used.get(t.rubric) ?? 0) + 1)
    if (!t.armenie) world++
    let key = slug(t.label) || `sujet-${out.length + 1}`
    for (let i = 2; keys.has(key); i++) key = `${key.slice(0, 44).replace(/-+$/, '')}-${i}`
    keys.add(key)
    out.push({ key, label: t.label, rubric: t.rubric, armenie: t.armenie, articles: t.articles })
  }
  return out
}

/** Un article réclamé par deux groupes ne nourrit qu'UN sujet : le premier groupe l'emporte ; un groupe vidé tombe. */
export function dedupeClusters(clusters) {
  const seen = new Set()
  const out = []
  for (const cl of clusters) {
    const ids = cl.ids.filter(i => !seen.has(i))
    for (const i of ids) seen.add(i)
    if (ids.length) out.push({ ...cl, ids })
  }
  return out
}

/** Fiches du jour déjà écrites → { urls, keys } (sources et articles du groupe, dossiers pris). Pur : l'appelant lit les fichiers. */
export function usedToday(entries) {
  const urls = new Set()
  const keys = new Set()
  for (const { key, fiche } of entries) {
    if (key) keys.add(key)
    for (const s of fiche?.sources ?? []) if (s?.url) urls.add(s.url)
    for (const u of fiche?.articleUrls ?? []) if (typeof u === 'string' && u) urls.add(u)
  }
  return { urls, keys }
}

/** Candidats privés des articles déjà utilisés (les ids sont conservés tels quels). */
export function withoutUsed(cands, urls) {
  return cands.filter(c => !urls.has(c.url))
}
