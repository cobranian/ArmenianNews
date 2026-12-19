// ESSAI — vérification des voix hy/ru : carte fixe + sous-titres.
// `mode` : 'mot' (surlignage mot à mot, minutage Whisper) ou 'phrase' (groupe affiché, minutage par pauses).
import React from 'react'
import { AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Audio } from '@remotion/media'
import { Ararat, C, F } from '../brand'
import { MAP } from './data'
import hy from './words.hy.json'
import ru from './words.ru.json'

type W = { text: string; line: number; startMs: number; endMs: number }
const WORDS: Record<'hy' | 'ru', W[]> = { hy: hy as W[], ru: ru as W[] }
const pagesOf = (words: W[]) => {
  const pages: W[][] = []
  let cur: W[] = []
  words.forEach((w, i) => {
    if (cur.length && cur[0].line !== w.line) { pages.push(cur); cur = [] }
    cur.push(w)
    if (cur.length >= 5 || /[,.:…։՝]$/.test(w.text) || i === words.length - 1) { pages.push(cur); cur = [] }
  })
  return pages
}
export const voiceCheckDuration = (lang: 'hy' | 'ru') => Math.ceil((WORDS[lang].at(-1)!.endMs / 1000 + 1.5) * 30)

export const VoiceCheck: React.FC<{ lang: 'hy' | 'ru'; mode: 'mot' | 'phrase' }> = ({ lang, mode }) => {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const ms = (f / fps) * 1000
  const pages = pagesOf(WORDS[lang])
  const page = pages.find((p, i) => ms >= p[0].startMs - 60 && ms < (pages[i + 1]?.[0].startMs ?? p.at(-1)!.endMs + 500) - 60)
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 35%, #2a2016 0%, ${C.basalt} 62%)` }}>
      <Audio src={staticFile(`actu/voice/voice.${lang}.wav`)} />
      <div style={{ position: 'absolute', top: 72, left: 40, display: 'flex', alignItems: 'center', gap: 16 }}>
        <Ararat size={64} />
        <div style={{ fontFamily: F.serif, fontSize: 40, fontWeight: 700, color: C.cream }}>{lang === 'hy' ? 'Արմենիա Ինֆո' : 'Armenia News'}</div>
      </div>
      <svg width={1080} height={1000} style={{ position: 'absolute', top: 230 }} viewBox="-40 0 1080 1000">
        {MAP.neighbours.map((d, i) => <path key={i} d={d} fill="rgba(241,232,212,0.045)" stroke="rgba(241,232,212,0.16)" strokeWidth={1.4} />)}
        <path d={MAP.arm} fill="rgba(242,169,59,0.13)" stroke={C.apricot} strokeWidth={3.2} />
        <path d={MAP.sevan} fill="rgba(110,150,170,0.55)" />
      </svg>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 560, background: 'linear-gradient(to top, rgba(16,15,13,0.95), rgba(16,15,13,0))' }} />
      {page ? (
        <div style={{ position: 'absolute', left: 50, right: 50, top: 1480, textAlign: 'center', fontFamily: F.sans, fontWeight: 800, fontSize: 60, lineHeight: 1.2, textShadow: '0 4px 18px rgba(0,0,0,0.65)' }}>
          {page.map((w, i) => {
            const on = ms >= w.startMs - 40
            const now = mode === 'mot' && on && ms < w.endMs - 40
            const color = mode === 'phrase' ? C.cream : now ? C.basalt : on ? C.cream : 'rgba(241,232,212,0.45)'
            return <span key={i} style={{ color, background: now ? C.apricot : 'transparent', borderRadius: 10, padding: '0 10px', margin: '0 -2px' }}>{w.text}</span>
          })}
        </div>
      ) : null}
    </AbsoluteFill>
  )
}
