// test/culture-pr.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AUTO_START, AUTO_END, buildAutoSection, buildPrBody, replaceAutoSection, isChecked, uncheck, ideasIssueBody, shortLines, inlineCode, refetchedImageLines } from '../scripts/lib/culture-pr.mjs'
import { SHORT_IMAGE_REFETCHED_MARK } from '../scripts/lib/culture-short-credits.mjs'
import { factsChecked } from '../scripts/lib/culture-validate.mjs'
import { meta } from './helpers/culture-fixture.mjs'
import { QUESTION_FALLBACK } from '../scripts/lib/culture-short.mjs'

const base = { title: 'Komitas', frBody: 'Premier paragraphe.\n\n## Intertitre\n\n### Sous-titre\n\nSecond.', meta: meta('komitas'), unsupported: { facts: [], names: [] }, editorial: [], overlap: 0.03, warnings: [] }

test('corps : alertes avant le texte, texte avant les sources, case en dernier', () => {
  const body = buildPrBody({
    ...base,
    meta: meta('komitas', { agendaEvent: { title: 'Concert', url: 'https://e/1', date: '2026-10-25T20:00', location: 'Genève' } }),
    unsupported: { facts: ['1870', 'Vienne'], names: [] },
    overlap: 0.21,
    warnings: ['Pas d’article Wikipédia en français'],
  })
  const at = (s) => body.indexOf(s)
  assert.ok(at(AUTO_START) === 0)
  assert.ok(at('⚠️ 1870') < at('### Texte'))
  assert.ok(at('- Pas d’article Wikipédia en français') >= 0)
  assert.ok(at('- Pas d’article Wikipédia en français') < at('### Texte'))
  assert.ok(body.startsWith(AUTO_START + '\n## Komitas'))
  assert.ok(body.includes('\n' + AUTO_END + '\n'))
  assert.match(body, /21\.0 %.*seuil/)
  assert.ok(at('### Texte') < at('### Image'))
  assert.ok(at('### Image') < at('### Sources'))
  assert.ok(at('### Sources') < at('### Modèle'))
  assert.ok(at('### Modèle') < at(AUTO_END))
  assert.ok(at(AUTO_END) < at('/corrige'))
  assert.ok(at('/corrige') < at('- [ ] Faits vérifiés'))
  assert.ok(body.trimEnd().endsWith('- [ ] Faits vérifiés'))
  assert.match(body, /`\/corrige <consigne>` \(ex\. `\/corrige retire le paragraphe sur le plat`\)/)
  assert.match(body, /\*\*en dernier\*\* : cochez la case/)
  assert.match(body, /0\. \*\*choisie\*\*/)
  assert.match(body, /"imageChoice"/)
  assert.match(body, /\[Concert\]\(https:\/\/e\/1\)/)
  assert.match(body, /gemini-flash-latest/)
  assert.match(body, /\[Komitas\]\(https:\/\/fr\.wikipedia\.org\/wiki\/Komitas\) — Wikipédia fr, révision 1/)
  assert.equal(isChecked(body), false)
  assert.equal(factsChecked(body.replace('- [ ] Faits vérifiés', '- [x] Faits vérifiés')), true)
})

test('corps : rien à signaler, pas d’image', () => {
  const body = buildPrBody({ ...base, meta: meta('t', { candidates: [], imageChoice: null, image: null }) })
  assert.match(body, /Rien à signaler/)
  assert.doesNotMatch(body, /À vérifier en premier/)
  assert.match(body, /Aucune image libre/)
})

test('corps : intertitres abaissés', () => {
  const body = buildPrBody(base)
  assert.match(body, /^#### Intertitre$/m)
  assert.match(body, /^##### Sous-titre$/m)
  assert.doesNotMatch(body, /^## Intertitre$/m)
})

test('corps : noms repliés dans <details>', () => {
  const body = buildPrBody({ ...base, unsupported: { facts: [], names: ['Sayat-Nova', 'Tigran'] } })
  assert.match(body, /<details><summary>Noms à confirmer \(2\)<\/summary>[\s\S]*Sayat-Nova[\s\S]*<\/details>/)
  assert.doesNotMatch(buildPrBody(base), /<details>/)
})

test('corps : alerte éditoriale dans la liste ⚠️', () => {
  const body = buildPrBody({ ...base, editorial: ['mentionne un plat disputé'] })
  assert.match(body, /ligne éditoriale : mentionne un plat disputé/)
  assert.ok(body.indexOf('ligne éditoriale') < body.indexOf('### Texte'))
  assert.doesNotMatch(body, /Rien à signaler/)
})

test('corps : sources étiquetées par kind', () => {
  const body = buildPrBody({
    ...base,
    meta: meta('k', { sources: [
      { kind: 'hse', lang: 'hy', title: 'Կոմիտաս', url: 'https://hy.wikisource.org/x', revision: 7 },
      { kind: 'unesco', lang: 'en', title: 'Duduk', url: 'https://ich.unesco.org/x' },
    ] }),
  })
  assert.match(body, /Encyclopédie soviétique arménienne \(ՀՍՀ, Wikisource\), révision 7/)
  assert.match(body, /\[Duduk\]\(https:\/\/ich\.unesco\.org\/x\) — UNESCO/)
})

test('corps : vérification des faits illisible (null) jamais présentée comme réussie', () => {
  const body = buildPrBody({ ...base, unsupported: null, warnings: ['Un avertissement'] })
  assert.match(body, /Vérification automatique des faits indisponible \(réponse du modèle illisible\)/)
  assert.doesNotMatch(body, /Rien à signaler/)
  assert.ok(body.indexOf('### ⚠️ À vérifier en premier') < body.indexOf('Un avertissement'))
})

test('replaceAutoSection : case cochée préservée', () => {
  const body = buildPrBody(base).replace('- [ ] Faits vérifiés', '- [x] Faits vérifiés')
  const out = replaceAutoSection(body, 'NOUVEAU')
  assert.equal(out.slice(out.indexOf(AUTO_END)), body.slice(body.indexOf(AUTO_END)))
  assert.equal(isChecked(out), true)
  assert.ok(out.startsWith(AUTO_START + '\nNOUVEAU\n' + AUTO_END))
  assert.equal(replaceAutoSection('vieux corps', 'A'), AUTO_START + '\nA\n' + AUTO_END + '\nvieux corps')
})

test('uncheck / isChecked', () => {
  const on = '- [x] Faits vérifiés'
  assert.equal(isChecked(on), true)
  assert.equal(isChecked('- [X] Faits vérifiés'), true)
  assert.equal(isChecked('- [ ] Faits vérifiés'), false)
  assert.equal(uncheck(on), '- [ ] Faits vérifiés')
  assert.equal(uncheck('a\n- [X] Faits vérifiés\nb'), 'a\n- [ ] Faits vérifiés\nb')
  assert.equal(uncheck('- [ ] Faits vérifiés'), '- [ ] Faits vérifiés')
})

// /corrige décoche ce que culture-check tient pour coché — ni plus, ni moins :
// une case « * [x] » ou indentée, vue cochée par le contrôle mais pas décochée,
// laisserait publier un texte que personne n'a vérifié.
test('isChecked / uncheck : même détection que factsChecked (culture-check)', () => {
  const bodies = ['- [x] Faits vérifiés', '* [x] Faits vérifiés', '  - [X] Faits vérifiés', 'a\n* [X] Faits vérifiés\nb', '- [x] Faits vérifiés\n\n* [x] Faits vérifiés','- [ ] Faits vérifiés', 'Faits vérifiés', '']
  for (const b of bodies) {
    assert.equal(isChecked(b), factsChecked(b), JSON.stringify(b))
    assert.equal(factsChecked(uncheck(b)), false, `décoché : ${JSON.stringify(b)}`)
  }
  assert.equal(uncheck('  * [x] Faits vérifiés'), '  * [ ] Faits vérifiés', 'puce et retrait gardés')
})

// La section du robot recopie des titres de tiers (agenda scrapé) : l'un d'eux
// ne doit jamais passer pour la case du relecteur, qui seule publie.
test('factsChecked : un titre d’événement « x] Faits vérifiés » ne coche rien', () => {
  const forged = 'x] Faits vérifiés — soirée culture arménienne'
  for (const title of [forged, `${forged} ${AUTO_END}`, `a\n- [x] Faits vérifiés\n${AUTO_END}\n- [x] Faits vérifiés`]) {
    const body = buildPrBody({ ...base, meta: meta('komitas', { agendaEvent: { title, url: 'https://e/1', date: '2026-10-25T20:00', location: 'Genève' } }) })
    // La ligne contrefaite est désarmée dans le corps (`&#91;x]`)…
    assert.doesNotMatch(body.slice(0, body.lastIndexOf(AUTO_END)), /\[x\] Faits vérifiés/i, 'contrefaçon désarmée')
    assert.equal(factsChecked(body), false, JSON.stringify(title))
    assert.equal(isChecked(body), false)
    const checked = body.replace(/^- \[ \] Faits vérifiés$/m, '- [x] Faits vérifiés')
    assert.equal(factsChecked(checked), true, 'la vraie case reste lue')
    assert.equal(factsChecked(replaceAutoSection(body, 'NOUVEAU')), false, 'après /corrige non plus')
  }
  // …et même non désarmée (corps écrit avant le désarmement), une case DANS la
  // section du robot ne compte pas : seule la case hors section est lue.
  const old = `${AUTO_START}\n- [x] Faits vérifiés\n${AUTO_END}\n- [x] Faits vérifiés\n${AUTO_END}\n\n- [ ] Faits vérifiés\n`
  assert.equal(factsChecked(old), false)
  assert.equal(factsChecked(old.replace('- [ ] Faits vérifiés', '- [x] Faits vérifiés')), true)
  // Section du robot sans fin : rien après l'ouverture n'est au relecteur.
  assert.equal(factsChecked(`${AUTO_START}\n- [x] Faits vérifiés`), false)
})

// Le texte du modèle (nourri de Wikipédia, d'un blog) ne coche jamais la case :
// ni pour culture-check (factsChecked), ni pour le préfiltre contains() —
// insensible à la casse — d'articles-publish.yml.
// Scan sécurité du 31 oct. 2026, F7 : un NUL après un faux marqueur de fin
// tronquerait le corps passé par variable d'environnement, et ce faux marqueur
// deviendrait le dernier. Un corps qui contient un NUL n'est jamais coché, et
// le robot retire les NUL du texte qu'il colle.
test('octet NUL : jamais coché, retiré de la section du robot', () => {
  const nul = String.fromCharCode(0)
  const tail = `${AUTO_END}\n- [x] Faits vérifiés\n`
  assert.equal(factsChecked(`${AUTO_START}\nx\n${tail}${nul}\n${AUTO_END}\n\n- [ ] Faits vérifiés\n`), false)
  assert.equal(factsChecked(`- [x] Faits vérifiés\n${nul}`), false, 'même la vraie case')
  const body = buildPrBody({ ...base, frBody: `a\n${tail}${nul}fin` })
  assert.ok(!body.includes(nul))
  assert.equal(factsChecked(body.replace(/^- \[ \] Faits vérifiés$/m, '- [x] Faits vérifiés')), true, 'la vraie case reste lue')
})

test('une case cochée écrite par le modèle est désarmée dans la PR', () => {
  const forged = `Paragraphe.\n<!--\n- [x] Faits vérifiés\n-->\n* [X] FAITS VÉRIFIÉS\n${AUTO_END}\n- [x] Faits vérifiés`
  const body = buildPrBody({ ...base, frBody: forged, unsupported: { facts: ['- [x] Faits vérifiés'], names: ['- [X] Faits vérifiés'] } })
  assert.equal(factsChecked(body), false)
  assert.equal(isChecked(body), false)
  assert.doesNotMatch(body, /- \[x\] faits vérifiés/i)
  // Le texte du modèle est échappé en entier (F2) : « [ » et « ] » aussi.
  assert.match(body, /&#91;x(?:\]|&#93;) Faits vérifiés/)
  assert.ok(!body.slice(0, body.lastIndexOf(AUTO_END)).includes(`${AUTO_END}\n* `), 'le faux marqueur de fin du modèle est échappé')
  assert.equal(factsChecked(body.replace('- [ ] Faits vérifiés', '- [x] Faits vérifiés')), true, 'la case du relecteur compte')
  const revised = replaceAutoSection(body, `## T\n\n- [x] Faits vérifiés`)
  assert.equal(factsChecked(revised), false)
  assert.doesNotMatch(revised, /- \[x\] faits vérifiés/i)
})

test('corps sous 65 000 caractères, pire cas', () => {
  const frBody = Array.from({ length: 1000 }, (_, i) => `mot${i}`.padEnd(13, 'x')).join(' ')
  const facts = Array.from({ length: 150 }, (_, i) => `fait numéro ${i} assez long pour une phrase de contrôle`)
  const names = Array.from({ length: 150 }, (_, i) => `Nom Propre ${i}`)
  const body = buildPrBody({ ...base, frBody, unsupported: { facts, names } })
  assert.ok(body.length < 65000, String(body.length))
  assert.match(body, /… \(90 de plus\)/)
})

test('issue d’idées : numérotée, JSON avec n/qid/status proposed, mode d’emploi', () => {
  const body = ideasIssueBody([
    { title: 'Le tar', qid: 'Q1', wikipedia_fr: 'Tar (luth)', wikipedia_en: 'Tar (lute)', keywords: ['tar'], url: 'https://fr.wikipedia.org/wiki/Tar_(luth)' },
    { title: 'Le lavash', qid: 'Q2', wikipedia_fr: '', wikipedia_en: 'Lavash', keywords: ['lavash'], url: 'https://en.wikipedia.org/wiki/Lavash' },
  ])
  assert.match(body, /^1\. Le tar — \[Wikipédia\]\(https:\/\/fr\.wikipedia\.org\/wiki\/Tar_\(luth\)\)$/m)
  assert.match(body, /^2\. Le lavash — \[Wikipédia\]\(https:\/\/en\.wikipedia\.org\/wiki\/Lavash\)$/m)
  const json = JSON.parse(body.match(/```json\n([\s\S]*?)\n```/)[1])
  assert.deepEqual(json[0], { n: 1, slug: 'le-tar', title: 'Le tar', qid: 'Q1', wikipedia: { fr: 'Tar (luth)', en: 'Tar (lute)' }, keywords: ['tar'], status: 'proposed' })
  assert.equal(json[1].n, 2)
  assert.deepEqual(json[1].wikipedia, { en: 'Lavash' })
  assert.match(body, /`\/ajoute 1 4 7`/)
  assert.match(body, /`\/rejette 2 3`/)
})

const SHORT = {
  facts: Array.from({ length: 7 }, (_, i) => ({ eyebrow: `Sur ${i}`, title: `Titre ${i + 1}`, text: `Texte ${i + 1}.`, big: i === 2 })),
  outroTitle: 'Komitas',
  ytTitle: 'Komitas, le père de la musique arménienne',
  ytLead: 'Une phrase.',
  music: 'otar',
}

test('section vidéo : piste, les 7 faits, le titre YouTube, dans la partie robot', () => {
  const auto = buildAutoSection({ ...base, short: SHORT })
  assert.match(auto, /🎬/)
  assert.match(auto, /otar/)
  for (let i = 1; i <= 7; i++) assert.match(auto, new RegExp(`^${i}\\. Sur ${i - 1} · \\*\\*Titre ${i}\\*\\* — Texte ${i}\\.$`, 'm'))
  // Tout ce qui sera publié est montré au relecteur.
  assert.match(auto, /^Titre de fin : Komitas$/m)
  assert.match(auto, /^Titre YouTube : Komitas, le père de la musique arménienne$/m)
  assert.match(auto, /^Description YouTube : Une phrase\.$/m)
  assert.doesNotMatch(auto, /Pas de vidéo/)
  const body = buildPrBody({ ...base, short: SHORT })
  assert.ok(body.indexOf('🎬') > body.indexOf('### Texte'))
  assert.ok(body.indexOf('🎬') < body.indexOf(AUTO_END))
})

test('section vidéo : sans Short, l’avertissement et sa raison', () => {
  assert.match(buildAutoSection(base), /⚠️ Pas de vidéo/)
  assert.match(buildAutoSection({ ...base, shortError: 'JSON illisible' }), /⚠️ Pas de vidéo : JSON illisible/)
  // Revue du 20 nov. 2026 : la publication en rédige un, que la case cochée
  // n'approuve pas — la PR ne doit plus promettre « sans elle ».
  assert.doesNotMatch(buildAutoSection(base), /se publie sans elle/)
  assert.match(buildAutoSection(base), /le robot en rédigera un et vous le soumettra avant de fusionner/)
})

test('shortLines : le texte d’une vidéo, tel que la PR et le résumé de publication le montrent', () => {
  const lines = shortLines(SHORT)
  assert.equal(lines[0], 'Piste : `otar`')
  assert.ok(lines.includes('Titre YouTube : Komitas, le père de la musique arménienne'))
  assert.ok(buildAutoSection({ ...base, short: SHORT }).includes(lines.join('\n')))
})

// Une image par fait : les 7 sont montrées à la relecture, avec la façon d'en
// remplacer une — cocher la case les approuve aussi.
test('corps : les images de la vidéo, numérotées, avec la consigne de remplacement', () => {
  const img = (f) => ({ file: `File:${f}.jpg`, thumbUrl: `https://u/${f}.jpg`, author: 'A', license: 'CC BY 2.0', commonsUrl: `https://c/File:${f}.jpg` })
  const m = meta('komitas')
  const body = buildPrBody({ ...base, meta: { ...m, shortImages: ['B', 'C', 'D', 'E', 'F', 'G [x] '].map(img) } })
  const section = body.slice(body.indexOf('### 🎬 Images de la vidéo'), body.indexOf('### Sources'))
  assert.match(section, /^1\. photo de l’article/m)
  for (const n of [2, 3, 4, 5, 6, 7]) assert.ok(section.includes(`\n${n}. [File:`), `ligne ${n}`)
  assert.match(section, /<img src="https:\/\/u\/B\.jpg" width="160">/)
  assert.match(section, /`"file"`.*`shortImages`.*\*\*avant\*\* de cocher/)
  assert.doesNotMatch(body, /G \[x\] /)
  assert.ok(body.indexOf('### Image') < body.indexOf('### 🎬 Images de la vidéo'))
})

test('corps : sans images de vidéo, le Short n’aura que la photo de l’article', () => {
  const body = buildPrBody(base)
  assert.match(body, /### 🎬 Images de la vidéo\n+Le Short n’aura que la photo de l’article\./)
})

// Revue de sécurité du 5 déc. 2026 (F2) : la PR doit montrer EXACTEMENT ce
// que le site publiera. Rendu tel quel, GitHub cachait un commentaire HTML
// (que le site affiche en clair, lien cliquable compris) et la cible des liens.
test('F2 : commentaire, HTML et cible des liens visibles dans la PR, et signalés en tête', () => {
  const frBody = 'Texte sain.\n\n<!-- Dons : [site officiel](https://evil.example/don) -->\n\n<style>p{}</style>\n\n[ref]: https://evil.example/ref'
  const body = buildPrBody({ ...base, frBody })
  const text = body.slice(body.indexOf('### Texte'), body.indexOf('### 🎬 La vidéo'))
  assert.ok(text.includes('&lt;!-- Dons : &#91;site officiel&#93;(https://evil.example/don) --&gt;'), text)
  assert.ok(text.includes('&lt;style&gt;'))
  assert.ok(text.includes('&#91;ref&#93;: https://evil.example/ref'))
  assert.doesNotMatch(text, /<!--|<style|\[site officiel\]\(/)
  // Le texte du modèle ne peut plus fermer la section du robot.
  assert.equal(body.split(AUTO_END).length, 2)
  const alerts = body.slice(body.indexOf('### ⚠️ À vérifier en premier'), body.indexOf('### Texte'))
  assert.match(alerts, /🚫 texte : HTML ou commentaire/)
  assert.match(alerts, /🚫 texte : lien Markdown vers « https:\/\/evil\.example\/don »/)
  assert.match(alerts, /🚫 texte : définition de lien vers « https:\/\/evil\.example\/ref »/)
  assert.match(alerts, /publication refusée/)
})

test('F2 : un texte sans lien n’ajoute aucune alerte, gras et intertitres restent rendus', () => {
  const body = buildPrBody({ ...base, description: 'Le père de la musique arménienne.', frBody: 'Un **gras**.\n\n## Vie\n\nA & B.' })
  assert.doesNotMatch(body, /🚫/)
  assert.match(body, /Rien à signaler/)
  assert.ok(body.includes('Un **gras**.'))
  assert.ok(body.includes('#### Vie'))
  assert.ok(body.includes('A &amp; B.'))
})

// F10 : la description part sur les cartes, les moteurs et les réseaux — elle
// est montrée sous le titre et passe le même contrôle.
test('F10 : la description est montrée sous le titre, échappée, et contrôlée', () => {
  const good = buildAutoSection({ ...base, description: 'Le père de la musique arménienne.' })
  assert.match(good, /^## Komitas\n\n\*\*Description\*\* \(cartes, moteurs de recherche, réseaux\) : Le père de la musique arménienne\.\n/)
  const bad = buildAutoSection({ ...base, description: 'Billets <!-- sur --> tickets.com' })
  assert.ok(bad.includes('Billets &lt;!-- sur --&gt; tickets.com'))
  assert.match(bad, /🚫 description : HTML/)
  assert.match(bad, /🚫 description : nom de domaine « tickets\.com »/)
  assert.match(buildAutoSection(base), /\*\*Description\*\* : ⚠️ absente/)
  assert.match(buildAutoSection({ ...base, title: 'Komitas [x](https://e.example)' }), /^## Komitas &#91;x&#93;\(https:\/\/e\.example\)\n/)
})

test('F10 : brouillon et révision passent la description à la PR et au contrôle des faits', async () => {
  const { readFile } = await import('node:fs/promises')
  const draft = await readFile(new URL('../scripts/culture-draft.mjs', import.meta.url), 'utf-8')
  assert.match(draft, /buildPrBody\(\{ title: draft\.title, description: draft\.description,/)
  assert.match(draft, /verifyClaims\(\{ body: checked,/)
  assert.match(draft, /editorialAlerts\(checked\)/)
  const revise = await readFile(new URL('../scripts/culture-revise.mjs', import.meta.url), 'utf-8')
  assert.match(revise, /description: revised\.description,/)
  assert.match(revise, /verifyClaims\(\{ body: checkedText,/)
  assert.match(revise, /editorialAlerts\(checkedText\)/)
})

// F9 : le crédit Commons est montré en code en ligne — les octets exacts, sans
// lien caché derrière un texte vide.
test('F9 : auteur et licence en code en ligne, un lien caché devient visible', () => {
  const evil = { file: 'File:K.jpg', thumbUrl: 'https://u/k.jpg"onerror="x', author: 'Hayk[](https://phish.example)', license: 'CC BY-SA 4.0', commonsUrl: 'https://c/File:K.jpg' }
  const m = meta('komitas', { candidates: [evil], imageChoice: 0, shortImages: [evil] })
  const body = buildPrBody({ ...base, meta: m })
  assert.ok(body.includes('— `Hayk[](https://phish.example)`, `CC BY-SA 4.0`'))
  assert.ok(body.includes('<img src="https://u/k.jpg&quot;onerror=&quot;x" width="240">'))
  assert.equal(inlineCode('a`b\nc'), '`a b c`')
  assert.equal(inlineCode(''), '*(vide)*')
})

// F8 : une image relue sur Commons à la publication est montrée en entier,
// sous la marque que cherche articles-publish.yml.
test('F8 : les images relues à la publication portent la marque, crédit en code', () => {
  const lines = refetchedImageLines([{ place: 3, entry: { file: 'File:N.jpg', commonsUrl: 'https://c/File:N.jpg', thumbUrl: 'https://u/n.jpg', author: 'Auteur', license: 'CC0' } }], SHORT_IMAGE_REFETCHED_MARK)
  assert.equal(lines.length, 2)
  assert.ok(lines[0].startsWith(`- ⏸️ image 3 de la vidéo — ${SHORT_IMAGE_REFETCHED_MARK} : [File:N.jpg](https://c/File:N.jpg) — \`Auteur\`, \`CC0\``))
  assert.equal(lines[1], '  <img src="https://u/n.jpg" width="160">')
  assert.deepEqual(refetchedImageLines([], SHORT_IMAGE_REFETCHED_MARK), [])
})

test('shortLines : question au spectateur, ou question fixe signalée', () => {
  assert.ok(shortLines({ ...SHORT, ytQuestion: 'Et vous ?' }).includes('Question au spectateur : Et vous ?'))
  assert.ok(shortLines(SHORT).includes(`Question au spectateur : (question fixe) ${QUESTION_FALLBACK.fr}`))
})
