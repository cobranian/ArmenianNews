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

// Vague 2 des retouches (28 nov.) : les vidéos remontent sous la brève, les
// cases Culture descendent tout en bas, juste avant le pied de page.
test('l’accueil monte, dans l’ordre, la une, l’actualité en vidéo, la brève, la culture en vidéo, l’agenda, les réseaux, la Culture', () => {
  const tags = ['<UneGrid', 'titleKey="actu.videoTitle"', '<BriefLead', '<VideoStrip videos={(VIDEOS', '<Agenda />', '<SocialSection />', '<CultureCases']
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

// Vague 2 : le lecteur plein écran garde ‹ › sur téléphone (dans la bande du
// bas, hors de la vidéo), à 44 px.
test('lecteur vidéo : flèches ‹ › visibles sur téléphone', () => {
  const css = lire('../src/styles/global.css')
  assert.doesNotMatch(css, /\.vp__nav\s*\{\s*display:\s*none/)
  // Le bloc téléphone du lecteur commence à son .vp__top en dégradé.
  const at = css.search(/\.vp__top \{\s+background: linear-gradient/)
  assert.ok(at > 0)
  const phone = css.slice(at)
  assert.match(phone, /\.vp__nav \{[^}]*bottom: calc\(6px[^}]*width: 44px;[^}]*height: 44px;/)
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

test('les cases Culture : quatre articles hors des cinq premières vidéos, lien vers l’index', () => {
  assert.match(home, /<CultureCases items=\{pickCultureCases\(TEASER\[lang\] \?\? \[\], VIDEOS\[lang\] \?\? \[\]\)\} \/>/)
  assert.match(app, /import \{ CULTURE_STRIP, pickCultureCases \} from '\.\/cultureCases\.js'/)
  // Les cases ferment l'accueil : rien entre elles et la fin de <main>.
  assert.match(home, /<CultureCases[^\n]*\/>\s*<\/main>/)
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
