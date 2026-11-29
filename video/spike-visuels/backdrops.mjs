// ESSAI jetable : quelques fonds illustrés d'une rubrique (gemini-3-pro-image).
import fs from 'node:fs'
for (const l of fs.readFileSync(new URL('../../.env', import.meta.url), 'utf8').split(/\r?\n/)) { const m = l.match(/^GEMINI_API_KEY=(.*)$/); if (m) process.env.K = m[1].trim().replace(/^["']|["']$/g, '') }
const STYLE = `Vertical 9:16 editorial illustration for a news video background. Style: flat screen-printed risograph / paper-cut look, visible paper grain, limited palette of deep warm charcoal (#100f0d, #1f1a14) with apricot orange (#f2a93b) and muted cream accents, soft shapes, generous empty dark space in the middle and lower half (text will be placed over it). Clearly an ILLUSTRATION, never photographic. No text, no letters, no numbers, no logos, no flags, no recognizable real people, no faces with detail (people only as simple silhouettes if any).`
const SUBJECTS = {
  politique: [
    'A semicircular parliament hemicycle seen from above, rows of empty seats forming arcs.',
    'A ballot box with a hand dropping a folded paper ballot, simple geometric shapes.',
    'A classical government building with columns at dusk, a few lit windows.',
    'A long negotiation table with microphones and empty chairs, seen in perspective.',
  ],
}
const [rub = 'politique'] = process.argv.slice(2)
await Promise.all(SUBJECTS[rub].map(async (s, i) => {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image:generateContent', { method: 'POST', headers: { 'x-goog-api-key': process.env.K, 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: `${s}\n${STYLE}` }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '9:16' } } }) })
  const j = await res.json()
  if (!res.ok) { console.log(i, res.status, JSON.stringify(j).slice(0, 300)); return }
  const p = (j.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData)
  if (!p) { console.log(i, 'pas d image'); return }
  const ext = p.inlineData.mimeType.split('/')[1]
  fs.writeFileSync(new URL(`../public/actu-backdrops/${rub}/${i + 1}.${ext}`, import.meta.url), Buffer.from(p.inlineData.data, 'base64'))
  console.log(i, 'ok', ext)
}))
