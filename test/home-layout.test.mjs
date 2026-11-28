// L'accueil « à la RTS » (spec 2026-11-28, sections 1 et 2, retouches du
// 28 nov.) : la une (h1), la brève de/it, l'agenda, les cases Culture et leurs
// vidéos, les réseaux. Ni barre des rubriques ni fil par source : ils vivent
// sur la vue Actualités.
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

test('l’accueil monte, dans l’ordre, la une, la brève, l’agenda, la Culture, ses vidéos, les réseaux', () => {
  const tags = ['<UneGrid', '<BriefLead', '<Agenda />', '<CultureCases', '<VideoStrip', '<SocialSection />']
  const pos = tags.map((s) => home.indexOf(s))
  for (const [i, p] of pos.entries()) assert.ok(p > 0, `absent : ${tags[i]}`)
  assert.deepEqual([...pos].sort((a, b) => a - b), pos)
})

test('ni barre des rubriques ni fil par source sur l’accueil', () => {
  assert.doesNotMatch(home, /<RubricBar\b/)
  assert.doesNotMatch(home, /<News \/>|<NewsBrowser\b/)
  assert.ok(!existsSync(new URL('../src/components/News.jsx', import.meta.url)), 'News.jsx supprimé')
  // La vue Actualités, elle, garde sa barre.
  assert.match(lire('../src/components/NewsPage.jsx'), /<RubricBar current=/)
})

// Plus aucune section #actualites : un lien vers elle retomberait en haut de
// l'accueil sans rien signaler. Les cartes de liens visent la vue.
test('les cartes de liens visent la vue Actualités, plus l’ancre #actualites', () => {
  for (const f of ['lien.ch', 'lien-fr.ch', 'lien.org']) {
    const html = lire(`../pages/${f}.html`)
    assert.doesNotMatch(html, /href="[^"]*#actualites"/, f)
  }
  assert.match(lire('../pages/lien.ch.html'), /href="https:\/\/armenieinfo\.ch\/actualites\/"/)
  assert.match(lire('../pages/lien-fr.ch.html'), /href="https:\/\/armenieinfo\.ch\/actualites\/"/)
  assert.match(lire('../pages/lien.org.html'), /href="https:\/\/armenianews\.org\/news\/"/)
})

test('réseaux : l’art de Don Narek au-dessus des brins Instagram', () => {
  const social = lire('../src/components/Social.jsx')
  const jsx = social.slice(social.indexOf('<div className="social" ref={wallRef}>'))
  const fb = jsx.indexOf('id="facebook"')
  const ig = jsx.indexOf('igStrands.map(')
  assert.ok(social.includes('<div className="social" ref={wallRef}>') && fb > 0 && ig > 0)
  assert.ok(fb < ig, 'le mur Facebook doit précéder les brins Instagram')
})

test('« La culture en vidéo » garde ses flèches sur téléphone', () => {
  const css = lire('../src/styles/global.css')
  assert.doesNotMatch(css, /\.videos__arrows\s*\{\s*display:\s*none/)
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
