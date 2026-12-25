// Envoi d'un fichier dans le bucket R2 public « actu-video » (servi par
// ACTU_VIDEO_HOST, scripts/lib/actu-videos.mjs). Les Reels y vivent sous
// reels/ depuis le 18 déc. 2026 (REEL_BASE, scripts/lib/social.mjs).
// En CI, wrangler lit CLOUDFLARE_API_TOKEN et CLOUDFLARE_ACCOUNT_ID ; au
// poste, sa session (npx wrangler login). Version épinglée : la commande
// tourne avec un jeton qui écrit dans le bucket.
import { spawnSync } from 'node:child_process'

export const R2_BUCKET = 'actu-video'
export const WRANGLER = 'wrangler@4.176.0'

export function reelKey(asset) {
  if (!/^[a-z]{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.mp4$/.test(asset)) throw new Error(`nom de Reel invalide : « ${asset} »`)
  return `reels/${asset}`
}

export function r2PutArgs(key, file, contentType) {
  return ['--yes', WRANGLER, 'r2', 'object', 'put', `${R2_BUCKET}/${key}`, '--file', file, '--content-type', contentType, '--remote']
}

export function r2Put(key, file, contentType = 'video/mp4') {
  // Sous Windows, npx est un .cmd : il faut un shell, donc des guillemets
  // autour des chemins (« Claude code »).
  const win = process.platform === 'win32'
  const args = r2PutArgs(key, file, contentType).map((a) => (win && /\s/.test(a) ? `"${a}"` : a))
  const r = spawnSync('npx', args, { stdio: 'inherit', shell: win })
  if (r.status !== 0) throw new Error(`envoi R2 en échec (${r.status ?? r.error?.message}) : ${key}`)
}
