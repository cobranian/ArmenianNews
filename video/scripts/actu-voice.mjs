// Voix d'un sujet de l'actualité en vidéo : une requête Gemini TTS par sujet et par langue,
// puis le minutage des mots pour les sous-titres.
//   node video/scripts/actu-voice.mjs <dossier-du-sujet> <lang>
// Écrit voice.<lang>.mp3 (loudnorm I=-16 TP=-1.5, 48 kHz, libmp3lame 192k) et
// words.<lang>.json ({ text, scene, startMs, endMs }) dans le dossier du sujet.
// Le wav de Gemini et le wav 16 kHz de Whisper ne sont que des intermédiaires (dossier temporaire).
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { synthesize } from './tts.mjs'
import { VOICES } from './voices.mjs'
import { alignByPauses, alignChars, parseSilences } from './actu-timing.mjs'
import { transcribe } from './whisper.mjs'
import { RATE, spokenLength } from '../../scripts/lib/actu-script.mjs'
import { subjectProblems } from './actu-check.mjs'

export const NEWS_STYLE = 'professional TV news anchor, confident and warm, crisp diction, brisk lively pace, slight emphasis on numbers'
export const TOLERANCE = 0.15
const DEFAULT_RATE = 15.5

/** Les phrases à dire : une par scène, puis la phrase de fin. */
export function spokenLines(script) {
  const lines = [...(script.scenes ?? []).map((s) => s.spoken), script.outro?.spoken]
  if (lines.some((l) => typeof l !== 'string' || !l.trim())) throw new Error('voix : une scène ou la fin n\'a pas de « spoken »')
  return lines
}

export const expectedSeconds = (lines, lang) => spokenLength(lines.join(' '), lang) / (RATE[lang] ?? DEFAULT_RATE)
export const withinRange = (actual, expected) => Math.abs(actual - expected) <= TOLERANCE * expected
export const roundWords = (words) => words.map((w) => ({ ...w, startMs: Math.round(w.startMs), endMs: Math.round(w.endMs) }))

// ffmpeg : renvoie son stderr (silencedetect y écrit).
const runFfmpeg = (args) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-y', ...args], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`ffmpeg : ${String(r.stderr).split('\n').slice(-4).join(' ')}`)
  return r.stderr
}
const probeSeconds = (file) =>
  +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim()

/** → { voice, words, model, seconds, expected } ; ou { refused: true, … } sans rien laisser sur disque. */
export async function voiceFor(dir, lang, deps = {}) {
  const { synth = synthesize, transcribeFn = transcribe, ffmpeg = runFfmpeg, probe = probeSeconds, log = console.log, gate = subjectProblems } = deps
  const key = basename(resolve(dir))
  // Les gardes de contenu d'abord : pas une requête TTS pour un sujet qui ne passerait plus.
  const gated = gate(dir, lang)
  if (gated.length) {
    log(`✗ actu-video/${lang} : ${key} — ${gated.join(' ; ')}`)
    return { refused: true, problems: gated }
  }
  const script = JSON.parse(readFileSync(join(dir, `script.${lang}.json`), 'utf8'))
  const lines = spokenLines(script)
  const voiceName = VOICES[lang]?.female
  if (!voiceName) throw new Error(`voix : pas de voix pour « ${lang} »`)

  const mp3 = join(dir, `voice.${lang}.mp3`)
  const jsonOut = join(dir, `words.${lang}.json`)
  const tmp = join(tmpdir(), `actu-voice-${process.pid}-${lang}-${Date.now()}`)
  mkdirSync(tmp, { recursive: true })
  const raw = join(tmp, 'raw.wav'), wav16 = join(tmp, '16k.wav')
  const clean = () => { rmSync(mp3, { force: true }); rmSync(jsonOut, { force: true }) }
  try {
    const { wav, model } = await synth({ text: lines.join('\n'), voice: voiceName, style: NEWS_STYLE })
    writeFileSync(raw, wav)
    ffmpeg(['-i', raw, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '192k', mp3])
    const seconds = probe(mp3)
    const expected = expectedSeconds(lines, lang)
    if (!withinRange(seconds, expected)) {
      clean()
      log(`✗ actu-video/${lang} : ${key} — voix ${seconds.toFixed(1)} s, attendu ~${expected.toFixed(1)} s`)
      return { refused: true, seconds, expected, model }
    }
    let words
    if (lang === 'hy') {
      const err = ffmpeg(['-i', mp3, '-af', 'silencedetect=noise=-35dB:d=0.25', '-f', 'null', '-'])
      words = alignByPauses(lines, parseSilences(err), seconds)
    } else {
      ffmpeg(['-i', mp3, '-ar', '16000', '-ac', '1', wav16])
      words = alignChars(lines, await transcribeFn(wav16, lang))
    }
    words = roundWords(words)
    writeFileSync(jsonOut, JSON.stringify(words, null, 2) + '\n')
    return { voice: mp3, wav: mp3, words, model, seconds, expected }
  } catch (e) {
    clean()
    throw e
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

function loadKey() {
  if (process.env.GEMINI_API_KEY) return
  const env = fileURLToPath(new URL('../../.env', import.meta.url))
  if (existsSync(env)) process.loadEnvFile(env)
}

async function main() {
  const [dir, lang] = process.argv.slice(2)
  if (!dir || !lang) { console.error('usage : node video/scripts/actu-voice.mjs <dossier-du-sujet> <lang>'); process.exitCode = 2; return }
  loadKey()
  if (!process.env.GEMINI_API_KEY) { console.error('voix : GEMINI_API_KEY absente'); process.exitCode = 1; return }
  try {
    const r = await voiceFor(dir, lang)
    if (r.refused) { process.exitCode = 1; return }
    console.log(`${basename(resolve(dir))}/${lang} : ${r.model}, ${r.seconds.toFixed(1)} s (attendu ~${r.expected.toFixed(1)} s), ${r.words.length} mots`)
  } catch (e) {
    console.error(`ÉCHEC actu-voice ${lang} : ${e.message}`)
    process.exitCode = 1
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
