// Gabarit « chiffre clé » : un nombre de la fiche, décompté, et son libellé du script.
import React from 'react'
import { AbsoluteFill, useCurrentFrame } from 'remotion'
import { C, F } from '../../brand'
import { FicheScene, countValue, prettyText } from '../data'
import { STAGE, ramp } from '../Frame'
import { TemplateProps } from './common'

// La taille suit la longueur : « 233 494 » tient en 196 px sur 960.
const numberSize = (s: string) => Math.min(210, Math.floor(1500 / Math.max(1, s.length)))

export const KeyNumber: React.FC<TemplateProps<Extract<FicheScene, { template: 'keyNumber' }>>> = ({ scene, line, lang }) => {
  const f = useCurrentFrame()
  const final = countValue(scene.value, lang)
  const label = line.labels[0]
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', top: STAGE.top + 200, left: 60, right: 60, textAlign: 'center' }}>
        <div style={{ fontFamily: F.serif, fontWeight: 800, fontSize: numberSize(final), color: C.apricotBright, letterSpacing: -6, lineHeight: 1, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
          {countValue(scene.value, lang, ramp(f, 2, 34))}
        </div>
        {label ? (
          <div style={{ fontFamily: F.sans, fontWeight: 700, fontSize: 64, color: C.cream, marginTop: 24, lineHeight: 1.1, opacity: ramp(f, 10, 24) }}>{prettyText(label, lang)}</div>
        ) : null}
        <div style={{ width: 120, height: 6, borderRadius: 3, background: C.apricotDeep, margin: '40px auto 0', scale: `${ramp(f, 14, 34)} 1` }} />
      </div>
    </AbsoluteFill>
  )
}
