// ESSAI « d'après la source » : le fait en grand, l'extrait original en petit, la source nommée.
import React from 'react'
import { AbsoluteFill, useCurrentFrame } from 'remotion'
import { C, F } from '../../brand'
import { FicheScene, prettyText, sourceName } from '../data'
import { STAGE, ramp } from '../Frame'
import { TemplateProps } from './common'

const LANG_NAME: Record<string, string> = { hy: 'arménien', ru: 'russe', en: 'anglais' }
const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n)) + ' […]')

export const Quote: React.FC<TemplateProps<Extract<FicheScene, { template: 'quote' }>>> = ({ scene, fiche, lang }) => {
  const f = useCurrentFrame()
  const fact = (fiche as unknown as { facts?: { id: string; text: string; sourceId: string; quote: string }[] }).facts?.find((x) => x.id === scene.factIds?.[0])
  if (!fact) return null
  const src = fiche.sources.find((s) => s.id === fact.sourceId)
  const srcLang = /[԰-֏]/.test(fact.quote) ? 'hy' : /[Ѐ-ӿ]/.test(fact.quote) ? 'ru' : 'en'
  const t = ramp(f, 0, 18)
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', top: STAGE.top + 110, left: 70, right: 70, opacity: t, translate: `0 ${(1 - t) * 30}px` }}>
        <svg width="110" height="84" viewBox="0 0 110 84" style={{ display: 'block', marginBottom: 26 }}>
          <path d="M0 84V48C0 20 14 4 42 0v16C28 20 22 30 22 44h20v40zM62 84V48c0-28 14-44 42-48v16c-14 4-20 14-20 28h20v40z" fill={C.apricot} />
        </svg>
        <div style={{ fontFamily: F.mono, fontSize: 28, letterSpacing: 4, color: C.apricot, textTransform: 'uppercase' }}>
          D&apos;après {src ? sourceName(src.source) : ''}
        </div>
        <div style={{ fontFamily: F.serif, fontSize: 62, fontWeight: 650, color: C.cream, lineHeight: 1.12, marginTop: 22 }}>{prettyText(fact.text, lang)}</div>
        <div style={{ marginTop: 34, paddingLeft: 24, borderLeft: `5px solid ${C.apricotDeep}`, opacity: ramp(f, 16, 32) }}>
          <div style={{ fontFamily: F.serif, fontStyle: srcLang === 'hy' ? 'normal' : 'italic', fontSize: 30, color: C.muted, lineHeight: 1.35 }}>{cut(fact.quote, 150)}</div>
          <div style={{ fontFamily: F.mono, fontSize: 20, letterSpacing: 3, color: C.muted, marginTop: 10, textTransform: 'uppercase' }}>
            Texte original · {LANG_NAME[srcLang]}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  )
}
