// Niveau sonore final d'une vidéo : −14 LUFS, crête vraie −1,5 dB (le mélange voix + musique dépassait 0 dBFS).
// Deux passes (mesure puis gain linéaire) : une seule passe de loudnorm pompe sur la musique. L'image est recopiée.
import { spawnSync } from 'node:child_process'
import { renameSync, rmSync } from 'node:fs'

const TARGET = 'I=-14:TP=-1.5:LRA=11'
const ff = (args) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-y', ...args], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`ffmpeg (son) : ${String(r.stderr).split('\n').slice(-3).join(' ')}`)
  return r.stderr
}
export function normalizeAudio(mp4) {
  const out = `${mp4}.tmp.mp4`
  try {
    const err = ff(['-i', mp4, '-af', `loudnorm=${TARGET}:print_format=json`, '-f', 'null', '-'])
    const m = JSON.parse(err.slice(err.lastIndexOf('{'), err.lastIndexOf('}') + 1))
    const af = `loudnorm=${TARGET}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`
    ff(['-i', mp4, '-c:v', 'copy', '-af', af, '-ar', '48000', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out])
    renameSync(out, mp4)
  } finally {
    rmSync(out, { force: true })
  }
}
