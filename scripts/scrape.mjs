// Daily snapshot orchestrator.
// Scrapes news + agenda and writes them into src/data/*.json. The Instagram
// post pool (instagram.json) and facebook.json are *curated* (see README) and
// are NOT overwritten — but each snapshot re-randomises which IG posts show
// (instagram-feed.json) so the wall changes hourly.
import { writeFile, readFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { scrapeCourrier } from './sources/courrier.mjs'
import { scrapeArmradioSections } from './sources/armradio.mjs'
import { scrapeArmenews } from './sources/armenews.mjs'
import { scrapeArtzakank } from './sources/artzakank.mjs'
import { scrapeArmenieInfoTv } from './sources/armenieinfotv.mjs'
import { scrapeArmenpress, ARMENPRESS_LANGS } from './sources/armenpress.mjs'
import { scrapeAsbarez } from './sources/asbarez.mjs'
import { scrapeOragark } from './sources/oragark.mjs'
import { scrapeSoyArmenio } from './sources/soyarmenio.mjs'
import { scrapeNorSevan } from './sources/norsevan.mjs'
import { scrapeDiarioArmenia } from './sources/diarioarmenia.mjs'
import { scrapeDiarioAgenda, mergeDiarioIntoWorld, isDiarioEvent } from './sources/diarioarmenia-agenda.mjs'
import { scrapeArmenianWeekly } from './sources/armenianweekly.mjs'
import { scrapeCaliforniaCourier } from './sources/californiacourier.mjs'
import { MIRROR_HOSTS, mirrorImages, pruneMirror } from './lib/mirror-images.mjs'
import { encode } from './lib/image.mjs'
import { scrapeCivilnet } from './sources/civilnet.mjs'
import { scrapeNewsam } from './sources/newsam.mjs'
import { scrapeAgenda } from './sources/armenopole.mjs'
import { selectInstagram } from './sources/instagram.mjs'
import { classifyRubrics, applyRubrics } from './lib/classify-rubrics.mjs'
import { generateBriefs } from './lib/brief-generate.mjs'
import { summarizeAgenda, withResumeLangs, resumesFor } from './lib/agenda-resumes.mjs'
import { titleArticles, translateTitles, pruneTitles } from './lib/article-titles.mjs'
import { listArticles, frontUrls, summarizeArticles, readArchive, pruneArchive, withStubs, writeArchive } from './lib/article-resumes.mjs'
import { ALL_LANGS } from '../sites.config.js'
import { unmappedKeys } from '../src/rubrics.js'

// Backfill each empty category from the previous snapshot, so a transient
// upstream block never wipes a rubric. `keyName` is 'sectionKey' | 'categoryKey'.
function backfillSections(fresh, prev, keyName) {
  if (!prev?.length) return fresh
  if (!fresh.length) {
    console.warn(`  ↺ keeping ${prev.length} previous ${keyName} groups`)
    return prev
  }
  const prevByKey = Object.fromEntries(prev.map((s) => [s[keyName], s]))
  for (const sec of fresh) {
    const old = prevByKey[sec[keyName]]
    if (!sec.articles?.length && old?.articles?.length) {
      console.warn(`  ↺ keeping ${old.articles.length} previous ${sec[keyName]} articles`)
      sec.articles = old.articles
      // Sources whose rubric name rides in the data (asbarez, oragark,
      // civilnet) read it off the page they just failed to fetch, so a failed
      // rubric falls back to its raw slug. Restore the label with the articles,
      // or a recovered shelf would be titled "civilnetcheck".
      if (old.label) sec.label = old.label
    }
  }
  return fresh
}

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = join(__dirname, '..', 'src', 'data')

async function writeJson(name, data) {
  await mkdir(dirname(join(DATA_DIR, name)), { recursive: true })
  await writeFile(join(DATA_DIR, name), JSON.stringify(data, null, 2) + '\n', 'utf-8')
  console.log(`→ wrote src/data/${name}`)
}

// Le sitemap n'est plus écrit ici : il en faut un par vitrine, avec des <loc>
// distincts, et public/ est partagé entre les deux sites. Il est désormais
// généré au build par scripts/lib/sitemap.mjs — qui lit son `lastmod` dans
// meta.json.generatedAt, donc l'horodatage de ce scrape-ci, pas l'heure du
// build. La garde d'origine (« ne pas annoncer une fraîcheur qui n'a pas eu
// lieu ») est donc toujours tenue.

// Read the previous snapshot so a failed/blocked source (e.g. an upstream
// Cloudflare 403 from CI) reuses its last-good data instead of wiping it.
async function readJson(name) {
  try {
    return JSON.parse(await readFile(join(DATA_DIR, name), 'utf-8'))
  } catch {
    return null
  }
}

async function main() {
  const generatedAt = new Date().toISOString()
  console.log(`\n📜 Arménie Info — snapshot ${generatedAt}\n`)

  // Last-good snapshot, used to backfill any source that comes back empty.
  const prevNews = await readJson('news.json')
  const prevAgenda = await readJson('agenda.json')
  const prevIg = await readJson('instagram-feed.json')

  // News. Courrier d'Erevan is French-only — courrier.am/hy serves the identical
  // French articles — so we scrape it once. ArmRadio has real EN, HY and RU
  // editions, so the UI shows en for fr/en, hy for hy, and ru for ru.
  console.log('\nCourrier — courrier.am/fr:')
  let courrierSecs = []
  try {
    courrierSecs = await scrapeCourrier('fr')
  } catch (err) {
    console.error('  courrier failed wholesale:', err.message)
  }
  const courrier = backfillSections(courrierSecs, prevNews?.courrier, 'sectionKey')

  const armradio = {}
  for (const lang of ['en', 'hy', 'ru']) {
    console.log(`\nArmRadio (${lang}) — ${lang}.armradio.am:`)
    let secs = []
    try {
      secs = await scrapeArmradioSections(10, lang)
    } catch (err) {
      console.error(`  armradio/${lang} failed:`, err.message)
    }
    armradio[lang] = backfillSections(secs, prevNews?.armradio?.[lang], 'categoryKey')
  }

  // Nouvelles d'Arménie (armenews.com) — French-only, six WordPress rubrics.
  console.log('\nNouvelles d\'Arménie — armenews.com:')
  let armenewsSecs = []
  try {
    armenewsSecs = await scrapeArmenews(10)
  } catch (err) {
    console.error('  armenews failed wholesale:', err.message)
  }
  const armenews = backfillSections(armenewsSecs, prevNews?.armenews, 'categoryKey')

  // Artzakank / Écho des Arméniens de Suisse (artzakank-echo.ch) — French-only,
  // two WordPress rubrics (Arménie & Artsakh, Communauté).
  console.log('\nArtzakank — artzakank-echo.ch:')
  let artzakankSecs = []
  try {
    artzakankSecs = await scrapeArtzakank(10)
  } catch (err) {
    console.error('  artzakank failed wholesale:', err.message)
  }
  const artzakank = backfillSections(artzakankSecs, prevNews?.artzakank, 'categoryKey')

  // Arménie Info TV (armenieinfo.tv) — French, HTML-scraped (REST is locked),
  // eight rubrics, deduped across rubrics by URL.
  console.log('\nArménie Info TV — armenieinfo.tv:')
  let aitvSecs = []
  try {
    aitvSecs = await scrapeArmenieInfoTv(10)
  } catch (err) {
    console.error('  armenieinfotv failed wholesale:', err.message)
  }
  const armenieinfotv = backfillSections(aitvSecs, prevNews?.armenieinfotv, 'categoryKey')

  // Armenpress — the national news agency, and the only five-edition
  // (fr/en/hy/ru/es) source here (the editions map 1:1 to the UI languages).
  // It does not lead the news tabs: Courrier is French-only and prerenders
  // more French copy.
  // Sept rubriques × cinq langues = 35 pages, spaced by its own module.
  // Backfilled per language, exactly like armradio.
  console.log('\nArmenpress — armenpress.am (fr/en/hy/ru/es, 7 rubriques):')
  // Seeded per language, not {}: backfillSections reads `fresh.length`, so an
  // undefined here would throw and take the whole snapshot down — every other
  // source in this file seeds [] for exactly that reason.
  let apLangs = { fr: [], en: [], hy: [], ru: [], es: [] }
  try {
    apLangs = await scrapeArmenpress(10)
  } catch (err) {
    console.error('  armenpress failed wholesale:', err.message)
  }
  const armenpress = {}
  for (const lang of ARMENPRESS_LANGS) {
    armenpress[lang] = backfillSections(apLangs[lang], prevNews?.armenpress?.[lang], 'categoryKey')
  }

  // Asbarez — the LA Armenian daily, two editions: English (asbarez.com, REST)
  // and Western Armenian (asbarez.am, RSS). Shown under en/hy only; backfilled
  // per edition and per category, like armradio.
  console.log('\nAsbarez — asbarez.com / asbarez.am:')
  let asbEditions = { en: [], hy: [] }
  try {
    asbEditions = await scrapeAsbarez(10)
  } catch (err) {
    console.error('  asbarez failed wholesale:', err.message)
  }
  const asbarez = {}
  for (const lang of ['en', 'hy']) {
    asbarez[lang] = backfillSections(asbEditions[lang], prevNews?.asbarez?.[lang], 'categoryKey')
  }

  // Oragark — ARF daily, English + Western Armenian, one WordPress install (both
  // editions are categories on the same REST API). Shown under en/hy only;
  // backfilled per edition and per category, like asbarez.
  console.log('\nOragark — oragark.com (en/hy):')
  let orEditions = { en: [], hy: [] }
  try {
    orEditions = await scrapeOragark(10)
  } catch (err) {
    console.error('  oragark failed wholesale:', err.message)
  }
  const oragark = {}
  for (const lang of ['en', 'hy']) {
    oragark[lang] = backfillSections(orEditions[lang], prevNews?.oragark?.[lang], 'categoryKey')
  }

  // Nor Sevan — RSS Wix, espagnol + arménien occidental ; backfill par langue,
  // comme Oragark.
  console.log('\nNor Sevan — norsevan.com (es/hy):')
  let nsEditions = { es: [], hy: [] }
  try {
    nsEditions = await scrapeNorSevan(20)
  } catch (err) {
    console.error('  norsevan failed wholesale:', err.message)
  }
  const norsevan = {}
  for (const lang of ['es', 'hy']) {
    norsevan[lang] = backfillSections(nsEditions[lang], prevNews?.norsevan?.[lang], 'categoryKey')
  }

  // Soy Armenio — le quotidien espagnol de la diaspora latino-américaine. Une
  // seule langue (es) : liste plate d'étagères, comme Courrier, hors BY_LANG.
  console.log('\nSoy Armenio — soyarmenio.com (es, 7 rubriques):')
  let soySecs = []
  try {
    soySecs = await scrapeSoyArmenio(10)
  } catch (err) {
    console.error('  soyarmenio failed wholesale:', err.message)
  }
  const soyarmenio = backfillSections(soySecs, prevNews?.soyarmenio, 'categoryKey')

  // Diario Armenia — le quotidien de la communauté d'Argentine. Espagnol seul :
  // liste plate d'étagères, hors BY_LANG. Images recopiées plus bas (public/da/).
  console.log('\nDiario Armenia — diarioarmenia.org.ar (es, 7 rubriques):')
  let daSecs = []
  try {
    daSecs = await scrapeDiarioArmenia(10)
  } catch (err) {
    console.error('  diarioarmenia failed wholesale:', err.message)
  }
  const diarioarmenia = backfillSections(daSecs, prevNews?.diarioarmenia, 'categoryKey')

  // The Armenian Weekly — the ARF's English weekly out of Watertown, MA. English
  // only (no hy/ru/fr edition), so it is a flat list of shelves like Courrier,
  // not a per-language map, and it shows under `en` alone.
  console.log('\nThe Armenian Weekly — armenianweekly.com (en, 7 rubriques):')
  let awSecs = []
  try {
    awSecs = await scrapeArmenianWeekly(10)
  } catch (err) {
    console.error('  armenianweekly failed wholesale:', err.message)
  }
  const armenianweekly = backfillSections(awSecs, prevNews?.armenianweekly, 'categoryKey')

  // The California Courier — the Glendale Armenian weekly. Sassounian's Column is
  // translated into a fresh category per language, so this source serves fr, en
  // and hy (en = main news feed; fr/hy = his column — the Russian
  // translation stopped on 21 Oct 2026 and was retired on 25 Nov). Backfilled per
  // language, like armenpress.
  console.log('\nThe California Courier — thecaliforniacourier.com (fr/en/hy):')
  let ccLangs = { fr: [], en: [], hy: [] }
  try {
    ccLangs = await scrapeCaliforniaCourier(10)
  } catch (err) {
    console.error('  californiacourier failed wholesale:', err.message)
  }
  const californiacourier = {}
  for (const lang of ['fr', 'en', 'hy']) {
    californiacourier[lang] = backfillSections(
      ccLangs[lang],
      prevNews?.californiacourier?.[lang],
      'categoryKey',
    )
  }
  // Ses images sont derrière un défi Cloudflare pour tout navigateur, mais pas
  // pour la CI : recopiées dans public/cc/ (voir scripts/lib/mirror-images.mjs).
  // Après le backfill, pour que le ménage ne retire pas les images des
  // articles resservis.
  const ccArticles = Object.values(californiacourier).flat().flatMap((s) => s.articles || [])
  const ccMirror = { dir: join(__dirname, '..', 'public', 'cc'), prefix: '/cc/' }
  const { copied, failed } = await mirrorImages(ccArticles, { ...ccMirror, encode, hosts: MIRROR_HOSTS.californiacourier })
  const removed = pruneMirror(ccArticles, ccMirror)
  console.log(`  ✓ californiacourier images: ${copied} recopiées, ${failed} en échec, ${removed} retirées`)

  // CivilNet — the Yerevan independent newsroom, quadrilingue like Armenpress
  // (fr/en/hy/ru map 1:1). Its four editions do not share a rubric list, so the
  // shelf labels ride in the data. Backfilled per language, like armenpress.
  console.log('\nCivilNet — civilnet.am (fr/en/hy/ru):')
  let cnLangs = { fr: [], en: [], hy: [], ru: [] }
  try {
    cnLangs = await scrapeCivilnet(10)
  } catch (err) {
    console.error('  civilnet failed wholesale:', err.message)
  }
  const civilnet = {}
  for (const lang of ['fr', 'en', 'hy', 'ru']) {
    civilnet[lang] = backfillSections(cnLangs[lang], prevNews?.civilnet?.[lang], 'categoryKey')
  }

  // NEWS.am — Yerevan's largest private news group, en/hy/ru (no French
  // edition). Ten rubrics: seven from the modern newsroom plus its three legacy
  // verticals (sport / style / med), which live on their own hosts and are not
  // reachable from the main site. Backfilled per language, like armenpress.
  console.log('\nNEWS.am — news.am + sport/style/med (en/hy/ru, 10 rubriques):')
  let namLangs = { en: [], hy: [], ru: [] }
  try {
    namLangs = await scrapeNewsam(10)
  } catch (err) {
    console.error('  newsam failed wholesale:', err.message)
  }
  const newsam = {}
  for (const lang of ['en', 'hy', 'ru']) {
    newsam[lang] = backfillSections(namLangs[lang], prevNews?.newsam?.[lang], 'categoryKey')
  }

  console.log('\nAgenda (armenopole.com):')
  let agenda = { switzerland: [], world: [] }
  try {
    agenda = await scrapeAgenda()
  } catch (err) {
    console.error('  agenda failed:', err.message)
  }
  // Backfill each column independently so a half-failed scrape still recovers.
  for (const key of ['switzerland', 'world']) {
    if (!agenda[key]?.length && prevAgenda?.[key]?.length) {
      console.warn(`  ↺ keeping ${prevAgenda[key].length} previous agenda/${key} events`)
      agenda[key] = prevAgenda[key]
    }
  }

  // Événements ajoutés à la main (src/data/agenda-manual.json, images dans
  // public/agenda/) : fusionnés à chaque passage, sinon le scrape les
  // effacerait dans l'heure. Dédoublonnés par URL, rangés par date. Un
  // événement passé disparaît seul (filtre « à venir » de l'agenda).
  const manualAgenda = (await readJson('agenda-manual.json')) || {}
  const manualUrls = new Set()
  for (const key of ['switzerland', 'world']) {
    const extra = manualAgenda[key] || []
    extra.forEach((e) => manualUrls.add(e.url))
    const seen = new Set(extra.map((e) => e.url))
    agenda[key] = [...(agenda[key] || []).filter((e) => !seen.has(e.url)), ...extra]
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
  }

  // Diario Armenia, catégorie Agenda : la communauté d'Argentine, fusionnée dans
  // `world` (dédoublonnage par URL). Un échec resert les événements de
  // l'instantané précédent — images déjà en /da/ — au lieu de les effacer.
  console.log('\nAgenda argentin (diarioarmenia.org.ar):')
  let daEvents = []
  try {
    daEvents = await scrapeDiarioAgenda()
  } catch (err) {
    console.warn(`  ✗ diarioarmenia/agenda: ${err.message}`)
  }
  if (!daEvents.length) {
    daEvents = (prevAgenda?.world || []).filter(isDiarioEvent)
    if (daEvents.length) console.warn(`  ↺ keeping ${daEvents.length} previous diarioarmenia agenda events`)
  }
  agenda.world = mergeDiarioIntoWorld(agenda.world, daEvents)

  // Diario Armenia sert une vignette 200×200 à tout Referer étranger : ses
  // images sont recopiées dans public/da/ (le téléchargement n'envoie aucun
  // Referer), comme celles du Courier dans public/cc/. `daItems` est LA liste
  // que le ménage compare au dossier : articles du fil ET événements de
  // l'agenda. Ce bloc vient donc APRÈS le scrape de l'agenda (backfill compris) —
  // avant, pruneMirror supprimerait les fichiers des événements. Les images sont
  // réécrites en /da/ avant que news.json et agenda.json ne soient écrits.
  const daItems = [...diarioarmenia.flatMap((s) => s.articles || []), ...agenda.world.filter(isDiarioEvent)]
  const daMirror = { dir: join(__dirname, '..', 'public', 'da'), prefix: '/da/' }
  const daCopy = await mirrorImages(daItems, { ...daMirror, encode, hosts: MIRROR_HOSTS.diarioarmenia })
  const daRemoved = pruneMirror(daItems, daMirror)
  console.log(`  ✓ diarioarmenia images: ${daCopy.copied} recopiées, ${daCopy.failed} en échec, ${daRemoved} retirées`)

  console.log('\nInstagram (curated · re-randomised):')
  let igPosts = []
  try {
    igPosts = await selectInstagram(18)
  } catch (err) {
    console.error('  instagram failed:', err.message)
  }
  if (!igPosts.length && prevIg?.posts?.length) {
    console.warn(`  ↺ keeping ${prevIg.posts.length} previous instagram posts`)
    igPosts = prevIg.posts
  }

  const newsOut = {
    generatedAt,
    courrier,
    armradio,
    armenews,
    artzakank,
    armenieinfotv,
    armenpress,
    asbarez,
    oragark,
    soyarmenio,
    diarioarmenia,
    norsevan,
    armenianweekly,
    californiacourier,
    civilnet,
    newsam,
  }

  // Les fils fourre-tout sont classés dans les rubriques communes. Un échec
  // n'arrête rien : les articles prennent le défaut de leur fil (voir
  // scripts/lib/classify-rubrics.mjs) — le seul signe est « ✗ classify ».
  for (const k of unmappedKeys(newsOut))
    console.warn(`  ✗ rubric: ${k} non déclarée dans RUBRIC_MAP — rangée dans Arménie`)
  console.log('\nRubriques (fils fourre-tout):')
  const rubricCache = await classifyRubrics(newsOut, (await readJson('rubric-cache.json')) || {})
  await writeJson('rubric-cache.json', applyRubrics(newsOut, rubricCache))
  await writeJson('news.json', newsOut)
  // La brève quotidienne, une fois par jour et par langue (scripts/lib/
  // brief-generate.mjs). Lue sur newsOut, donc avec les rubriques du
  // classeur. Un échec n'écrit rien ; le passage suivant réessaie.
  console.log('\nBrève quotidienne:')
  await generateBriefs({ news: newsOut, dir: join(DATA_DIR, 'briefs') })
  // Les résumés de l'agenda (scripts/lib/agenda-resumes.mjs) : 20 événements
  // au plus par instantané, 3 minutes au plus. Un échec n'arrête rien ; le
  // seul signe est « ✗ résumé ». Le cache ET les six fichiers par langue
  // doivent figurer dans le `git add` de hourly.yml, sinon ils sont refaits
  // à chaque heure (test/agenda-resumes-wiring.test.mjs).
  console.log("\nRésumés de l'agenda:")
  const resumeCache = await summarizeAgenda({
    // Les résumés lisent une page armenopole : les annonces de Diario Armenia
    // n'en ont pas (elles échoueraient toutes, en mangeant le budget).
    // Idem pour les événements ajoutés à la main.
    events: [...agenda.switzerland, ...agenda.world].filter((e) => !isDiarioEvent(e) && !manualUrls.has(e.url)),
    cache: (await readJson('agenda-resumes.json')) || {},
  })
  await writeJson('agenda-resumes.json', resumeCache)
  for (const lang of ALL_LANGS)
    await writeJson(`agenda-resumes/${lang}.json`, resumesFor(resumeCache, lang))
  agenda.switzerland = withResumeLangs(agenda.switzerland, resumeCache)
  agenda.world = withResumeLangs(agenda.world, resumeCache)
  await writeJson('agenda.json', { generatedAt, ...agenda })
  await writeJson('instagram-feed.json', { generatedAt, posts: igPosts })
  await writeJson('meta.json', { generatedAt })

  // Les titres de/it (scripts/lib/article-titles.mjs) : quelques appels par lots,
  // avant les résumés, qui prennent le reste du quota.
  console.log('\nTitres de/it:')
  try {
    const articles = titleArticles(newsOut, await readArchive(new URL('../src/data/article-resumes/', import.meta.url)))
    const titles = await translateTitles({ articles, cache: (await readJson('article-titles.json')) || {} })
    await writeJson('article-titles.json', pruneTitles(titles, new Set(articles.map((a) => a.url))))
  } catch (err) {
    console.warn(`  ✗ titre: ${err.message}`)
  }

  // Les résumés des articles (scripts/lib/article-resumes.mjs), EN DERNIER :
  // ils partagent le quota OpenRouter avec la brève, les rubriques et l'agenda,
  // qui doivent passer d'abord. MAX_PER_SNAPSHOT articles au plus par instantané. Un échec
  // n'arrête rien ; le seul signe est « ✗ résumé-article ». Le dossier doit
  // figurer dans le `git add` de hourly.yml, sinon les résumés sont refaits
  // chaque heure (test/article-resumes-wiring.test.mjs). UN SEUL `now` : il
  // décide du fichier de jour de chaque entrée.
  console.log('\nRésumés des articles:')
  try {
    const dir = new URL('../src/data/article-resumes/', import.meta.url)
    const now = new Date()
    const articles = listArticles(newsOut)
    const archive = withStubs(articles, await summarizeArticles({ articles, archive: await readArchive(dir), front: frontUrls(newsOut), now }), now)
    await writeArchive(dir, pruneArchive(archive, new Set(articles.map((a) => a.url)), now), now)
  } catch (err) {
    console.warn(`  ✗ résumé-article: ${err.message}`)
  }

  console.log('\n✅ Snapshot complete.\n')
}

main().catch((err) => {
  console.error('Fatal:', err)
  process.exit(1)
})
