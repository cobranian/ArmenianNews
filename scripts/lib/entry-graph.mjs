// L'entrée de la coque ne doit dépendre d'aucun octet des données (vite.config.js,
// preloadApp). Rollup écrit dans chaque morceau le nom haché des morceaux qu'il
// importe — statiquement ou dynamiquement — et ce nom entre dans son propre
// hachage : un seul nom du morceau App dans le graphe de l'entrée, et l'entrée
// change à chaque instantané horaire. Rien ne le signale : chaque page reste
// valide, mais toutes les pages statiques changent à chaque déploiement, et la
// première navigation après chacun recharge la page (radio coupée).
//
// Lu par scripts/check-build.mjs sur le build réel, testé par
// test/entry-graph.test.mjs.

// Les morceaux qu'un morceau nomme : `from"./x.js"`, `import("./x.js")`, et les
// listes de préchargement de Vite (`"assets/x.js"`).
export function chunkRefs(code) {
  const out = new Set()
  for (const m of code.matchAll(/["'`](?:\.\/|\/?assets\/)([\w.-]+\.js)["'`]/g)) out.add(m[1])
  return [...out]
}

// Le graphe de l'entrée : elle et tout ce qu'elle nomme, de proche en proche.
// `read(name)` rend le code d'un fichier de assets/ (ou null s'il manque).
export async function entryGraph(entry, read) {
  const seen = new Map()
  const todo = [entry]
  while (todo.length) {
    const name = todo.pop()
    if (seen.has(name)) continue
    const code = await read(name)
    seen.set(name, code ?? '')
    if (code) todo.push(...chunkRefs(code))
  }
  return seen
}

// Les raisons pour lesquelles l'entrée dépendrait des données ([] = découplée).
export function entryCoupling(graph, { appChunk, dataMarks = [] }) {
  const why = []
  for (const [name, code] of graph) {
    if (name === appChunk) why.push(`le graphe de l'entrée inclut le morceau App (${appChunk})`)
    else if (code.includes(appChunk)) why.push(`${name} nomme le morceau App (${appChunk})`)
    for (const mark of dataMarks) if (mark && code.includes(mark)) why.push(`${name} embarque les données (${mark})`)
  }
  return why
}
