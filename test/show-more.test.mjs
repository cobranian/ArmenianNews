// « Afficher plus » des pages statiques Culture (src/showMore.js) : neuf
// cartes de plus par clic, focus sur le lien de la première révélée SANS
// défilement, bouton retiré quand plus rien n'est masqué. Sans navigateur : un
// faux DOM réduit à ce que revealMore touche.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { revealMore, MORE_STEP } from '../src/showMore.js'

function fakeSection(n) {
  const focused = []
  const cards = Array.from({ length: n }, (_, i) => {
    const attrs = new Set(['data-more-hidden'])
    const link = { focus: (opts) => focused.push([i, opts]) }
    return {
      i,
      attrs,
      removeAttribute: (a) => attrs.delete(a),
      querySelector: (sel) => (sel === 'a' ? link : null),
    }
  })
  let actions = { removed: false, remove() { this.removed = true } }
  const section = {
    querySelectorAll: (sel) => (sel === '[data-more-hidden]' ? cards.filter((c) => c.attrs.has('data-more-hidden')) : []),
    querySelector: (sel) => (sel === '[data-more-actions]' && !actions.removed ? actions : null),
  }
  return { section, cards, focused, actions }
}

test('neuf de plus par clic, focus sur la première révélée sans défilement', () => {
  assert.equal(MORE_STEP, 9)
  const { section, cards, focused, actions } = fakeSection(20)
  assert.equal(revealMore(section), 11)
  assert.deepEqual(cards.filter((c) => !c.attrs.has('data-more-hidden')).map((c) => c.i), [0, 1, 2, 3, 4, 5, 6, 7, 8])
  assert.deepEqual(focused, [[0, { preventScroll: true }]])
  assert.equal(actions.removed, false, 'il en reste : le bouton reste')
  assert.equal(revealMore(section), 2)
  assert.deepEqual(focused.at(-1), [9, { preventScroll: true }])
  assert.equal(revealMore(section), 0)
  assert.equal(actions.removed, true, 'plus rien à révéler : bouton retiré')
})

test('rien de masqué : aucun focus, bouton retiré', () => {
  const { section, focused, actions } = fakeSection(0)
  assert.equal(revealMore(section), 0)
  assert.deepEqual(focused, [])
  assert.equal(actions.removed, true)
})
