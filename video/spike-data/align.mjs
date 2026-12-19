// Aligne le texte du script sur les jetons Whisper, caractère par caractère.
import fs from 'node:fs'
const [, , scriptPath, whisperPath, outPath] = process.argv
const norm = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
// Jetons Whisper → caractères horodatés (interpolés dans chaque jeton).
const toks = JSON.parse(fs.readFileSync(whisperPath, 'utf8'))
const W = []
for (const t of toks) { const n = norm(t.text); for (let i = 0; i < n.length; i++) W.push({ c: n[i], ms: t.startMs + ((t.endMs - t.startMs) * i) / n.length }) }
// Mots du script, avec leur ligne (phrase).
const lines = fs.readFileSync(scriptPath, 'utf8').trim().split(/\r?\n/)
const words = []; lines.forEach((l, li) => l.split(/\s+/).filter(Boolean).forEach((w) => words.push({ text: w, line: li })))
const S = []; words.forEach((w, wi) => { for (const c of norm(w.text)) S.push({ c, wi }) })
// Alignement global (Needleman-Wunsch).
const n = S.length, m = W.length, D = Array.from({ length: n + 1 }, () => new Int32Array(m + 1))
for (let i = 0; i <= n; i++) D[i][0] = i; for (let j = 0; j <= m; j++) D[0][j] = j
for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j - 1] + (S[i - 1].c === W[j - 1].c ? 0 : 1), D[i - 1][j] + 1, D[i][j - 1] + 1)
const at = new Array(n).fill(null)
for (let i = n, j = m; i > 0 && j > 0;) {
  if (D[i][j] === D[i - 1][j - 1] + (S[i - 1].c === W[j - 1].c ? 0 : 1)) { at[i - 1] = W[j - 1].ms; i--; j-- } else if (D[i][j] === D[i - 1][j] + 1) i--; else j--
}
const out = words.map((w, wi) => { const ms = S.map((s, k) => (s.wi === wi ? at[k] : null)).filter((x) => x != null); return { text: w.text, line: w.line, startMs: ms.length ? Math.min(...ms) : null } })
// Trous (mots non alignés) : interpolation entre voisins.
for (let i = 0; i < out.length; i++) if (out[i].startMs == null) { const p = out[i - 1]?.startMs ?? 0; let k = i; while (k < out.length && out[k].startMs == null) k++; const nx = out[k]?.startMs ?? p + 400; out[i].startMs = p + (nx - p) / (k - i + 1) }
const endAll = toks.at(-1).endMs
out.forEach((w, i) => { w.endMs = i + 1 < out.length ? out[i + 1].startMs : endAll })
fs.writeFileSync(outPath, JSON.stringify(out, null, 1))
console.log('distance', D[n][m], '/', n, 'car.'); console.log(out.map((w) => w.text + '@' + Math.round(w.startMs)).join(' '))
