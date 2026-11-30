// « L'actualité en vidéo » : ce que la carte « situer » a le droit de montrer, déduit des faits de la scène.
// Un arc Erevan → Iran sous « des centres de données visés » faisait croire que l'Iran vise l'Arménie.
const ARMENIA = /Arménie|arménien|Erevan|Pachinian|Pashinyan/i
const CONFLICT = /menac|frapp|attaqu|guerre|missile|bombard|cibl|conflit|représaill|drone|tirs?(?!\p{L})|offensive|invasion|combat|hostilit|explos|(?<!\p{L})vis(e|ent|é|és|ée|ées|er)(?!\p{L})/iu
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const names = (text, name) => new RegExp(`(?<!\\p{L})${esc(name)}(?!\\p{L})`, 'iu').test(text)

/** Pose `view` = { home, arc, lit } sur chaque « locator » : Erevan montrée, arc tracé, codes ISO des pays à éclairer. */
export function viewLocators(fiche, places) {
  const scenes = fiche.scenes.map((s) => {
    if (s.template !== 'locator') return s
    const said = (s.factIds ?? []).map((id) => (fiche.facts ?? []).find((f) => f.id === id)?.text ?? '').join(' ')
    const home = ARMENIA.test(said)
    const shown = places.filter((p) => p.iso3 && ((s.places ?? []).includes(p.name) || (p.isCountry && names(said, p.name))))
    return { ...s, view: { home, arc: home && !CONFLICT.test(said), lit: [...new Set(shown.map((p) => p.iso3))] } }
  })
  return { ...fiche, scenes }
}
