// Fond illustré (banque de fonds par thème) : une couche par scène qui en a un, en fondu,
// avec un léger travelling, sous un voile sombre qui garde le texte lisible.
import React from 'react'
import { AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { ramp } from './Frame'

const Layer: React.FC<{ src: string; dur: number; seed: number }> = ({ src, dur, seed }) => {
  const f = useCurrentFrame()
  const o = ramp(f, 0, 12) * (1 - ramp(f, dur, dur + 12))
  const p = f / Math.max(1, dur)
  const s = 1.06 + 0.08 * p
  const dx = (seed % 2 ? 1 : -1) * 24 * p
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover', scale: `${s}`, translate: `${dx}px 0`, filter: 'blur(3px) saturate(0.85)' }} />
      <AbsoluteFill style={{ background: 'linear-gradient(rgba(16,15,13,0.78), rgba(16,15,13,0.80) 30%, rgba(16,15,13,0.88) 58%, rgba(16,15,13,0.97))' }} />
    </AbsoluteFill>
  )
}

/** `files[i]` : chemin sous public/ du fond de la scène i, ou null (pas de fond). */
export const Backdrop: React.FC<{ files: (string | null)[]; starts: number[]; ends: number[] }> = ({ files, starts, ends }) => (
  <>
    {starts.map((a, i) =>
      files[i] ? (
        <Sequence key={i} from={a} durationInFrames={Math.max(1, ends[i] - a + 12)} layout="none" name={`Fond ${i + 1}`}>
          <Layer src={staticFile(files[i] as string)} dur={ends[i] - a} seed={i} />
        </Sequence>
      ) : null,
    )}
  </>
)
