import fs from 'node:fs'
const UA = { 'User-Agent': 'ArmenieInfo/1.0 (https://armenieinfo.ch/a-propos/; contact@armenieinfo.ch)' }
const files = process.argv.slice(2)
const titles = files.map((f) => 'File:' + f).join('|')
const u = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles)}&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1600&format=json`
const j = await (await fetch(u, { headers: UA })).json()
for (const p of Object.values(j.query.pages)) {
  const ii = p.imageinfo?.[0]; if (!ii) { console.log('ABSENT', p.title); continue }
  const m = ii.extmetadata
  const strip = (s) => String(s ?? '').replace(/<[^>]+>/g, '').trim()
  console.log(JSON.stringify({ title: p.title, w: ii.width, h: ii.height, thumb: ii.thumburl, page: ii.descriptionurl, license: strip(m.LicenseShortName?.value), artist: strip(m.Artist?.value).slice(0, 80) }))
}
