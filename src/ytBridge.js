// Le pont vers le lecteur YouTube intégré, SANS l'API iframe officielle :
// `iframe_api` est un script tiers que la CSP refuse (script-src ne l'ouvre
// pas, firebase.json). On parle donc au lecteur par postMessage, avec le
// protocole que ce script emploie lui-même : le parent annonce
// {"event":"listening"}, le lecteur répond par des messages JSON
// `initialDelivery`, `infoDelivery` (état dans info.playerState) et
// `onStateChange` (état dans info). L'état 0 signifie « vidéo terminée ».
//
// Seuls les messages de youtube-nocookie ET de cette iframe-là sont lus :
// n'importe quelle fenêtre peut poster un message à la page.
//
// Module plat, sans React ni DOM obligatoire : `env` (la fenêtre par défaut)
// se remplace dans test/video-player.test.mjs.

export const YT_ORIGIN = 'https://www.youtube-nocookie.com'

// L'adresse du lecteur. `origin` est exigée par enablejsapi pour que le
// lecteur poste ses messages vers cette page ; l'iframe doit en outre partir
// avec referrerpolicy="strict-origin-when-cross-origin" (sans référent,
// YouTube répond « Erreur 153 », constaté sur la maquette).
// `muted` : démarrage muet (iPhone/iPad, où Safari refuse la lecture AVEC son
// d'une iframe sans un toucher dans le lecteur ; YouTube affiche alors son
// bouton « réactiver le son »).
export function playerSrc(id, origin, { muted = false } = {}) {
  return `${YT_ORIGIN}/embed/${id}?autoplay=1${muted ? '&mute=1' : ''}&playsinline=1&enablejsapi=1&rel=0&origin=${encodeURIComponent(origin)}`
}

// Le lecteur peut ne pas être prêt au `load` de l'iframe : on répète
// l'annonce jusqu'à sa première réponse, dix fois au plus.
const RETRY_MS = 400
const RETRIES = 10

export function listen(iframe, onState, env = globalThis) {
  let timer = null
  let tries = 0
  const stopRetry = () => {
    if (timer != null) env.clearInterval(timer)
    timer = null
  }
  const announce = () => {
    try {
      iframe.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), YT_ORIGIN)
    } catch {
      // Fenêtre déjà détruite : rien à prévenir.
    }
  }
  const onLoad = () => {
    announce()
    stopRetry()
    tries = 0
    timer = env.setInterval(() => {
      if (++tries >= RETRIES) stopRetry()
      announce()
    }, RETRY_MS)
  }
  const onMessage = (e) => {
    if (e.origin !== YT_ORIGIN || e.source !== iframe.contentWindow) return
    let msg = e.data
    if (typeof msg === 'string') {
      try {
        msg = JSON.parse(msg)
      } catch {
        return
      }
    }
    if (!msg || typeof msg !== 'object') return
    stopRetry()
    if (msg.event === 'onStateChange' && typeof msg.info === 'number') onState(msg.info)
    else if (msg.event === 'infoDelivery' && typeof msg.info?.playerState === 'number') onState(msg.info.playerState)
  }
  iframe.addEventListener('load', onLoad)
  env.addEventListener('message', onMessage)
  // Une fois dès le branchement : l'iframe peut avoir fini de charger AVANT
  // que l'effet ne s'abonne à `load` (lecteur en cache), et ce `load`-là ne
  // repartirait jamais.
  announce()
  return () => {
    stopRetry()
    iframe.removeEventListener('load', onLoad)
    env.removeEventListener('message', onMessage)
  }
}
