// Envoi d'un fichier dans le bucket R2 public (scripts/lib/r2.mjs). Ce test
// garde le seul endroit où un Reel peut atterrir : actu-video/reels/<asset>,
// que REEL_BASE sert à Facebook, Instagram et YouTube. Une autre clé, ou un
// autre bucket, publierait une vidéo que personne ne lirait — le Reel
// échouerait en 404 chez Meta, sans que l'envoi lui-même échoue. Wrangler est
// épinglé : la commande tourne avec le jeton Cloudflare du dépôt.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { r2PutArgs, reelKey } from '../scripts/lib/r2.mjs'
import { REEL_BASE } from '../scripts/lib/social.mjs'
import { ACTU_VIDEO_HOST } from '../scripts/lib/actu-videos.mjs'

test('un Reel va sous reels/ du bucket que REEL_BASE sert', () => {
  assert.equal(reelKey('fr-duduk.mp4'), 'reels/fr-duduk.mp4')
  assert.equal(`${ACTU_VIDEO_HOST}/${reelKey('fr-duduk.mp4')}`, REEL_BASE + 'fr-duduk.mp4')
})

test('nom de fichier hors motif refusé', () => {
  for (const bad of ['../x.mp4', 'a/b.mp4', 'x.exe', '']) assert.throws(() => reelKey(bad), bad)
})

test('wrangler épinglé, bucket actu-video, distant, type vidéo', () => {
  const a = r2PutArgs('reels/fr-duduk.mp4', '/tmp/fr-duduk.mp4', 'video/mp4')
  assert.match(a[1], /^wrangler@\d+\.\d+\.\d+$/)
  assert.ok(a.includes('actu-video/reels/fr-duduk.mp4'))
  assert.ok(a.includes('--remote'))
  assert.equal(a[a.indexOf('--content-type') + 1], 'video/mp4')
})
