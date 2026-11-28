// L'accueil « à la RTS » (spec 2026-11-28, sections 1 et 2) : la barre des
// rubriques, la une (h1), les quatre cases Culture, puis le reste du site.
// Le héros et la section Radio n'y sont plus : la marque vit dans la barre de
// navigation, et la radio permanente remplace la section (/radio/ reste).
// Node ne sait pas importer du JSX : on lit App.jsx comme du texte.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const lire = (p) => readFileSync(new URL(p, import.meta.url), 'utf-8')
const app = lire('../src/App.jsx')
// Le bloc de l'accueil : la dernière branche du choix de vue.
const home = app.slice(app.indexOf("view === 'news'"))

test('l’accueil monte, dans l’ordre, RubricBar, UneGrid, CultureCases, News, Agenda', () => {
  const pos = ['<RubricBar', '<UneGrid', '<CultureCases', '<News />', '<Agenda />'].map((s) => home.indexOf(s))
  for (const [i, p] of pos.entries()) assert.ok(p > 0, `absent : ${i}`)
  assert.deepEqual([...pos].sort((a, b) => a - b), pos)
})

test('la une de l’accueil est le h1 de la page, avec son horodatage', () => {
  assert.match(home, /<UneGrid[^>]*as="h1"/)
  assert.match(home, /<UpdatedStamp iso=\{meta\.generatedAt\} \/>/)
})

test('ni héros ni section Radio sur l’accueil', () => {
  assert.doesNotMatch(app, /<Hero\b/)
  assert.doesNotMatch(home, /<Radio\b/)
  assert.ok(!existsSync(new URL('../src/components/Hero.jsx', import.meta.url)), 'Hero.jsx supprimé')
  assert.ok(!existsSync(new URL('../src/components/CultureTeaser.jsx', import.meta.url)), 'CultureTeaser.jsx supprimé')
})

test('/radio/ garde son lecteur', () => {
  assert.match(lire('../src/components/RadioPage.jsx'), /<Radio more=\{false\}/)
})

test('les cases Culture : quatre articles, lien vers l’index', () => {
  assert.match(home, /<CultureCases items=\{[^}]*\.slice\(0, 4\)\} \/>/)
  const cc = lire('../src/components/CultureCases.jsx')
  assert.match(cc, /culturePath\(lang\)/)
  assert.match(cc, /cultureImagePath\(/)
})

test('l’horodatage part de l’heure du prérendu (useClientNow) et passe par formatAge', () => {
  const s = lire('../src/components/UpdatedStamp.jsx')
  assert.match(s, /useClientNow\(/)
  assert.match(s, /formatAge\(/)
  assert.match(s, /t\('news\.updated'\)/)
  assert.doesNotMatch(s, /toLocale|Intl\./)
})
