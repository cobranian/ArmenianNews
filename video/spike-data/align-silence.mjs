// Minutage sans transcription : pauses de la voix (ffmpeg silencedetect) ↔ phrases du texte,
// puis mots répartis dans chaque phrase selon leur longueur (pauses internes aux virgules).
import fs from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
const [, , scriptPath, wavPath, outPath] = process.argv
const txt = String(spawnSync('ffmpeg', ['-hide_banner', '-i', wavPath, '-af', 'silencedetect=noise=-38dB:d=0.18', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)

const dur = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wavPath]).toString()
const sil = []
for (const m of txt.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)) sil.push([+m[1], +m[2]])
// Parole = complément des silences.
const speechStart = sil.length && sil[0][0] < 0.05 ? sil[0][1] : 0
const speechEnd = sil.length && sil.at(-1)[1] > dur - 0.05 ? sil.at(-1)[0] : dur
const innerAll = sil.filter(([a, b]) => a > speechStart + 0.05 && b < speechEnd - 0.05)
// Phrases (fin = . ։ ! ? …) et mots.
const lines = fs.readFileSync(scriptPath, 'utf8').trim().split(/\r?\n/)
const words = []
lines.forEach((l, li) => l.split(/\s+/).filter(Boolean).forEach((w) => words.push({ text: w, line: li })))
const isEnd = (w) => /[.։!?…]»?$/.test(w.text)
const isComma = (w) => /[,՝:—;]$/.test(w.text) || w.text === '—'
const sentences = []; let cur = []
words.forEach((w, i) => { cur.push(i); if (isEnd(w) || i === words.length - 1) { sentences.push(cur); cur = [] } })
const len = (i) => Math.max(1, words[i].text.replace(/[^\p{L}\p{N}]/gu, '').length + (/\d/.test(words[i].text) ? 4 * words[i].text.replace(/\D/g, '').length : 0))
// Choisir les S-1 pauses de phrase : les plus longues, en respectant l'ordre et la proportion de texte.
const S = sentences.length
const total = sentences.flat().reduce((a, i) => a + len(i), 0)
let acc = 0
const expected = sentences.slice(0, -1).map((s) => { acc += s.reduce((a, i) => a + len(i), 0); return speechStart + (acc / total) * (speechEnd - speechStart) })
// Programmation dynamique : associer chaque frontière attendue à une pause distincte, croissante.
const inner = innerAll
const P = [...inner.map(([a, b]) => ({ a, b, mid: (a + b) / 2, d: b - a })), ...expected.map((t) => ({ a: t, b: t, mid: t, d: -0.6 }))].sort((x, y) => x.mid - y.mid)
const cost = (k, p) => Math.abs(expected[k] - P[p].mid) - 1.5 * P[p].d
const n = expected.length, m = P.length
const D = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(Infinity)), B = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(-1))
for (let j = 0; j <= m; j++) D[0][j] = 0
for (let k = 1; k <= n; k++) for (let j = k; j <= m; j++) {
  // frontière k-1 sur la pause j-1, la précédente sur une pause < j-1
  let best = Infinity, arg = -1
  for (let q = k - 1; q < j; q++) { const v = D[k - 1][q] + cost(k - 1, j - 1); if (v < best) { best = v; arg = q } }
  D[k][j] = best; B[k][j] = arg
}
if (m < n) throw new Error(`pas assez de pauses : ${m} pour ${n} frontières`)
let j = n; for (let jj = n; jj <= m; jj++) if (D[n][jj] < D[n][j]) j = jj
const chosen = []; for (let k = n; k >= 1; k--) { chosen.unshift(P[j - 1]); j = B[k][j] }
const bounds = [speechStart, ...chosen.flatMap((p) => [p.a, p.b]), speechEnd]
const out = []
sentences.forEach((s, si) => {
  const a = bounds[2 * si], b = bounds[2 * si + 1]
  const pauses = inner.filter(([x, y]) => x > a + 0.1 && y < b - 0.1)
  const L = s.reduce((t, i) => t + len(i), 0)
  let t = 0
  s.forEach((i) => { out[i] = { text: words[i].text, line: words[i].line, startMs: Math.round((a + (t / L) * (b - a - pauses.reduce((u, [x, y]) => u + y - x, 0))) * 1000) }; t += len(i) })
  // Décaler les mots après chaque pause interne (approximation : pause placée après la virgule la plus proche).
  for (const [x, y] of pauses) {
    const after = s.find((i) => out[i].startMs / 1000 >= x)
    if (after == null) continue
    const k = s.indexOf(after)
    s.slice(k).forEach((i) => { out[i].startMs += Math.round((y - x) * 1000) })
  }
})
out.forEach((w, i) => { w.endMs = i + 1 < out.length ? out[i + 1].startMs : Math.round(speechEnd * 1000) })
fs.writeFileSync(outPath, JSON.stringify(out, null, 1))
console.log('phrases', S, 'pauses', inner.length, '| début des phrases :', sentences.map((s) => (out[s[0]].startMs / 1000).toFixed(2)).join(' '))
