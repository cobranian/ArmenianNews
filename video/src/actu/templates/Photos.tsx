// Gabarit « photos » : une carte Wikimedia Commons par lieu qui en a une (grille de 1, 2,
// 3 ou 4), le crédit sous le nom ; les lieux sans photo deviennent des étiquettes.
// Chaque carte entre quand son lieu est nommé (à défaut, l'une après l'autre).
import React from 'react'
import { AbsoluteFill, Img, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { C, F } from '../../brand'
import { Fiche, FichePhoto, FicheScene, findPlace, placeLabel } from '../data'
import { STAGE, ramp } from '../Frame'
import { TemplateProps } from './common'

/** Les photos qu'une scène montre : au plus 4, dans l'ordre de ses lieux. */
export const scenePhotos = (fiche: Fiche, places?: string[]): FichePhoto[] =>
  (places ?? [])
    // Sans auteur ou sans licence, une photo n'est pas montrée du tout (R11) : ni carte, ni crédit.
    .map((p) => fiche.photos?.find((x) => x.place === p && x.src && x.author?.trim() && x.license?.trim()))
    .filter((x): x is FichePhoto => Boolean(x))
    .slice(0, 4)

// Boîtes (x, y, l, h) dans la zone d'image, selon le nombre de cartes.
const W = 960
const PORTRAIT: [number, number, number, number] = [180, 20, 720, 960] // carte 3:4, comme les photos officielles
const layout = (n: number): [number, number, number, number][] => {
  if (n === 1) return [[60, 60, W, 760]]
  if (n === 2) return [[60, 30, W, 430], [60, 490, W, 430]]
  const t: [number, number, number, number][] = [[60, 40, 470, 430], [550, 40, 470, 430]]
  return n === 3 ? [...t, [305, 490, 470, 430]] : [...t, [60, 490, 470, 430], [550, 490, 470, 430]]
}

export const Photos: React.FC<TemplateProps<Extract<FicheScene, { template: 'photos' }>> & { portrait?: boolean }> = ({ scene, fiche, lang, dir, at, backdrop, portrait = false }) => {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const photos = scenePhotos(fiche, scene.places ?? [])
  const boxes = portrait ? [PORTRAIT] : layout(photos.length)
  // Scène sans photo, mais avec un fond illustré : le fond fait la scène, le titre suffit.
  if (!photos.length && backdrop) return null
  const without = (scene.places ?? []).filter((p) => !photos.some((x) => x.place === p))
  const enter = (name: string, i: number) => {
    const label = placeLabel(findPlace(fiche, name), name, lang)
    return Math.max(2, Math.min(at(label) ?? Infinity, at(name) ?? Infinity, 8 + i * 14) - 4)
  }
  return (
    <AbsoluteFill>
      {photos.map((p, i) => {
        const [x, y, w, h] = boxes[i]
        const from = enter(p.place, i)
        const s = spring({ frame: f - from, fps, config: { damping: 16, stiffness: 140 } })
        const z = 1.04 + 0.08 * ramp(f, from, from + 200)
        const big = w > 600
        return (
          <div
            key={p.src}
            style={{
              position: 'absolute',
              left: x,
              top: STAGE.top + y,
              width: w,
              height: h,
              borderRadius: 20,
              overflow: 'hidden',
              opacity: s,
              scale: `${0.85 + 0.15 * s}`,
              boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
              border: `2px solid rgba(242,169,59,${0.5 * s})`,
            }}
          >
            <Img src={staticFile(`${dir}/${p.src}`)} style={{ width: '100%', height: '100%', objectFit: 'cover', ...(portrait ? { objectPosition: '50% 12%', transformOrigin: '50% 12%' } : {}), scale: `${z}` }} />
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(16,15,13,0.92) 0%, rgba(16,15,13,0) 50%)' }} />
            <div style={{ position: 'absolute', left: 24, right: 20, bottom: big ? 52 : 40, fontFamily: F.serif, fontWeight: 750, fontSize: big ? 64 : 46, color: C.cream, lineHeight: 1 }}>
              {placeLabel(findPlace(fiche, p.place), p.place, lang)}
            </div>
            <div style={{ position: 'absolute', left: 24, right: 20, bottom: 12, fontFamily: F.sans, fontSize: big ? 20 : 16, color: 'rgba(241,232,212,0.75)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {p.author} · {p.license} · Wikimedia Commons
            </div>
          </div>
        )
      })}
      {without.length ? (
        <div
          style={{
            position: 'absolute',
            left: 60,
            right: 60,
            top: STAGE.top + (photos.length ? (photos.length === 1 ? 850 : 950) : 300),
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 16,
          }}
        >
          {without.map((name, i) => {
            const s = spring({ frame: f - enter(name, photos.length + i), fps, config: { damping: 16 } })
            return (
              <div
                key={name}
                style={{
                  fontFamily: photos.length ? F.mono : F.serif,
                  fontWeight: 700,
                  fontSize: photos.length ? 30 : 72,
                  letterSpacing: photos.length ? 3 : -1,
                  color: C.cream,
                  background: 'rgba(16,15,13,0.85)',
                  border: `1px solid ${C.apricotDeep}`,
                  borderRadius: 12,
                  padding: photos.length ? '10px 24px' : '18px 40px',
                  opacity: s,
                  scale: `${0.9 + 0.1 * s}`,
                }}
              >
                {placeLabel(findPlace(fiche, name), name, lang)}
              </div>
            )
          })}
        </div>
      ) : null}
    </AbsoluteFill>
  )
}
