// Minutage des mots d'une voix de synthèse, pour des sous-titres synchrones.
//
//  - alignChars : le texte du SCRIPT est aligné, caractère par caractère
//    (Needleman-Wunsch), sur les jetons Whisper. Le texte affiché reste celui
//    du script, jamais la transcription.
//  - alignByPauses : sans transcription (arménien, où Whisper est inutilisable),
//    les pauses de la voix (ffmpeg silencedetect) sont appariées aux fins de
//    phrase. Erreur mesurée contre Whisper sur fr/ru : médiane ~0,2 s, 90 % < 0,5 s —
//    assez pour des sous-titres par groupe, pas pour un mot à mot.
//
// Word = { text, scene, startMs, endMs } ; `scene` = index de la ligne dans `lines`.

const norm = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

function wordsOf(lines) {
  const words = []
  lines.forEach((l, scene) => l.split(/\s+/).filter(Boolean).forEach((text) => words.push({ text, scene })))
  return words
}

export function alignChars(lines, tokens) {
  // Jetons Whisper → caractères horodatés (interpolés dans chaque jeton).
  const W = []
  for (const t of tokens) {
    const n = norm(t.text)
    for (let i = 0; i < n.length; i++) W.push({ c: n[i], ms: t.startMs + ((t.endMs - t.startMs) * i) / n.length })
  }
  const words = wordsOf(lines)
  const S = []
  words.forEach((w, wi) => { for (const c of norm(w.text)) S.push({ c, wi }) })
  const n = S.length, m = W.length
  const D = Array.from({ length: n + 1 }, () => new Int32Array(m + 1))
  for (let i = 0; i <= n; i++) D[i][0] = i
  for (let j = 0; j <= m; j++) D[0][j] = j
  const sub = (i, j) => (S[i - 1].c === W[j - 1].c ? 0 : 1)
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j - 1] + sub(i, j), D[i - 1][j] + 1, D[i][j - 1] + 1)
  const at = new Array(n).fill(null)
  for (let i = n, j = m; i > 0 && j > 0;) {
    if (D[i][j] === D[i - 1][j - 1] + sub(i, j)) { at[i - 1] = W[j - 1].ms; i--; j-- }
    else if (D[i][j] === D[i - 1][j] + 1) i--
    else j--
  }
  const out = words.map((w, wi) => {
    const ms = S.map((s, k) => (s.wi === wi ? at[k] : null)).filter((x) => x != null)
    return { text: w.text, scene: w.scene, startMs: ms.length ? Math.min(...ms) : null }
  })
  // Trous (mots non alignés) : interpolation entre voisins.
  for (let i = 0; i < out.length; i++) {
    if (out[i].startMs != null) continue
    const p = out[i - 1]?.startMs ?? 0
    let k = i
    while (k < out.length && out[k].startMs == null) k++
    const nx = out[k]?.startMs ?? p + 400
    out[i].startMs = p + (nx - p) / (k - i + 1)
  }
  const endAll = tokens.at(-1)?.endMs ?? 0
  out.forEach((w, i) => { w.endMs = Math.max(w.startMs, i + 1 < out.length ? out[i + 1].startMs : endAll) })
  return out
}

/** stderr de `ffmpeg -af silencedetect` → [[début, fin], …] en secondes. */
export function parseSilences(ffmpegStderr) {
  const sil = []
  for (const m of String(ffmpegStderr).matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)) sil.push([+m[1], +m[2]])
  return sil
}

export function alignByPauses(lines, silences, durationS) {
  const sil = silences
  // Parole = complément des silences.
  const speechStart = sil.length && sil[0][0] < 0.05 ? sil[0][1] : 0
  const speechEnd = sil.length && sil.at(-1)[1] > durationS - 0.05 ? sil.at(-1)[0] : durationS
  const inner = sil.filter(([a, b]) => a > speechStart + 0.05 && b < speechEnd - 0.05)
  const words = wordsOf(lines)
  const isEnd = (w) => /[.։!?…]»?$/.test(w.text)
  const sentences = []
  let cur = []
  words.forEach((w, i) => { cur.push(i); if (isEnd(w) || i === words.length - 1) { sentences.push(cur); cur = [] } })
  const len = (i) => Math.max(1, words[i].text.replace(/[^\p{L}\p{N}]/gu, '').length + (/\d/.test(words[i].text) ? 4 * words[i].text.replace(/\D/g, '').length : 0))
  const total = sentences.flat().reduce((a, i) => a + len(i), 0)
  let acc = 0
  const expected = sentences.slice(0, -1).map((s) => { acc += s.reduce((a, i) => a + len(i), 0); return speechStart + (acc / total) * (speechEnd - speechStart) })
  // Pauses réelles + pauses VIRTUELLES (une par frontière attendue, pénalisées) :
  // il y en a toujours assez, même si la voix n'a pas marqué toutes les fins de phrase.
  const P = [...inner.map(([a, b]) => ({ a, b, mid: (a + b) / 2, d: b - a })), ...expected.map((t) => ({ a: t, b: t, mid: t, d: -0.6 }))].sort((x, y) => x.mid - y.mid)
  const cost = (k, p) => Math.abs(expected[k] - P[p].mid) - 1.5 * P[p].d
  const n = expected.length, m = P.length
  const D = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(Infinity))
  const B = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(-1))
  for (let j = 0; j <= m; j++) D[0][j] = 0
  for (let k = 1; k <= n; k++) for (let j = k; j <= m; j++) {
    let best = Infinity, arg = -1
    for (let q = k - 1; q < j; q++) { const v = D[k - 1][q] + cost(k - 1, j - 1); if (v < best) { best = v; arg = q } }
    D[k][j] = best; B[k][j] = arg
  }
  let j = n
  for (let jj = n; jj <= m; jj++) if (D[n][jj] < D[n][j]) j = jj
  const chosen = []
  for (let k = n; k >= 1; k--) { chosen.unshift(P[j - 1]); j = B[k][j] }
  const bounds = [speechStart, ...chosen.flatMap((p) => [p.a, p.b]), speechEnd]
  const out = []
  sentences.forEach((s, si) => {
    const a = bounds[2 * si], b = bounds[2 * si + 1]
    const pauses = inner.filter(([x, y]) => x > a + 0.1 && y < b - 0.1)
    const L = s.reduce((t, i) => t + len(i), 0)
    let t = 0
    s.forEach((i) => {
      out[i] = { text: words[i].text, scene: words[i].scene, startMs: Math.round((a + (t / L) * (b - a - pauses.reduce((u, [x, y]) => u + y - x, 0))) * 1000) }
      t += len(i)
    })
    // Décaler les mots après chaque pause interne.
    for (const [x, y] of pauses) {
      const after = s.find((i) => out[i].startMs / 1000 >= x)
      if (after == null) continue
      s.slice(s.indexOf(after)).forEach((i) => { out[i].startMs += Math.round((y - x) * 1000) })
    }
  })
  out.forEach((w, i) => { w.endMs = Math.max(w.startMs, i + 1 < out.length ? out[i + 1].startMs : Math.round(speechEnd * 1000)) })
  return out
}
