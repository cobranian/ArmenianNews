// L'îlot vidéo des pages STATIQUES (la page « Vidéos » de Culture,
// scripts/lib/culture-pages.mjs) : le lecteur plein écran de l'accueil
// (VideoPlayer.jsx — radio baissée puis rendue, Échap, Retour, enchaînement)
// monté par le bundle d'entrée sur chaque [data-video-grid] de la page.
//
// Les cartes sont du HTML statique : des liens vers l'article (qui intègre la
// vidéo), portant data-video-index. Sans JavaScript, ou si les données de
// l'îlot sont illisibles, le clic suit le lien. Avec, un clic simple ouvre le
// lecteur ; un clic avec Ctrl, ⌘, Maj ou Alt, ou du bouton du milieu, reste au
// navigateur. L'écouteur est posé sur l'îlot lui-même : il passe AVANT celui
// de la navigation sans rechargement (src/softnav.js, sur document), qui
// ignore un clic déjà traité (defaultPrevented).
//
// UNE racine React par îlot, créée au montage de l'îlot, jamais une de plus :
// mountVideoIslands est idempotent (un îlot déjà monté est sauté), et la
// fonction qu'il rend démonte tout. src/softnav.js l'appelle AVANT chaque
// échange de contenu (le lecteur, en portail sur <body>, serait sinon arraché
// du document sous une racine vivante) et remonte les îlots de la page reçue
// APRÈS — Retour compris. Le même React, le même i18n et le même moteur radio
// que la barre : tout vient de l'entrée, aucun second exemplaire.
//
// Fichier .js sans JSX : createElement, comme mountApp.js.
import { StrictMode, createElement, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { LanguageProvider } from './i18n.jsx'
import { VideoPlayer } from './components/VideoPlayer.jsx'
import { parseVideoData, videoIndexOf } from './videoData.js'

const MOUNTED = new WeakSet()

function IslandPlayer({ videos, grid, api }) {
  const [open, setOpen] = useState(null)
  const openRef = useRef(null)
  useEffect(() => {
    api.open = (i) => {
      openRef.current = i
      setOpen(i)
    }
    return () => {
      api.open = null
    }
  }, [api])
  // Le focus revient à la carte qui a ouvert le lecteur.
  const close = useCallback(() => {
    const card = openRef.current == null ? null : grid.querySelector(`[data-video-index="${openRef.current}"]`)
    openRef.current = null
    setOpen(null)
    if (card) requestAnimationFrame(() => card.focus())
  }, [grid])
  return open == null ? null : createElement(VideoPlayer, { videos, index: open, onClose: close })
}

function mountOne(grid) {
  const videos = parseVideoData(grid.querySelector('script[data-video-data]')?.textContent)
  if (!videos.length) return () => {}
  MOUNTED.add(grid)
  const api = { open: null }
  const host = document.createElement('div')
  host.setAttribute('data-video-host', '')
  grid.appendChild(host)
  const root = createRoot(host)
  root.render(
    createElement(StrictMode, null, createElement(LanguageProvider, null, createElement(IslandPlayer, { videos, grid, api }))),
  )
  const onClick = (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    const card = e.target?.closest?.('[data-video-index]')
    if (!card || !grid.contains(card)) return
    const i = videoIndexOf(card.getAttribute('data-video-index'), videos)
    if (i == null || !api.open) return
    e.preventDefault()
    api.open(i)
  }
  grid.addEventListener('click', onClick)
  return () => {
    grid.removeEventListener('click', onClick)
    root.unmount()
    host.remove()
    MOUNTED.delete(grid)
  }
}

export function mountVideoIslands(doc = document) {
  const undo = []
  for (const grid of doc.querySelectorAll('[data-video-grid]')) {
    if (!MOUNTED.has(grid)) undo.push(mountOne(grid))
  }
  return () => {
    for (const f of undo.splice(0)) f()
  }
}
