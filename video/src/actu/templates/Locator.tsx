// Gabarit « situer » : planisphère des lieux du sujet (1 à 3), quand ils sortent de la carte d'Arménie. Erevan et l'arc
// n'y sont que si les faits de la scène relient l'Arménie au lieu (scene.view) : sinon on croirait l'Arménie visée.
// Les pays nommés s'éclairent (place.iso3, jamais deviné) ; un pays n'a pas de repère ponctuel, son contour suffit.
import React from 'react'
import { AbsoluteFill, useCurrentFrame } from 'remotion'
import { C, F } from '../../brand'
import world from '../world.json'
import { FicheScene, Place, YEREVAN, YEREVAN_LABEL, findPlace, placeLabel, prettyText } from '../data'
import { STAGE, ramp } from '../Frame'
import { TemplateProps } from './common'

const W = world as { K: number; S: number; countries: Record<string, string> }
const px = (lon: number, lat: number): [number, number] => [(lon + 180) * W.S * W.K, (90 - lat) * W.S]
const VW = 1080
const VH = STAGE.h
// Trois codes ISO 3166 de Wikidata que Natural Earth écrit autrement (ADM0_A3).
const ISO_TO_ADM: Record<string, string> = { SSD: 'SDS', ESH: 'SAH', PSE: 'PSX' }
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

// Demi-largeur d'un pays, en unités de carte (bornée : l'outre-mer et l'Alaska élargiraient tout).
const reach = (iso?: string) => {
  const xs = [...(W.countries[ISO_TO_ADM[iso ?? ''] ?? iso ?? ''] ?? '').matchAll(/(-?[\d.]+),-?[\d.]+/g)].map((m) => Number(m[1]))
  return xs.length ? Math.min(420, Math.max(120, (Math.max(...xs) - Math.min(...xs)) * 0.9)) : 260
}

// Point de contrôle de l'arc : au-dessus de la corde, à 28 % de sa longueur.
const arcControl = (p: [number, number]): [number, number] => {
  const a = px(YEREVAN.lon, YEREVAN.lat)
  return [(a[0] + p[0]) / 2, Math.min(a[1], p[1]) - Math.hypot(p[0] - a[0], p[1] - a[1]) * 0.28]
}

export const Locator: React.FC<TemplateProps<Extract<FicheScene, { template: 'locator' }>>> = ({ scene, fiche, lang }) => {
  const f = useCurrentFrame()
  const found = scene.places.map((name) => ({ name, place: findPlace(fiche, name) })).filter((x): x is { name: string; place: Place } => Boolean(x.place))
  if (!found.length) return null
  const a = px(YEREVAN.lon, YEREVAN.lat)
  const targets = found.map(({ name, place }) => ({ name, place, p: px(place.lon, place.lat) }))
  const view = scene.view ?? { home: false, arc: false, lit: [] }
  // Un lieu quasi confondu avec Erevan (Bakou, Tbilissi) garde son repère et son nom, mais pas d'arc.
  const far = targets.filter((t) => view.arc && Math.hypot(t.p[0] - a[0], t.p[1] - a[1]) > 60)
  // La boîte englobe Erevan, chaque lieu et le sommet de chaque arc ; la marge latérale laisse la place d'un nom
  // (« LOS ANGELES » fait ~380 px d'écran) : proportionnelle à l'étendue, car le zoom final en dépend.
  const apex = (p: [number, number]): [number, number] => {
    const c = arcControl(p)
    return [(a[0] + 2 * c[0] + p[0]) / 4, (a[1] + 2 * c[1] + p[1]) / 4]
  }
  const pts: [number, number][] = [...(view.home ? [a] : []), ...targets.map((t) => t.p), ...far.map((t) => apex(t.p))]
  const spanX = Math.max(...pts.map((q) => q[0])) - Math.min(...pts.map((q) => q[0]))
  const margin = Math.max(view.home ? 160 : 260, 0.32 * spanX, ...targets.map((q) => (q.place.isCountry ? reach(q.place.iso3) : 0)))
  const end = fit(pts, margin)
  // Avec Erevan, la carte s'ouvre depuis elle ; sans, elle descend d'une vue large vers les lieux.
  const start = view.home ? fit([a], 60) : fit(pts, margin * 2.6)
  const t = ramp(f, 6, 56)
  const [x, y, w, h] = lerpBox(start, end, t)
  const k = w / VW // unités de carte par pixel d'écran : traits et textes à taille constante
  const pulse = (f % 45) / 45
  const codes = [...new Set([...targets.flatMap((q) => (q.place.iso3 ? [q.place.iso3] : [])), ...view.lit])]
  const lit = new Map(codes.map((c, i) => [ISO_TO_ADM[c] ?? c, i] as [string, number]))
  const stagger = (i: number) => i * 8
  const label = (p: [number, number], text: string, color: string, o: number, size: number, below = false) => (
    <text
      x={p[0]}
      y={below ? p[1] + (26 + size) * k : p[1] - 26 * k}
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
        {Object.entries(W.countries).map(([code, d]) => {
          const i = lit.get(code)
          const o = i === undefined ? 0 : ramp(f, 66 + stagger(i), 80 + stagger(i))
          return <path key={code} d={d} fill={code === 'ARM' && view.home ? C.apricot : i !== undefined ? C.cream : '#24201a'} fillOpacity={i !== undefined && !(code === 'ARM' && view.home) ? 0.15 + 0.35 * o : 1} stroke="#3a342b" strokeWidth={1.2 * k} />
        })}
        {far.map(({ name, p }, i) => {
          const mid = arcControl(p)
          return (
            <path key={name} d={`M${a[0]},${a[1]} Q${mid[0]},${mid[1]} ${p[0]},${p[1]}`} fill="none" stroke={C.apricotBright} strokeWidth={5 * k} strokeLinecap="round" strokeDasharray="1" pathLength={1} strokeDashoffset={1 - ramp(f, 44 + stagger(i), 74 + stagger(i))} />
          )
        })}
        {view.home ? <circle cx={a[0]} cy={a[1]} r={9 * k} fill={C.cream} /> : null}
        {view.home ? label(a, YEREVAN_LABEL[lang] ?? 'Erevan', C.cream, 1 - 0.3 * t, 34, targets.some((q) => q.p[1] <= a[1] && Math.hypot(q.p[0] - a[0], q.p[1] - a[1]) < 150)) : null}
        {targets.map(({ name, place, p }, i) => {
          const near = view.home && !far.some((q) => q.name === name)
          const dot = !place.isCountry || far.some((q) => q.name === name)
          const pin = ramp(f, 66 + stagger(i), 80 + stagger(i))
          return (
            <g key={name}>
              {dot ? <circle cx={p[0]} cy={p[1]} r={(14 + 40 * pulse) * k} fill="none" stroke={C.apricotBright} strokeWidth={3 * k} opacity={pin * (1 - pulse)} /> : null}
              {dot ? <circle cx={p[0]} cy={p[1]} r={13 * pin * k} fill={C.apricotBright} /> : null}
              {label(p, prettyText(placeLabel(place, name, lang), lang).toUpperCase(), C.apricotBright, pin, targets.length > 1 ? 42 : 50, near)}
            </g>
          )
        })}
      </svg>
      <div style={{ position: 'absolute', top: STAGE.top, left: 0, right: 0, height: 140, background: 'linear-gradient(#100f0d, rgba(16,15,13,0))' }} />
      <div style={{ position: 'absolute', top: STAGE.top + VH - 260, left: 0, right: 0, height: 260, background: 'linear-gradient(rgba(16,15,13,0), #100f0d)' }} />
    </AbsoluteFill>
  )
}
