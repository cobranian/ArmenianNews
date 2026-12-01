// L'URL d'image d'une carte d'article, selon sa source — UNE règle pour les
// cartes de l'accueil et de la vue news (UneGrid, NewsMore). Module JS PLAT : la règle ne doit exister qu'une fois.
//
// Une image servie telle quelle (hotlink) s'affiche avec
// referrerPolicy="no-referrer" : le CDN d'ArmRadio, entre autres, refuse une
// image appelée avec un Referer étranger. Une image absente ou qui échoue
// retombe sur le motif arménien déterministe (motifs.jsx) — c'est le composant
// qui le pose, cette fonction ne rend qu'une URL, ou null.

// The wsrv.nl image CDN: fetched server-side, resized, re-served with CORS.
// Sources reach it for TWO different reasons, and only the first is a blocker.
//
// 1. armenews.com serves only heavy full-size originals AND its WAF ORB-blocks
//    hotlinked images — without wsrv those cards have no picture at all.
// 2. Armenpress is reachable directly, and was hotlinked for that reason. It is
//    proxied anyway, on WEIGHT: measured 2026-08-04 in production, its 70
//    thumbnails were 623 Ko each and 40,7 Mo together — 61 % of a page that
//    downloaded 67 Mo, for cards a few hundred pixels wide. Through wsrv the
//    same image drops to ~71 Ko. Nothing about the source changed; what changed
//    is that somebody measured.
//
// Le Courrier (AVIF, illisible avant iOS 16) reste en direct : l'y faire passer
// a été essayé le 1er déc. 2026, un jour où wsrv servait à 5 Ko/s.
//
// A wsrv outage degrades to the deterministic Armenian motif (the card's
// onError), not to broken images — which is what makes reason 2 an acceptable
// trade on the DEFAULT, prerendered tab.
const PROXIED = new Set(['armenpress', 'armenews', 'artzakank', 'armenieinfotv'])

// Une image du HTML prérendu peut échouer AVANT que React n'écoute `error` :
// la carte garde alors l'icône d'image cassée. À lire au montage (ref).
export const imageFailed = (el) => !!el && el.complete && !!el.currentSrc && el.naturalWidth === 0

const wsrv = (url, w) => `https://wsrv.nl/?url=${encodeURIComponent(url)}&w=${w}&output=jpg&q=80`

// ArmRadio (en/hy/ru.armradio.am) 503s hotlinked images from the browser —
// Cloudflare hotlink protection — and wsrv.nl can't fetch them either. The one
// path that reaches these hosts is the armradio Cloudflare Worker (it already
// relays their REST API from inside Cloudflare). Route each card image through
// its ?img= mode; anything not a recognised armradio media URL is left as-is.
const ARMRADIO_PROXY = 'https://armradio-proxy.cobranian.workers.dev'
function armradioImg(url) {
  try {
    const u = new URL(url)
    const lang = u.host.match(/^(en|hy|ru)\.armradio\.am$/)?.[1]
    if (!lang || !u.pathname.startsWith('/wp-content/uploads/')) return url
    return `${ARMRADIO_PROXY}/?lang=${lang}&img=${encodeURIComponent(u.pathname + u.search)}`
  } catch {
    return url
  }
}

export function cardImage(source, url, width = 640) {
  if (!url) return null
  if (source === 'armradio') return armradioImg(url)
  if (PROXIED.has(source)) return wsrv(url, width)
  return url
}
