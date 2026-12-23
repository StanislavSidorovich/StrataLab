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

/** `alias.column` whose table, known to the project, has no such column: line by line, the first one. */
function wrongColumn(lines: string[], tables: readonly { name: string; columns: string }[]): { line: number; tip: string } | null {
  const columns = new Map(tables.map((t) => [t.name.toLowerCase(), t.columns.split(',').map((c) => c.trim().split(/\s/)[0])]))
  const text = lines.join('\n')
  // the table of the trigger is what inserted and deleted hold
  const own = /\btrigger\s+[\w.]+\s+on\s+(?:dbo\.)?(\w+)/i.exec(text)?.[1]
  const of = new Map<string, string>()
  for (const t of columns.keys()) of.set(t, t)
  for (const [, table, alias] of text.matchAll(/\b(?:from|join)\s+(?:dbo\.)?(\w+)(?:\s+(?:as\s+)?(\w+))?/gi)) {
    const real = /^(inserted|deleted)$/i.test(table) ? own : table
    if (!real) continue
    of.set(table.toLowerCase(), real.toLowerCase())
    if (alias) of.set(alias.toLowerCase(), real.toLowerCase())
  }
  for (let i = 0; i < lines.length; i++) {
    for (const [, alias, column] of lines[i].matchAll(/(?<![\w.])([A-Za-z_]\w*)\.([A-Za-z_]\w*)(?![\w.])/g)) {
      const table = of.get(alias.toLowerCase())
      const has = table ? columns.get(table) : undefined
      if (!has || has.some((c) => c.toLowerCase() === column.toLowerCase())) continue
      // one letter too many or too few is the usual slip
      const near = has.find((c) => oneOff(c.toLowerCase(), column.toLowerCase()))
      return { line: i, tip: `${table!.toUpperCase()} has no column ${column}.${near ? ` Did you mean ${near}?` : ''}` }
    }
  }
  return null
}

/** One letter more, less or different. */
function oneOff(a: string, b: string): boolean {
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return [a.slice(i + 1) === b.slice(i), a.slice(i) === b.slice(i + 1), a.slice(i + 1) === b.slice(i + 1)].some(Boolean)
}

export function errorSpot(code: string, message: string, tables: readonly { name: string; columns: string }[] = []): ErrorSpot | null {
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
  const column = wrongColumn(lines, tables)
  if (column) return at(column.line, column.tip)
  if (!name) return null
  const word = new RegExp(`(?<!\\w)${name.replace(/\./g, '\\.')}(?!\\w)`, 'i')
  const found = lines.flatMap((l, i) => (word.test(l) ? [i] : []))
  return found.length === 1 ? at(found[0], `Check how ${name} is written.`) : null
}
