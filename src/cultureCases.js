// Les quatre cases Culture de l'accueil (CultureCases.jsx) ne doivent pas
// répéter ce que montre déjà la bande « La culture en vidéo » (retouches du
// 28 nov. 2026, vague 2). La bande est triée par uploadDate décroissant
// (videosFor, scripts/lib/culture-videos.mjs) et en montre cinq de front sur
// ordinateur : les cases prennent les `n` articles les plus récents dont le
// slug n'est pas parmi les `skip` premières vidéos. S'il en reste moins de
// `n`, les plus récents des articles sautés complètent — jamais de case vide.
// Le résultat est rendu dans l'ordre des dates.
//
// Module PLAT, sans React : test/culture-cases.test.mjs l'importe depuis Node.
// Pure et déterministe (données du build seulement) : le prérendu et le
// premier rendu client donnent la même sélection, aucun écart d'hydratation.
//
// Depuis le 3 déc. 2026 (décision de Nareg), la bande garde les CULTURE_STRIP
// dernières vidéos et les cases prennent la suite : un nouvel article pousse
// le plus ancien de la bande vers les cases, sans intervention.
export const CULTURE_STRIP = 10
export function pickCultureCases(articles, videos, n = 4, skip = CULTURE_STRIP) {
  const shown = new Set((videos ?? []).slice(0, skip).map((v) => v.slug))
  // Tri stable par date décroissante : à date égale, l'ordre reçu.
  const byDate = (articles ?? [])
    .map((a, i) => ({ a, i }))
    .sort((x, y) => String(y.a.date ?? '').localeCompare(String(x.a.date ?? '')) || x.i - y.i)
    .map((x) => x.a)
  const picked = new Set(byDate.filter((a) => !shown.has(a.slug)).slice(0, n))
  for (const a of byDate) {
    if (picked.size >= n) break
    picked.add(a)
  }
  return byDate.filter((a) => picked.has(a))
}
