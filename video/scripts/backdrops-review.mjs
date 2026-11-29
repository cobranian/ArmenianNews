// Page de validation des fonds, pour le téléphone (même Wi-Fi) : un toucher sur un candidat
// bascule gardé → écarté → non jugé. N'écrit que backdrops/choices.json.
//   node video/scripts/backdrops-review.mjs [--port 4177]
import http from 'node:http'
import { existsSync, readFileSync, writeFileSync, createReadStream } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { networkInterfaces } from 'node:os'

const DIR = fileURLToPath(new URL('../backdrops', import.meta.url))
const CHOICES = join(DIR, 'choices.json')
const motifs = JSON.parse(readFileSync(join(DIR, 'motifs.json'), 'utf8'))
const NAME = /^([a-z]+)-\d{2}-[ab]\.jpeg$/
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const readChoices = () => (existsSync(CHOICES) ? JSON.parse(readFileSync(CHOICES, 'utf8')) : {})

function page() {
  const ch = readChoices()
  const sections = Object.entries(motifs).map(([t, list]) => {
    const rows = list.map((m) => {
      const cands = ['a', 'b'].map((k) => `${m.id}-${k}.jpeg`).filter((n) => existsSync(join(DIR, 'candidates', t, n)))
      if (!cands.length) return ''
      const imgs = cands.map((n) => `<figure data-name="${n}" class="${ch[n] === true ? 'keep' : ch[n] === false ? 'drop' : ''}"><img loading="lazy" src="/c/${t}/${n}"></figure>`).join('')
      return `<div class="row"><p>${esc(m.motif)}</p><div class="pair">${imgs}</div></div>`
    }).join('')
    return `<section data-theme="${t}"><h2>${t} <span class="count"></span></h2>${rows}</section>`
  }).join('')
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fonds</title>
<style>body{margin:0;background:#100f0d;color:#eee;font:15px system-ui}h2{position:sticky;top:0;margin:0;padding:10px;background:#1f1a14;color:#f2a93b;z-index:2}
.row p{margin:8px 10px 4px;font-size:13px;color:#bbb}.pair{display:flex;gap:6px;padding:0 6px}figure{flex:1;margin:0;border:4px solid transparent}
figure img{width:100%;display:block}figure.keep{border-color:#4caf50}figure.drop{border-color:#c0392b}figure.drop img{opacity:.25}</style>
<body>${sections}<script>
const count=()=>document.querySelectorAll('section').forEach(s=>{s.querySelector('.count').textContent=s.querySelectorAll('.keep').length+' gardés / '+s.querySelectorAll('.drop').length+' écartés'});
document.addEventListener('click',async e=>{const f=e.target.closest('figure');if(!f)return;
const keep=f.classList.contains('keep')?false:f.classList.contains('drop')?null:true;
const r=await fetch('/choice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:f.dataset.name,keep})});
if(!r.ok){alert('✗ choix refusé');return}f.className=keep===true?'keep':keep===false?'drop':'';count()});count()
</script></body></html>`
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(page()) }
  const m = req.method === 'GET' && url.pathname.match(/^\/c\/([a-z]+)\/([a-z]+-\d{2}-[ab]\.jpeg)$/)
  if (m) {
    const f = join(DIR, 'candidates', m[1], m[2])
    if (!motifs[m[1]] || !NAME.test(m[2]) || !existsSync(f)) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'Content-Type': 'image/jpeg' })
    return createReadStream(f).pipe(res)
  }
  if (req.method === 'POST' && url.pathname === '/choice') {
    let body = ''
    req.on('data', (c) => { body += c; if (body.length > 1000) req.destroy() })
    req.on('end', () => {
      try {
        const { name, keep } = JSON.parse(body)
        const t = typeof name === 'string' && name.match(NAME)?.[1]
        if (!t || !motifs[t] || ![true, false, null].includes(keep)) throw new Error('refusé')
        const ch = readChoices()
        if (keep === null) delete ch[name]
        else ch[name] = keep
        writeFileSync(CHOICES, JSON.stringify(ch, null, 1))
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end('{"ok":true}')
      } catch { res.writeHead(400); res.end('{"ok":false}') }
    })
    return
  }
  res.writeHead(404)
  res.end()
})

const i = process.argv.indexOf('--port')
const port = i > 0 ? Number(process.argv[i + 1]) : 4177
server.listen(port, '0.0.0.0', () => {
  const ips = Object.values(networkInterfaces()).flat().filter((n) => n.family === 'IPv4' && !n.internal).map((n) => n.address)
  console.log(`Validation des fonds : ${ips.map((a) => `http://${a}:${port}/`).join('  ') || `http://localhost:${port}/`}`)
})
