// Garde : le retour au modèle après un refus (édition « L'actualité en vidéo »).
import test from 'node:test'
import assert from 'node:assert/strict'
import { withFeedback } from '../scripts/lib/actu-feedback.mjs'

const msgs = [{ role: 'system', content: 's' }, { role: 'user', content: 'u' }]

test('withFeedback : raisons ajoutées au dernier message, l’entrée intacte', () => {
  const out = withFeedback(msgs, ['a', 'b'])
  assert.equal(out[0].content, 's')
  assert.match(out[1].content, /^u[\s\S]*REFUSÉE[\s\S]*- a\n- b$/)
  assert.equal(msgs[1].content, 'u')
})
test('withFeedback : sans refus, les messages d’origine', () => {
  assert.equal(withFeedback(msgs, []), msgs)
  assert.equal(withFeedback(msgs), msgs)
})
