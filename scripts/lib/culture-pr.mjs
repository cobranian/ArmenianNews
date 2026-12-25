// scripts/lib/culture-pr.mjs
// Le corps de la PR de relecture (spec §1.1) et de l'issue d'idées. Le texte
// est du Markdown GitHub : GitHub l'assainit, rien n'y est exécuté.
import { OVERLAP_THRESHOLD } from './culture-overlap.mjs'
import { AUTO_START, AUTO_END, FACTS_CHECKED, factsChecked } from './culture-checkbox.mjs'
import { contentProblems } from './culture-markdown.mjs'
import { QUESTION_FALLBACK } from './culture-short.mjs'
import { isManual, shortImageFile } from './culture-short-credits.mjs'

const pct = (x) => `${(x * 100).toFixed(1)} %`

export { AUTO_START, AUTO_END }

// Le texte de l'article est collé dans la PR : ses intertitres descendent de
// deux crans pour ne pas rivaliser avec les titres de section de la page.
const lowerHeadings = (md) => md.replace(/^(#{2,3}) /gm, (_, h) => (h === '##' ? '#### ' : '##### '))

// Garde-fou de taille (GitHub plafonne le corps à 65 536 caractères).
const MAX_NAMES = 60

function sourceLabel(s) {
  if (s.kind === 'unesco') return 'UNESCO'
  if (s.kind === 'peopleofar') return 'PeopleOfAr (blog, tous droits réservés) — hors vérification des faits : ce qu’il est seul à porter reste en ⚠️'
  if (s.kind === 'hse') return `Encyclopédie soviétique arménienne (ՀՍՀ, Wikisource), révision ${s.revision}`
  return `Wikipédia ${s.lang}, révision ${s.revision}`
}

// La PR doit montrer EXACTEMENT ce que le site publiera (revue de sécurité du
// 5 déc. 2026, F2) : le texte vient d'un modèle qui a lu des pages que tout le
// monde peut éditer. Rendu tel quel, GitHub cachait un « <!-- … --> » (que le
// site affiche), le HTML brut, les définitions de liens et la cible des liens
// [t](https://…) (que le site rend cliquables). Échappés, ils s'affichent en
// toutes lettres ; le gras et l'italique, seuls à rester, sont ceux du site.
// `@` est désarmé aussi : une mention dans la PR notifierait un inconnu.
export const mdEscape = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\[/g, '&#91;')
    .replace(/\]/g, '&#93;')
    .replace(/@/g, '&#64;')

// Un texte tiers (crédit Commons…) en code en ligne : le relecteur en voit
// les octets exacts, sans rendu Markdown ni lien caché.
export const inlineCode = (s) => {
  const t = String(s ?? '').replace(/[`\r\n]+/g, ' ').trim()
  return t ? `\`${t}\`` : '*(vide)*'
}
const attr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

// Le texte d'un Short tel que la PR le montre (aussi le résumé de
// culture-translate quand il le rédige à la publication).
export function shortLines(short) {
  return [
    `Piste : \`${short.music}\``,
    '',
    ...short.facts.map((f, i) => `${i + 1}. ${mdEscape(f.eyebrow)} · **${mdEscape(f.title)}** — ${mdEscape(f.text)}`),
    '',
    `Titre de fin : ${mdEscape(short.outroTitle)}`,
    `Titre YouTube : ${mdEscape(short.ytTitle)}`,
    `Description YouTube : ${mdEscape(short.ytLead)}`,
    short.ytQuestion ? `Question au spectateur : ${mdEscape(short.ytQuestion)}` : `Question au spectateur : (question fixe) ${QUESTION_FALLBACK.fr}`,
    '',
  ]
}

// Les images de la vidéo relues sur Commons à la publication (F8), telles
// que le résumé de culture-translate les montre : la marque en tête de chaque
// ligne (articles-publish.yml la cherche), l'auteur et la licence en code.
export function refetchedImageLines(refetched = [], mark) {
  return refetched.flatMap(({ place, entry }) => [
    `- ⏸️ image ${place} de la vidéo — ${mark} : [${mdEscape(entry.file)}](${entry.commonsUrl}) — ${inlineCode(entry.author)}, ${inlineCode(entry.license)} ; la case cochée ne l’a pas vue, relisez-la`,
    `  <img src="${attr(entry.thumbUrl)}" width="160">`,
  ])
}

// La partie que le robot réécrit à chaque révision (entre les marqueurs).
// `short` : le texte de la vidéo (short.fr.json) ; sans lui, `shortError` dit
// pourquoi il manque.
// `description` : la phrase des cartes, des moteurs et des réseaux (F10) —
// publiée, donc montrée et contrôlée comme le reste.
export function buildAutoSection({ title, description, frBody = '', meta, unsupported, editorial = [], overlap, warnings = [], short = null, shortError = null }) {
  const lines = [`## ${mdEscape(title)}`, '']
  lines.push(
    description == null || String(description).trim() === ''
      ? '**Description** : ⚠️ absente'
      : `**Description** (cartes, moteurs de recherche, réseaux) : ${mdEscape(description)}`,
    '',
  )
  // Les alertes passent avant tout : c'est ce que le relecteur doit voir d'abord.
  const alerts = []
  // La règle « aucun lien » : culture-check REFUSE la publication tant qu'il en
  // reste (validateArticle) ; la PR le dit en tête, adresse comprise.
  for (const [field, text] of [['titre', title], ['description', description], ['texte', frBody]])
    for (const p of contentProblems(text)) alerts.push(`🚫 ${field} : ${mdEscape(p)} — publication refusée tant qu’il reste (aucun lien ni HTML)`)
  if (unsupported === null) {
    alerts.push('Vérification automatique des faits indisponible (réponse du modèle illisible) : vérifiez à la main toutes les dates, tous les chiffres et tous les noms propres.')
  } else {
    for (const f of unsupported.facts) alerts.push(`⚠️ ${mdEscape(f)} — introuvable tel quel dans les sources`)
  }
  for (const e of editorial) alerts.push(`ligne éditoriale : ${mdEscape(e)}`)
  if (overlap > OVERLAP_THRESHOLD) {
    alerts.push(`recouvrement avec Wikipédia : ${pct(overlap)}, au-dessus du seuil de ${pct(OVERLAP_THRESHOLD)} — reformulez les passages trop proches de la source`)
  }
  for (const w of warnings) alerts.push(w)
  if (alerts.length) lines.push('### ⚠️ À vérifier en premier', ...alerts.map((a) => `- ${a}`))
  else lines.push('Rien à signaler : les faits extraits se retrouvent dans les sources, la ligne éditoriale et le recouvrement sont dans les limites.')
  lines.push('', '### Texte', '', lowerHeadings(mdEscape(frBody)), '')
  const names = unsupported?.names ?? []
  if (names.length) {
    const shown = names.slice(0, MAX_NAMES)
    const more = names.length - shown.length
    lines.push(`<details><summary>Noms à confirmer (${names.length})</summary>`, '', ...shown.map((n) => `- ${mdEscape(n)}`), ...(more ? [`- … (${more} de plus)`] : []), '', '</details>', '')
  }
  lines.push('### 🎬 La vidéo')
  // TOUT ce qui sera publié est montré : cocher « Faits vérifiés » approuve
  // aussi ce texte (ytLead part tel quel dans la description YouTube).
  if (short) lines.push(...shortLines(short))
  else {
    // Sans texte, la publication en rédigera un (culture-translate) : la
    // case cochée ne l'aura donc PAS approuvé, et le robot le soumet avant de
    // fusionner (SHORT_DRAFTED_MARK, articles-publish.yml).
    lines.push(`⚠️ Pas de vidéo : ${shortError ?? 'aucun texte de Short (short.fr.json absent)'}. À la publication, le robot en rédigera un et vous le soumettra avant de fusionner ; sans texte valide, l’article part sans vidéo.`, '')
  }
  lines.push('### Image')
  if (meta.candidates?.length) {
    meta.candidates.forEach((c, i) => {
      lines.push(
        `${i}. ${i === meta.imageChoice ? '**choisie** ' : ''}[${mdEscape(c.file)}](${c.commonsUrl}) — ${inlineCode(c.author)}, ${inlineCode(c.license)}`,
        `   <img src="${attr(c.thumbUrl)}" width="240">`,
      )
    })
    lines.push('', 'Pour en changer : modifiez `"imageChoice"` dans `meta.json` (0, 1 ou 2) **avant** de cocher la case.')
  } else {
    lines.push('Aucune image libre trouvée : la page affichera un motif.')
  }
  // Une image par fait dans le Short (culture-short-images.mjs) : cocher la
  // case les approuve aussi, donc toutes sont montrées.
  lines.push('', '### 🎬 Images de la vidéo', '')
  if (meta.shortImages?.length) {
    lines.push('1. photo de l’article (ci-dessus)')
    meta.shortImages.forEach((c, i) => {
      if (isManual(c)) {
        lines.push(`${i + 2}. **fournie à la main** (\`${shortImageFile(c)}\`) : ${mdEscape(c.file ?? c.manual)} — ${inlineCode(c.author)}${c.license ? `, ${inlineCode(c.license)}` : ''}`)
        return
      }
      lines.push(`${i + 2}. [${mdEscape(c.file)}](${c.commonsUrl}) — ${inlineCode(c.author)}, ${inlineCode(c.license)}`, `   <img src="${attr(c.thumbUrl)}" width="160">`)
    })
    lines.push('', 'Pour en remplacer une : changez son `"file"` dans `meta.json` → `shortImages` par un autre fichier Commons (`File:…`), **avant** de cocher la case.')
  } else {
    lines.push('Le Short n’aura que la photo de l’article.')
  }
  lines.push('', '### Sources', ...meta.sources.map((s) => `- [${mdEscape(s.title)}](${s.url}) — ${sourceLabel(s)}`))
  const ev = meta.agendaEvent
  if (ev) lines.push('', '### Événement lié', `- [${mdEscape(ev.title)}](${ev.url}) — ${String(ev.date).slice(0, 10)}${ev.location ? `, ${mdEscape(ev.location)}` : ''}`)
  lines.push('', '### Modèle', `- Rédaction : \`${meta.model}\``, '')
  return lines.join('\n')
}

// Les marqueurs sont sur leur propre ligne : une ligne qui commence par `<!--`
// ouvre un bloc HTML CommonMark et le titre qui suit s'afficherait en clair.
// Le contenu vient en partie du modèle (texte, faits, noms) : toute « [x] »
// suivie d'une espace y est désarmée (`&#91;`, qui s'affiche « [ » à
// l'identique), pour qu'aucune ligne n'y forme « - [x] Faits vérifiés », que
// le préfiltre d'articles-publish.yml cherche partout (contains, sans casse).
// Les NUL sont retirés au passage (F7) : ils tronqueraient le corps passé
// par variable d'environnement, et un faux marqueur de fin deviendrait le dernier.
const disarm = (s) => s.replaceAll(String.fromCharCode(0), '').replace(/\[([xX])\] /g, '&#91;$1] ')
const wrap = (auto) => `${AUTO_START}\n${disarm(auto.replace(/^\n+|\n+$/g, ''))}\n${AUTO_END}`

export function buildPrBody(args) {
  return [
    wrap(buildAutoSection(args)),
    '',
    'Pour corriger : commentez `/corrige <consigne>` (ex. `/corrige retire le paragraphe sur le plat`).',
    'Pour publier, **en dernier** : cochez la case.',
    '',
    '- [ ] Faits vérifiés',
    '',
  ].join('\n')
}

// Remplace le contenu entre marqueurs ; tout le reste (case cochée comprise)
// est gardé tel quel. Sans marqueurs, la section est préfixée.
export function replaceAutoSection(body, auto) {
  const i = body.indexOf(AUTO_START)
  const j = body.indexOf(AUTO_END)
  if (i === -1 || j === -1 || j < i) return wrap(auto) + '\n' + body
  return body.slice(0, i) + wrap(auto) + body.slice(j + AUTO_END.length)
}

// La détection même de culture-check (factsChecked) : ce que le contrôle tient
// pour coché est exactement ce que /corrige décoche. Toutes les cases cochées
// sont décochées, pas seulement la première.
const CHECKED_ALL = new RegExp(FACTS_CHECKED.source, 'gm')
export const isChecked = factsChecked
export const uncheck = (body) => String(body ?? '').replace(CHECKED_ALL, '$1[ ]$2')

const slugify = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

// L'issue d'idées : une liste numérotée lisible sur téléphone, puis le JSON
// que `/ajoute` relit (`n` désigne l'idée, `qid` l'identifie sans homonyme).
// Chaque idée a déjà été vérifiée : son article Wikipédia existe (`url`) et
// son élément Wikidata n'est pas déjà dans sujets.json.
export function ideasIssueBody(ideas) {
  const entries = ideas.map((x, i) => ({
    n: i + 1,
    slug: slugify(x.title),
    title: x.title,
    qid: x.qid,
    wikipedia: { ...(x.wikipedia_fr ? { fr: x.wikipedia_fr } : {}), ...(x.wikipedia_en ? { en: x.wikipedia_en } : {}) },
    keywords: x.keywords,
    status: 'proposed',
  }))
  return [
    'Il reste moins d’une semaine de sujets dans `src/data/culture/sujets.json`. Voici des idées, chacune liée à un article Wikipédia existant :',
    '',
    ...ideas.map((x, i) => `${i + 1}. ${x.title} — [Wikipédia](${x.url})`),
    '',
    'Pour les retenir, commentez avec leurs numéros : `/ajoute 1 4 7`. Pour les écarter : `/rejette 2 3`.',
    '',
    '<details><summary>Données (lues par /ajoute)</summary>',
    '',
    '```json',
    JSON.stringify(entries, null, 2),
    '```',
    '',
    '</details>',
    '',
  ].join('\n')
}
