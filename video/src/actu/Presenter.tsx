// ESSAI — présentatrice dessinée (prototype 2). La bouche suit l'enveloppe de
// la voix (envelope.json, 30 valeurs/s) ; clignements et mouvements de tête
// sont déterministes (fonction de l'image), donc identiques à chaque rendu.
import React from 'react'
import { useCurrentFrame } from 'remotion'
import { C } from '../brand'
import { ENV } from './data'

const SKIN = '#e2ad8c'
const SKIN_SHADE = '#c98f6f'
const HAIR = '#231915'
const HAIR_HI = '#3a2a22'
const LIP = '#b0505a'

const env = (f: number) => ENV[Math.max(0, Math.min(ENV.length - 1, f))] ?? 0
const opening = (f: number) => {
  const v = (env(f - 1) + 2 * env(f) + env(f + 1)) / 4
  return Math.max(0, Math.min(1, (v - 0.1) / 0.7))
}
// Clignement : ~toutes les 3 à 4 s, 5 images, rythme irrégulier.
const BLINKS = [40, 140, 236, 300, 410, 520, 600, 715, 830, 905, 1010, 1120, 1190, 1300, 1420, 1500, 1590]
const blink = (f: number) => {
  for (const b of BLINKS) {
    const d = f - b
    if (d >= 0 && d < 6) return [1, 0.5, 0.08, 0.08, 0.5, 1][d]
  }
  return 1
}

export const Presenter: React.FC<{ size: number }> = ({ size }) => {
  const f = useCurrentFrame()
  const o = opening(f)
  // Emphase : la voix monte nettement au-dessus de sa moyenne récente.
  let avg = 0
  for (let k = 1; k <= 20; k++) avg += env(f - k)
  avg /= 20
  const emph = Math.max(0, Math.min(1, (env(f) - avg) * 3))
  const tilt = 1.6 * Math.sin(f / 37) + 0.8 * Math.sin(f / 13) * o
  const nod = -4 * o + 1.5 * Math.sin(f / 23)
  const breath = 1 + 0.006 * Math.sin(f / 28)
  const lid = blink(f)
  const brow = -3 - 6 * emph
  const look = 3 * Math.sin(f / 71)
  const mouthH = 3 + 34 * o
  const mouthW = 30 - 5 * o
  return (
    <svg width={size} height={size} viewBox="0 0 600 600">
      {/* Buste */}
      <g transform={`translate(300 600) scale(${breath}) translate(-300 -600)`}>
        <path d="M60 600 C 80 470 190 436 300 436 C 410 436 520 470 540 600 Z" fill={C.apricotDeep} />
        <path d="M300 438 L 230 450 L 300 560 L 370 450 Z" fill={C.basalt} />
        <path d="M230 448 L 176 470 L 262 600 L 292 560 Z" fill={C.apricot} />
        <path d="M370 448 L 424 470 L 338 600 L 308 560 Z" fill={C.apricot} />
        <circle cx={300} cy={520} r={6} fill={C.cream} opacity={0.85} />
      </g>
      {/* Cou */}
      <path d="M262 360 L 262 450 Q 300 470 338 450 L 338 360 Z" fill={SKIN_SHADE} />
      {/* Tête */}
      <g transform={`rotate(${tilt} 300 430) translate(0 ${nod})`}>
        <path d="M178 250 C 160 120 250 80 305 82 C 380 84 445 130 428 260 L 438 420 C 410 440 380 420 372 380 L 228 380 C 220 420 190 440 165 420 Z" fill={HAIR} />
        <ellipse cx={196} cy={268} rx={14} ry={24} fill={SKIN_SHADE} />
        <ellipse cx={404} cy={268} rx={14} ry={24} fill={SKIN_SHADE} />
        <circle cx={198} cy={302} r={6} fill={C.apricot} />
        <circle cx={402} cy={302} r={6} fill={C.apricot} />
        <path d="M300 128 C 368 128 405 180 402 262 C 399 340 352 392 300 392 C 248 392 201 340 198 262 C 195 180 232 128 300 128 Z" fill={SKIN} />
        <ellipse cx={244} cy={300} rx={22} ry={12} fill="#e8907a" opacity={0.28} />
        <ellipse cx={356} cy={300} rx={22} ry={12} fill="#e8907a" opacity={0.28} />
        {/* Sourcils */}
        <path d={`M232 ${226 + brow} Q 258 ${214 + brow} 282 ${224 + brow}`} stroke={HAIR} strokeWidth={7} fill="none" strokeLinecap="round" />
        <path d={`M318 ${224 + brow} Q 342 ${214 + brow} 368 ${226 + brow}`} stroke={HAIR} strokeWidth={7} fill="none" strokeLinecap="round" />
        {/* Yeux */}
        {[258, 342].map((cx) => (
          <g key={cx} transform={`translate(${cx} 256) scale(1 ${lid})`}>
            <ellipse rx={19} ry={11} fill="#fbf6ee" />
            <circle cx={look} cy={0} r={9} fill="#4a2f22" />
            <circle cx={look} cy={0} r={4.5} fill="#120c09" />
            <circle cx={look + 3} cy={-3} r={2.4} fill="#fff" />
            <path d="M-21 -2 Q 0 -16 21 -2" stroke="#1b120e" strokeWidth={4} fill="none" strokeLinecap="round" />
          </g>
        ))}
        {/* Nez */}
        <path d="M302 268 Q 292 300 298 308 Q 306 312 314 306" stroke={SKIN_SHADE} strokeWidth={4} fill="none" strokeLinecap="round" />
        {/* Bouche */}
        <g transform="translate(300 340)">
          <path d={`M${-mouthW - 6} 0 Q 0 ${-8} ${mouthW + 6} 0 Q 0 ${mouthH + 10} ${-mouthW - 6} 0 Z`} fill={LIP} />
          <path d={`M${-mouthW} 1 Q 0 ${-3} ${mouthW} 1 Q 0 ${mouthH} ${-mouthW} 1 Z`} fill="#3a1418" />
          {o > 0.15 ? <path d={`M${-mouthW + 6} 2 Q 0 ${-1} ${mouthW - 6} 2 L ${mouthW - 9} ${2 + Math.min(7, mouthH * 0.25)} Q 0 ${4 + Math.min(7, mouthH * 0.25)} ${-mouthW + 9} ${2 + Math.min(7, mouthH * 0.25)} Z`} fill="#f4eee6" /> : null}
          <path d={`M${-mouthW - 6} 0 Q ${-mouthW / 2} -10 0 -5 Q ${mouthW / 2} -10 ${mouthW + 6} 0`} stroke="#8c3a44" strokeWidth={3} fill="none" strokeLinecap="round" />
        </g>
        {/* Mèche avant (raie sur le côté) */}
        <path d="M300 118 C 240 120 200 170 196 250 C 222 200 262 160 322 150 C 360 146 392 170 404 214 C 404 150 360 116 300 118 Z" fill={HAIR} />
        <path d="M250 140 C 290 128 330 130 360 150" stroke={HAIR_HI} strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.7} />
      </g>
    </svg>
  )
}
