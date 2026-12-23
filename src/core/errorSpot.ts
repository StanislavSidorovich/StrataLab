// Where in the student's code an error of the database is. The database names at most the line where the whole statement begins, so the
// place is looked for by the name the error quotes. Said only when there is one place: a wrong pointer is worse than none.

export interface ErrorSpot {
  /** from 1, in the code that was checked */
  line: number
  /** that line, without the spaces around it */
  text: string
  /** what is likely wrong there, when it can be told */
  tip?: string
}

/** Comments and strings blanked out: a name in them is not a name in the code. The lines stay where they are. */
const bare = (code: string) => code.replace(/--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'/g, (m) => m.replace(/[^\n]/g, ' '))

export function errorSpot(code: string, message: string): ErrorSpot | null {
  if (!/not found|does not exist|does not have|invalid (column|object) name|could not be bound/i.test(message)) return null
  const lines = bare(code).split('\n')
  const at = (i: number, tip?: string): ErrorSpot => ({ line: i + 1, text: code.split('\n')[i].trim(), tip })
  // the name the database could not find: the first one in quotes, or after "with name"
  const name = /column named ["']([\w.]+)["']/i.exec(message)?.[1] ?? /["']([\w.]+)["']/.exec(message)?.[1] ?? /with name (\w+)/i.exec(message)?.[1]
  // `b.species.id`: a dot where an underscore belongs, so `b.species` is read as a table of its own
  for (let i = 0; i < lines.length; i++) {
    for (const m of lines[i].matchAll(/(?<![\w.])([A-Za-z_]\w*)\.([A-Za-z_]\w*)\.([A-Za-z_]\w*)/g)) {
      const [all, a, b, c] = m
      if (a.toLowerCase() === 'dbo' || (name && ![a, b].some((x) => x.toLowerCase() === name.toLowerCase()))) continue
      return at(i, `${all} has two dots. Did you mean ${a}.${b}_${c}?`)
    }
  }
  if (!name) return null
  const word = new RegExp(`(?<!\\w)${name.replace(/\./g, '\\.')}(?!\\w)`, 'i')
  const found = lines.flatMap((l, i) => (word.test(l) ? [i] : []))
  return found.length === 1 ? at(found[0], `Check how ${name} is written.`) : null
}
