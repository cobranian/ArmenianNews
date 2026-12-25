// Génère le Caddyfile du VPS depuis firebase.json — jamais l'inverse, jamais à
// la main. Chaque règle reproduit une réponse de Firebase mesurée en
// production le 18 déc. 2026 (curl -sI) :
//   /radio            → 301 Location: /radio/            (requête gardée)
//   /es/events?y=2    → 301 Location: /es/eventos/?y=2
//   http://hôte/x     → 301 https://hôte/x               (l'hôte est gardé, www compris)
//   https://www.x/y   → 301 https://x/y
//   /inconnu/         → 404 avec la page 404.html et les en-têtes du site
// Caddy diffère de Firebase sur deux points qu'il faut neutraliser : il
// redirige un dossier sans slash et le http en 308, et il trie ses directives
// `header` par spécificité — d'où le `route`, qui garde l'ordre de firebase.json.
// La précédence est celle de Firebase : redirections, puis fichiers, puis
// réécritures (`rewrites` : une adresse sans fichier servie par une page).

export const HOSTS = {
  'armenie-info': { host: 'armenieinfo.ch', root: '/srv/site/ch/current' },
  'armenia-news-org': { host: 'armenianews.org', root: '/srv/site/org/current' },
}

const q = (v) => JSON.stringify(v)
// Jeton brut du Caddyfile : les antislashs des regex passent tels quels.
const raw = (v) => '`' + v + '`'

// Glob de firebase.json (`**`, `assets/**`) → matcher de chemin Caddy.
function globToPath(glob) {
  if (glob === '**') return null
  return '/' + glob.replace(/\*\*$/, '*')
}

// Les matchers nommés sont déclarés au niveau du site (portée de Caddy), les
// directives `header` dans un route qui garde l'ordre de firebase.json.
function headerMatchers(rules, indent) {
  const out = []
  rules.forEach((rule, i) => {
    if (rule.regex) out.push(`${indent}@h${i} path_regexp ${raw(rule.regex)}`)
    else if (globToPath(rule.source)) out.push(`${indent}@h${i} path ${globToPath(rule.source)}`)
  })
  return out
}

function headerLines(rules, indent) {
  const out = []
  rules.forEach((rule, i) => {
    const m = rule.regex || globToPath(rule.source) ? `@h${i} ` : ''
    for (const { key, value } of rule.headers) out.push(`${indent}header ${m}${key} ${q(value)}`)
  })
  return out
}

function httpsBlock(site, { host, root }, tls) {
  const t = '\t'
  const lines = [`${host} {`]
  if (tls === 'internal') lines.push(`${t}tls internal`)
  lines.push(`${t}root * ${root}`, `${t}encode zstd gzip`)
  lines.push(...headerMatchers(site.headers, t))
  // `ignore: **/.*` de firebase.json : un fichier caché n'est jamais servi.
  lines.push(`${t}@hidden path_regexp ${raw('/\\.')}`)
  site.redirects.forEach((r, i) => {
    if (r.type !== 301) throw new Error(`redirection non 301 : ${r.destination}`)
    if (!r.regex) throw new Error(`redirection sans regex : ${JSON.stringify(r)}`)
    lines.push(`${t}@r${i} path_regexp r ${raw(r.regex)}`)
  })
  // Le chemin BRUT part dans Location : seuls des segments de caractères sûrs
  // sont redirigés. « //hôte », « /\\hôte » (lu « //hôte » par les
  // navigateurs) ou un « .. » feraient une redirection ouverte. Nos dossiers
  // n'ont ni point, ni barre oblique inverse, ni %. Et Location reprend la
  // CAPTURE validée ({re.dir.0}), pas {path} : si Caddy teste le chemin
  // nettoyé, c'est lui qui part ; s'il teste le brut, le brut est sûr.
  // `rewrites` de firebase.json : Firebase sert d'abord le fichier qui existe,
  // et ne réécrit que le reste. Deux matchers par règle, parce que le matcher
  // `file` de Caddy prend un chemin fini par « / » pour un DOSSIER (qui existe
  // même sans index.html) : avec slash on cherche son index.html, sans slash
  // le fichier lui-même. La requête et l'adresse affichée ne changent pas.
  const rewrites = site.rewrites || []
  rewrites.forEach((r, i) => {
    if (!r.regex || !/^\/[A-Za-z0-9_\/.-]+$/.test(r.destination || '')) throw new Error(`réécriture non prise en charge : ${JSON.stringify(r)}`)
    lines.push(
      `${t}@w${i}s {`, `${t}${t}path_regexp ${raw(r.regex)}`, `${t}${t}path */`, `${t}${t}not file {path}index.html`, `${t}}`,
      `${t}@w${i}f {`, `${t}${t}path_regexp ${raw(r.regex)}`, `${t}${t}not path */`, `${t}${t}not file {path}`, `${t}}`,
    )
  })
  lines.push(`${t}@dir {`, `${t}${t}file {path}/index.html`, `${t}${t}not path */`, `${t}${t}path_regexp dir ${raw('^(/[A-Za-z0-9_~-]+)+$')}`, `${t}}`, `${t}route {`)
  lines.push(...headerLines(site.headers, t + t))
  lines.push(`${t}${t}error @hidden 404`)
  site.redirects.forEach((r, i) => {
    const dest = r.destination.replace(/:([a-z]+)/g, (_, n) => `{re.r.${n}}`)
    lines.push(`${t}${t}redir @r${i} ${dest}{?query} 301`)
  })
  lines.push(
    `${t}${t}redir @dir {re.dir.0}/{?query} 301`,
    ...rewrites.flatMap((r, i) => [`${t}${t}rewrite @w${i}s ${r.destination}`, `${t}${t}rewrite @w${i}f ${r.destination}`]),
    `${t}${t}file_server {`,
    `${t}${t}${t}disable_canonical_uris`,
    `${t}${t}}`,
    `${t}}`,
    `${t}handle_errors {`,
    `${t}${t}route {`,
    ...headerLines(site.headers, t + t + t),
    `${t}${t}${t}rewrite * /404.html`,
    `${t}${t}${t}file_server`,
    `${t}${t}}`,
    `${t}}`,
    '}',
  )
  return lines.join('\n')
}

export function caddyfileFrom(firebaseJson, { hosts, tls }) {
  if (tls !== 'acme' && tls !== 'internal') throw new Error(`tls inconnu : ${tls}`)
  const blocks = [
    '# GÉNÉRÉ par `npm run caddy:gen` depuis firebase.json — ne pas éditer.',
  ]
  for (const site of firebaseJson.hosting) {
    const h = hosts[site.site]
    if (!h) throw new Error(`site sans hôte : ${site.site}`)
    blocks.push(
      `http://${h.host}, http://www.${h.host} {\n\tredir https://{host}{uri} 301\n}`,
      `www.${h.host} {\n${tls === 'internal' ? '\ttls internal\n' : ''}\tredir https://${h.host}{uri} 301\n}`,
      httpsBlock(site, h, tls),
    )
  }
  return blocks.join('\n\n') + '\n'
}

// Le bloc d'une adresse : de « adresse { » en début de ligne à la « } » de
// colonne 0 qui le ferme. Sert aux tests.
export function siteBlock(caddyfile, address) {
  const lines = caddyfile.split('\n')
  const start = lines.findIndex((l) => l === `${address} {`)
  if (start < 0) return ''
  const end = lines.findIndex((l, i) => i > start && l === '}')
  return lines.slice(start, end + 1).join('\n')
}
