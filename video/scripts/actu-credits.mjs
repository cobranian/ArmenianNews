// Crédits complets d'un sujet, pour la description de la vidéo (liens compris : les licences CC les demandent).
export function creditsText(fiche) {
  const used = [
    ...(fiche.hero ?? []).flatMap((h) => h ?? []),
    ...(fiche.archive ?? []).filter(Boolean),
    ...(fiche.photos ?? []).map((p) => ({ ...p, name: p.place })),
  ]
  const seen = new Set()
  const photos = used
    .filter((p) => p.author && p.license && !seen.has(p.commonsUrl ?? p.src) && seen.add(p.commonsUrl ?? p.src))
    .map((p) => `- ${p.name}${p.year ? ` (${p.year})` : ''} : ${p.author}, ${p.license}, recadrée${p.commonsUrl ? ` — ${p.commonsUrl}` : ''}`)
  const from = [...new Set(used.filter((p) => p.author && p.license).map((p) => p.source ?? 'Wikimedia Commons'))]
  return [
    'Sources :', ...fiche.sources.map((s) => `- ${s.source} — ${s.url}`),
    ...(photos.length ? ['', `Images (${from.join(', ')}) :`, ...photos] : []),
    ...(fiche.scenes.some((s) => ['map', 'locator'].includes(s.template)) ? ['', 'Carte : Natural Earth, Wikidata'] : []),
    ...(fiche.charts ?? []).filter((c) => c?.source).flatMap((c) => ['', `Données : ${c.label} — ${c.source}`]),
    ...(fiche.music ? ['', `Musique : « ${fiche.music.title} » — ${fiche.music.author} (${fiche.music.license})`] : []),
    '', 'Voix de synthèse et dessins : IA (Gemini)', '',
  ].join('\n')
}
