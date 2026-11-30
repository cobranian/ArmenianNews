// « L'actualité en vidéo » : une musique par sujet, choisie selon son thème, la moins récemment utilisée d'abord.
// Les 7 langues d'un sujet partagent la piste (fiche.music). Pur : pistes et usage arrivent en paramètres.
// Seules les pistes sous licence Pixabay servent ici : les CC BY-SA de la bibliothèque demanderaient de publier
// la vidéo entière sous la même licence.
// Toutes vérifiées le 30 nov. 2026 : sans « Content ID Registered » sur Pixabay (sinon réclamation sur YouTube).
export const MUSIC_KEYS = ['atlas', 'whispers', 'echoes', 'elegy', 'folk', 'medina', 'story', 'science', 'piano', 'news', 'duduk']

/** Pistes admises par thème, la plus juste d'abord. Ni folk ni oud sur un sujet grave (sécurité, santé). */
export const MUSIC_BY_THEME = {
  politique: ['news', 'atlas', 'echoes'],
  diplomatie: ['whispers', 'atlas', 'echoes'],
  securite: ['story', 'elegy', 'echoes'],
  societe: ['piano', 'whispers', 'folk'],
  economie: ['science', 'atlas', 'whispers'],
  culture: ['duduk', 'folk', 'whispers'],
  sport: ['folk', 'echoes', 'atlas'],
  sante: ['piano', 'science', 'elegy'],
  meteo: ['piano', 'whispers', 'elegy'],
  sciences: ['science', 'piano', 'whispers'],
  elections: ['news', 'echoes', 'atlas'],
  diaspora: ['duduk', 'folk', 'medina'],
}

/** → { key, file, title, author, license } ou null. `taken` : clés déjà prises dans l'édition, évitées si possible. */
export function pickMusic({ theme, tracks = {}, usage = {}, taken = [] }) {
  const allowed = (MUSIC_BY_THEME[theme] ?? MUSIC_BY_THEME.societe).filter((k) => tracks[k] && /pixabay/i.test(tracks[k].license))
  const times = (k) => taken.filter((t) => t === k).length
  const key = allowed
    .map((k, i) => ({ k, i }))
    .sort((a, b) => times(a.k) - times(b.k) || (usage[a.k] ?? '').localeCompare(usage[b.k] ?? '') || a.i - b.i)[0]?.k
  if (!key) return null
  const { file, title, author, license } = tracks[key]
  return { key, file, title, author: author.replace(/_/g, ' '), license }
}
