// L'habillage commun des sujets : en-tête et progression, titre de scène, sous-titres,
// voile bas et générique. Mise en page du prototype « illustre » (1080 × 1920).
import React from 'react'
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { Ararat, C, F } from '../brand'
import { BRAND, Captions as CaptionMode, Fiche, Word, creditDate, headerDate, prettyText, sourceName, SITE } from './data'

export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
export const ease = Easing.bezier(0.16, 1, 0.3, 1)
// Plage vide ou inversée : marche franche plutôt qu'une exception d'interpolate.
export const ramp = (f: number, a: number, b: number) => (b <= a ? (f >= a ? 1 : 0) : interpolate(f, [a, b], [0, 1], { ...clamp, easing: ease }))

// Zone d'image : sous l'en-tête, au-dessus du titre de scène et des sous-titres.
export const STAGE = { top: 190, h: 1040 }

// ───────────────────────── En-tête et progression ─────────────────────────
export const Header: React.FC<{ lang: string; date: string; starts: number[]; total: number }> = ({ lang, date, starts, total }) => {
  const f = useCurrentFrame()
  return (
    <>
      <div style={{ position: 'absolute', top: 34, left: 40, right: 40, display: 'flex', gap: 8 }}>
        {starts.map((a, i) => {
          const b = starts[i + 1] ?? total
          return (
            <div key={i} style={{ flex: Math.max(1, b - a), height: 7, borderRadius: 4, background: 'rgba(241,232,212,0.18)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${ramp(f, a, b) * 100}%`, background: C.apricot, borderRadius: 4 }} />
            </div>
          )
        })}
      </div>
      <div style={{ position: 'absolute', top: 72, left: 40, right: 40, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Ararat size={64} />
          <div>
            <div style={{ fontFamily: F.serif, fontSize: 40, fontWeight: 700, color: C.cream, lineHeight: 1 }}>{BRAND[lang] ?? BRAND.fr}</div>
            <div style={{ fontFamily: F.mono, fontSize: 21, letterSpacing: 3, color: C.apricot, marginTop: 6 }}>L&apos;ACTUALITÉ EN VIDÉO</div>
          </div>
        </div>
        <div style={{ textAlign: 'right', fontFamily: F.mono, fontSize: 21, letterSpacing: 2, color: C.muted, lineHeight: 1.5 }}>
          <div>{headerDate(date)}</div>
          <div style={{ color: C.cream }}>VOIX DE SYNTHÈSE</div>
        </div>
      </div>
    </>
  )
}

// ───────────────────────── Titre de scène (bas) ─────────────────────────
// Taille selon la longueur : jamais plus de trois lignes au-dessus des sous-titres.
const titleSize = (s: string) => (s.length <= 30 ? 68 : s.length <= 44 ? 60 : 54)
export const Headline: React.FC<{ eyebrow: string; title: string; lang: string; alone?: boolean }> = ({ eyebrow, title, lang, alone = false }) => {
  const f = useCurrentFrame()
  const t = ramp(f, 4, 18)
  const text = prettyText(title, lang)
  return (
    <div style={{ position: 'absolute', left: 60, right: 60, top: alone ? 620 : 1250, opacity: t, translate: `0 ${(1 - t) * 30}px` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ width: 46, height: 6, background: C.apricot, borderRadius: 3, scale: `${t} 1`, transformOrigin: 'left' }} />
        <div style={{ fontFamily: F.mono, fontSize: 26, letterSpacing: 4, color: C.apricot, textTransform: 'uppercase' }}>{prettyText(eyebrow, lang)}</div>
      </div>
      <div style={{ fontFamily: F.serif, fontSize: titleSize(text) * (alone ? 1.75 : 1), fontWeight: 650, color: C.cream, lineHeight: 1.05, marginTop: alone ? 34 : 14, letterSpacing: -1 }}>{text}</div>
    </div>
  )
}

// ───────────────────────── Sous-titres ─────────────────────────
type Page = { words: Word[]; start: number; end: number }
// Une page s'arrête au changement de phrase, tous les 5 mots, ou après , . : … ։ ՝
export const captionPages = (words: Word[]): Page[] => {
  const pages: Page[] = []
  let cur: Word[] = []
  const flush = () => {
    if (cur.length) pages.push({ words: cur, start: cur[0].startMs, end: cur[cur.length - 1].endMs })
    cur = []
  }
  words.forEach((w, i) => {
    if (cur.length && cur[0].scene !== w.scene) flush()
    cur.push(w)
    if (cur.length >= 5 || /[,.:…։՝]["»”)]?$/.test(w.text) || !words[i + 1]) flush()
  })
  return pages
}

export const Captions: React.FC<{ pages: Page[]; mode: CaptionMode; lang: string }> = ({ pages, mode, lang }) => {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const ms = (f / fps) * 1000
  const page = pages.find((p, i) => ms >= p.start - 60 && ms < (pages[i + 1]?.start ?? p.end + 500) - 60)
  if (!page) return null
  const pf = Math.round((page.start / 1000) * fps)
  const pop = spring({ frame: f - pf + 2, fps, config: { damping: 18, stiffness: 220 } })
  return (
    <div style={{ position: 'absolute', left: 50, right: 50, top: 1560, display: 'flex', justifyContent: 'center' }}>
      <div style={{ fontFamily: F.sans, fontWeight: 800, fontSize: 60, lineHeight: 1.18, textAlign: 'center', scale: `${0.94 + 0.06 * pop}`, textShadow: '0 4px 18px rgba(0,0,0,0.65)' }}>
        {page.words.map((w, i) => {
          const on = mode === 'groupe' || ms >= w.startMs - 40
          const now = mode === 'mot' && on && ms < w.endMs - 40
          return (
            <React.Fragment key={i}>
              {i > 0 ? ' ' : null}
              <span style={{ color: now ? C.basalt : on ? C.cream : 'rgba(241,232,212,0.45)', background: now ? C.apricot : 'transparent', borderRadius: 10, padding: '0 10px', margin: '0 -10px' }}>
                {prettyText(w.text, lang)}
              </span>
            </React.Fragment>
          )
        })}
      </div>
    </div>
  )
}

// ───────────────────────── Voile bas (lisibilité des sous-titres) ─────────────────────────
export const Veil: React.FC = () => (
  <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 520, background: 'linear-gradient(to top, rgba(16,15,13,0.95), rgba(16,15,13,0))', pointerEvents: 'none' }} />
)

// ───────────────────────── Générique ─────────────────────────
export const creditLines = (fiche: Fiche, photosUsed: { author?: string; license?: string }[], backdropsUsed = false, archiveUsed: { author?: string; license?: string; source?: string; illustration?: boolean }[] = []): string[] => {
  const sources = [...new Set(fiche.sources.map((s) => sourceName(s.source)))]
  const lines = [`Sources : ${sources.join(', ')} · ${creditDate(fiche.date)}`]
  // Auteur et licence de chaque photo sont à l'écran avec elle ; le détail (liens, carte, musique) est dans
  // credits.<lang>.txt, à mettre en description. La mention de l'IA reste : aucun humain ne relit avant publication.
  const from = [...new Set([...photosUsed.map(() => 'Wikimedia Commons'), ...archiveUsed.map((a) => a.source ?? 'Wikimedia Commons')])]
  if (from.length) lines.push(`Photos ${archiveUsed.some((a) => a.illustration) ? 'd’archive et d’illustration' : 'd’archive'} : ${from.join(', ')}, auteurs cités à l’écran`)
  lines.push('Vidéo réalisée avec l’aide de l’IA' + (backdropsUsed ? ' (voix et dessins)' : ' (voix)'))
  return lines
}

export const Outro: React.FC<{ kicker: string; lang: string; credits: string[] }> = ({ kicker, lang, credits }) => {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = spring({ frame: f, fps, config: { damping: 16 } })
  const site = SITE[lang] ?? SITE.fr
  return (
    <>
      <div style={{ position: 'absolute', top: STAGE.top + 120, left: 60, right: 60, display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: t, scale: `${0.9 + 0.1 * t}`, transformOrigin: 'top' }}>
        <Ararat size={180} />
        <div style={{ fontFamily: F.mono, fontSize: 30, letterSpacing: 4, color: C.apricot, marginTop: 30, textAlign: 'center', textTransform: 'uppercase' }}>{prettyText(kicker, lang)}</div>
        <div style={{ fontFamily: F.serif, fontWeight: 700, fontSize: 88, color: C.cream, marginTop: 20, textAlign: 'center', lineHeight: 1.05 }}>
          {site.more}
          <br />
          <span style={{ color: C.apricotBright }}>{site.url}</span>
        </div>
      </div>
      <div style={{ position: 'absolute', top: 1000, left: 70, right: 70, fontFamily: F.sans, fontSize: 24, lineHeight: 1.6, color: C.muted, textAlign: 'center', opacity: ramp(f, 20, 35) }}>
        {credits.map((c, i) => (
          <div key={i} style={i === 0 ? { color: C.cream } : undefined}>
            {c}
          </div>
        ))}
      </div>
    </>
  )
}
