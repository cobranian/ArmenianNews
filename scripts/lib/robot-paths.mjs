// Liste blanche des chemins que le robot horaire peut faire entrer dans main.
// Dossier (avec « / » final) → extensions permises (minuscules, avec point).
// Une extension compte : un .html sous public/cc/ serait servi sous le domaine.
export const ROBOT_ALLOW = {
  'src/data/': ['.json', '.md', '.webp', '.jpg', '.jpeg', '.png'],
  'public/cc/': ['.webp', '.jpg', '.jpeg', '.png', '.gif'],
  'public/da/': ['.webp', '.jpg', '.jpeg', '.png', '.gif'],
}

export const CULTURE_ALLOW = {
  'src/data/culture/': ['.json', '.md', '.webp', '.jpg', '.jpeg', '.png'],
}

// Dossier de la liste = plus long préfixe du chemin ; null si aucun.
function dossier(path, allow) {
  if (typeof path !== 'string' || path === '' || path.startsWith('/') || path.includes('\\')) return null
  if (path.split('/').some((s) => s === '..' || s === '.' || s === '')) return null
  let best = null
  for (const d of Object.keys(allow)) {
    if (path.startsWith(d) && (best === null || d.length > best.length)) best = d
  }
  return best
}

// Chemin ajouté/modifié : dossier permis ET extension permise.
function ecritureOk(path, allow) {
  const d = dossier(path, allow)
  if (d === null) return false
  const base = path.slice(path.lastIndexOf('/') + 1)
  const i = base.lastIndexOf('.')
  if (i < 0) return false
  return allow[d].includes(base.slice(i).toLowerCase())
}

// Suppression : le dossier suffit, quelle que soit l'extension.
function suppressionOk(path, allow) {
  return dossier(path, allow) !== null
}

export function checkPaths(changes, allow = ROBOT_ALLOW) {
  const refused = new Set()
  for (const { status, path, from } of changes) {
    if (status === 'D') {
      if (!suppressionOk(path, allow)) refused.add(path)
      continue
    }
    if (!ecritureOk(path, allow)) refused.add(path)
    if ((status === 'R' || status === 'C') && from !== undefined && !suppressionOk(from, allow)) refused.add(from)
  }
  const list = [...refused].sort()
  return { ok: list.length === 0, refused: list }
}
