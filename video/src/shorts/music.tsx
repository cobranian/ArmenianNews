// La musique des Shorts : une piste par thème, sous licence libre.
// Les fichiers de public/music/ sont normalisés à ~-16 LUFS (ffmpeg loudnorm)
// depuis les originaux de music-src/ (hors git) ; le premier silence de la
// piste de Mazia est déjà coupé.
//
// Jamais un enregistrement du commerce : Content ID le revendiquerait et les
// Reels partiraient muets. Le crédit va dans CHAQUE description (musicCredit).
//
// Pixabay (atlas, medina, echoes, whispers ; Pixabay Content License : usage commercial
// libre, crédit non exigé mais donné). Le 28 nov. 2026, leurs pages Pixabay ne
// montraient aucun badge « Content ID Registered » — une piste Pixabay peut
// pourtant être revendiquée après coup : contester avec le lien de la page.
// EXCLUE : « History Documentary » (leberch) — enregistrée Content ID, exclue
// le 28 nov. 2026 ; ne pas la rajouter.
import React from 'react'
import { interpolate, staticFile, useVideoConfig } from 'remotion'
import { Audio } from '@remotion/media'
import music from './music.json'

export type TrackId = 'mazia' | 'sergo' | 'otar' | 'atlas' | 'medina' | 'echoes' | 'whispers' | 'folk' | 'elegy'

export type Track = {
  file: string
  title: string
  author: string
  license: string
  url: string
}

// Les pistes et leur classement par slug vivent dans music.json : Node (scripts/)
// les lit sans analyseur TSX. Les commentaires de choix musical y sont perdus ;
// repères — proposées aux nouveaux articles : atlas = ample, arménien (foi,
// pierre, monastères, alphabet), echoes = épique, solennel (batailles,
// royaumes), medina = doux, chaleureux (table, danse, fêtes, artisanat),
// whispers = oud seul, calme, méditatif (écrivains, poètes, peintres,
// manuscrits, cinéma), folk = vie populaire (table, danse, fêtes, artisanat), elegy = recueillie
// (foi, monastères, khatchkars, mémoire), sergo = duduk (le duduk, Djivan Gasparyan, quelques
// autres). mazia et otar ne sont plus proposées mais restent : les vidéos
// déjà publiées les créditent.
export const TRACKS = music.TRACKS as Record<TrackId, Track>


// Un slug absent tombe sur « sergo » (le duduk, neutre et sobre : il ne
// contredit aucun sujet) : un nouvel article a donc toujours une musique, mais
// il vaut mieux le classer dans music.json en l'ajoutant.
// BY_SLUG est une COPIE : sync.mjs la réécrit à chaque `npm test` / rendu depuis
// src/data/culture/<slug>/short.fr.json#music, qui seul fait foi (les vidéos
// publiées gardent leur piste). music.json#SUGGESTED est le classement par
// ambiance sur atlas / echoes / medina / whispers / folk / elegy / sergo : il n'est lu par aucun rendu,
// il sert à choisir `music` d'un short.fr.json qu'on retouche avant rendu.
const BY_SLUG = music.BY_SLUG as Record<string, TrackId>

export const trackFor = (slug: string): Track => TRACKS[BY_SLUG[slug] ?? 'sergo']

// Ligne de crédit pour la description YouTube / la légende du Reel.
export const musicCredit = (slug: string) => {
  const t = trackFor(slug)
  return `♪ ${t.title} — ${t.author} · ${t.license} · ${t.url}`
}

const FADE_IN = 0.6 // s
const FADE_OUT = 3 // s
// Sous la voix : 0,3 (≈ −10 dB), rampes de 0,25 s de part et d'autre.
const DUCK = 0.3
const RAMP = 0.25 // s

// Posée sous le TransitionSeries : la composition entière, fondu au début et
// à la fin calés sur sa durée réelle. `speech` : les fenêtres où la voix
// parle (timing.mjs#speechWindows) ; absent (Garni), la musique reste pleine.
// `track` : une piste imposée, hors classement par slug (un Short hors file
// qui reprend la photo d'un article mais pas sa musique : erebuni-rome/).
export const ShortMusic: React.FC<{ slug: string; speech?: [number, number][]; track?: TrackId }> = ({ slug, speech = [], track }) => {
  const { fps, durationInFrames } = useVideoConfig()
  const end = durationInFrames
  const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
  const r = RAMP * fps
  const duck = (f: number) =>
    speech.reduce(
      (v, [from, to]) => Math.min(v, interpolate(f, [from - r, from, to, to + r], [1, DUCK, DUCK, 1], clamp)),
      1,
    )
  return (
    <Audio
      src={staticFile((track ? TRACKS[track] : trackFor(slug)).file)}
      volume={(f) => interpolate(f, [0, FADE_IN * fps, end - FADE_OUT * fps, end], [0, 1, 1, 0], clamp) * duck(f)}
    />
  )
}
