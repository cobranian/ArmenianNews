// L'îlot vidéo des pages statiques (src/videoIsland.js, src/videoData.js) :
//   - les données sérialisées par la page (jsonForScript) se relisent à
//     l'identique, « </script> » compris ;
//   - une liste où une entrée est mal formée est refusée EN BLOC : les cartes
//     portent leur index, un trou décalerait toutes les suivantes ;
//   - un index de carte hors liste ne désigne rien ;
//   - le branchement : l'îlot vient du bundle d'entrée (main.jsx), softnav le
//     démonte AVANT l'échange du corps et le remonte APRÈS l'historique.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseVideoData, videoIndexOf } from '../src/videoData.js'
import { jsonForScript } from '../scripts/lib/culture-pages.mjs'

const lire = (p) => readFileSync(new URL(p, import.meta.url), 'utf-8')
const V = (slug, title = `T ${slug}`) => ({ slug, youtube: 'abcdefghijk', title })

test('aller-retour : jsonForScript puis parseVideoData rend le texte exact, sans « < » brut', () => {
  const list = [V('a', 'Fin </script><b> & “guillemets”'), V('b', 'Ligne\u2028séparée')]
  const text = jsonForScript(list)
  assert.ok(!/[<>&\u2028\u2029]/.test(text))
  assert.deepEqual(parseVideoData(text), list)
})

test('données illisibles ou mal formées : aucune vidéo', () => {
  assert.deepEqual(parseVideoData(undefined), [])
  assert.deepEqual(parseVideoData('pas du json'), [])
  assert.deepEqual(parseVideoData('{"a":1}'), [])
  assert.deepEqual(parseVideoData(JSON.stringify([V('a'), { slug: 'b', youtube: 'court', title: 'x' }])), [], 'refus en bloc')
  assert.deepEqual(parseVideoData(JSON.stringify([V('a'), null])), [])
})

test('champs en trop retirés', () => {
  assert.deepEqual(parseVideoData(JSON.stringify([{ ...V('a'), extra: 1 }])), [V('a')])
})

test('videoIndexOf : un entier dans la liste, sinon null', () => {
  const list = [V('a'), V('b')]
  assert.equal(videoIndexOf('0', list), 0)
  assert.equal(videoIndexOf('1', list), 1)
  assert.equal(videoIndexOf('2', list), null)
  assert.equal(videoIndexOf('-1', list), null)
  assert.equal(videoIndexOf('1.5', list), null)
  assert.equal(videoIndexOf(null, list), null)
})

test('branchement : l’entrée monte les îlots, softnav les démonte avant l’échange et les remonte après', () => {
  const main = lire('../src/main.jsx')
  assert.match(main, /import \{ mountVideoIslands \} from '\.\/videoIsland\.js'/)
  assert.match(main, /islands,\s*\}\)/)
  const soft = lire('../src/softnav.js')
  const swap = soft.slice(soft.indexOf('async function swap('))
  const off = swap.indexOf('unislands?.()')
  const body = swap.indexOf('for (const n of [...document.body.childNodes])')
  const commit = swap.indexOf('commit()')
  const on = swap.indexOf('unislands = islands ? islands() : null')
  assert.ok(off > 0 && off < body, 'démontés avant de toucher au corps')
  assert.ok(on > commit, 'remontés après l’historique')
  const island = lire('../src/videoIsland.js')
  assert.match(island, /MOUNTED\.has\(grid\)/, 'idempotent : jamais deux racines pour un îlot')
  assert.match(island, /e\.defaultPrevented \|\| e\.button !== 0 \|\| e\.ctrlKey \|\| e\.metaKey \|\| e\.shiftKey \|\| e\.altKey/)
})
