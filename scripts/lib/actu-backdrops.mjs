// « L'actualité en vidéo » : attribution des fonds illustrés (banque validée) aux scènes d'un sujet.
// Pur : la banque, l'usage et les fonds déjà pris arrivent en paramètres (aucun disque, aucun réseau).

/** Thème → thèmes voisins, du plus proche au plus lointain (repli quand le thème manque de fonds). */
export const NEIGHBOURS = {
  politique: ['elections', 'diplomatie', 'securite', 'economie', 'societe', 'diaspora', 'culture', 'sante', 'sciences', 'sport', 'meteo'],
  diplomatie: ['politique', 'securite', 'elections', 'economie', 'diaspora', 'societe', 'culture', 'sciences', 'sante', 'sport', 'meteo'],
  securite: ['diplomatie', 'politique', 'societe', 'elections', 'economie', 'diaspora', 'sante', 'meteo', 'sciences', 'culture', 'sport'],
  societe: ['sante', 'culture', 'politique', 'economie', 'diaspora', 'sciences', 'securite', 'sport', 'elections', 'meteo', 'diplomatie'],
  economie: ['politique', 'diplomatie', 'sciences', 'societe', 'elections', 'securite', 'diaspora', 'sante', 'culture', 'sport', 'meteo'],
  culture: ['diaspora', 'societe', 'sport', 'sciences', 'politique', 'economie', 'sante', 'elections', 'diplomatie', 'securite', 'meteo'],
  sport: ['societe', 'culture', 'sante', 'diaspora', 'meteo', 'sciences', 'politique', 'economie', 'elections', 'securite', 'diplomatie'],
  sante: ['sciences', 'societe', 'sport', 'meteo', 'culture', 'economie', 'diaspora', 'politique', 'securite', 'elections', 'diplomatie'],
  meteo: ['sciences', 'societe', 'sante', 'sport', 'economie', 'culture', 'diaspora', 'securite', 'politique', 'elections', 'diplomatie'],
  sciences: ['sante', 'economie', 'meteo', 'culture', 'societe', 'sport', 'diplomatie', 'politique', 'securite', 'diaspora', 'elections'],
  elections: ['politique', 'diplomatie', 'societe', 'diaspora', 'economie', 'securite', 'culture', 'sante', 'sciences', 'sport', 'meteo'],
  diaspora: ['culture', 'societe', 'politique', 'diplomatie', 'elections', 'economie', 'sport', 'sante', 'sciences', 'securite', 'meteo'],
}

/** Une scène veut un fond sauf carte et repère ; « photos » seulement quand elle n'a aucune photo. */
export function wantsBackdrop(scene, photoCount) {
  switch (scene?.template) {
    case 'keyNumber':
    case 'tally':
    case 'compare':
    case 'quote':
      return true
    case 'photos':
    case 'portrait':
      return photoCount === 0
    default:
      return false
  }
}

/**
 * Un fond (chemin relatif à video/public/) ou null par scène.
 * Ordre : fonds du thème (le moins récemment utilisé d'abord, jamais utilisé en tête, puis par `file`),
 * puis ceux des voisins dans l'ordre, puis toute la banque. `taken` (déjà pris dans l'édition) est évité
 * tant qu'un autre fond existe ; un fond n'est jamais choisi deux fois dans la même vidéo.
 */
export function pickBackdrops({ scenes, photoCounts = [], theme, bank = [], usage = {}, taken = new Set(), skip = new Set() }) {
  const chosen = new Set()
  const byOldest = (a, b) => (usage[a.file] ?? '').localeCompare(usage[b.file] ?? '') || a.file.localeCompare(b.file)
  const tiers = [theme, ...(NEIGHBOURS[theme] ?? [])].map((t) => bank.filter((b) => b.theme === t).sort(byOldest))
  tiers.push([...bank].sort(byOldest))
  const pick = (avoidTaken) => {
    for (const tier of tiers) {
      const hit = tier.find((b) => !chosen.has(b.file) && !(avoidTaken && taken.has(b.file)))
      if (hit) return hit.file
    }
    return null
  }
  return scenes.map((scene, i) => {
    if (skip.has(i) || !wantsBackdrop(scene, photoCounts[i] ?? 0)) return null // skip : une image d'archive l'occupe
    const file = pick(true) ?? pick(false)
    if (file) chosen.add(file)
    return file
  })
}

/** Usage mis à jour : chaque fichier non nul reçoit la date. N'altère pas l'entrée. */
export function recordUsage(usage, files, date) {
  const next = { ...usage }
  for (const f of files) if (f) next[f] = date
  return next
}
