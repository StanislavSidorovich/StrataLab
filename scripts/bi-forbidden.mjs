// The list of forbidden names for the Business Intelligence imports. It is kept outside the repository: `--forbidden <file>`,
// else the BI_FORBIDDEN variable, else `private/bi-forbidden.txt` in a folder above this checkout.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

export function forbiddenFile(args) {
  const at = args.indexOf('--forbidden')
  if (at >= 0) return args.splice(at, 2)[1]
  if (process.env.BI_FORBIDDEN) return process.env.BI_FORBIDDEN
  for (let dir = resolve('.'); dirname(dir) !== dir; dir = dirname(dir)) {
    const file = join(dir, 'private', 'bi-forbidden.txt')
    if (existsSync(file)) return file
  }
  return null
}

/** The words, or null when there is no list (`--no-forbidden` then says to go on without one: []). */
export function readForbidden(args, parse) {
  const skip = args.indexOf('--no-forbidden')
  if (skip >= 0) return args.splice(skip, 1) && []
  const file = forbiddenFile(args)
  if (!file) return null
  const words = parse(readFileSync(file, 'utf8'))
  console.log(`Forbidden names: ${words.length} from ${file}`)
  return words
}
