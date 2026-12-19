const names = ['Սևան','Նոյեմբերյան','Սպիտակ','Կապան','Աշոցք','Ամասիա','Աշտարակ','Ապարան','Բաղրամյան','Մեծամոր','Արևուտ','Մեծաձոր']
const UA = { 'User-Agent': 'ArmenieInfo/1.0 (https://armenieinfo.ch/a-propos/; contact@armenieinfo.ch)', 'Api-User-Agent': 'ArmenieInfo/1.0 (https://armenieinfo.ch/a-propos/; contact@armenieinfo.ch)' }
const out = []
const nap=(ms)=>new Promise(r=>setTimeout(r,ms)); 
for (const n of names) { await nap(2500)
  const s = await (await fetch(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(n)}&language=hy&limit=8&format=json`, { headers: UA })).json()
  const ids = s.search.map((x) => x.id).join('|')
  const e = await (await fetch(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids}&props=claims|labels|descriptions&languages=fr|en|hy&format=json`, { headers: UA })).json()
  for (const id of s.search.map((x) => x.id)) {
    const it = e.entities[id]; const c = it.claims
    if (c.P17?.[0]?.mainsnak.datavalue?.value.id !== 'Q399' || !c.P625) continue
    const g = c.P625[0].mainsnak.datavalue.value
    out.push({ hy: n, id, fr: it.labels.fr?.value, en: it.labels.en?.value, desc: it.descriptions.en?.value, lat: g.latitude, lon: g.longitude, img: c.P18?.[0].mainsnak.datavalue.value, inst: (c.P31||[]).map(x=>x.mainsnak.datavalue?.value.id).join(',') })
  }
}
for (const o of out) console.log([o.hy,o.id,o.fr,o.en,o.desc,o.lat.toFixed(3),o.lon.toFixed(3),o.inst,o.img||''].join(' | '))
import('node:fs').then(fs=>fs.writeFileSync('candidates.json', JSON.stringify(out,null,1)))
