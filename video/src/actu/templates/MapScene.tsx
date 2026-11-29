// Gabarit « carte » : le fond Natural Earth (map.json), les lieux de la scène projetés à la
// volée depuis lat/lon, la caméra cadrée sur leur boîte englobante, et des bulles ∝ √valeur.
import React from 'react'
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { C, F } from '../../brand'
import { FicheScene, MAP, Place, YEREVAN, YEREVAN_LABEL, countValue, findPlace, parseValue, placeLabel, project } from '../data'
import { STAGE, ramp } from '../Frame'
import { TemplateProps } from './common'

type Cam = { x: number; y: number; z: number }
const VW = 1080
const VH = STAGE.h
const PAD = 120
const R_MAX = 150 // rayon à l'écran de la plus grosse bulle
const LABEL = 26 // corps des noms de lieux à l'écran
const FULL: Cam = { x: MAP.projection.W / 2, y: MAP.projection.H / 2, z: 1 }

/** Caméra qui cadre les points (unités de la carte) : marge ≈ 120 px, zoom borné à [1, 3] ;
 *  un seul point → zoom 2,2 centré dessus. `extra` = rayon à l'écran à garder autour. */
export const frameCamera = (pts: [number, number][], extra = 0): Cam => {
  if (!pts.length) return FULL
  if (pts.length === 1) return { x: pts[0][0], y: pts[0][1], z: 2.2 }
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const m = PAD + extra
  const z = Math.min((VW - 2 * m) / Math.max(x1 - x0, 1e-6), (VH - 2 * m) / Math.max(y1 - y0, 1e-6))
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.max(1, Math.min(3, z)) }
}
const toScreen = (c: Cam, [x, y]: [number, number]): [number, number] => [VW / 2 + (x - c.x) * c.z, VH / 2 + (y - c.y) * c.z]

type Anchor = 'start' | 'end' | 'middle'
type Lab = { dx: number; dy: number; anchor: Anchor }
/** Place des noms : à droite du point, à gauche près du bord droit ; si deux étiquettes se
 *  chevauchent, l'autre côté, puis un cran plus bas. Calcul sur l'écran final de la caméra. */
export const placeLabels = (pts: [number, number][], texts: string[], below: boolean[]): Lab[] => {
  const boxes: [number, number, number, number][] = []
  const box = (p: [number, number], l: Lab, t: string): [number, number, number, number] => {
    const w = t.length * LABEL * 0.56
    const x = p[0] + l.dx - (l.anchor === 'end' ? w : l.anchor === 'middle' ? w / 2 : 0)
    const y = p[1] + l.dy - LABEL
    return [x, y, x + w, y + LABEL * 1.2]
  }
  const overlaps = (b: [number, number, number, number], self: number) =>
    boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) ||
    pts.some((q, j) => j !== self && q[0] > b[0] - 10 && q[0] < b[2] + 10 && q[1] > b[1] - 10 && q[1] < b[3] + 10)
  return pts.map((p, i) => {
    const t = texts[i]
    const w = t.length * LABEL * 0.56
    if (below[i]) {
      const l: Lab = { dx: 0, dy: 0, anchor: 'middle' }
      boxes.push(box(p, l, t))
      return l
    }
    const right: Lab = { dx: 20, dy: 9, anchor: 'start' }
    const left: Lab = { dx: -20, dy: 9, anchor: 'end' }
    const order = p[0] + 20 + w > VW - 30 ? [left, right] : [right, left]
    const tries = [...order, ...order.map((l) => ({ ...l, dy: l.dy + 30 })), ...order.map((l) => ({ ...l, dy: l.dy - 30 }))]
    const l =
      tries.find((c) => {
        const bx = box(p, c, t)
        return bx[0] > 10 && bx[2] < VW - 10 && !overlaps(bx, i)
      }) ?? order[0]
    boxes.push(box(p, l, t))
    return l
  })
}

export const MapScene: React.FC<TemplateProps<Extract<FicheScene, { template: 'map' }>>> = ({ scene, fiche, lang, at }) => {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const places = scene.places.map((n) => findPlace(fiche, n)).filter((p): p is Place => Boolean(p && Number.isFinite(p.lat) && Number.isFinite(p.lon)))
  const pts = places.map((p) => project(p.lat, p.lon))
  const bubbleOf = (p: Place) => scene.bubbles?.find((b) => b.place === p.name)
  const vals = places.map((p) => {
    const b = bubbleOf(p)
    return b ? parseValue(b.value) : NaN
  })
  const vmax = Math.max(0, ...vals.filter((v) => !Number.isNaN(v)))
  const radius = vals.map((v) => (Number.isNaN(v) || vmax <= 0 ? 0 : R_MAX * Math.sqrt(v / vmax)))
  const target = frameCamera(pts, places.length > 1 ? Math.max(0, ...radius) * 0.6 : 0)
  // Tout dans la fenêtre de la carte : on part du plein cadre ; sinon, léger travelling avant.
  const inWindow = pts.every(([x, y]) => x >= 0 && x <= MAP.projection.W && y >= 0 && y <= MAP.projection.H)
  const startCam: Cam = inWindow ? FULL : { ...target, z: Math.max(1, target.z * 0.8) }
  const t = ramp(f, 8, 40)
  const cam: Cam = { x: startCam.x + (target.x - startCam.x) * t, y: startCam.y + (target.y - startCam.y) * t, z: startCam.z + (target.z - startCam.z) * t }
  const k = 1 / cam.z // tailles constantes à l'écran malgré le zoom
  const draw = ramp(f, 0, 30)

  const screen = pts.map((p) => toScreen(target, p))
  const texts = places.map((p) => placeLabel(p, p.name, lang))
  // Une bulle assez grande porte son nombre en son centre, et le nom passe dessous.
  const bigBubble = radius.map((r) => r >= 70)
  const labels = placeLabels(
    screen.map((p, i) => (bigBubble[i] ? [p[0], p[1] + radius[i] + 34] : p)),
    texts,
    bigBubble,
  )

  const yer = project(YEREVAN.lat, YEREVAN.lon)
  const yerS = toScreen(target, yer)
  const showYer = yerS[0] > 40 && yerS[0] < VW - 140 && yerS[1] > 40 && yerS[1] < VH - 40 && screen.every((p, i) => Math.hypot(p[0] - yerS[0], p[1] - yerS[1]) > 60 + radius[i])

  return (
    <AbsoluteFill>
      <svg width={VW} height={VH} style={{ position: 'absolute', top: STAGE.top }} viewBox={`0 0 ${VW} ${VH}`}>
        <defs>
          <radialGradient id="actu-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={C.apricot} stopOpacity={0.22} />
            <stop offset="100%" stopColor={C.apricot} stopOpacity={0} />
          </radialGradient>
        </defs>
        <g transform={`translate(${VW / 2} ${VH / 2}) scale(${cam.z}) translate(${-cam.x} ${-cam.y})`}>
          {MAP.neighbours.map((d, i) => (
            <path key={i} d={d} fill="rgba(241,232,212,0.045)" stroke="rgba(241,232,212,0.16)" strokeWidth={1.4 * k} />
          ))}
          <circle cx={FULL.x} cy={FULL.y} r={520} fill="url(#actu-glow)" />
          <path d={MAP.arm} fill={`rgba(242,169,59,${0.13 * draw})`} stroke={C.apricot} strokeWidth={3.2 * k} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
          <path d={MAP.sevan} fill="rgba(110,150,170,0.55)" opacity={draw} />
          {showYer ? (
            <g opacity={draw * 0.8 * ramp(f, 20, 40)}>
              <rect x={yer[0] - 6 * k} y={yer[1] - 6 * k} width={12 * k} height={12 * k} fill="none" stroke={C.cream} strokeWidth={2 * k} transform={`rotate(45 ${yer[0]} ${yer[1]})`} />
              <text x={yer[0] + 14 * k} y={yer[1] + 26 * k} fontFamily={F.sans} fontSize={22 * k} fill={C.muted} fontStyle="italic">
                {YEREVAN_LABEL[lang] ?? YEREVAN_LABEL.fr}
              </text>
            </g>
          ) : null}
          {places.map((p, i) => {
            const [x, y] = pts[i]
            const said = at(texts[i]) ?? at(p.name)
            const p0 = spring({ frame: f - (14 + i * 4), fps, config: { damping: 12, stiffness: 180 } })
            const hl = said !== null && f >= said && f < said + 36
            const b = bubbleOf(p)
            const from = b ? Math.max(30, (at(b.value) ?? 40) - 8) : 0
            const r = radius[i] * ramp(f, from, from + 26)
            const lab = labels[i]
            const valueY = bigBubble[i] ? y + 16 * k : y - (Math.max(radius[i], 14) + 18) * k
            return (
              <g key={p.name}>
                {r > 0 ? <circle cx={x} cy={y} r={Math.max(r, 4) * k} fill="rgba(242,169,59,0.28)" stroke={C.apricot} strokeWidth={2.5 * k} /> : null}
                {hl ? <circle cx={x} cy={y} r={(18 + 22 * ((f % 30) / 30)) * k} fill="none" stroke={C.apricotBright} strokeWidth={3 * k} opacity={1 - (f % 30) / 30} /> : null}
                {bigBubble[i] && b ? null : <circle cx={x} cy={y} r={11 * k * p0} fill={C.apricot} stroke={C.basalt} strokeWidth={3 * k} />}
                <text
                  x={x + lab.dx * k}
                  y={(bigBubble[i] ? y + (radius[i] + 34) * k : y) + lab.dy * k}
                  textAnchor={lab.anchor}
                  fontFamily={F.sans}
                  fontWeight={hl ? 800 : 600}
                  fontSize={(hl ? 30 : LABEL) * k}
                  fill={hl ? C.apricotBright : C.cream}
                  opacity={p0}
                  style={{ paintOrder: 'stroke' }}
                  stroke={C.basalt}
                  strokeWidth={6 * k}
                >
                  {texts[i]}
                </text>
                {b ? (
                  <text
                    x={x}
                    y={valueY}
                    textAnchor="middle"
                    fontFamily={F.serif}
                    fontWeight={800}
                    fontSize={(bigBubble[i] ? 48 : 40) * k}
                    fill={C.apricotBright}
                    opacity={ramp(f, from, from + 10)}
                    style={{ paintOrder: 'stroke' }}
                    stroke={C.basalt}
                    strokeWidth={8 * k}
                  >
                    {countValue(b.value, lang, ramp(f, from, from + 24))}
                  </text>
                ) : null}
              </g>
            )
          })}
        </g>
      </svg>
    </AbsoluteFill>
  )
}
