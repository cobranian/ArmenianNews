// Banque de fonds illustrés de « L'actualité en vidéo » : logique pure (sans réseau ni disque).
export const STYLE = `Vertical 9:16 editorial illustration for a news video background. Style: flat screen-printed risograph / paper-cut look, visible paper grain, limited palette of deep warm charcoal (#100f0d, #1f1a14) with apricot orange (#f2a93b) and muted cream accents, soft shapes, generous empty dark space in the middle and lower half (text will be placed over it). Clearly an ILLUSTRATION, never photographic. No text, no letters, no numbers, no logos, no flags, no identifiable real buildings or monuments, no recognizable real people, no faces with detail (people only as simple silhouettes if any).`
export const PRICE_USD = 0.135
export const CAP_USD = 60
export const CANDIDATES = 2
export const MODEL = 'gemini-3-pro-image'

/** Nom de fichier du candidat k (0 → a, 1 → b). */
export const candidateName = (id, k) => `${id}-${'ab'[k]}.jpeg`

/** Les images encore à produire : tous les candidats de tous les motifs, sauf ceux déjà sur disque. */
export function plannedJobs(motifs, existingNames) {
  const jobs = []
  for (const [theme, list] of Object.entries(motifs)) {
    for (const { id, motif } of list) {
      for (let k = 0; k < CANDIDATES; k++) {
        const name = candidateName(id, k)
        if (!existingNames.has(name)) jobs.push({ theme, id, motif, name })
      }
    }
  }
  return jobs
}

/** Nombre d'images que le plafond autorise encore (entier ≥ 0). Le 1e-9 absorbe l'erreur flottante. */
export const affordable = (spentUsd, price = PRICE_USD, cap = CAP_USD) =>
  Math.max(0, Math.floor((cap - spentUsd) / price + 1e-9))

/** Les candidats gardés, avec leur thème (le nom commence par l'id, « <theme>-NN-a.jpeg »). */
export function keptFiles(choices) {
  return Object.entries(choices)
    .filter(([, keep]) => keep === true)
    .map(([name]) => {
      const id = name.replace(/-[ab]\.jpe?g$/, '')
      return { theme: id.replace(/-\d+$/, ''), id, name }
    })
}

/** Chemin publié d'un candidat gardé : actu-backdrops/<thème>/<id>-<a|b>.jpg */
export const publishedPath = ({ theme, name }) => `actu-backdrops/${theme}/${name.replace(/\.jpe?g$/, '.jpg')}`

/**
 * Nouveau manifeste : `validated` = aujourd'hui pour une entrée neuve, la date d'origine sinon.
 * Une entrée de l'ancien manifeste dont le candidat n'est plus sur disque (candidates/ nettoyé) est
 * CONSERVÉE si son fichier publié existe encore (`published(file)`) et si le choix n'est pas `false`.
 */
export function buildManifest(kept, motifs, oldManifest, today, { published = () => false, choices = {} } = {}) {
  const text = new Map(Object.values(motifs).flat().map((m) => [m.id, m.motif]))
  const before = new Map(oldManifest.map((e) => [e.file, e.validated]))
  const out = kept.map((k) => {
    const file = publishedPath(k)
    return { file, theme: k.theme, id: k.id, motif: text.get(k.id) ?? '', validated: before.get(file) ?? today }
  })
  const have = new Set(out.map((e) => e.file))
  for (const e of oldManifest) {
    if (have.has(e.file) || !published(e.file)) continue
    const stem = e.file.replace(/^.*\//, '').replace(/\.jpe?g$/, '')
    if (choices[`${stem}.jpeg`] === false || choices[`${stem}.jpg`] === false) continue
    out.push(e)
  }
  return out
}

/** Décision du lot après une erreur : le plafond de dépense Google (429) est partagé par tout le projet. */
export const isSpendLimit = (error) => /^HTTP 429(\s|$)/.test(error ?? '')
export const SPEND_LIMIT_LINE = '✗ limite de dépense Google (429) : arrêt — reprendre plus tard'
export const SPEND_LIMIT_EXIT = 3
