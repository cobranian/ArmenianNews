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
      top: STAGE.top + 4, // sous l'en-tête (« Voix de synthèse »)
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

// Une archive est l'information : voile léger en haut (le texte y est court), fort en bas (titres et sous-titres).
// Un dessin est une ambiance : voile plus soutenu, sans l'éteindre.
const VEIL = {
  archive: 'linear-gradient(rgba(16,15,13,0.55), rgba(16,15,13,0.34) 22%, rgba(16,15,13,0.42) 42%, rgba(16,15,13,0.90) 60%, rgba(16,15,13,0.97))',
  drawing: 'linear-gradient(rgba(16,15,13,0.88), rgba(16,15,13,0.55) 8%, rgba(16,15,13,0.10) 15%, rgba(16,15,13,0.14) 34%, rgba(22,20,17,0.80) 46%, rgba(22,20,17,0.92) 62%, rgba(22,20,17,0.96))',
}
const DENSE = 'linear-gradient(rgba(16,15,13,0.88), rgba(16,15,13,0.55) 8%, rgba(16,15,13,0.12) 14%, rgba(16,15,13,0.20) 22%, rgba(22,20,17,0.84) 32%, rgba(22,20,17,0.94) 60%)'
const Layer: React.FC<{ src: string; dur: number; seed: number; dense?: boolean; archive?: boolean; video?: { durationSec: number } }> = ({ src, dur, seed, dense = false, archive = false, video }) => {
  const f = useCurrentFrame()
  const o = ramp(f, 0, 12) * (1 - ramp(f, dur, dur + 12))
  const p = f / Math.max(1, dur)
  const s = 1.06 + 0.08 * p
  const dx = (seed % 2 ? 1 : -1) * 24 * p
  return (
    <AbsoluteFill style={{ opacity: o }}>
      {video ? (
        <Loop durationInFrames={Math.max(1, Math.floor(video.durationSec * FPS))} layout="none">
          <OffthreadVideo src={src} muted style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'saturate(0.9)' }} />
        </Loop>
      ) : (
        <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover', scale: `${s}`, translate: `${dx}px 0`, filter: archive ? 'saturate(0.95)' : 'saturate(1.05)' }} />
      )}
      <AbsoluteFill style={{ background: archive ? VEIL.archive : dense ? DENSE : VEIL.drawing }} />
    </AbsoluteFill>
  )
}

/** `archive[i]` : image d'archive de la scène i (chemin sous `dir`) ; `files[i]` : dessin (chemin sous public/). */
export const Backdrop: React.FC<{ files: (string | null)[]; archive: (FicheArchive | null)[]; templates: string[]; dir: string; lang: string; starts: number[]; ends: number[] }> = ({ files, archive, templates, dir, lang, starts, ends }) => (
  <>
    {starts.map((a, i) => {
      const real = archive[i]
      const src = real ? staticFile(`${dir}/${real.src}`) : files[i] ? staticFile(files[i] as string) : null
      return src ? (
        <Sequence key={i} from={a} durationInFrames={Math.max(1, ends[i] - a + 12)} layout="none" name={real ? `Archive ${i + 1}` : `Fond ${i + 1}`}>
          <Layer src={src} dur={ends[i] - a} seed={i} dense={['tally', 'compare'].includes(templates[i])} archive={Boolean(real)} video={real?.kind === 'video' ? { durationSec: real.durationSec ?? 20 } : undefined} />
          {real ? <ArchiveTag a={real} lang={lang} /> : null}
        </Sequence>
      ) : null
    })}
  </>
)
