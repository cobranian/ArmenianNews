// Graphique animé d'une scène (scripts/lib/actu-chart.mjs) : anneau d'une part, flèche d'une hausse ou d'une baisse,
// hémicycle de sièges. Il occupe le haut de la scène ; le nombre et son libellé viennent dessous.
import React from 'react'
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { C } from '../brand'
import { SceneChart } from './data'
import { clamp, ramp } from './Frame'

const UP = '#7fc08a'
const DOWN = '#e0806a'
const CX = 540

const Ring: React.FC<{ value: number }> = ({ value }) => {
  const f = useCurrentFrame()
  const r = 230
  const len = 2 * Math.PI * r
  return (
    <svg width={1080} height={800} style={{ position: 'absolute', top: 0, left: 0 }}>
      <circle cx={CX} cy={470} r={r} fill="none" stroke="rgba(241,232,212,0.14)" strokeWidth={70} />
      <circle cx={CX} cy={470} r={r} fill="none" stroke={C.apricot} strokeWidth={70} strokeLinecap="butt" strokeDasharray={len} strokeDashoffset={len * (1 - (value / 100) * ramp(f, 4, 44))} transform={`rotate(-90 ${CX} 470)`} />
    </svg>
  )
}

const Trend: React.FC<{ dir: 'up' | 'down' }> = ({ dir }) => {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const s = spring({ frame: f - 4, fps, config: { damping: 13 } })
  const breathe = Math.sin(f / 14) * 10
  const y = dir === 'up' ? interpolate(s, [0, 1], [160, 0], clamp) - breathe : interpolate(s, [0, 1], [-160, 0], clamp) + breathe
  return (
    <svg width={1080} height={800} style={{ position: 'absolute', top: 0, left: 0, opacity: s }}>
      <circle cx={CX} cy={470} r={250} fill={dir === 'up' ? UP : DOWN} opacity={0.14} />
      <g transform={`translate(${CX} ${470 + y}) scale(${dir === 'up' ? 1 : -1})`}>
        <path d="M0 -190 L150 -10 L62 -10 L62 180 L-62 180 L-62 -10 L-150 -10 Z" fill={dir === 'up' ? UP : DOWN} />
      </g>
    </svg>
  )
}

/** Places d'un hémicycle : rangées concentriques, de gauche à droite. */
export const seatPoints = (total: number): [number, number, number][] => {
  const rows = Math.max(3, Math.min(9, Math.round(Math.sqrt(total) / 2.2)))
  const radii = Array.from({ length: rows }, (_, i) => 190 + (i * 260) / Math.max(1, rows - 1))
  const sum = radii.reduce((a, b) => a + b, 0)
  const counts = radii.map((r) => Math.round((total * r) / sum))
  counts[rows - 1] += total - counts.reduce((a, b) => a + b, 0)
  const pts: [number, number, number][] = []
  radii.forEach((r, i) => {
    for (let k = 0; k < counts[i]; k++) {
      const t = counts[i] === 1 ? 0.5 : k / (counts[i] - 1)
      pts.push([CX - r * Math.cos(Math.PI * t), 0 - r * Math.sin(Math.PI * t), t])
    }
  })
  return pts.sort((a, b) => a[2] - b[2])
}

const Seats: React.FC<{ total: number; parts: number[]; scale: number; base: number }> = ({ total, parts, scale, base }) => {
  const f = useCurrentFrame()
  const pts = seatPoints(total)
  const shown = ramp(f, 4, 50)
  const colors = [C.apricot, C.cream]
  return (
    <svg width={1080} height={800} style={{ position: 'absolute', top: 0, left: 0 }}>
      <g transform={`translate(${CX} ${base}) scale(${scale}) translate(${-CX} 0)`}>
        {pts.map(([x, y], i) => {
          let color = 'rgba(241,232,212,0.16)'
          let from = 0
          parts.forEach((n, k) => {
            // la 2e part prend l'autre bout de l'hémicycle : les deux se font face
            const on = k === 0 ? i < n : i >= total - n
            if (on && (k === 0 ? i / Math.max(1, n) : (total - 1 - i) / Math.max(1, n)) <= shown) color = colors[k] ?? C.muted
            from += n
          })
          return <circle key={i} cx={x} cy={y} r={total > 200 ? 8.5 : 11} fill={color} />
        })}
      </g>
    </svg>
  )
}

export const Chart: React.FC<{ chart: SceneChart; template: string }> = ({ chart, template }) => (
  <AbsoluteFill>
    {chart.kind === 'ring' ? <Ring value={chart.value} /> : null}
    {chart.kind === 'trend' ? <Trend dir={chart.dir} /> : null}
    {chart.kind === 'seats' ? <Seats total={chart.total} parts={chart.parts} scale={template === 'compare' ? 0.86 : 1.02} base={template === 'compare' ? 580 : 690} /> : null}
  </AbsoluteFill>
)
