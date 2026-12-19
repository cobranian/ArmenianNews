import path from 'node:path'
import fs from 'node:fs'
import { downloadWhisperModel, installWhisperCpp, transcribe, toCaptions } from '@remotion/install-whisper-cpp'
const to = path.join('C:/Users/nareg/Documents/Claude code/.cache-whisper')
const version = '1.7.6'
await installWhisperCpp({ to, version })
await downloadWhisperModel({ model: 'small', folder: to })
const out = await transcribe({ model: 'small', whisperPath: to, whisperCppVersion: version, inputPath: path.resolve(process.argv[2]), tokenLevelTimestamps: true, language: process.argv[4] || 'fr' })
const { captions } = toCaptions({ whisperCppOutput: out })
fs.writeFileSync(process.argv[3], JSON.stringify(captions, null, 1))
console.log(captions.length, 'mots;', captions.slice(0, 12).map((c) => c.text + '@' + c.startMs).join(' '))
