import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { applyMeta } from './scripts/lib/site-meta.mjs'
import { AGENDA_LD_ATTR, AGENDA_LD_VALUE } from './scripts/lib/agenda-ld.mjs'
import { evenementComplet, eventLd } from './src/agendaEvents.js'
import { SITES, primaryLang } from './sites.config.js'
import { accountsOnly, newsForLangs } from './scripts/lib/light-data.mjs'
import { withTitles } from './scripts/lib/article-titles.mjs'
import { readArchive, withResumed } from './scripts/lib/article-resumes.mjs'
import { TAB_ORDER } from './src/newsSources.js'
import { contentLang, EXTRA_FEEDS } from './src/newsLangs.js'
import { loadCulture } from './scripts/lib/culture-load.mjs'
import { teaserFor } from './scripts/lib/culture-links.mjs'
import { loadCultureVideos, videosFor } from './scripts/lib/culture-videos.mjs'
import { actuVideosModule } from './scripts/lib/actu-videos.mjs'
import { latestBrief } from './scripts/lib/brief-lead.mjs'
import { feedImageFiles, igImagesModule } from './scripts/lib/ig-images.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))

// Firebase Hosting serves from the domain root.
// Override with BASE_PATH env if deploying under a subpath.
const base = process.env.BASE_PATH ?? '/'

// Quelle vitrine ce build produit. scripts/build-sites.mjs lance un build par
// site avec SITE_ID posé ; `npm run dev` n'en pose aucun et travaille donc sur
// le .ch, la vitrine française.
const SITE_ID = process.env.SITE_ID ?? 'ch'

// Injecte le <head> propre à (site, langue par défaut du site). Les pages /hy/
// et /ru/ ne passent pas par ici : elles sont dérivées après le build par
// scripts/build-sites.mjs, avec le même générateur.
function siteMeta() {
  return {
    name: 'site-meta',
    transformIndexHtml(html) {
      return applyMeta(html, { siteId: SITE_ID, lang: primaryLang(SITE_ID) })
    },
  }
}

// L'application React vit dans un morceau à part (src/mountApp.js) pour que
// les pages statiques ne la téléchargent pas. Ce morceau CONTIENT news.json, il
// change donc à chaque instantané horaire — et c'est le piège : un import de
// ./mountApp.js depuis main.jsx, même dynamique, écrit son nom haché dans le
// script d'entrée, dont le hachage change alors à chaque instantané. Mesuré le
// 28 nov. 2026 : 1 596 fichiers sur 2 053 (.ch) changeaient pour un seul
// `generatedAt` modifié — toutes les pages statiques, qui citent l'entrée — et
// sameVersion (src/softnavRules.js) refusait la première navigation après
// chaque déploiement : rechargement complet, radio coupée.
//
// Le morceau App est donc une ENTRÉE à part (émise ici), que l'entrée de la
// coque ne nomme jamais : main.jsx lit son adresse dans la page, sur le
// <link rel="modulepreload" data-app> posé ci-dessous (et softnav dans la page
// reçue). Ce qu'ils partagent (React, i18n, le moteur radio) va dans des
// morceaux communs que Rollup ne hache que sur leur propre contenu : une seule
// instance, et des noms stables d'un instantané à l'autre.
// scripts/check-build.mjs vérifie que le graphe de l'entrée ne nomme pas le
// morceau App et n'embarque pas news.json.
//
// L'annonce dans le <head> des pages React (index.html, dont
// scripts/build-sites.mjs dérive toutes les vues) sert aussi la vitesse : sans
// elle le navigateur ne découvre le morceau qu'après avoir exécuté l'entrée.
// Pas sur les pages statiques : elles n'ont pas d'App à monter, et ~370 ko y
// seraient perdus.
const APP_MODULE = 'src/mountApp.js'
function preloadApp() {
  let base = '/'
  let build = false
  return {
    name: 'preload-app',
    configResolved(config) {
      base = config.base
      build = config.command === 'build'
    },
    buildStart() {
      // Une entrée dont les exports (mount, prerender) survivent : main.jsx
      // les appelle par un import que Rollup ne voit pas.
      if (build) this.emitFile({ type: 'chunk', id: join(__dirname, APP_MODULE), name: 'mountApp', preserveSignature: 'allow-extension' })
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html
        const chunks = Object.values(ctx.bundle).filter((c) => c.type === 'chunk')
        const app = chunks.find((c) => c.facadeModuleId && c.facadeModuleId.replace(/\\/g, '/').endsWith('/' + APP_MODULE))
        if (!app) throw new Error(`preload-app : morceau ${APP_MODULE} introuvable dans le bundle`)
        // L'entrée de la coque (celle d'index.html) et ce qu'elle importe :
        // Vite les annonce déjà lui-même.
        const shell = chunks.filter((c) => c.isEntry && c !== app)
        const entry = new Set(shell.flatMap((c) => [c.fileName, ...c.imports]))
        const files = [app.fileName, ...app.imports].filter((f) => !entry.has(f))
        return files.map((f) => ({
          tag: 'link',
          attrs: { rel: 'modulepreload', crossorigin: true, href: base + f, ...(f === app.fileName ? { 'data-app': true } : {}) },
          injectTo: 'head',
        }))
      },
    },
  }
}

// Build-time schema.org Event markup from the current agenda snapshot. Injected
// as static JSON-LD so crawlers see the events without executing JS, and it is
// refreshed on every hourly build (agenda.json is current at build time).
// The events are third-party (armenopole), so we do NOT claim an organizer.
//
// Le bloc est MARQUÉ (data-ld="agenda"). Il est injecté hors des sentinelles
// SITE_META, donc scripts/build-sites.mjs le recopie dans toutes les pages
// dérivées : c'est ce marqueur qui lui permet de le retirer des pages de vue,
// où l'agenda n'est pas rendu. Voir scripts/lib/agenda-ld.mjs.
function agendaEventsJsonLd() {
  return {
    name: 'agenda-events-jsonld',
    transformIndexHtml() {
      let agenda
      try {
        agenda = JSON.parse(readFileSync(join(__dirname, 'src/data/agenda.json'), 'utf-8'))
      } catch {
        return // no snapshot yet — inject nothing
      }
      // Le même filtre que la vue /agenda/ et que `npm run check`, et le MÊME
      // nœud Event que la vue : tous deux écrits une seule fois
      // (src/agendaEvents.js), sinon les pages divergent sur la même liste
      // d'événements — c'est arrivé (lieu adressé ici, pas là).
      const events = [...(agenda.switzerland || []), ...(agenda.world || [])]
        .filter(evenementComplet)
        .map((e) => eventLd(e, SITES[SITE_ID].host))
      if (!events.length) return
      const jsonld = { '@context': 'https://schema.org', '@graph': events }
      return [
        {
          tag: 'script',
          attrs: { type: 'application/ld+json', [AGENDA_LD_ATTR]: AGENDA_LD_VALUE },
          // Escape "<" so a scraped title containing "</script>" can't break out.
          children: JSON.stringify(jsonld).replace(/</g, '\\u003c'),
          injectTo: 'head',
        },
      ]
    },
  }
}

// Allège au build les deux JSON que les composants importent en entier alors
// qu'ils n'en lisent qu'une part (scripts/lib/light-data.mjs dit laquelle et
// pourquoi). Le hook `load` remplace le CONTENU du fichier pour le bundle ;
// le fichier sur disque, lui, ne change pas — le scraper, les tests et le
// prérendu continuent de lire le vrai news.json et le vrai pool.
//
//   src/data/news.json       → les seules langues que cette vitrine sert
//   src/data/instagram.json  → les comptes, sans leurs posts
//
// `enforce: 'pre'` pour passer avant le chargeur de fichiers de Vite ; les ids
// sont comparés sur leur fin de chemin, parce que Vite les absolutise.
function lightData() {
  // de/it lisent le fil français : c'est la langue de CONTENU qu'on embarque.
  const langs = [...new Set(SITES[SITE_ID].pages.map((p) => contentLang(p.lang)))]
  // Les éditions en plus que lisent les langues de page (Armenpress `en` pour de/it).
  const extra = [...new Set(SITES[SITE_ID].pages.flatMap((p) => EXTRA_FEEDS[p.lang] ?? []).map((e) => e.join(':')))].map((e) => e.split(':'))
  const ends = (id, rel) => id.replace(/\\/g, '/').endsWith(rel)
  return {
    name: 'light-data',
    enforce: 'pre',
    async load(id) {
      if (ends(id, '/src/data/news.json')) {
        const news = JSON.parse(readFileSync(join(__dirname, 'src/data/news.json'), 'utf-8'))
        // Les titres de/it (src/data/article-titles.json) : la seule vitrine qui les lit.
        // `resumed` : pickUne met devant les articles dont la page a un résumé.
        const archive = await readArchive(new URL('./src/data/article-resumes/', import.meta.url))
        const light = withResumed(newsForLangs(news, langs, TAB_ORDER, extra), archive)
        if (SITE_ID !== 'ch') return JSON.stringify(light)
        const titles = JSON.parse(readFileSync(join(__dirname, 'src/data/article-titles.json'), 'utf-8'))
        return JSON.stringify(withTitles(light, titles))
      }
      if (ends(id, '/src/data/instagram.json')) {
        const pool = JSON.parse(readFileSync(join(__dirname, 'src/data/instagram.json'), 'utf-8'))
        return JSON.stringify(accountsOnly(pool))
      }
      return null
    },
  }
}

// Les images du mur Instagram : seulement celles du TIRAGE (instagram-feed.json),
// pas les ~3 700 du pool — scripts/lib/ig-images.mjs. Lu à chaque build, donc
// le bundle suit le tirage horaire.
function igFeedImages() {
  const ID = 'virtual:ig-images'
  const dir = join(__dirname, 'src/data/ig')
  return {
    name: 'ig-feed-images',
    resolveId(id) {
      return id === ID ? ` ${ID}` : null
    },
    load(id) {
      if (id !== ` ${ID}`) return null
      const feedPath = join(__dirname, 'src/data/instagram-feed.json')
      this.addWatchFile(feedPath)
      const feed = JSON.parse(readFileSync(feedPath, 'utf-8'))
      return igImagesModule(feedImageFiles(feed, readdirSync(dir)), dir)
    },
  }
}

// Le carrousel Culture de l'accueil : TOUS les articles Culture de chaque
// langue de CETTE vitrine, du plus récent au plus ancien (plus de limite
// depuis le 30 oct. 2026 : les images sont différées, une diapositive de
// plus ne pèse que son HTML) — titre, description et présence d'une image
// (un booléen : le carrousel pose lui-même le chemin), comme lightData()
// n'embarque que les langues servies. Les avertissements d'un
// article invalide sont déjà écrits par build-sites.mjs : ici, silence.
function cultureTeaser() {
  const ID = 'virtual:culture-teaser'
  const langs = SITES[SITE_ID].pages.map((p) => p.lang)
  return {
    name: 'culture-teaser',
    resolveId(id) {
      return id === ID ? `\0${ID}` : null
    },
    async load(id) {
      if (id !== `\0${ID}`) return null
      const articles = await loadCulture(join(__dirname, 'src/data/culture'), { warn: () => {} })
      return `export default ${JSON.stringify(teaserFor(articles, langs, Infinity))}`
    },
  }
}

// « La culture en vidéo » de l'accueil (VideoStrip.jsx) : pour chaque langue
// de CETTE vitrine, ses Shorts dont l'article est publié dans la langue, du
// plus récent au plus ancien (scripts/lib/culture-videos.mjs, videosFor). Le
// JSON entier (120 ko, sept langues) ne part pas dans le bundle : seulement
// identifiant, titre, date, secondes et présence d'une image.
function cultureVideos() {
  const ID = 'virtual:culture-videos'
  const langs = SITES[SITE_ID].pages.map((p) => p.lang)
  const silent = { warn: () => {} }
  return {
    name: 'culture-videos',
    resolveId(id) {
      return id === ID ? ` ${ID}` : null
    },
    async load(id) {
      if (id !== ` ${ID}`) return null
      const [articles, videos] = await Promise.all([
        loadCulture(join(__dirname, 'src/data/culture'), silent),
        loadCultureVideos(join(__dirname, 'src/data/culture-videos.json'), silent),
      ])
      return `export default ${JSON.stringify(Object.fromEntries(langs.map((l) => [l, videosFor(videos, articles, l)])))}`
    },
  }
}

// « L'actualité en vidéo » de l'accueil (plan 3) : les vidéos publiées sur R2
// (src/data/actu-videos.json) de moins de 48 h, pour les seules langues de CETTE
// vitrine. L'âge se mesure sur meta.json.generatedAt, jamais sur l'heure du
// build : un push sur main rebâtit sans scraper, la page doit rester la même.
function actuVideos() {
  const ID = 'virtual:actu-videos'
  const langs = SITES[SITE_ID].pages.map((p) => p.lang)
  return {
    name: 'actu-videos',
    resolveId(id) {
      return id === ID ? ' ' + ID : null
    },
    load(id) {
      if (id !== ' ' + ID) return null
      const read = (f) => JSON.parse(readFileSync(join(__dirname, f), 'utf8'))
      const { generatedAt } = read('src/data/meta.json')
      return `export default ${JSON.stringify(actuVideosModule(read('src/data/actu-videos.json'), langs, generatedAt))}`
    },
  }
}

// La brève du jour en tête de l'accueil de/it (BriefLead.jsx) : la dernière
// brève de chaque langue de CETTE vitrine, réduite à sa date, son intro et
// ses trois premiers titres. null → pas de bloc, et pas d'erreur : de/it se
// bâtissent avant leur première brève.
function briefLead() {
  const ID = 'virtual:brief-lead'
  const langs = SITES[SITE_ID].pages.map((p) => p.lang)
  return {
    name: 'brief-lead',
    resolveId(id) {
      return id === ID ? `\0${ID}` : null
    },
    async load(id) {
      if (id !== `\0${ID}`) return null
      const dir = join(__dirname, 'src/data/briefs')
      const entries = await Promise.all(langs.map(async (l) => [l, await latestBrief(dir, l)]))
      return `export default ${JSON.stringify(Object.fromEntries(entries))}`
    },
  }
}

export default defineConfig({
  base,
  plugins: [react(), lightData(), igFeedImages(), cultureTeaser(), cultureVideos(), actuVideos(), briefLead(), siteMeta(), agendaEventsJsonLd(), preloadApp()],
})
