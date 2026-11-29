// Gabarit « décompte » : une carte par valeur de la fiche, avec le libellé du script.
// Chaque carte entre quand son nombre est dit (à défaut, l'une après l'autre).
import React from 'react'
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { C, F } from '../../brand'
import { FicheScene, countValue, prettyText } from '../data'
import { STAGE, ramp } from '../Frame'
import { TemplateProps } from './common'

export const Tally: React.FC<TemplateProps<Extract<FicheScene, { template: 'tally' }>>> = ({ scene, line, lang, at }) => {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const values = scene.values.slice(0, 4)
  const tight = values.length > 3
  const big = tight ? 130 : 160
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', top: STAGE.top + 80, left: 70, right: 70, display: 'flex', flexDirection: 'column', gap: tight ? 26 : 40 }}>
        {values.map((v, i) => {
          const from = Math.max(2, (at(v) ?? 8 + i * 22) - 6)
          const s = spring({ frame: f - from, fps, config: { damping: 14 } })
          const label = line.labels[i]
          return (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 34,
                background: 'rgba(241,232,212,0.06)',
                border: '1px solid rgba(241,232,212,0.14)',
                borderRadius: 26,
                padding: tight ? '24px 40px' : '34px 44px',
                opacity: s,
                translate: `${(1 - s) * 80}px 0`,
              }}
            >
              <div style={{ fontFamily: F.serif, fontWeight: 800, fontSize: big, color: C.apricotBright, lineHeight: 0.9, minWidth: 140, textAlign: 'center', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {countValue(v, lang, ramp(f, from, from + 20))}
              </div>
              {label ? <div style={{ fontFamily: F.sans, fontWeight: 700, fontSize: 46, color: C.cream, lineHeight: 1.15 }}>{prettyText(label, lang)}</div> : null}
            </div>
          )
        })}
      </div>
    </AbsoluteFill>
  )
}
