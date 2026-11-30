// Fond d'une scène, en fondu, sous un voile sombre qui garde le texte lisible : une image d'archive (photo ou
// vidéo Wikimedia Commons) quand il y en a une, sinon un dessin de la banque par thème.
import React from 'react'
import { AbsoluteFill, Img, Loop, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { C, F } from '../brand'
import { FPS, FicheArchive } from './data'
import { STAGE, ramp } from './Frame'

const ARCHIVE_LABEL: Record<string, string> = { fr: 'Archive', en: 'Archive', de: 'Archiv', it: 'Archivio', es: 'Archivo', hy: 'Արխիվ', ru: 'Архив' }

const ArchiveTag: React.FC<{ a: FicheArchive; lang: string }> = ({ a, lang }) => (
  <div
    style={{
      position: 'absolute',
      top: STAGE.top - 46,
      right: 60,
      padding: '4px 14px',
      borderRadius: 8,
      background: 'rgba(16,15,13,0.72)',
      color: 'rgba(241,232,212,0.82)',
      fontFamily: F.mono,
      fontSize: 20,
      letterSpacing: 0.5,
      whiteSpace: 'nowrap',
    }}
  >
    <span style={{ color: C.apricot }}>{ARCHIVE_LABEL[lang] ?? 'Archive'}</span> · {a.name}
  </div>
)

const Layer: React.FC<{ src: string; dur: number; seed: number; video?: { durationSec: number } }> = ({ src, dur, seed, video }) => {
  const f = useCurrentFrame()
  const o = ramp(f, 0, 12) * (1 - ramp(f, dur, dur + 12))
  const p = f / Math.max(1, dur)
  const s = 1.06 + 0.08 * p
  const dx = (seed % 2 ? 1 : -1) * 24 * p
  return (
    <AbsoluteFill style={{ opacity: o }}>
      {video ? (
        <Loop durationInFrames={Math.max(1, Math.floor(video.durationSec * FPS))} layout="none">
          <OffthreadVideo src={src} muted style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(2px) saturate(0.85)' }} />
        </Loop>
      ) : (
        <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover', scale: `${s}`, translate: `${dx}px 0`, filter: 'blur(3px) saturate(0.85)' }} />
      )}
      <AbsoluteFill style={{ background: 'linear-gradient(rgba(16,15,13,0.78), rgba(16,15,13,0.80) 30%, rgba(16,15,13,0.88) 58%, rgba(16,15,13,0.97))' }} />
    </AbsoluteFill>
  )
}

/** `archive[i]` : image d'archive de la scène i (chemin sous `dir`) ; `files[i]` : dessin (chemin sous public/). */
export const Backdrop: React.FC<{ files: (string | null)[]; archive: (FicheArchive | null)[]; dir: string; lang: string; starts: number[]; ends: number[] }> = ({ files, archive, dir, lang, starts, ends }) => (
  <>
    {starts.map((a, i) => {
      const real = archive[i]
      const src = real ? staticFile(`${dir}/${real.src}`) : files[i] ? staticFile(files[i] as string) : null
      return src ? (
        <Sequence key={i} from={a} durationInFrames={Math.max(1, ends[i] - a + 12)} layout="none" name={real ? `Archive ${i + 1}` : `Fond ${i + 1}`}>
          <Layer src={src} dur={ends[i] - a} seed={i} video={real?.kind === 'video' ? { durationSec: real.durationSec ?? 20 } : undefined} />
          {real ? <ArchiveTag a={real} lang={lang} /> : null}
        </Sequence>
      ) : null
    })}
  </>
)
