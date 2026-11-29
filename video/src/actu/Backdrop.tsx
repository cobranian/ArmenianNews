// ESSAI : fond illustré de la rubrique, un par scène, en fondu et léger travelling.
import React from 'react'
import { AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { ramp } from './Frame'

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

const Layer: React.FC<{ src: string; dur: number; seed: number }> = ({ src, dur, seed }) => {
  const f = useCurrentFrame()
  const o = ramp(f, 0, 12) * (1 - ramp(f, dur, dur + 12))
  const p = f / Math.max(1, dur)
  const s = 1.06 + 0.08 * p
  const dx = (seed % 2 ? 1 : -1) * 24 * p
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover', scale: `${s}`, translate: `${dx}px 0` }} />
      <AbsoluteFill style={{ background: 'linear-gradient(rgba(16,15,13,0.72), rgba(16,15,13,0.62) 30%, rgba(16,15,13,0.85) 58%, rgba(16,15,13,0.97))' }} />
    </AbsoluteFill>
  )
}

export const Backdrop: React.FC<{ rubric: string; count: number; seedKey: string; starts: number[]; ends: number[]; skip: boolean[] }> = ({ rubric, count, seedKey, starts, ends, skip }) => {
  const h = hash(seedKey)
  // Rang parmi les scènes illustrées : deux scènes d'un sujet n'ont jamais le même fond.
  const rank = skip.map((_, i) => skip.slice(0, i).filter((s) => !s).length)
  return (
    <>
      {starts.map((a, i) =>
        skip[i] ? null : (
          <Sequence key={i} from={a} durationInFrames={Math.max(1, ends[i] - a + 12)} layout="none">
            <Layer src={staticFile(`actu-backdrops/${rubric}/${((h + rank[i]) % count) + 1}.jpeg`)} dur={ends[i] - a} seed={h + i} />
          </Sequence>
        ),
      )}
    </>
  )
}
