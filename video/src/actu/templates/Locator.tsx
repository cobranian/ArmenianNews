// ESSAI « situer » : planisphère qui part de l'Arménie et s'ouvre jusqu'au lieu du sujet.
import React from 'react'
import { AbsoluteFill, useCurrentFrame } from 'remotion'
import { C, F } from '../../brand'
import world from '../world.json'
import { FicheScene, YEREVAN, YEREVAN_LABEL, findPlace, placeLabel, prettyText } from '../data'
import { STAGE, ramp } from '../Frame'
import { TemplateProps } from './common'

const W = world as { K: number; S: number; countries: Record<string, string> }
const px = (lon: number, lat: number): [number, number] => [(lon + 180) * W.S * W.K, (90 - lat) * W.S]
const VW = 1080
const VH = STAGE.h
type Box = [number, number, number, number]
// Boîte englobante des points, marge comprise, élargie au format de la scène.
const fit = (pts: [number, number][], margin: number): Box => {
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  let x0 = Math.min(...xs) - margin
  let x1 = Math.max(...xs) + margin
  let y0 = Math.min(...ys) - margin
  let y1 = Math.max(...ys) + margin
  const w = x1 - x0
  const h = y1 - y0
  const want = VW / VH
  if (w / h < want) {
    const d = (h * want - w) / 2
    x0 -= d
    x1 += d
  } else {
    const d = (w / want - h) / 2
    y0 -= d
    y1 += d
  }
  return [x0, y0, x1 - x0, y1 - y0]
}
// Interpolation géométrique de la taille : le zoom paraît régulier.
const lerpBox = (a: Box, b: Box, t: number): Box => {
  const w = a[2] * Math.pow(b[2] / a[2], t)
  const h = a[3] * Math.pow(b[3] / a[3], t)
  const cx = a[0] + a[2] / 2 + (b[0] + b[2] / 2 - (a[0] + a[2] / 2)) * t
  const cy = a[1] + a[3] / 2 + (b[1] + b[3] / 2 - (a[1] + a[3] / 2)) * t
  return [cx - w / 2, cy - h / 2, w, h]
}

export const Locator: React.FC<TemplateProps<Extract<FicheScene, { template: 'locator' }>>> = ({ scene, fiche, lang }) => {
  const f = useCurrentFrame()
  const place = findPlace(fiche, scene.places[0])
  if (!place) return null
  const a = px(YEREVAN.lon, YEREVAN.lat)
  const b = px(place.lon, place.lat)
  const start = fit([a], 60)
  const end = fit([a, b], 160)
  const t = ramp(f, 6, 56)
  const [x, y, w, h] = lerpBox(start, end, t)
  const k = w / VW // unités de carte par pixel d'écran : traits et textes à taille constante
  const dist = Math.hypot(b[0] - a[0], b[1] - a[1])
  const mid: [number, number] = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - dist * 0.28]
  const arc = `M${a[0]},${a[1]} Q${mid[0]},${mid[1]} ${b[0]},${b[1]}`
  const draw = ramp(f, 44, 74)
  const pin = ramp(f, 66, 80)
  const pulse = (f % 45) / 45
  const iso = (place as { iso?: string }).iso
  const label = (p: [number, number], text: string, color: string, o: number, size: number) => (
    <text
      x={p[0]}
      y={p[1] - 26 * k}
      textAnchor="middle"
      fontFamily={F.sans}
      fontWeight={800}
      fontSize={size * k}
      fill={color}
      opacity={o}
      style={{ paintOrder: 'stroke', stroke: C.basalt, strokeWidth: 10 * k }}
    >
      {text}
    </text>
  )
  return (
    <AbsoluteFill>
      <svg viewBox={`${x} ${y} ${w} ${h}`} style={{ position: 'absolute', top: STAGE.top, left: 0, width: VW, height: VH }}>
        <rect x={x} y={y} width={w} height={h} fill="#0d0c0a" />
        {Object.entries(W.countries).map(([code, d]) => (
          <path
            key={code}
            d={d}
            fill={code === 'ARM' ? C.apricot : code === iso ? C.cream : '#24201a'}
            fillOpacity={code === iso ? 0.15 + 0.35 * pin : 1}
            stroke="#3a342b"
            strokeWidth={1.2 * k}
          />
        ))}
        <path d={arc} fill="none" stroke={C.apricotBright} strokeWidth={5 * k} strokeLinecap="round" strokeDasharray="1" pathLength={1} strokeDashoffset={1 - draw} />
        <circle cx={a[0]} cy={a[1]} r={9 * k} fill={C.cream} />
        {label(a, YEREVAN_LABEL[lang] ?? 'Erevan', C.cream, 1 - 0.3 * t, 34)}
        <circle cx={b[0]} cy={b[1]} r={(14 + 40 * pulse) * k} fill="none" stroke={C.apricotBright} strokeWidth={3 * k} opacity={pin * (1 - pulse)} />
        <circle cx={b[0]} cy={b[1]} r={13 * pin * k} fill={C.apricotBright} />
        {label(b, prettyText(placeLabel(place, scene.places[0], lang), lang).toUpperCase(), C.apricotBright, pin, 50)}
      </svg>
      <div style={{ position: 'absolute', top: STAGE.top, left: 0, right: 0, height: 140, background: 'linear-gradient(#100f0d, rgba(16,15,13,0))' }} />
      <div style={{ position: 'absolute', top: STAGE.top + VH - 260, left: 0, right: 0, height: 260, background: 'linear-gradient(rgba(16,15,13,0), #100f0d)' }} />
    </AbsoluteFill>
  )
}
