// Transcription Whisper (whisper.cpp) d'une voix 16 kHz mono, jetons horodatés.
// Installée HORS dépôt, dans <racine du dépôt>/../.cache-whisper : 1,7.6 + modèle
// `small`, téléchargés une seule fois (rien n'est retéléchargé s'ils sont là).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { downloadWhisperModel, installWhisperCpp, transcribe as whisperTranscribe, toCaptions } from '@remotion/install-whisper-cpp'

export const WHISPER_VERSION = '1.7.6'
export const WHISPER_MODEL = 'small'
export const WHISPER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../.cache-whisper')


// Sous Windows l'archive range les binaires dans build/bin/Release : le paquet
// les cherche dans build/bin, d'où la recopie.
function fixWindowsBin(dir) {
  if (process.platform !== 'win32') return
  const bin = path.join(dir, 'build', 'bin')
  const rel = path.join(bin, 'Release')
  if (fs.existsSync(path.join(bin, 'main.exe')) || !fs.existsSync(rel)) return
  for (const f of fs.readdirSync(rel)) fs.copyFileSync(path.join(rel, f), path.join(bin, f))
}

export async function transcribe(wav16kPath, lang, { dir = WHISPER_DIR } = {}) {
  const present = fs.existsSync(path.join(dir, 'build', 'bin'))
  if (!present) await installWhisperCpp({ to: dir, version: WHISPER_VERSION })
  fixWindowsBin(dir)
  await downloadWhisperModel({ model: WHISPER_MODEL, folder: dir })
  const out = await whisperTranscribe({
    model: WHISPER_MODEL,
    whisperPath: dir,
    whisperCppVersion: WHISPER_VERSION,
    inputPath: path.resolve(wav16kPath),
    tokenLevelTimestamps: true,
    language: lang,
  })
  return toCaptions({ whisperCppOutput: out }).captions
}
