// Gabarit « comparaison » : deux valeurs de la fiche face à face, chacune avec sa barre
// proportionnelle (une barre minuscule reste visible : c'est l'écart qu'on montre).
import React from 'react'
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { C, F } from '../../brand'
import { FicheScene, countValue, findPlace, parseValue, placeLabel, prettyText } from '../data'
import { STAGE, ramp } from '../Frame'
import { TemplateProps } from './common'

const BAR = 940

export const Compare: React.FC<TemplateProps<Extract<FicheScene, { template: 'compare' }>>> = ({ scene, line, fiche, lang, at }) => {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const values = scene.values.slice(0, 2)
  const nums = values.map(parseValue)
  const max = Math.max(...nums.filter((n) => !Number.isNaN(n)), 0)
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', top: STAGE.top + 110, left: 70, right: 70, display: 'flex', flexDirection: 'column', gap: 90 }}>
        {values.map((v, i) => {
          const from = Math.max(2, (at(v) ?? 8 + i * 30) - 8)
          const s = spring({ frame: f - from, fps, config: { damping: 15 } })
          // Le libellé et la barre vide sont là dès l'entrée : l'écran n'attend pas la voix.
          const seen = ramp(f, 2 + i * 6, 16 + i * 6)
          const placeName = scene.places?.[i]
          const label = line.labels[i] ?? (placeName ? placeLabel(findPlace(fiche, placeName), placeName, lang) : '')
          const n = nums[i]
          const w = Number.isNaN(n) || max <= 0 ? 0 : Math.max(10, (n / max) * BAR)
          const hot = i === 0 ? n >= (nums[1] ?? 0) : n > (nums[0] ?? 0)
          return (
            <div key={i} style={{ opacity: seen }}>
              <div style={{ fontFamily: F.mono, fontSize: 30, letterSpacing: 4, color: C.muted, textTransform: 'uppercase' }}>{prettyText(label, lang)}</div>
              <div style={{ fontFamily: F.serif, fontWeight: 800, fontSize: 150, color: hot ? C.apricotBright : C.cream, opacity: s, translate: `0 ${(1 - s) * 40}px`, lineHeight: 1, marginTop: 8, letterSpacing: -4, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {countValue(v, lang, ramp(f, from, from + 24))}
              </div>
              <div style={{ marginTop: 22, height: 26, width: BAR, borderRadius: 13, background: 'rgba(241,232,212,0.08)' }}>
                <div style={{ height: '100%', width: w * ramp(f, from + 4, from + 30), borderRadius: 13, background: hot ? C.apricot : C.cream }} />
              </div>
            </div>
          )
        })}
      </div>
    </AbsoluteFill>
  )
}
