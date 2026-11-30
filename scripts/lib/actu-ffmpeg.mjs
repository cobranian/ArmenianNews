// Conversion locale d'une vidéo d'archive en mp4 (ffmpeg du poste ; jamais en CI pour l'instant).
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

const run = promisify(execFile)

/** Vidéo brute (webm, ogv, mp4) → { buffer, durationSec } en mp4 (`width` px de large), sans son, `sec` secondes au plus. */
export async function toMp4(raw, sec, width = 720) {
  const dir = await mkdtemp(path.join(tmpdir(), 'actu-archive-'))
  const input = path.join(dir, 'in')
  const output = path.join(dir, 'out.mp4')
  try {
    await writeFile(input, raw)
    await run('ffmpeg', ['-v', 'error', '-y', '-t', String(sec), '-i', input, '-an', '-vf', `scale=${width}:-2`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', output], { timeout: 300000 })
    const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', output])
    const durationSec = Number(stdout.trim())
    if (!(durationSec > 1)) return null
    return { buffer: await readFile(output), durationSec }
  } catch {
    return null
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

/** Image réduite à 512 px de large (JPEG), pour le contrôle visuel ; null si illisible. */
export async function shrinkJpeg(buffer) {
  const dir = await mkdtemp(path.join(tmpdir(), 'actu-vision-'))
  try {
    await writeFile(path.join(dir, 'in'), buffer)
    await run('ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, 'in'), '-vf', 'scale=512:-2', '-frames:v', '1', '-q:v', '6', path.join(dir, 'out.jpg')], { timeout: 60000 })
    return await readFile(path.join(dir, 'out.jpg'))
  } catch {
    return null
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

/** Planche 2 × 2 de 4 images prises au fil d'une vidéo (JPEG), pour le contrôle visuel ; null si illisible. */
export async function sheetJpeg(buffer, durationSec) {
  const dir = await mkdtemp(path.join(tmpdir(), 'actu-planche-'))
  try {
    await writeFile(path.join(dir, 'in.mp4'), buffer)
    await run('ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, 'in.mp4'), '-vf', `fps=${4 / durationSec},scale=400:-2,tile=2x2`, '-frames:v', '1', '-q:v', '5', path.join(dir, 'out.jpg')], { timeout: 60000 })
    return await readFile(path.join(dir, 'out.jpg'))
  } catch {
    return null
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
