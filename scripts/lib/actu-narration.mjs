// La narration de « L'actualité en vidéo » : l'audio prime. Deux gardes de style, à la RÉDACTION seulement (un texte
// déjà voisé n'est jamais refusé après coup), puis une relecture par un « rédacteur en chef » qui n'entend que le son.
// La relecture ne peut rien ajouter : le texte relu repasse tous les contrôles de faits (checkScript).

// Phrases creuses et appels à l'abonnement : elles prennent la place d'une information.
const FILLER = /\b(retrouvez|abonnez|suivez|restez (informés?|connectés?|à l'écoute)|ne rien manquer|à suivre sur|sur notre chaîne|voilà (pour|les|donc)|tous les faits|toute l'actualité|scrutin décisif|reste(nt)? à suivre)\b/i
const STOP = new Set('le la les un une des du de d l et ou à au aux en dans par pour sur avec que qui se s ce cette ces son sa ses est sont été a ont plus ne pas il elle ils elles y'.split(' '))
const words = (s) =>
  new Set(String(s ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP.has(w)))

/** Part des mots pleins de la phrase la plus courte qui se retrouvent dans l'autre. */
export function overlap(a, b) {
  const x = words(a)
  const y = words(b)
  const small = Math.min(x.size, y.size)
  if (small < 4) return 0
  let n = 0
  for (const w of x) if (y.has(w)) n++
  return n / small
}

export function styleProblems(script, lang) {
  if (lang !== 'fr') return []
  const lines = [...(script?.scenes ?? []).map((s, i) => [`scène ${i + 1}`, s.spoken]), ['phrase de fin', script?.outro?.spoken]]
  const out = []
  for (const [where, t] of lines) {
    const m = FILLER.exec(t ?? '')
    if (m) out.push(`${where} : formule creuse « ${m[0]} » — dire une information à la place`)
    if (((t ?? '').match(/\p{Lu}\p{Ll}+ \p{Lu}\p{Ll}+/gu) ?? []).length > 3) out.push(`${where} : trop de noms à la suite — au plus 3, et dire combien ils sont`)
    if (/(?<![\p{L}\d])[A-ZÀ-Ý]{3,6}(?![\p{L}\d])/u.test(t ?? '')) {
      const sigle = /(?<![\p{L}\d])([A-ZÀ-Ý]{3,6})(?![\p{L}\d])/u.exec(t)[1]
      if (!['FTSE', 'DAX', 'CAC', 'CNN', 'BAE', 'OTAN', 'ONU'].includes(sigle)) out.push(`${where} : sigle « ${sigle} » incompréhensible à l'oreille — dire le nom entier ou s'en passer`)
    }
  }
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) if (overlap(lines[i][1], lines[j][1]) >= 0.75) out.push(`${lines[j][0]} : répète ${lines[i][0]}`)
  return out
}

export const NARRATION_RULES =
  "- L'auditeur n'a QUE le son et ne connaît pas le sujet : la 1re phrase dit qui, quoi et où ; la 2e dit pourquoi c'est important, si la fiche le dit.\n" +
  "- Chaque phrase apporte une information NOUVELLE et s'enchaîne avec la précédente (cause, conséquence, contraste, suite). Jamais deux fois la même chose.\n" +
  "- Jamais « cette question », « cette adhésion », « il », « leur » sans que la chose ou la personne ait été nommée dans la phrase juste avant.\n" +
  "- Une personne : sa fonction à la première mention, si la fiche la donne. Jamais de sigle inconnu.\n" +
  "- Deux nombres au plus par phrase. Jamais une liste de noms : 3 au plus.\n" +
  "- La phrase de fin donne la dernière information utile (la suite attendue, ce qui n'est pas encore connu, d'après la fiche). Jamais de slogan ni d'invitation (« retrouvez », « suivez », « voilà »).\n"

export function editMessages(fiche, script, lang, langName) {
  return [
    {
      role: 'system',
      content:
        `Tu es rédacteur en chef d'un journal radio, en ${langName}. Relis ce texte comme un auditeur qui l'entend une seule fois, sans image. ` +
        'Corrige ce qui est obscur, répété, mal enchaîné, creux ou imprécis. Garde le même nombre de scènes, leur ordre, et chaque scène sur ses faits.\n' +
        NARRATION_RULES +
        "- Aucun fait, nombre ou nom absent de la fiche ; tous les nombres en chiffres, tels quels. Une scène portrait nomme sa personne. eyebrow, title, labels et quoteText : ne les change que s'ils ne vont plus avec la phrase ; même nombre de labels.\n" +
        'Réponds par le MÊME objet JSON, corrigé, sans autre texte.',
    },
    { role: 'user', content: `Titre : ${fiche.title}\n\nFaits :\n${fiche.facts.map((f) => `- ${f.text}`).join('\n')}\n\nTexte :\n${JSON.stringify({ scenes: script.scenes, outro: script.outro })}` },
  ]
}

/** Vérification de fidélité : chaque phrase dite est-elle soutenue par les faits, sans rien forcer ? */
export function fidelityMessages(fiche, script) {
  const lines = [...script.scenes.map((x) => x.spoken), script.outro.spoken]
  return [
    {
      role: 'system',
      content:
        "Tu vérifies un texte radio contre une liste de faits, les seuls connus. Signale une phrase SEULEMENT si elle dit autre chose que les faits : un conditionnel devenu certitude (« pourrait » → « va », « est attendu »), une cause, une intention, un jugement ou une généralité absents, une chose attribuée à la mauvaise personne, un élément sans source, une phrase qu'on ne peut pas comprendre (« leurs pieds » de qui ?). Une reformulation fidèle ou un raccourci sont permis. " +
        'JSON seul : {"erreurs":[{"phrase":0,"raison":"…"}]}, liste vide si tout est fidèle.',
    },
    { role: 'user', content: `Faits :\n${fiche.facts.map((f) => `- ${f.text}`).join('\n')}\n\nPhrases :\n${lines.map((l, i) => `${i}. ${l}`).join('\n')}` },
  ]
}
/** → problèmes en clair ; réponse illisible = un problème (on ne publie pas sans vérification). */
export function parseFidelity(text, script) {
  const n = script.scenes.length
  const t = String(text ?? '')
  try {
    const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1))
    if (!Array.isArray(j.erreurs)) return ['vérification de fidélité illisible']
    return j.erreurs
      .filter((e) => Number.isInteger(e?.phrase) && e.phrase >= 0 && e.phrase <= n)
      .map((e) => `${e.phrase < n ? `scène ${e.phrase + 1}` : 'phrase de fin'} : infidèle aux faits — ${String(e.raison ?? '').slice(0, 160)}`)
  } catch {
    return ['vérification de fidélité illisible']
  }
}

// Renvoi neutre, sans fait : remplace une phrase de fin infidèle (le seul défaut d'un bon texte).
const SAFE_END = { fr: 'Tous les détails sont sur armenieinfo.ch.' }

/**
 * Relecture + vérification, 3 tours au plus. `check` = les contrôles de faits (checkScript). → { script, problems }
 * où problems vide = texte fidèle et valide. Le style n'est jamais un motif de refus, la fidélité si.
 */
export async function polish({ fiche, script, lang, langName, ask, parse, check, withFeedback }) {
  const verify = async (x) => parseFidelity(await ask(fidelityMessages(fiche, x), 0), x)
  let best = null
  let problems = []
  let current = script
  let onlyEnd = null
  for (let n = 0; n < 3; n++) {
    const edited = parse(await ask(withFeedback(editMessages(fiche, current, lang, langName), [...problems, ...styleProblems(current, lang)]), 0.3))
    if (!edited) continue
    const hard = check(edited)
    if (hard.length) {
      problems = hard
      continue
    }
    const unfaithful = await verify(edited)
    if (!unfaithful.length) {
      const style = styleProblems(edited, lang)
      if (!best || style.length < best.style.length) best = { script: edited, style }
      if (!style.length) break
    }
    if (unfaithful.length && unfaithful.every((p) => p.startsWith('phrase de fin')) && SAFE_END[lang]) onlyEnd ??= edited
    problems = unfaithful
    current = edited
  }
  if (best) return { script: best.script, problems: [] }
  if (onlyEnd) {
    const fixed = { ...onlyEnd, outro: { ...onlyEnd.outro, spoken: SAFE_END[lang] } }
    if (!check(fixed).length) return { script: fixed, problems: [] }
  }
  const raw = await verify(script)
  return { script, problems: raw }
}
