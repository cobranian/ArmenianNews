// « Écouter cet artiste » sur les pages statiques de résumé d'article
// (scripts/lib/article-pages.mjs) : quand le titre cite un artiste du
// catalogue, un lien vers sa page Musique est glissé avant le bouton de
// lecture. Îlot sans React, monté et démonté avec les îlots vidéo (main.jsx) à
// chaque navigation sans rechargement.
import { musicPath } from '../../sites.config.js'
import { loadUne, findArtist } from './musicUne.js'
import { musicStrings } from './musicStrings.js'

export function mountMusicLinks(doc = document) {
  const title = doc.querySelector('main.article .article__title')
  const before = doc.querySelector('main.article .article__read')
  if (!title || !before) return () => {}
  let live = true
  let node = null
  loadUne().then((une) => {
    const hit = live && une && findArtist(title.textContent, une.names)
    if (!hit) return
    const lang = doc.documentElement.lang
    node = doc.createElement('p')
    node.className = 'article__listen'
    const a = doc.createElement('a')
    a.className = 'music-link'
    a.href = `${musicPath(lang)}${hit.slug}/`
    a.textContent = `♪ ${musicStrings(lang).listen.replace('{name}', hit.name)}`
    node.appendChild(a)
    before.parentNode.insertBefore(node, before)
  })
  return () => {
    live = false
    node?.remove()
  }
}
