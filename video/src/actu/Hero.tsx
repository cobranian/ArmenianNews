// Une ou deux photos d'archive nettes et lumineuses en haut ; le chiffre ou la citation vient dessous.
import React from 'react'
import { AbsoluteFill, Img, Loop, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { C, F } from '../brand'
import { FPS, Fiche } from './data'
import { ramp } from './Frame'

const HERO_TOP = 150 // sous l'en-tête : aucune tête cachée, l'en-tête reste lisible
// Bas de la photo selon ce qui vient dessous : sans chiffre ni citation, elle prend toute la hauteur.
const BOTTOM: Record<string, number> = { photos: 1180, portrait: 1180, keyNumber: 800, quote: 700, compare: 600, tally: 520 }
export const heroHeight = (template: string) => BOTTOM[template] ?? 800
/** De combien descend le contenu de la scène pour passer sous l'image (photo ou motif du dessin). */
export const bodyShift = (template: string) => ({ quote: 250, tally: 225, compare: 330, photos: 0, portrait: 0 } as Record<string, number>)[template] ?? 390
const Shot: React.FC<{ src: string; dur: number; seed: number; h: number; tall: boolean; x: number; y: number; videoSec?: number }> = ({ src, dur, seed, h, tall, x, y, videoSec }) => {
  const f = useCurrentFrame()
  const p = f / Math.max(1, dur)
  const s = seed % 2 ? 1.12 - 0.1 * p : 1.02 + 0.1 * p
  return (
    <AbsoluteFill style={{ opacity: ramp(f, 0, 10) * (1 - ramp(f, dur, dur + 10)) }}>
      <div style={{ position: 'absolute', top: HERO_TOP, left: 0, right: 0, height: h - HERO_TOP, overflow: 'hidden' }}>
        {tall ? <Img src={src} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(28px) brightness(0.75)', scale: '1.15' }} /> : null}
        {videoSec ? (
          <Loop durationInFrames={Math.max(1, Math.floor(videoSec * FPS) - 1)} layout="none">
            <OffthreadVideo src={src} muted style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${x}% 50%` }} />
          </Loop>
        ) : (
          <Img src={src} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: tall ? 'contain' : 'cover', objectPosition: `${x}% ${y}%`, scale: `${tall ? 1 : s}`, transformOrigin: `${x}% ${y}%` }} />
        )}
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(rgba(22,20,17,0) 76%, rgba(22,20,17,1))' }} />
      </div>
    </AbsoluteFill>
  )
}
export const Hero: React.FC<{ hero: NonNullable<Fiche['hero']>; templates: string[]; dir: string; starts: number[]; ends: number[] }> = ({ hero, templates, dir, starts, ends }) => (
  <>
    {starts.flatMap((a, i) => {
      const shots = hero[i] ?? []
      const h = heroHeight(templates[i])
      const len = (ends[i] - a) / Math.max(1, shots.length)
      return shots.map((shot, k) => (
        <Sequence key={i + '-' + k} from={Math.round(a + k * len)} durationInFrames={Math.max(1, Math.round(len) + 10)} layout="none">
          <Shot src={staticFile(`${dir}/${shot.src}`)} dur={Math.round(len)} seed={i + k} h={h} tall={Boolean(shot.tall)} x={shot.x ?? 50} y={shot.y ?? 15} videoSec={shot.video ? shot.durationSec : undefined} />
          <div style={{ position: 'absolute', top: h - 62, right: 60, left: 60, textAlign: 'right', fontFamily: F.mono, fontSize: 20, color: 'rgba(241,232,212,0.85)', textShadow: '0 1px 6px rgba(0,0,0,0.8)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            <span style={{ color: C.apricot }}>{shot.illustration ? (shot.video ? "Images d'illustration" : "Image d'illustration") : `Archive ${shot.year || ''}`}</span> · {shot.author} · {shot.illustration ? shot.source : shot.license}
          </div>
        </Sequence>
      ))
    })}
  </>
)
