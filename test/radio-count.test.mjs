import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SITES, primaryLang } from '../sites.config.js'
import { SEO, VIEW_SEO } from '../src/seo.js'
import { BLOC_LANGS, valeur } from './helpers/i18n-blocks.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => readFileSync(path.join(root, rel), 'utf-8')

// Le nombre de stations est écrit EN TOUTES LETTRES dans trois fichiers, et
// quatorze chaînes : les quatre `radio.subtitle`, les quatre `radio.more`, les
// quatre couples `radio.page.intro` / `radio.page.list` de src/i18n.jsx, les
// quatre `VIEW_SEO.radio.*.description` de src/seo.js, et les cartes de liens
// de pages/. `t()` ne sait pas interpoler (c'est une simple recherche par clé),
// donc rien ne relie ces chaînes au tableau STATIONS de src/radio/stations.js.
//
// Sans ce test, ajouter une douzième station ferait mentir tous ces textes d'un
// coup, en quatre langues, sans qu'aucun build ni aucun lint ne s'en plaigne.
// C'est exactement le mode d'échec que le site portait déjà : son sous-titre
// n'annonçait que « la Radio publique » alors que onze stations étaient
// diffusées. Les descriptions de src/seo.js sont le cas le plus coûteux : ce
// sont elles qui s'affichent dans les résultats Google.
//
// On lit i18n.jsx comme du TEXTE : Node ne sait pas importer du JSX
// (ERR_UNKNOWN_FILE_EXTENSION), même raison qui a fait sortir LANGS de
// src/i18n.jsx vers sites.config.js. src/radio/stations.js est lu de même : on
// compte le littéral `const STATIONS = [` tel qu'il est écrit (les stations y
// ont quitté Radio.jsx, le 28 nov. 2026). src/seo.js, module plat, s'importe.
const NOMBRES = {
  fr: 'Dix-sept',
  de: 'Siebzehn',
  it: 'Diciassette',
  en: 'Seventeen',
  hy: 'Տասնյոթ',
  ru: 'Семнадцать',
  es: 'Diecisiete',
}
const ATTENDU = 17

// Les endroits à mettre à jour quand ce nombre change. Enuméré dans CHAQUE
// message d'échec : un message qui n'en cite qu'une partie fait réparer une
// partie, et les tests repassent au vert sur des textes encore faux.
const OU = [
  'ATTENDU et NOMBRES dans ce fichier',
  'les quatre « radio.subtitle » de src/i18n.jsx',
  'les quatre « radio.more » de src/i18n.jsx',
  'les quatre « radio.page.intro » et « radio.page.list » de src/i18n.jsx',
  'les quatre VIEW_SEO.radio.*.description de src/seo.js',
  'les quatre SEO.*.description de src/seo.js (accueil)',
  'les cartes pages/lien.{ch,org}.html',
].join(', ')

// Contient le nombre attendu, quelle que soit la casse de son initiale — les
// textes l'écrivent tantôt en tête de phrase, tantôt au fil du texte.
const annonce = (texte, lang) =>
  texte.includes(NOMBRES[lang]) || texte.includes(NOMBRES[lang].toLowerCase())

function compterStations() {
  const src = read('src/radio/stations.js')
  const bloc = src.match(/const STATIONS = \[[\s\S]*?\n\]/)
  assert.ok(bloc, 'tableau STATIONS introuvable dans src/radio/stations.js')
  return (bloc[0].match(/\bid:\s*'[^']+'/g) || []).length
}

test('STATIONS déclare bien le nombre de radios annoncé aux lecteurs', () => {
  assert.equal(
    compterStations(),
    ATTENDU,
    `src/radio/stations.js ne déclare plus ${ATTENDU} stations. Mettez à jour : ${OU}.`,
  )
})

// Chaque bloc STRINGS est lu par sa langue (test/helpers/i18n-blocks.mjs), y
// compris un bloc écrit avant que sa langue ne soit servie — de/it l'ont été.
test('chaque bloc STRINGS a son nombre en toutes lettres', () => {
  for (const lang of BLOC_LANGS) assert.ok(NOMBRES[lang], `NOMBRES.${lang} manquant`)
})

test('les sous-titres radio annoncent le même nombre, dans chaque langue', () => {
  const src = read('src/i18n.jsx')
  const trouves = [...src.matchAll(/'radio\.subtitle':\s*'([^']*)'/g)].map((m) => m[1])

  assert.equal(
    trouves.length,
    BLOC_LANGS.length,
    `${BLOC_LANGS.length} sous-titres radio attendus, ${trouves.length} trouvés`,
  )

  for (const lang of BLOC_LANGS) {
    const v = valeur(lang, 'radio.subtitle') ?? ''
    assert.ok(
      v.startsWith(NOMBRES[lang]),
      `radio.subtitle (${lang}) devrait commencer par « ${NOMBRES[lang]} » : ${v}. ` +
        `À mettre à jour : ${OU}.`,
    )
  }
})

// `radio.more` est le TEXTE DU LIEN de l'accueil vers /radio/ — l'ancre que
// Google lit pour comprendre de quoi traite la page visée. Les quatre
// traductions annoncent le nombre ; la française l'annonçait seule autrement,
// ce qui laissait trois textes hors de toute garde.
test('les libellés du lien vers /radio/ annoncent le même nombre, dans chaque langue', () => {
  const src = read('src/i18n.jsx')
  const trouves = [...src.matchAll(/'radio\.more':\s*'([^']*)'/g)].map((m) => m[1])
  assert.equal(trouves.length, BLOC_LANGS.length, `${BLOC_LANGS.length} « radio.more » attendus`)
  for (const lang of BLOC_LANGS) {
    const v = valeur(lang, 'radio.more') ?? ''
    assert.ok(
      annonce(v, lang),
      `radio.more (${lang}) devrait annoncer « ${NOMBRES[lang]} » : ${v}. ` +
        `À mettre à jour : ${OU}.`,
    )
  }
})

// LE CAS LE PLUS COÛTEUX. Ces quatre descriptions sont ce que Google affiche
// sous le titre dans ses résultats : elles annonceraient douze stations à un
// lecteur qui en trouverait treize. Elles vivent dans un module PLAT, donc on
// les importe au lieu de les lire au regex.
test('les meta descriptions de /radio/ annoncent le même nombre, dans chaque langue', () => {
  for (const lang of BLOC_LANGS) {
    const d = VIEW_SEO.radio[lang]?.description
    assert.ok(d, `VIEW_SEO.radio.${lang}.description manquante`)
    assert.ok(
      annonce(d, lang),
      `VIEW_SEO.radio.${lang}.description devrait annoncer « ${NOMBRES[lang]} » : ${d}. ` +
        `À mettre à jour : ${OU}.`,
    )
  }
})

// L'ACCUEIL, et c'est le texte le plus vu de tout le site : la description que
// Google affiche sous le titre d'armenieinfo.ch et d'armenianews.org, dans les
// quatre langues. Elle a longtemps annoncé « actualités, agenda et réseaux »
// sans les radios — trois piliers sur quatre, en omettant le seul qu'on ne
// trouve nulle part ailleurs. Le défaut n'était visible d'aucun test : la
// description était juste, seulement incomplète. Maintenant qu'elle porte le
// nombre, elle peut mentir comme les quatorze autres, d'où ce contrôle.
test("les descriptions de l'accueil annoncent le même nombre, dans chaque langue", () => {
  for (const lang of BLOC_LANGS) {
    const d = SEO[lang]?.description
    assert.ok(d, `SEO.${lang}.description manquante`)
    assert.ok(
      annonce(d, lang),
      `SEO.${lang}.description devrait annoncer « ${NOMBRES[lang]} » : ${d}. ` +
        `À mettre à jour : ${OU}.`,
    )
  }
})

// Dérivé de `standalone` : ajouter une carte l'ajoute au contrôle, sans
// toucher ici. C'est ce qui a manqué quand lien-fr est apparue.
test('toutes les cartes de liens annoncent le même nombre', () => {
  for (const site of Object.values(SITES)) {
    const mot = NOMBRES[primaryLang(site.id)]
    for (const name of site.standalone ?? []) {
      const html = read(`pages/${name}.${site.id}.html`)
      assert.ok(
        html.includes(`${mot} radios`) || html.includes(`${mot} Armenian stations`),
        `pages/${name}.${site.id}.html n'annonce pas « ${mot} » radios. À mettre à jour : ${OU}.`,
      )
    }
  }
})

// Les deux textes de la page /radio/ annoncent eux aussi le nombre de stations,
// et `t()` ne sait toujours pas interpoler. Meme mode d'echec que radio.subtitle,
// sur deux cles de plus. On lit i18n.jsx comme du texte, comme le reste du
// fichier.
test('les textes de la page /radio annoncent le meme nombre', () => {
  const src = read('src/i18n.jsx')
  for (const cle of ['radio.page.intro', 'radio.page.list']) {
    const trouves = [...src.matchAll(new RegExp(`'${cle}':\\s*\n?\\s*'([^']*)'`, 'g'))].map(
      (m) => m[1],
    )
    assert.equal(trouves.length, BLOC_LANGS.length, `${BLOC_LANGS.length} « ${cle} » attendus`)
    for (const lang of BLOC_LANGS) {
      const v = valeur(lang, cle) ?? ''
      assert.ok(
        annonce(v, lang),
        `${cle} (${lang}) devrait annoncer « ${NOMBRES[lang]} » : ${v}. ` +
          `À mettre à jour : ${OU}.`,
      )
    }
  }
})
