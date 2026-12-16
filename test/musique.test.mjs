// La page Musique (2026-12-16) : une application à part, recopiée dans dist/ par scripts/musique-copie.mjs
// et servie par les réécritures de firebase.json. Ce fichier garde trois invariants :
//   1. la CSP des pages Musique est celle du site, PLUS les seuls lecteurs officiels — rien de retiré, rien
//      d'autre d'ouvert, et elle ne s'applique qu'aux adresses Musique (le reste du site garde sa CSP) ;
//   2. chaque langue a sa réécriture vers la coquille /musique-app/index.html, sur SA vitrine ;
//   3. le lien « Musique » du menu mène à ces mêmes adresses (MUSIC_SLUGS).
// Un oubli ici passerait tous les autres contrôles et ne se verrait qu'en production (lecteur muet).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SITES, MUSIC_SLUGS, musicPath, langPath } from '../sites.config.js'
import { navLinks } from '../src/navLinks.js'

const fb = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'))
const cspOf = (rule) => rule.headers.find((k) => k.key === 'Content-Security-Policy')?.value
const directives = (csp) => Object.fromEntries(csp.split(';').map((d) => d.trim()).filter(Boolean)
  .map((d) => { const [name, ...v] = d.split(/\s+/); return [name, v] }))

// les seules origines que les pages Musique ajoutent, par directive
const PLAYERS = {
  // embed-cdn.spotifycdn.com : l'API iFrame de Spotify y charge son vrai script (bug du 2026-12-16 : lecteur muet)
  // 'unsafe-eval' : le script de Spotify fabrique du code à la volée ; accordé aux SEULES pages Musique (décision de
  // l'auteur du 2026-12-16), le reste du site garde sa règle stricte (test ci-dessous : « ne vise que les adresses Musique »)
  'script-src': ['https://www.youtube.com', 'https://s.ytimg.com', 'https://open.spotify.com', 'https://embed-cdn.spotifycdn.com', 'https://w.soundcloud.com', "'unsafe-eval'"],
  'frame-src': ['https://www.youtube.com', 'https://open.spotify.com', 'https://w.soundcloud.com', 'https://widget.deezer.com',
    'https://embed.music.apple.com', 'https://archive.org', 'https://bandcamp.com'],
  'connect-src': ['https://open.spotify.com'],
}

const musicRule = (h) => h.headers.find((x) => x.regex && cspOf(x) && x.regex.includes('musique-app'))

test('CSP Musique = CSP du site + les lecteurs officiels, et rien d’autre', () => {
  for (const h of fb.hosting) {
    const site = directives(cspOf(h.headers.find((x) => x.source === '**')))
    const music = directives(cspOf(musicRule(h)))
    assert.deepEqual(Object.keys(music).sort(), Object.keys(site).sort(), `${h.site} : mêmes directives`)
    for (const [name, values] of Object.entries(site)) {
      const extra = music[name].filter((v) => !values.includes(v))
      assert.deepEqual(music[name].filter((v) => values.includes(v)), values, `${h.site} ${name} : rien de retiré`)
      assert.deepEqual(extra, PLAYERS[name] ?? [], `${h.site} ${name} : seulement les lecteurs`)
    }
    assert.deepEqual(music['frame-ancestors'], ["'none'"], 'frame-ancestors reste fermé')
  }
})

test('la CSP Musique ne vise que les adresses Musique et /musique-app/', () => {
  const all = Object.values(SITES).flatMap((s) => s.pages.map(({ lang }) => musicPath(lang)))
  for (const h of fb.hosting) {
    const re = new RegExp(musicRule(h).regex)
    for (const p of all) {
      assert.ok(re.test(p), `${h.site} : ${p}`)
      assert.ok(re.test(p + 'un-artiste/une-chanson/'), `${h.site} : ${p}…`)
    }
    assert.ok(re.test('/musique-app/assets/index-abc.js'))
    for (const p of ['/', '/radio/', '/jeux/', '/actualites/', '/musiques-du-monde/', '/de/musikfest/', '/play/echecs/']) {
      assert.ok(!re.test(p), `${h.site} : ${p} ne doit pas recevoir la CSP Musique`)
    }
  }
})

test('chaque langue a sa réécriture vers la coquille, sur sa vitrine', () => {
  for (const site of Object.values(SITES)) {
    const h = fb.hosting.find((x) => x.site === site.firebaseSite)
    const rw = (h.rewrites ?? []).filter((r) => r.destination === '/musique-app/index.html')
    assert.equal(rw.length, 1, site.id)
    const re = new RegExp(rw[0].regex)
    for (const { lang } of site.pages) {
      const root = langPath(site.id, lang) + MUSIC_SLUGS[lang]
      assert.ok(re.test(root) && re.test(root.slice(0, -1)) && re.test(root + 'x/y/'), `${site.id} ${root}`)
    }
    assert.ok(!re.test('/'), `${site.id} : l'accueil n'est pas réécrit`)
  }
})

test('le lien « Musique » du menu mène à la page Musique de la langue', () => {
  for (const site of Object.values(SITES)) {
    for (const { lang } of site.pages) {
      const link = navLinks(lang).find(([, , view]) => view === 'music')
      assert.ok(link, lang)
      assert.equal(link[0], langPath(site.id, lang) + MUSIC_SLUGS[lang], lang)
    }
  }
})
