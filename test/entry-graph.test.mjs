// L'invariant gardé ici : le graphe du script d'entrée (la coque : barre radio,
// navigation sans rechargement) ne nomme jamais le morceau App et n'embarque
// pas news.json. Sinon son hachage suit chaque instantané horaire — toutes les
// pages statiques changent à chaque déploiement, et sameVersion fait recharger
// la première navigation qui suit (radio coupée). scripts/check-build.mjs
// applique ces fonctions au build réel.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chunkRefs, entryGraph, entryCoupling } from '../scripts/lib/entry-graph.mjs'

test('chunkRefs : imports statiques, dynamiques et listes de préchargement de Vite', () => {
  const code = 'import{a as r}from"./client-AAA.js";const l=()=>import("./fr-BBB.js");__vitePreload(()=>import("./x-CCC.js"),["assets/x-CCC.js","assets/d-DDD.js"])'
  assert.deepEqual(chunkRefs(code).sort(), ['client-AAA.js', 'd-DDD.js', 'fr-BBB.js', 'x-CCC.js'])
})

const files = (map) => async (name) => map[name] ?? null

test('entryCoupling : une entrée découplée', async () => {
  const graph = await entryGraph(
    'index-E.js',
    files({
      'index-E.js': 'import"./client-S.js";const h=document.querySelector("link[data-app]")',
      'client-S.js': 'export const react=1;const f=()=>import("./fr-L.js")',
      'fr-L.js': 'export default {}',
      'mountApp-A.js': 'import"./client-S.js";const news={"generatedAt":"2026-11-28T11:26:26.296Z"}',
    }),
  )
  assert.deepEqual([...graph.keys()].sort(), ['client-S.js', 'fr-L.js', 'index-E.js'])
  assert.deepEqual(entryCoupling(graph, { appChunk: 'mountApp-A.js', dataMarks: ['2026-11-28T11:26:26.296Z'] }), [])
})

test('entryCoupling : l’entrée qui importe le morceau App est couplée', async () => {
  const graph = await entryGraph(
    'index-E.js',
    files({
      'index-E.js': 'const l=()=>import("./mountApp-A.js")',
      'mountApp-A.js': 'const news={"generatedAt":"2026-11-28T11:26:26.296Z"}',
    }),
  )
  const why = entryCoupling(graph, { appChunk: 'mountApp-A.js', dataMarks: ['2026-11-28T11:26:26.296Z'] })
  assert.ok(why.some((w) => /inclut le morceau App/.test(w)))
  assert.ok(why.some((w) => /embarque les données/.test(w)))
})

test('entryCoupling : un morceau partagé qui embarque les données est couplé', async () => {
  const graph = await entryGraph(
    'index-E.js',
    files({
      'index-E.js': 'import"./shared-S.js"',
      'shared-S.js': 'export const n={"generatedAt":"2026-11-28T11:26:26.296Z"}',
    }),
  )
  assert.deepEqual(entryCoupling(graph, { appChunk: 'mountApp-A.js', dataMarks: ['2026-11-28T11:26:26.296Z'] }), [
    'shared-S.js embarque les données (2026-11-28T11:26:26.296Z)',
  ])
})
