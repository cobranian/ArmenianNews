// ESSAI « L'actualité en vidéo » — prototype 1 (journal illustré) et
// prototype 2 (avec présentatrice dessinée). Jetable : rien n'est publié.
import React from 'react'
import { AbsoluteFill, Easing, Img, interpolate, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Audio } from '@remotion/media'
import { Ararat, C, F } from '../brand'
import { CREDITS, MAP, PHOTOS, SCENES, SOURCES, TOTAL, TOWNS, WORDS, sceneEnd, sceneStart, wordFrame } from './data'
import { Presenter } from './Presenter'

export type Variant = 'illustre' | 'presentateur' | 'reel'

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const ease = Easing.bezier(0.16, 1, 0.3, 1)
const ramp = (f: number, a: number, b: number, from = 0, to = 1) => interpolate(f, [a, b], [from, to], { ...clamp, easing: ease })
const fmt = (n: number) => Math.round(n).toLocaleString('fr-CH').replace(/[’']/g, ' ').replace(/,/g, ' ')
const idx = (id: (typeof SCENES)[number]) => SCENES.indexOf(id)

// Zone d'image (sous l'en-tête, au-dessus du titre et des sous-titres).
const STAGE = { top: 190, h: 1040 }

// ───────────────────────── En-tête et progression ─────────────────────────
const Header: React.FC<{ variant: Variant }> = ({ variant }) => {
  const f = useCurrentFrame()
  return (
    <>
      <div style={{ position: 'absolute', top: 34, left: 40, right: 40, display: 'flex', gap: 8 }}>
        {SCENES.map((s, i) => {
          const a = sceneStart(i)
          const b = sceneEnd(i)
          return (
            <div key={s} style={{ flex: b - a, height: 7, borderRadius: 4, background: 'rgba(241,232,212,0.18)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${ramp(f, a, b) * 100}%`, background: C.apricot, borderRadius: 4 }} />
            </div>
          )
        })}
      </div>
      <div style={{ position: 'absolute', top: 72, left: 40, right: 40, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Ararat size={64} />
          <div>
            <div style={{ fontFamily: F.serif, fontSize: 40, fontWeight: 700, color: C.cream, lineHeight: 1 }}>Arménie Info</div>
            <div style={{ fontFamily: F.mono, fontSize: 21, letterSpacing: 3, color: C.apricot, marginTop: 6 }}>L'ACTUALITÉ EN VIDÉO</div>
          </div>
        </div>
        <div style={{ textAlign: 'right', fontFamily: F.mono, fontSize: 21, letterSpacing: 2, color: C.muted, lineHeight: 1.5 }}>
          <div>DIM. 29 NOV.</div>
          <div style={{ color: C.cream }}>{variant === 'illustre' ? 'VOIX DE SYNTHÈSE' : variant === 'reel' ? 'PRÉSENTATRICE GÉNÉRÉE PAR IA' : 'PRÉSENTATRICE VIRTUELLE'}</div>
        </div>
      </div>
    </>
  )
}

// ───────────────────────── Titre de scène (bas) ─────────────────────────
const Headline: React.FC<{ from: number; eyebrow: string; title: React.ReactNode; size?: number; right?: number }> = ({ from, eyebrow, title, size = 70, right = 60 }) => {
  const f = useCurrentFrame()
  const t = ramp(f, from, from + 14)
  return (
    <div style={{ position: 'absolute', left: 60, right, top: 1250, opacity: t, translate: `0 ${(1 - t) * 30}px` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ width: 46, height: 6, background: C.apricot, borderRadius: 3, scale: `${t} 1`, transformOrigin: 'left' }} />
        <div style={{ fontFamily: F.mono, fontSize: 26, letterSpacing: 4, color: C.apricot, textTransform: 'uppercase' }}>{eyebrow}</div>
      </div>
      <div style={{ fontFamily: F.serif, fontSize: size, fontWeight: 650, color: C.cream, lineHeight: 1.05, marginTop: 14, letterSpacing: -1 }}>{title}</div>
    </div>
  )
}

// ───────────────────────── Sous-titres mot à mot ─────────────────────────
type Page = { words: typeof WORDS; start: number; end: number }
const PAGES: Page[] = (() => {
  const pages: Page[] = []
  let cur: typeof WORDS = []
  const flush = () => {
    if (cur.length) pages.push({ words: cur, start: cur[0].startMs, end: cur[cur.length - 1].endMs })
    cur = []
  }
  WORDS.forEach((w, i) => {
    if (cur.length && cur[0].line !== w.line) flush()
    cur.push(w)
    const next = WORDS[i + 1]
    if (cur.length >= 5 || /[,.:…]$/.test(w.text) || !next) flush()
  })
  return pages
})()

const Captions: React.FC = () => {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const ms = (f / fps) * 1000
  const page = PAGES.find((p, i) => ms >= p.start - 60 && ms < (PAGES[i + 1]?.start ?? p.end + 500) - 60)
  if (!page) return null
  const pf = Math.round((page.start / 1000) * fps)
  const pop = spring({ frame: f - pf + 2, fps, config: { damping: 18, stiffness: 220 } })
  return (
    <div style={{ position: 'absolute', left: 50, right: 50, top: 1560, display: 'flex', justifyContent: 'center' }}>
      <div
        style={{
          fontFamily: F.sans,
          fontWeight: 800,
          fontSize: 60,
          lineHeight: 1.18,
          textAlign: 'center',
          scale: `${0.94 + 0.06 * pop}`,
          textShadow: '0 4px 18px rgba(0,0,0,0.65)',
        }}
      >
        {page.words.map((w, i) => {
          const on = ms >= w.startMs - 40
          const now = on && ms < w.endMs - 40
          return (
            <span key={i} style={{ color: now ? C.basalt : on ? C.cream : 'rgba(241,232,212,0.45)', background: now ? C.apricot : 'transparent', borderRadius: 10, padding: '0 10px', margin: '0 -2px' }}>
              {w.text}
            </span>
          )
        })}
      </div>
    </div>
  )
}

// ───────────────────────── Carte vivante (scènes 1 à 5) ─────────────────────────
type Cam = { x: number; y: number; z: number }
const FULL: Cam = { x: 500, y: 500, z: 1 }
const WEST: Cam = { x: 270, y: 330, z: 2.1 }
const CLUSTER: Cam = { x: 280, y: 420, z: 2.9 }

const MapLayer: React.FC = () => {
  const f = useCurrentFrame()
  const s1 = sceneStart(idx('carte'))
  const s2 = sceneStart(idx('bureaux'))
  const s3 = sceneStart(idx('listes'))
  const s4 = sceneStart(idx('ecarts'))
  const s5 = sceneStart(idx('contrat'))
  const end = sceneEnd(idx('contrat'))
  if (f < s1 - 10 || f > end + 12) return null

  // Caméra : plein cadre → ouest → grappe → ouest.
  const keys: [number, Cam][] = [
    [s1, FULL],
    [s3, FULL],
    [s3 + 25, WEST],
    [s4, WEST],
    [s4 + 25, CLUSTER],
    [s5, CLUSTER],
    [s5 + 25, { x: 330, y: 300, z: 1.7 }],
  ]
  let cam = keys[0][1]
  for (let i = 1; i < keys.length; i++) {
    const [fa, a] = keys[i - 1]
    const [fb, b] = keys[i]
    if (f >= fa) {
      const t = ramp(f, fa, fb)
      cam = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }
    }
  }
  const fadeIn = ramp(f, s1 - 10, s1 + 6)
  const fadeOut = 1 - ramp(f, end - 4, end + 12)
  const dim = f >= s2 && f < s3 ? 1 - 0.65 * ramp(f, s2, s2 + 10) : f >= s3 && f < s3 + 12 ? 0.35 + 0.65 * ramp(f, s3, s3 + 12) : 1
  const draw = ramp(f, s1 - 6, s1 + 40)
  const k = 1 / cam.z // les éléments gardent leur taille à l'écran malgré le zoom

  // Apparition des communes : du nord au sud, sur la première phrase.
  const pop = (i: number) => spring({ frame: f - (s1 + 8 + i * 4), fps: 30, config: { damping: 12, stiffness: 180 } })
  const hiNoy = wordFrame(1, 'Noyemberyan')
  const hiKap = wordFrame(1, 'Kapan')
  const voters: Record<string, number> = { ashtarak: 49000, metsadzor: 73 }
  const rMax = 150

  return (
    <AbsoluteFill style={{ opacity: fadeIn * fadeOut * dim }}>
      <svg width={1080} height={STAGE.h} style={{ position: 'absolute', top: STAGE.top }} viewBox={`0 0 1080 ${STAGE.h}`}>
        <defs>
          <radialGradient id="glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={C.apricot} stopOpacity={0.22} />
            <stop offset="100%" stopColor={C.apricot} stopOpacity={0} />
          </radialGradient>
        </defs>
        <g transform={`translate(540 ${STAGE.h / 2}) scale(${cam.z}) translate(${-cam.x} ${-cam.y})`}>
          {MAP.neighbours.map((d, i) => (
            <path key={i} d={d} fill="rgba(241,232,212,0.045)" stroke="rgba(241,232,212,0.16)" strokeWidth={1.4 * k} />
          ))}
          <circle cx={500} cy={500} r={520} fill="url(#glow)" />
          <path d={MAP.arm} fill={`rgba(242,169,59,${0.13 * draw})`} stroke={C.apricot} strokeWidth={3.2 * k} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
          <path d={MAP.sevan} fill="rgba(110,150,170,0.55)" opacity={draw} />
          {/* Erevan : repère discret */}
          <g opacity={draw * 0.8}>
            <rect x={MAP.towns.yerevan[0] - 6 * k} y={MAP.towns.yerevan[1] - 6 * k} width={12 * k} height={12 * k} fill="none" stroke={C.cream} strokeWidth={2 * k} transform={`rotate(45 ${MAP.towns.yerevan[0]} ${MAP.towns.yerevan[1]})`} />
            <text x={MAP.towns.yerevan[0] + 14 * k} y={MAP.towns.yerevan[1] + 26 * k} fontFamily={F.sans} fontSize={22 * k} fill={C.muted} fontStyle="italic">
              Erevan
            </text>
          </g>
          {TOWNS.map((t, i) => {
            const [x, y] = MAP.towns[t.id]
            const p = pop(i)
            const hl = (t.id === 'noyemberyan' && f >= hiNoy && f < hiNoy + 30) || (t.id === 'kapan' && f >= hiKap && f < hiKap + 40)
            const cand = t.mode === 'candidats'
            const inListes = f >= s3
            const inEcarts = f >= s4 && f < s5 + 10
            const inContrat = f >= s5
            const fill = inListes && cand ? C.cream : C.apricot
            const vr = voters[t.id]
            const bubble = inEcarts && vr ? rMax * Math.sqrt(vr / 49000) * ramp(f, s4 + 30, s4 + 60) : 0
            const faded = inEcarts && !vr ? 0.25 : inContrat && cand ? 0.35 : 1
            const ring = hl ? 1 : 0
            const tick = inContrat && !cand ? spring({ frame: f - (s5 + 20 + i * 3), fps: 30, config: { damping: 14 } }) : 0
            return (
              <g key={t.id} opacity={faded}>
                {bubble > 0 ? <circle cx={x} cy={y} r={Math.max(bubble, 4) * k * 1.0} fill="rgba(242,169,59,0.28)" stroke={C.apricot} strokeWidth={2.5 * k} /> : null}
                {ring ? <circle cx={x} cy={y} r={(18 + 22 * ((f % 30) / 30)) * k} fill="none" stroke={C.apricotBright} strokeWidth={3 * k} opacity={1 - (f % 30) / 30} /> : null}
                <circle cx={x} cy={y} r={11 * k * p} fill={fill} stroke={C.basalt} strokeWidth={3 * k} />
                {cand && inListes ? <circle cx={x} cy={y} r={18 * k * p} fill="none" stroke={C.cream} strokeWidth={2.5 * k} /> : null}
                {tick > 0 ? (
                  <g transform={`translate(${x + 14 * k} ${y - 30 * k}) scale(${k * tick})`}>
                    <circle r={14} fill={C.apricot} />
                    <path d="M-6 0 L-1.5 5 L7 -5" stroke={C.basalt} strokeWidth={3.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  </g>
                ) : null}
                <text
                  x={x + t.label[0] * k}
                  y={y + t.label[1] * k}
                  textAnchor={t.label[2]}
                  fontFamily={F.sans}
                  fontWeight={hl ? 800 : 600}
                  fontSize={(hl ? 30 : 24) * k}
                  fill={hl ? C.apricotBright : C.cream}
                  opacity={p * (inEcarts && t.id === 'ashtarak' ? 1 - ramp(f, s4 + 30, s4 + 45) : 1)}
                  style={{ paintOrder: 'stroke' }}
                  stroke={C.basalt}
                  strokeWidth={6 * k}
                >
                  {t.name}
                </text>
                {inEcarts && vr ? (
                  <text x={x + (t.id === 'ashtarak' ? 0 : 0)} y={y + (t.id === 'ashtarak' ? 8 : -46) * k} textAnchor="middle" fontFamily={F.serif} fontWeight={800} fontSize={(t.id === 'ashtarak' ? 44 : 40) * k} fill={C.apricotBright} opacity={ramp(f, (t.id === 'ashtarak' ? wordFrame(4, '49') : wordFrame(4, '73')) - 8, (t.id === 'ashtarak' ? wordFrame(4, '49') : wordFrame(4, '73')) + 4)} style={{ paintOrder: 'stroke' }} stroke={C.basalt} strokeWidth={8 * k}>
                    {fmt(vr * ramp(f, t.id === 'ashtarak' ? wordFrame(4, '49') - 6 : wordFrame(4, '73') - 6, (t.id === 'ashtarak' ? wordFrame(4, '49') : wordFrame(4, '73')) + 18))}
                  </text>
                ) : null}
              </g>
            )
          })}
        </g>
      </svg>
      {/* Légende du mode de scrutin */}
      {f >= s3 && f < s4 + 10 ? (
        <div style={{ position: 'absolute', top: STAGE.top + 30, left: 60, display: 'flex', flexDirection: 'column', gap: 14, opacity: ramp(f, s3 + 10, s3 + 24) * (1 - ramp(f, s4, s4 + 10)) }}>
          {[
            { dot: C.apricot, ring: false, label: 'Listes', n: '10 communes' },
            { dot: C.cream, ring: true, label: 'Candidats', n: '2 communes' },
          ].map((l) => (
            <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 16, background: 'rgba(16,15,13,0.82)', padding: '12px 22px', borderRadius: 14, border: '1px solid rgba(241,232,212,0.14)' }}>
              <div style={{ width: 22, height: 22, borderRadius: 11, background: l.dot, boxShadow: l.ring ? `0 0 0 4px ${C.basalt}, 0 0 0 7px ${C.cream}` : 'none' }} />
              <div style={{ fontFamily: F.sans, fontWeight: 700, fontSize: 32, color: C.cream }}>{l.label}</div>
              <div style={{ fontFamily: F.mono, fontSize: 24, color: C.muted }}>{l.n}</div>
            </div>
          ))}
        </div>
      ) : null}
    </AbsoluteFill>
  )
}

// ───────────────────────── Scènes ─────────────────────────
const Hook: React.FC<{ compact: boolean }> = ({ compact }) => {
  const f = useCurrentFrame()
  const mais = wordFrame(0, 'Mais')
  const parl = wordFrame(0, 'Parlement')
  const n = 233494 * ramp(f, 2, 34)
  const strike = ramp(f, parl, parl + 9)
  const stamp = spring({ frame: f - (parl + 5), fps: 30, config: { damping: 11, stiffness: 160 } })
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', top: STAGE.top + (compact ? 20 : 140), left: 0, right: 0, textAlign: 'center', scale: compact ? '0.78' : '1', transformOrigin: 'top' }}>
        <div style={{ fontFamily: F.serif, fontWeight: 800, fontSize: 196, color: C.apricotBright, letterSpacing: -6, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{fmt(n)}</div>
        <div style={{ fontFamily: F.sans, fontWeight: 700, fontSize: 64, color: C.cream, marginTop: 12 }}>électeurs aux urnes</div>
        <div style={{ fontFamily: F.mono, fontSize: 28, letterSpacing: 4, color: C.muted, marginTop: 18 }}>AUJOURD'HUI · ARMÉNIE</div>
      </div>
      <div style={{ position: 'absolute', top: STAGE.top + (compact ? 340 : 640), left: compact ? -260 : 0, right: 0, display: 'flex', justifyContent: 'center', opacity: ramp(f, mais, mais + 10), scale: compact ? '0.75' : '1' }}>
        <div style={{ position: 'relative', fontFamily: F.serif, fontSize: 92, fontWeight: 600, color: C.muted }}>
          Parlement
          <div style={{ position: 'absolute', left: -12, right: -12, top: '54%', height: 10, background: '#d9534f', borderRadius: 5, scale: `${strike} 1`, transformOrigin: 'left' }} />
        </div>
      </div>
      <div style={{ position: 'absolute', top: STAGE.top + (compact ? 350 : 790), left: compact ? 360 : 0, right: 0, display: 'flex', justifyContent: 'center', scale: compact ? '0.72' : '1' }}>
        <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 54, letterSpacing: 6, color: C.basalt, background: C.apricot, padding: '14px 34px', borderRadius: 10, rotate: '-4deg', scale: `${stamp}`, opacity: stamp > 0.01 ? 1 : 0 }}>
          ÉLECTIONS LOCALES
        </div>
      </div>
    </AbsoluteFill>
  )
}

const Clock: React.FC<{ from: number }> = ({ from }) => {
  const f = useCurrentFrame()
  const h = 8 + 12 * ramp(f, from + 30, from + 85)
  const ang = (h % 12) * 30
  const t = ramp(f, from, from + 14)
  return (
    <div style={{ position: 'absolute', top: STAGE.top + 120, left: 0, right: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: t }}>
      <div style={{ fontFamily: F.serif, fontWeight: 800, fontSize: 210, color: C.apricotBright, lineHeight: 1, letterSpacing: -6 }}>{fmt(317 * ramp(f, from, from + 26))}</div>
      <div style={{ fontFamily: F.sans, fontWeight: 700, fontSize: 60, color: C.cream, marginTop: 6 }}>bureaux de vote</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 40, marginTop: 70 }}>
        <svg width={220} height={220} viewBox="-110 -110 220 220">
          <circle r={100} fill="rgba(16,15,13,0.8)" stroke={C.cream} strokeWidth={6} />
          {Array.from({ length: 12 }, (_, i) => (
            <line key={i} x1={0} y1={-84} x2={0} y2={-72} stroke={C.muted} strokeWidth={5} transform={`rotate(${i * 30})`} />
          ))}
          <path d={`M0 0 L0 -100 A100 100 0 ${ang - 240 > 180 || ang < 240 - 180 ? 1 : 0} 1 0 0`} fill="none" />
          <line x1={0} y1={0} x2={0} y2={-52} stroke={C.apricot} strokeWidth={9} strokeLinecap="round" transform={`rotate(${ang})`} />
          <line x1={0} y1={0} x2={0} y2={-78} stroke={C.cream} strokeWidth={5} strokeLinecap="round" transform={`rotate(${(h % 1) * 360})`} />
          <circle r={9} fill={C.apricot} />
        </svg>
        <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 64, color: C.cream, fontVariantNumeric: 'tabular-nums' }}>
          {String(Math.floor(h)).padStart(2, '0')}:{String(Math.floor((h % 1) * 60)).padStart(2, '0')}
        </div>
      </div>
    </div>
  )
}

const Duels: React.FC<{ from: number }> = ({ from }) => {
  const f = useCurrentFrame()
  const names = ['Kapan', 'Sevan', 'Spitak', 'Noyemberyan']
  const base = sceneStart(idx('duels'))
  const at = names.map((n) => wordFrame(6, n) - 4 - base)
  const tileW = 470
  const tileH = 430
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', top: STAGE.top + 40, left: 60, right: 60, display: 'flex', flexWrap: 'wrap', gap: 20 }}>
        {PHOTOS.map((p, i) => {
          const s = spring({ frame: f - Math.max(at[i], from), fps: 30, config: { damping: 16, stiffness: 140 } })
          const z = 1.04 + 0.08 * ramp(f, at[i], at[i] + 200)
          return (
            <div key={p.file} style={{ width: tileW, height: tileH, borderRadius: 20, overflow: 'hidden', position: 'relative', opacity: s, scale: `${0.85 + 0.15 * s}`, boxShadow: '0 20px 50px rgba(0,0,0,0.5)', border: `2px solid rgba(242,169,59,${0.5 * s})` }}>
              <Img src={staticFile(p.file)} style={{ width: '100%', height: '100%', objectFit: 'cover', scale: `${z}` }} />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(16,15,13,0.92) 0%, rgba(16,15,13,0) 55%)' }} />
              <div style={{ position: 'absolute', left: 22, bottom: 38 }}>
                <div style={{ fontFamily: F.serif, fontWeight: 750, fontSize: 46, color: C.cream, lineHeight: 1 }}>{p.town}</div>
                <div style={{ fontFamily: F.mono, fontSize: 20, letterSpacing: 2, color: C.apricot, marginTop: 6 }}>{p.region.toUpperCase()}</div>
              </div>
              <div style={{ position: 'absolute', left: 22, right: 16, bottom: 10, fontFamily: F.sans, fontSize: 15, color: 'rgba(241,232,212,0.7)' }}>
                {p.author} · {p.license} · Wikimedia Commons
              </div>
            </div>
          )
        })}
      </div>
      <div style={{ position: 'absolute', top: STAGE.top + 960, left: 0, right: 0, textAlign: 'center', opacity: ramp(f, wordFrame(6, 'anciens') - base, wordFrame(6, 'anciens') - base + 12) }}>
        <span style={{ fontFamily: F.mono, fontSize: 30, letterSpacing: 3, color: C.cream, background: 'rgba(16,15,13,0.85)', padding: '10px 24px', borderRadius: 10, border: `1px solid ${C.apricotDeep}` }}>
          MAIRES SORTANTS CONTRE ANCIENS MAIRES
        </span>
      </div>
    </AbsoluteFill>
  )
}

const Police: React.FC<{ from: number }> = ({ from }) => {
  const f = useCurrentFrame()
  const base = sceneStart(idx('police'))
  const a = spring({ frame: f - (wordFrame(7, '3') - base) + 4, fps: 30, config: { damping: 14 } })
  const b = spring({ frame: f - (wordFrame(7, 'Un') - base) + 4, fps: 30, config: { damping: 14 } })
  const card = (s: number, big: string, label: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 34, background: 'rgba(241,232,212,0.06)', border: '1px solid rgba(241,232,212,0.14)', borderRadius: 26, padding: '34px 44px', opacity: s, translate: `${(1 - s) * 80}px 0` }}>
      <div style={{ fontFamily: F.serif, fontWeight: 800, fontSize: 170, color: C.apricotBright, lineHeight: 0.9, minWidth: 120, textAlign: 'center' }}>{big}</div>
      <div style={{ fontFamily: F.sans, fontWeight: 700, fontSize: 46, color: C.cream, lineHeight: 1.15 }}>{label}</div>
    </div>
  )
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', top: STAGE.top + 80, left: 70, right: 70, display: 'flex', flexDirection: 'column', gap: 40, opacity: ramp(f, from, from + 8) }}>
        <div style={{ fontFamily: F.mono, fontSize: 30, letterSpacing: 4, color: C.muted, textAlign: 'center' }}>BILAN À 12:00 · MINISTÈRE DE L'INTÉRIEUR</div>
        {card(a, '3', 'signalements d’irrégularités présumées')}
        {card(b, '1', 'cas de vote multiple transmis aux enquêteurs')}
      </div>
    </AbsoluteFill>
  )
}

const Outro: React.FC<{ from: number; compact: boolean }> = ({ from, compact }) => {
  const f = useCurrentFrame()
  const t = spring({ frame: f - from, fps: 30, config: { damping: 16 } })
  return (
    <AbsoluteFill style={{ alignItems: 'center' }}>
      <div style={{ position: 'absolute', top: STAGE.top + (compact ? 10 : 120), display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: t, scale: `${(compact ? 0.82 : 1) * (0.9 + 0.1 * t)}`, transformOrigin: 'top' }}>
        {compact ? null : <Ararat size={180} />}
        <div style={{ fontFamily: F.mono, fontSize: 30, letterSpacing: 4, color: C.apricot, marginTop: 30 }}>DÉPOUILLEMENT DÈS 20 H</div>
        <div style={{ fontFamily: F.serif, fontWeight: 700, fontSize: 88, color: C.cream, marginTop: 20, textAlign: 'center', lineHeight: 1.05 }}>
          La suite sur
          <br />
          <span style={{ color: C.apricotBright }}>armenieinfo.ch</span>
        </div>
      </div>
      <div style={{ position: 'absolute', top: 1270, left: 70, right: 70, fontFamily: F.sans, fontSize: 24, lineHeight: 1.6, color: C.muted, textAlign: 'center', opacity: ramp(f, from + 20, from + 35) }}>
        <div style={{ color: C.cream }}>{SOURCES}</div>
        {CREDITS.map((c) => (
          <div key={c}>{c}</div>
        ))}
      </div>
    </AbsoluteFill>
  )
}

// ───────────────────────── Composition ─────────────────────────
export const ActuVideo: React.FC<{ variant: Variant }> = ({ variant }) => {
  const f = useCurrentFrame()
  const S = (id: (typeof SCENES)[number]) => sceneStart(idx(id))
  const E = (id: (typeof SCENES)[number]) => sceneEnd(idx(id))
  const span = (id: (typeof SCENES)[number]) => ({ from: S(id), durationInFrames: E(id) - S(id) })
  // Fond : basalte, halo abricot qui dérive lentement.
  const gx = 50 + 18 * Math.sin(f / 90)
  const gy = 35 + 10 * Math.cos(f / 120)
  const withPresenter = variant !== 'illustre'
  const R = withPresenter ? 330 : 60
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at ${gx}% ${gy}%, #2a2016 0%, ${C.basalt} 62%)` }}>
      <Audio src={staticFile('actu/voice/voice.wav')} />
      <Audio
        src={staticFile('music/vadim-makes-sound-atlas-armenia.mp3')}
        volume={(fr) => interpolate(fr, [0, 15, TOTAL - 75, TOTAL - 45, TOTAL - 5], [0, 0.07, 0.07, 0.22, 0], clamp)}
      />
      <MapLayer />
      <Sequence {...span('hook')} layout="none" name="Accroche">
        <Hook compact={withPresenter} />
      </Sequence>
      <Sequence {...span('bureaux')} layout="none" name="Bureaux">
        <Clock from={0} />
      </Sequence>
      <Sequence {...span('duels')} layout="none" name="Duels">
        <Duels from={0} />
      </Sequence>
      <Sequence {...span('police')} layout="none" name="Police">
        <Police from={0} />
      </Sequence>
      <Sequence {...span('fin')} layout="none" name="Fin">
        <Outro from={0} compact={withPresenter} />
      </Sequence>

      {/* Titres de scène */}
      <Sequence {...span('hook')} layout="none">
        <Headline from={4} eyebrow="Arménie · 29 novembre" title="Jour de vote dans 12 communes" size={64} />
      </Sequence>
      <Sequence {...span('carte')} layout="none">
        <Headline right={R} from={0} eyebrow="Élections locales" title={<>12 communes, de Noyemberyan à Kapan</>} size={62} />
      </Sequence>
      <Sequence {...span('bureaux')} layout="none">
        <Headline right={R} from={0} eyebrow="Scrutin" title="Ouverts de 8 h à 20 h" />
      </Sequence>
      <Sequence {...span('listes')} layout="none">
        <Headline right={R} from={0} eyebrow="Deux modes de scrutin" title="Des listes… ou des candidats" />
      </Sequence>
      <Sequence {...span('ecarts')} layout="none">
        <Headline right={R} from={0} eyebrow="Électeurs inscrits" title={<>Achtarak 49 000 · Metsadzor 73</>} size={60} />
      </Sequence>
      <Sequence {...span('contrat')} layout="none">
        <Headline right={R} from={0} eyebrow="Contrat civil" title="En lice partout, seul à Achtarak et Achotsk" size={56} />
      </Sequence>
      <Sequence {...span('duels')} layout="none">
        <Headline right={R} from={0} eyebrow="Duels serrés" title="Kapan, Sevan, Spitak, Noyemberyan" size={56} />
      </Sequence>
      <Sequence {...span('police')} layout="none">
        <Headline right={R} from={0} eyebrow="Incidents" title="Un cas transmis aux enquêteurs" size={62} />
      </Sequence>

      {withPresenter ? <PresenterTrack real={variant === 'reel'} /> : null}
      <Header variant={variant} />
      {/* Voile bas pour la lisibilité des sous-titres */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 520, background: 'linear-gradient(to top, rgba(16,15,13,0.95), rgba(16,15,13,0))', pointerEvents: 'none' }} />
      {f < E('police') ? <Captions /> : null}
    </AbsoluteFill>
  )
}

// La présentatrice : en grand à l'accroche et à la fin, en médaillon ailleurs.
const PresenterTrack: React.FC<{ real: boolean }> = ({ real }) => {
  const f = useCurrentFrame()
  const hookEnd = sceneEnd(idx('hook'))
  const finStart = sceneStart(idx('fin'))
  // 1 = plein cadre (accroche, fin), 0 = médaillon à droite du titre
  const big = f < hookEnd ? 1 - ramp(f, hookEnd - 10, hookEnd + 8) : ramp(f, finStart - 4, finStart + 14)
  const lerp = (a: number, b: number) => a + (b - a) * big
  const size = lerp(250, 640)
  const left = lerp(1080 - 250 - 50, (1080 - 640) / 2)
  const top = lerp(1238, 1240 - 640)
  const round = 1 - big
  return (
    <div style={{ position: 'absolute', left, top, width: size, height: size, borderRadius: Math.max(28, (size / 2) * round), overflow: 'hidden', background: `rgba(42,32,22,${round})`, boxShadow: `0 0 0 ${5 * round}px ${C.apricot}, 0 18px 40px rgba(0,0,0,${0.55 * round})` }}>
      {real ? (
        // Vidéo carrée de SadTalker : entière en grand, recadrée sur le visage en médaillon.
        <OffthreadVideo
          muted
          src={staticFile('actu/presenter-real.mp4')}
          style={{ position: 'absolute', width: size * lerp(2.3, 1), height: size * lerp(2.3, 1), left: size / 2 - size * lerp(2.3, 1) * 0.5, top: size / 2 - size * lerp(2.3, 1) * lerp(0.33, 0.5) }}
        />
      ) : (
        <Presenter size={size} />
      )}
    </div>
  )
}

export const actuDuration = () => TOTAL
