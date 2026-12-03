// « L'actualité en vidéo » : un sujet, piloté par ses données (dossier `dir` sous public/ :
// fiche.json, script.<lang>.json, words.<lang>.json, voice.<lang>.mp3, photos/).
// Mise en page du prototype « illustre », en 1080 × 1920 ; le rendu passe --scale=0.6667.
import React, { useMemo } from 'react'
import { AbsoluteFill, CalculateMetadataFunction, interpolate, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { Audio } from '@remotion/media'
import { C } from '../brand'
import { ActuProps, FPS, loadActu, sceneStarts, totalFrames } from './data'
import { Backdrop } from './Backdrop'
import { Chart } from './Chart'
import { Hero, bodyShift } from './Hero'
import { Captions, Header, Headline, Outro, Veil, captionPages, clamp, creditLines, ramp } from './Frame'
import { makeAt } from './templates/common'
import { Compare } from './templates/Compare'
import { KeyNumber } from './templates/KeyNumber'
import { Locator } from './templates/Locator'
import { MapScene } from './templates/MapScene'
import { Quote } from './templates/Quote'
import { Photos, scenePhotos } from './templates/Photos'
import { Tally } from './templates/Tally'

export const ACTU_DEFAULT: ActuProps = { dir: 'actu-fixtures/elections', lang: 'fr', captions: 'mot' }

// Les données sont lues une fois, ici, puis passées en props : la durée en dépend
// (fin du dernier mot + 3 s).
export const calculateActuMetadata: CalculateMetadataFunction<ActuProps> = async ({ props }) => {
  const data = props.data ?? (await loadActu(props.dir, props.lang))
  return { durationInFrames: totalFrames(data.words), fps: FPS, props: { ...props, data } }
}

const FADE = 8 // fondu enchaîné entre deux scènes

const SceneBody: React.FC<{ index: number; props: Required<ActuProps>; start: number }> = ({ index, props, start }) => {
  const { fiche, script, words } = props.data
  const scene = fiche.scenes[index]
  const line = script.scenes[index] ?? { spoken: '', eyebrow: '', title: '', labels: [] }
  const common = { line, fiche, lang: props.lang, dir: props.dir, at: makeAt(words, index, start), backdrop: Boolean(fiche.hero?.[index] || fiche.archive?.[index] || fiche.backdrops?.[index]) && !props.noBackdrops }
  switch (scene.template) {
    case 'keyNumber':
      return <KeyNumber {...common} scene={scene} />
    case 'map':
      return <MapScene {...common} scene={scene} />
    case 'locator':
      return <Locator {...common} scene={scene} />
    case 'quote':
      return <Quote {...common} scene={scene} />
    case 'photos':
      return <Photos {...common} scene={scene} />
    case 'portrait': // la photo d'une personne : une carte photo, rangée sous son nom (fiche.photos[].place)
      return <Photos {...common} portrait scene={{ template: 'photos', places: [scene.person], factIds: scene.factIds }} />
    case 'tally':
      return <Tally {...common} scene={scene} />
    case 'compare':
      return <Compare {...common} scene={scene} />
    default:
      return null
  }
}

// Fondu d'entrée et de sortie d'une scène (la suivante entre pendant que celle-ci sort).
const Fade: React.FC<{ dur: number; children: React.ReactNode }> = ({ dur, children }) => {
  const f = useCurrentFrame()
  return <AbsoluteFill style={{ opacity: ramp(f, 0, FADE) * (1 - ramp(f, dur, dur + FADE)) }}>{children}</AbsoluteFill>
}

export const ActuSujet: React.FC<ActuProps> = (props) => {
  const f = useCurrentFrame()
  const { data } = props
  const pages = useMemo(() => (data ? captionPages(data.words) : []), [data])
  if (!data) return <AbsoluteFill style={{ background: C.basalt }} />
  const { fiche, script, words } = data
  const n = fiche.scenes.length
  const starts = sceneStarts(words, n)
  const total = totalFrames(words)
  const end = (i: number) => starts[i + 1] ?? total
  const full = props as Required<ActuProps>
  const photosUsed = fiche.scenes.flatMap((s) => (s.template === 'photos' ? scenePhotos(fiche, s.places) : s.template === 'portrait' ? scenePhotos(fiche, [s.person]) : []))
  const archive = props.noBackdrops ? [] : (fiche.archive ?? [])
  const hero = props.noBackdrops ? [] : (fiche.hero ?? [])
  // Une vraie photo passe avant un graphique, un graphique avant un dessin.
  const charts = (fiche.charts ?? []).map((c, i) => (hero[i] ? null : c))
  const showBackdrops = Boolean(fiche.backdrops?.some(Boolean)) && !props.noBackdrops
  const credits = creditLines(fiche, photosUsed, showBackdrops, [...archive.filter((a, i): a is NonNullable<typeof a> => Boolean(a) && !hero[i]), ...hero.flatMap((h) => h ?? [])])
  // Scène « photos » sans lieu ni image d'aucune sorte : le titre, seul, tient l'écran.
  const bare = (i: number) => {
    const s = fiche.scenes[i]
    return s.template === 'photos' && !(s.places ?? []).length && !hero[i] && !charts[i] && !archive[i] && !(showBackdrops && fiche.backdrops?.[i])
  }
  // Fond : basalte, halo abricot qui dérive lentement.
  const gx = 50 + 18 * Math.sin(f / 90)
  const gy = 35 + 10 * Math.cos(f / 120)
  const lastEnd = Math.round((words[words.length - 1].endMs / 1000) * FPS)
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at ${gx}% ${gy}%, #4a3822 0%, #1d1915 66%)` }}>
      <Audio src={staticFile(`${props.dir}/voice.${props.lang}.mp3`)} />
      <Audio
        src={staticFile(fiche.music?.file ?? 'music/vadim-makes-sound-atlas-armenia.mp3')}
        volume={(fr) => interpolate(fr, [0, 15, lastEnd, lastEnd + 45, total - 8, total], [0, 0.07, 0.07, 0.22, 0.22, 0], clamp)}
      />
      {showBackdrops || archive.some(Boolean) ? (
        <Backdrop templates={fiche.scenes.map((x) => x.template)} files={props.noBackdrops ? [] : (fiche.backdrops ?? []).map((b, i) => (hero[i] || charts[i] ? null : b))} archive={archive.map((x, i) => (hero[i] ? null : x))} dir={props.dir} lang={props.lang} starts={starts.slice(0, n)} ends={starts.slice(0, n).map((_, i) => end(i))} />
      ) : null}
      <Hero hero={hero} templates={fiche.scenes.map((s) => s.template)} dir={props.dir} starts={starts.slice(0, n)} ends={starts.slice(0, n).map((_, i) => end(i))} />
      {fiche.scenes.map((s, i) => (
        <Sequence key={i} from={starts[i]} durationInFrames={Math.max(1, end(i) - starts[i] + FADE)} layout="none" name={`${i + 1} · ${s.template}`}>
          <Fade dur={end(i) - starts[i]}>
            {/* Ombre portée : le texte reste lisible sur une photo ou un dessin clair. */}
            <AbsoluteFill style={hero[i] || charts[i] || (showBackdrops && fiche.backdrops?.[i]) ? { translate: `0 ${bodyShift(s.template)}px` } : archive[i] || showBackdrops ? { textShadow: '0 2px 18px rgba(16,15,13,0.85), 0 0 3px rgba(16,15,13,0.7)' } : undefined}>
              <SceneBody index={i} props={full} start={starts[i]} />
            </AbsoluteFill>
            {charts[i] ? <Chart chart={charts[i]} template={s.template} /> : null}
          </Fade>
        </Sequence>
      ))}
      <Sequence from={starts[n]} durationInFrames={Math.max(1, total - starts[n])} layout="none" name="Générique">
        <Outro kicker={script.outro.kicker} lang={props.lang} credits={credits} />
      </Sequence>
      {fiche.scenes.map((_, i) =>
        script.scenes[i] ? (
          <Sequence key={i} from={starts[i]} durationInFrames={Math.max(1, end(i) - starts[i])} layout="none" name={`Titre ${i + 1}`}>
            <Headline eyebrow={script.scenes[i].eyebrow} title={script.scenes[i].title} lang={props.lang} alone={bare(i)} />
          </Sequence>
        ) : null,
      )}
      <Header lang={props.lang} date={fiche.date} starts={starts} total={total} />
      <Veil />
      <Captions pages={pages} mode={props.captions} lang={props.lang} />
    </AbsoluteFill>
  )
}
