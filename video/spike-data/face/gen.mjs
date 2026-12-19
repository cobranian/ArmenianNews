import fs from 'node:fs'
for (const l of fs.readFileSync('C:/Users/nareg/Documents/Claude code/ArmenianNews/.env', 'utf8').split(/\r?\n/)) { const m = l.match(/^GEMINI_API_KEY=(.*)$/); if (m) process.env.K = m[1].trim().replace(/^["']|["']$/g, '') }
const prompt = `Photorealistic studio portrait of a FICTIONAL television news presenter (not a real person): an Armenian woman in her early thirties, dark brown shoulder-length hair, natural light makeup, wearing a tailored dark charcoal blazer over a cream top, small gold earrings. She faces the camera directly, head straight and centered, eyes looking into the lens, calm friendly professional expression, MOUTH CLOSED, lips relaxed. Head and shoulders framing, face occupying the upper middle third. Background: softly blurred modern newsroom with warm apricot-orange bokeh lights on deep charcoal. Even soft key light on the face, sharp focus, 85mm lens look, broadcast quality. No text, no logo, no watermark.`
const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image:generateContent', { method: 'POST', headers: { 'x-goog-api-key': process.env.K, 'Content-Type': 'application/json' },
  body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '1:1' } } }) })
const j = await res.json()
if (!res.ok) { console.log(res.status, JSON.stringify(j).slice(0, 400)); process.exit(1) }
const parts = j.candidates?.[0]?.content?.parts || []
let n = 0
for (const p of parts) if (p.inlineData) fs.writeFileSync(`face-${n++}.${p.inlineData.mimeType.split('/')[1]}`, Buffer.from(p.inlineData.data, 'base64'))
console.log('images', n, parts.filter((p) => p.text).map((p) => p.text).join(' ').slice(0, 200))
