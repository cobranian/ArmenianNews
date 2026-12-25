// Contrôle de chemins en ligne de commande : un chemin par ligne sur l'entrée
// standard, chacun jugé comme un AJOUT (dossier ET extension permis — le plus
// strict). Sortie 0 si tout passe ; sinon 1, et les chemins refusés sur
// l'erreur standard, un par ligne. `--culture` : liste CULTURE_ALLOW
// (src/data/culture/), sinon ROBOT_ALLOW. Toute autre option : sortie 2.
//
// articles-publish.yml le lit sur la BRANCHE DE BASE (git show), jamais sur
// la branche relue : une PR qui modifierait ce fichier ne se jugerait pas
// elle-même.
import { readFileSync } from 'node:fs'
import { checkPaths, CULTURE_ALLOW, ROBOT_ALLOW } from './lib/robot-paths.mjs'

const args = process.argv.slice(2)
if (args.some((a) => a !== '--culture')) {
  process.stderr.write(`robot-paths-check : option inconnue (${args.join(' ')})\n`)
  process.exit(2)
}
const allow = args.includes('--culture') ? CULTURE_ALLOW : ROBOT_ALLOW

const chemins = readFileSync(0, 'utf8')
  .split('\n')
  .map((l) => l.replace(/\r$/, ''))
  .filter((l) => l !== '')

const { ok, refused } = checkPaths(
  chemins.map((path) => ({ status: 'A', path })),
  allow,
)
if (!ok) {
  process.stderr.write(refused.join('\n') + '\n')
  process.exit(1)
}
