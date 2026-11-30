// Renvoie au modèle les raisons d'un refus, dans la consigne suivante (compatible avec tous les modèles : ni rôle
// assistant ni ancienne réponse). Liste vide = la consigne telle quelle.
const MAX = 8
export function withFeedback(messages, problems = []) {
  const p = (problems ?? []).filter(Boolean)
  if (!p.length) return messages
  const note = `\n\nTa réponse précédente a été REFUSÉE pour ces raisons ; corrige-les, sans rien changer d'autre à la forme :\n${p.slice(0, MAX).map((x) => `- ${x}`).join('\n')}`
  const last = messages.length - 1
  return messages.map((m, i) => (i === last ? { ...m, content: m.content + note } : m))
}
