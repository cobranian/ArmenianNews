// Contrôle d'un MP4 d'actualité rendu : parties pures (testées) + sondes ffprobe / volumedetect.
import { spawnSync } from 'node:child_process'

export const DURATION_TOLERANCE_S = 2
export const MIN_MEAN_DB = -30

/** Problèmes (français, vide = sain) d'après les mesures d'un MP4. Pur. */
export function checkMedia({ duration, hasAudio, meanVolumeDb }, expectedS) {
  const problems = []
  if (!Number.isFinite(duration) || Math.abs(duration - expectedS) > DURATION_TOLERANCE_S)
    problems.push(`durée ${Number.isFinite(duration) ? duration.toFixed(1) : '?'} s au lieu de ${expectedS.toFixed(1)} s ± ${DURATION_TOLERANCE_S}`)
  if (!hasAudio) problems.push('pas de piste audio')
  else if (typeof meanVolumeDb !== 'number' || meanVolumeDb < MIN_MEAN_DB)
    problems.push(`volume moyen ${meanVolumeDb ?? '?'} dB (minimum ${MIN_MEAN_DB} dB)`)
  return problems
}

/** Sortie JSON de `ffprobe -show_streams -show_format`. */
export function parseProbe(stdout) {
  const j = JSON.parse(stdout)
  const v = (j.streams ?? []).find((s) => s.codec_type === 'video')
  return {
    duration: Number(j.format?.duration),
    hasAudio: (j.streams ?? []).some((s) => s.codec_type === 'audio'),
    width: v?.width ?? null,
    height: v?.height ?? null,
  }
}

/** stderr de `ffmpeg -af volumedetect` → mean_volume en dB, ou null. */
export function parseMeanVolume(stderr) {
  const m = /mean_volume:\s*(-?[\d.]+|-inf)\s*dB/.exec(stderr)
  if (!m) return null
  return m[1] === '-inf' ? -Infinity : Number(m[1])
}

/** Mesure un MP4 (ffprobe + volumedetect). */
export function probeMedia(file) {
  const p = spawnSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', file], { encoding: 'utf8' })
  if (p.status !== 0) throw new Error(`ffprobe : ${String(p.stderr).slice(-200)}`)
  const info = parseProbe(p.stdout)
  let meanVolumeDb = null
  if (info.hasAudio) {
    const v = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-vn', '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' })
    meanVolumeDb = parseMeanVolume(String(v.stderr))
  }
  return { ...info, meanVolumeDb }
}
