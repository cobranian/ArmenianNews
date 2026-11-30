// Gabarit « d'après la source » : le fait en grand (line.quoteText, dans la langue de la vidéo), l'extrait
// original en petit sous un filet, la source nommée. Sans quoteText (extrait déjà dans la langue de la
// vidéo), seul l'extrait est montré, en plus grand.
import React from 'react'
import { AbsoluteFill, useCurrentFrame } from 'remotion'
import { C, F } from '../../brand'
import { FicheScene, prettyText, sourceName } from '../data'
import { STAGE, ramp } from '../Frame'
import { TemplateProps } from './common'

// Libellés en français seulement : la localisation viendra avec le plan des 7 langues.
const FR = { from: "D'après", original: 'Texte original', langs: { hy: 'arménien', ru: 'russe', en: 'anglais', fr: 'français', de: 'allemand', it: 'italien', es: 'espagnol' } as Record<string, string> }
/** Coupe au mot, à `n` caractères au plus (hors « […] »). */
export const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, Math.max(s.lastIndexOf(' ', n), 1)).trimEnd() + ' […]')

export const Quote: React.FC<TemplateProps<Extract<FicheScene, { template: 'quote' }>>> = ({ scene, line, fiche, lang, backdrop }) => {
  const f = useCurrentFrame()
  const fact = fiche.facts?.find((x) => x.id === scene.factIds?.[0])
  if (!fact) return null
  const src = fiche.sources.find((s) => s.id === fact.sourceId)
  const big = line.quoteText?.trim() || ''
  const t = ramp(f, 0, 18)
  const origIsBig = !big
  const size = big.length > 150 ? 42 : big.length > 110 ? 48 : big.length > 80 ? 54 : 62
  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          top: STAGE.top + 90,
          left: 40,
          right: 40,
          padding: '30px 30px 34px',
          borderRadius: 28,
          // Sur un fond illustré, un voile basalte garde le texte lisible.
          background: backdrop ? 'rgba(20, 15, 10, 0.72)' : 'transparent',
          opacity: t,
          translate: `0 ${(1 - t) * 30}px`,
        }}
      >
        <svg width="110" height="84" viewBox="0 0 110 84" style={{ display: 'block', marginBottom: 18, height: big.length > 80 ? 60 : 84 }}>
          <path d="M0 84V48C0 20 14 4 42 0v16C28 20 22 30 22 44h20v40zM62 84V48c0-28 14-44 42-48v16c-14 4-20 14-20 28h20v40z" fill={C.apricot} />
        </svg>
        <div style={{ fontFamily: F.mono, fontSize: 28, letterSpacing: 4, color: C.apricot, textTransform: 'uppercase' }}>
          {FR.from} {src ? sourceName(src.source) : ''}
        </div>
        {big ? <div style={{ fontFamily: F.serif, fontSize: size, fontWeight: 650, color: C.cream, lineHeight: 1.12, marginTop: 22 }}>{prettyText(big, lang)}</div> : null}
        <div style={{ marginTop: big ? 34 : 26, paddingLeft: 24, borderLeft: `5px solid ${C.apricotDeep}`, opacity: ramp(f, 16, 32) }}>
          <div
            style={{
              fontFamily: F.serif,
              fontStyle: fact.lang === 'hy' || origIsBig ? 'normal' : 'italic',
              fontSize: origIsBig ? 46 : 28,
              fontWeight: origIsBig ? 600 : 400,
              color: origIsBig ? C.cream : C.muted,
              lineHeight: 1.3,
            }}
          >
            {cut(fact.quote, big.length > 80 ? 80 : 150)}
          </div>
          <div style={{ fontFamily: F.mono, fontSize: 20, letterSpacing: 3, color: C.muted, marginTop: 10, textTransform: 'uppercase' }}>
            {FR.original}
            {fact.lang ? ` · ${FR.langs[fact.lang] ?? fact.lang}` : ''}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  )
}
