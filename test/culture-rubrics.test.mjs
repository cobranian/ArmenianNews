// test/culture-rubrics.test.mjs
//
// Les sept rubriques Culture (spec accueil RTS). Invariants gardés ici :
//  - les slugs sont ceux de la spec, avec leur slash final, et ne collisionnent
//    jamais avec un slug d'article ;
//  - un `rubrique` absent ou inconnu n'est qu'une NOTE, au build comme dans
//    culture:check : la relecture se fait au téléphone et ne peut pas éditer
//    meta.json, et un test qui l'exigerait des articles réels arrêterait le job
//    horaire (npm test y précède le scrape) à la première PR sans rubrique ;
//  - la barre n'affiche que les rubriques qui ont un article dans la langue ;
//  - les pages filtrées sont noindex, follow, sans hreflang, hors sitemap.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, writeFile, access } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CULTURE_RUBRICS, CULTURE_RUBRIC_SLUGS, CULTURE_RUBRIC_SLUG_SET, CULTURE_RESERVED_SLUG_SET, cultureRubricUrl, cultureRubricPath, ALL_LANGS, SITES,
} from '../sites.config.js'
import { CULTURE_STRINGS } from '../src/cultureStrings.js'
import { validateArticle } from '../scripts/lib/culture-validate.mjs'
import { loadCulture } from '../scripts/lib/culture-load.mjs'
import { teaserFor, cultureLangsBySlug } from '../scripts/lib/culture-links.mjs'
import { cultureArticleHtml, cultureIndexHtml, cultureRubricHtml, writeCulturePages } from '../scripts/lib/culture-pages.mjs'
import { parseArticleJson, buildDraftMessages } from '../scripts/lib/culture-prompts.mjs'
import { sitemapFor } from '../scripts/lib/sitemap.mjs'
import { writeArticle, texts, meta } from './helpers/culture-fixture.mjs'

const CSS = '/assets/index-abc.css'
const NOW = new Date('2026-10-19T08:00').getTime()
const silent = { warn: () => {} }
const CLI = fileURLToPath(new URL('../scripts/culture-check.mjs', import.meta.url))

test('slugs de rubrique : valeurs de la spec, slash final, sept par langue', () => {
  assert.deepEqual(CULTURE_RUBRICS, ['histoire', 'patrimoine', 'musique', 'litterature', 'arts', 'cinema', 'traditions'])
  const row = (l) => CULTURE_RUBRICS.map((r) => CULTURE_RUBRIC_SLUGS[l][r])
  assert.deepEqual(row('fr'), ['histoire/', 'patrimoine/', 'musique/', 'litterature/', 'arts/', 'cinema/', 'traditions/'])
  for (const l of ['en', 'hy', 'ru'])
    assert.deepEqual(row(l), ['history/', 'heritage/', 'music/', 'literature/', 'arts/', 'cinema/', 'traditions/'])
  assert.deepEqual(row('de'), ['geschichte/', 'erbe/', 'musik/', 'literatur/', 'kunst/', 'kino/', 'traditionen/'])
  assert.deepEqual(row('it'), ['storia/', 'patrimonio/', 'musica/', 'letteratura/', 'arti/', 'cinema/', 'tradizioni/'])
  assert.deepEqual(row('es'), ['historia/', 'patrimonio/', 'musica/', 'literatura/', 'artes/', 'cine/', 'tradiciones/'])
  for (const l of ALL_LANGS) assert.ok(CULTURE_RUBRIC_SLUGS[l], l)
  assert.equal(cultureRubricPath('de', 'musique'), '/de/kultur/musik/')
  assert.equal(cultureRubricPath('fr', 'histoire'), '/culture/histoire/')
  assert.equal(cultureRubricUrl('en', 'litterature'), 'https://armenianews.org/culture/literature/')
})

test('chaque rubrique a son libellé dans chaque langue', () => {
  for (const l of ALL_LANGS) {
    assert.ok(CULTURE_STRINGS[l].rubricsLabel, `${l}.rubricsLabel`)
    for (const r of CULTURE_RUBRICS) assert.ok(CULTURE_STRINGS[l][`rubric_${r}`], `${l}.rubric_${r}`)
  }
})

test('validateArticle : rubrique absente ou inconnue = note, au build comme en mode strict', () => {
  const ok = (m, extra = {}) => ({ slug: 'komitas', meta: m, texts: texts(), images: { webp: true, jpg: true }, ...extra })
  const good = validateArticle(ok(meta('komitas')))
  assert.deepEqual(good.errors, [])
  assert.ok(!good.notes.some((n) => /rubrique/.test(n)))
  for (const m of [meta('komitas', { rubrique: undefined }), meta('komitas', { rubrique: 'sport' }), meta('komitas', { rubrique: null })]) {
    const build = validateArticle(ok(m))
    assert.deepEqual(build.errors, [], 'jamais fatale au build')
    assert.ok(build.langs.fr, 'l’article reste publié')
    assert.ok(build.notes.some((n) => /rubrique/.test(n)), 'une note')
    const strict = validateArticle(ok(m, { strict: true }))
    assert.deepEqual(strict.errors, [])
    assert.ok(strict.notes.some((n) => /rubrique/.test(n)))
  }
})

test('validateArticle : un slug d’article égal à un slug de rubrique est refusé', () => {
  for (const slug of ['history', 'musik', 'cine', 'cinema', 'traditions']) {
    assert.ok(CULTURE_RUBRIC_SLUG_SET.has(slug), slug)
    const r = validateArticle({ slug, meta: meta(slug), texts: texts(), images: { webp: true, jpg: true } })
    assert.ok(r.errors.some((e) => /rubrique/.test(e)), slug)
    assert.deepEqual(r.langs, {}, `${slug} non publié`)
  }
})

test('les articles réels : aucun slug ne collisionne, une rubrique est valide ou absente', async () => {
  const dir = fileURLToPath(new URL('../src/data/culture/', import.meta.url))
  const list = await loadCulture(dir, silent)
  assert.ok(list.length >= 36)
  for (const a of list) {
    assert.ok(!CULTURE_RESERVED_SLUG_SET.has(a.slug), a.slug)
    assert.ok(a.meta.rubrique == null || CULTURE_RUBRICS.includes(a.meta.rubrique), `${a.slug} : ${a.meta.rubrique}`)
  }
})

test('culture:check signale une rubrique absente sans bloquer la publication', async () => {
  const d = await mkdtemp(path.join(tmpdir(), 'culture-rub-'))
  await writeFile(path.join(d, 'sujets.json'), JSON.stringify({ topics: [{ slug: 'komitas', title: 'K', qid: 'Q351670', keywords: [], status: 'pending' }] }))
  await writeArticle(d, 'komitas', { m: meta('komitas', { rubrique: undefined }) })
  const r = spawnSync(process.execPath, [CLI, '--dir', d, 'komitas'], { encoding: 'utf-8' })
  assert.equal(r.status, 0, r.stdout)
  assert.match(r.stdout, /rubrique absente/)
  const list = await loadCulture(d, silent)
  assert.equal(list.length, 1, 'le build publie quand même')
})

test('teaserFor porte la rubrique', async () => {
  const d = await mkdtemp(path.join(tmpdir(), 'culture-rub-'))
  await writeArticle(d, 'komitas', { m: meta('komitas', { rubrique: 'musique' }) })
  await writeArticle(d, 'duduk', { m: meta('duduk', { rubrique: undefined }), t: texts({ date: '2026-10-12' }) })
  const list = await loadCulture(d, silent)
  const t = teaserFor(list, ['fr'])
  assert.equal(t.fr.find((x) => x.slug === 'komitas').rubrique, 'musique')
  assert.equal(t.fr.find((x) => x.slug === 'duduk').rubrique, null)
})

async function fixture() {
  const dir = await mkdtemp(path.join(tmpdir(), 'culture-rub-'))
  await writeArticle(dir, 'komitas', { m: meta('komitas', { rubrique: 'musique' }), t: texts({ date: '2026-10-19' }) })
  await writeArticle(dir, 'tatev', { m: meta('tatev', { rubrique: 'patrimoine' }), t: { ...texts({ date: '2026-10-12', title: 'Tatev' }), ru: null } })
  await writeArticle(dir, 'sansrub', { m: meta('sansrub', { rubrique: undefined }), t: texts({ date: '2026-10-01', title: 'Sans' }) })
  return { dir, list: await loadCulture(dir, silent) }
}
const links = (html) => {
  const nav = html.match(/<nav class="rubricbar"[\s\S]*?<\/nav>/)?.[0] ?? ''
  return [...nav.matchAll(/<a class="rubricbar__link[^"]*" href="([^"]+)"( aria-current="(?:page|true)")?>/g)].map((m) => [m[1], Boolean(m[2])])
}

test('article : barre de rubriques, rubrique de l’article en aria-current, rubriques vides absentes', async () => {
  const { list } = await fixture()
  const bySlug = cultureLangsBySlug(list)
  const komitas = list.find((x) => x.slug === 'komitas')
  const html = cultureArticleHtml({ siteId: 'ch', lang: 'fr', article: komitas, list, bySlug, cssHref: CSS, now: NOW })
  assert.deepEqual(links(html), [['/culture/', false], ['/culture/patrimoine/', false], ['/culture/musique/', true]])
  assert.match(html, /rubricbar__link is-current" href="\/culture\/musique\/" aria-current="true"/, 'un article n’est pas la page de sa rubrique')
  assert.ok(html.includes(`aria-label="${CULTURE_STRINGS.fr.rubricsLabel}"`))
  // En russe, tatev n'est pas traduit : « patrimoine » disparaît de la barre.
  const ru = cultureArticleHtml({ siteId: 'org', lang: 'ru', article: komitas, list, bySlug, cssHref: CSS, now: NOW })
  assert.deepEqual(links(ru), [['/ru/culture/', false], ['/ru/culture/music/', true]])
})

test('article sans rubrique : barre présente, rien de courant', async () => {
  const { list } = await fixture()
  const html = cultureArticleHtml({ siteId: 'ch', lang: 'fr', article: list.find((x) => x.slug === 'sansrub'), list, bySlug: cultureLangsBySlug(list), cssHref: CSS, now: NOW })
  assert.ok(links(html).length > 0)
  assert.ok(links(html).every(([, cur]) => !cur))
})

test('index : « Tous les articles » est courant', async () => {
  const { list } = await fixture()
  const html = cultureIndexHtml({ siteId: 'ch', lang: 'fr', list, bySlug: cultureLangsBySlug(list), cssHref: CSS })
  assert.deepEqual(links(html), [['/culture/', true], ['/culture/patrimoine/', false], ['/culture/musique/', false]])
  assert.ok(html.includes('/culture/komitas/') && html.includes('/culture/tatev/') && html.includes('/culture/sansrub/'), 'toutes les cartes')
})

test('page filtrée : noindex, follow, canonical propre, sans hreflang, seulement ses cartes', async () => {
  const { list } = await fixture()
  const html = cultureRubricHtml({ siteId: 'ch', lang: 'fr', rubric: 'musique', list, bySlug: cultureLangsBySlug(list), cssHref: CSS })
  assert.ok(html.includes('<meta name="robots" content="noindex, follow" />'))
  assert.ok(html.includes('<link rel="canonical" href="https://armenieinfo.ch/culture/musique/" />'))
  assert.ok(!html.includes('<link rel="alternate" hreflang'), 'aucun hreflang dans le head')
  assert.ok(html.includes('href="/culture/komitas/"'))
  assert.ok(!html.includes('href="/culture/tatev/"'))
  assert.deepEqual(links(html), [['/culture/', false], ['/culture/patrimoine/', false], ['/culture/musique/', true]])
  assert.ok(!html.includes('"@type":"Article"') && !html.includes('"Event"'))
})

test('writeCulturePages : une page par rubrique non vide et par langue', async () => {
  const { dir, list } = await fixture()
  const dist = await mkdtemp(path.join(tmpdir(), 'dist-'))
  await writeCulturePages(SITES.org, dist, list, CSS, dir, NOW)
  const has = (rel) => access(path.join(dist, rel, 'index.html')).then(() => true, () => false)
  assert.ok(await has('culture/music'))
  assert.ok(await has('culture/heritage'))
  assert.ok(!(await has('culture/history')), 'rubrique vide : pas de page')
  assert.ok(await has('ru/culture/music'))
  assert.ok(!(await has('ru/culture/heritage')), 'vide en russe')
})

test('sitemap : aucune page de rubrique', async () => {
  const { list } = await fixture()
  const xml = sitemapFor('ch', '2026-10-27T10:00:00Z', {}, list)
  assert.ok(xml.includes('<loc>https://armenieinfo.ch/culture/komitas/</loc>'))
  assert.ok(!xml.includes('/culture/musique/'))
  assert.ok(!xml.includes('/culture/patrimoine/'))
})

test('parseArticleJson : rubrique de la liste fermée, sinon null', () => {
  const j = (extra) => JSON.stringify({ title: 'T', description: 'D', body: 'B', ...extra })
  assert.equal(parseArticleJson(j({ rubrique: 'musique' })).rubrique, 'musique')
  assert.equal(parseArticleJson(j({ rubrique: ' Musique ' })).rubrique, 'musique')
  assert.equal(parseArticleJson(j({ rubrique: 'sport' })).rubrique, null)
  assert.equal(parseArticleJson(j({ rubrique: 42 })).rubrique, null)
  assert.equal(parseArticleJson(j({})).rubrique, null)
})

test('le brouillon demande la rubrique, avec la liste fermée', () => {
  const m = buildDraftMessages({ topic: { title: 'Komitas' }, sources: [] })
  const sys = m.find((x) => x.role === 'system').content
  for (const r of CULTURE_RUBRICS) assert.ok(sys.includes(r), r)
  assert.match(sys, /"rubrique"/)
})
