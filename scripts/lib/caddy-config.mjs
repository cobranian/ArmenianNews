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
// La précédence est celle de Firebase : redirections, puis fichiers.
//
// Mesuré le 28 déc. 2026 : un fichier qu'aucune règle de firebase.json ne
// couvre (theme-init.js, robots.txt, les images de public/) part de Firebase
// avec « Cache-Control: max-age=3600 » ; Caddy n'en poserait aucun, et
// Cloudflare le garderait alors 2 h. Et l'en-tête d'un 404 est celui de la
// page SERVIE (404.html), pas de l'adresse demandée : /assets/absent.js
// répond avec le cache du HTML, pas « immutable » — derrière Cloudflare, un
// 404 « immutable » serait gardé un an.
//
// Derrière le proxy Cloudflare (bascule DNS, nuage orange), Caddy ne voit que
// des adresses Cloudflare : le bloc global lui fait lire l'adresse du lecteur
// dans CF-Connecting-IP, mais seulement quand la connexion vient d'une plage
// Cloudflare. C'est cette adresse (client_ip) qui part dans le journal
// d'accès, avec le Referer.

export const HOSTS = {
  'armenie-info': { id: 'ch', host: 'armenieinfo.ch', root: '/srv/site/ch/current' },
  'armenia-news-org': { id: 'org', host: 'armenianews.org', root: '/srv/site/org/current' },
}

// Plages du proxy Cloudflare, relevées le 28 déc. 2026 sur
// https://www.cloudflare.com/ips-v4 et /ips-v6. `npm run caddy:gen -- --check`
// les compare à la liste en ligne ; elles servent aussi à fermer l'origine
// (infra/vps/origine-fermee.sh lit infra/vps/cloudflare-ips.txt).
export const CLOUDFLARE_RANGES = [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32',
  '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
]

// Ce que Firebase répond pour un fichier sans règle de cache (mesuré).
export const DEFAULT_CACHE = 'max-age=3600'

// trusted_proxies_strict : l'en-tête n'est cru que venant d'une plage
// Cloudflare, lu de droite à gauche. Sans ce bloc, un lecteur qui joint
// l'origine en direct écrirait l'adresse qu'il veut dans le journal.
function globalBlock() {
  return [
    '{',
    '\tservers {',
    `\t\ttrusted_proxies static ${CLOUDFLARE_RANGES.join(' ')}`,
    '\t\ttrusted_proxies_strict',
    '\t\tclient_ip_headers CF-Connecting-IP',
    '\t}',
    '}',
  ].join('\n')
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

function httpsBlock(site, { id, host, root }, tls) {
  const t = '\t'
  const lines = [`${host} {`]
  if (tls === 'internal') lines.push(`${t}tls internal`)
  lines.push(`${t}root * ${root}`, `${t}encode zstd gzip`)
  // Journal d'accès : 14 jours au plus, 14 fichiers de 50 Mo au plus par
  // vitrine. Il garde l'adresse du lecteur (client_ip) et le Referer ; Caddy
  // masque de lui-même Cookie et Authorization.
  lines.push(
    `${t}log {`,
    `${t}${t}output file /var/log/caddy/access-${id}.log {`,
    `${t}${t}${t}roll_size 50mb`,
    `${t}${t}${t}roll_keep 14`,
    `${t}${t}${t}roll_keep_for 336h`,
    `${t}${t}}`,
    `${t}}`,
  )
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
  lines.push(`${t}@dir {`, `${t}${t}file {path}/index.html`, `${t}${t}not path */`, `${t}${t}path_regexp dir ${raw('^(/[A-Za-z0-9_~-]+)+$')}`, `${t}}`, `${t}route {`)
  lines.push(...headerLines(site.headers, t + t))
  lines.push(`${t}${t}error @hidden 404`)
  site.redirects.forEach((r, i) => {
    const dest = r.destination.replace(/:([a-z]+)/g, (_, n) => `{re.r.${n}}`)
    lines.push(`${t}${t}redir @r${i} ${dest}{?query} 301`)
  })
  lines.push(
    `${t}${t}redir @dir {re.dir.0}/{?query} 301`,
    `${t}${t}header ?Cache-Control ${q(DEFAULT_CACHE)}`,
    `${t}${t}file_server {`,
    `${t}${t}${t}disable_canonical_uris`,
    `${t}${t}}`,
    `${t}}`,
    `${t}handle_errors {`,
    `${t}${t}route {`,
    // La réécriture d'abord : les en-têtes sont ceux de /404.html.
    `${t}${t}${t}rewrite * /404.html`,
    ...headerLines(site.headers, t + t + t),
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
    globalBlock(),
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
