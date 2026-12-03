import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { wpImageUrl } from '../scripts/lib/wp-image.mjs'

// La rendition WordPress d'une carte : medium_large (768 px), sinon large,
// sinon l'ORIGINAL — jamais `medium` (300 px). WordPress ne crée medium_large
// que pour un original de plus de 768 px : sans elle, l'original est petit, et
// la miniature 300×200 qu'on prenait à sa place rendait la carte floue
// (Asbarez, 69 cartes sur 120, mesuré le 3 déc. 2026 : original 576×384).

const sizes = (o) => ({ media_details: { sizes: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { source_url: v }])) }, source_url: 'o' })

test('medium_large d’abord : pas d’original de plusieurs Mo quand 768 px existe', () => {
  assert.equal(wpImageUrl(sizes({ medium: 'm', medium_large: 'ml', large: 'l' })), 'ml')
})

test('sans medium_large : large', () => {
  assert.equal(wpImageUrl(sizes({ medium: 'm', large: 'l' })), 'l')
})

test('seulement medium : l’original, pas la miniature', () => {
  assert.equal(wpImageUrl(sizes({ medium: 'm' })), 'o')
})

test('rien : null', () => {
  assert.equal(wpImageUrl(null), null)
  assert.equal(wpImageUrl(undefined), null)
  assert.equal(wpImageUrl({}), null)
})

test('aucune source ne réécrit sa propre sélection', () => {
  const dir = new URL('../scripts/sources/', import.meta.url)
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.mjs'))) {
    assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf-8'), /sizes\.medium\b(?!_)/, f)
  }
})
