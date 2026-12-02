// Armenopole publie parfois le MÊME événement sous deux adresses (AYK, déc.
// 2026) : il paraissait deux fois. Même titre, même date et même lieu = un
// seul ; un même titre dans deux pays reste deux événements.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dedupeEvents } from '../scripts/sources/armenopole.mjs'

const ev = (url, over = {}) => ({ title: 'AYK', date: '2026-12-01T18:00', location: 'Lyon', url, ...over })

test('même événement sous deux adresses : le premier seul reste', () => {
  assert.deepEqual(dedupeEvents([ev('/a'), ev('/b', { title: ' ayk ' }), ev('/a')]).map((e) => e.url), ['/a'])
})

test('autre lieu, autre heure, ou sans date : rien n’est retiré', () => {
  const list = [ev('/a'), ev('/b', { location: 'Paris' }), ev('/c', { date: '2026-12-02T18:00' }), ev('/d', { date: null }), ev('/e', { date: null })]
  assert.equal(dedupeEvents(list).length, 5)
})
