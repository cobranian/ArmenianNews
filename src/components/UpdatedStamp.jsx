import { useI18n } from '../i18n.jsx'
import { useClientNow } from '../useClientNow.js'

// « Mis à jour il y a 12 min » : l'âge de l'instantané horaire, à côté du titre
// « À la une ». Il dépend de l'heure, donc il part de celle du PRÉRENDU
// (useClientNow → RENDER_NOW) et ne change qu'au montage : un « 12 min » cuit
// contre un « 47 min » calculé à l'hydratation ferait refaire toute la page
// (src/renderClock.js). L'âge passe par formatAge (tables écrites en dur,
// src/relativeTime.js), jamais par l’API Intl du moteur.
export function UpdatedStamp({ iso }) {
  const { t, formatAge } = useI18n()
  const now = useClientNow()
  const age = iso ? formatAge(iso, now) : ''
  if (!age) return null
  return <time dateTime={iso}>{t('news.updated').replace('{age}', age)}</time>
}
