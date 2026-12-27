// Who an id is: "6 · Ines". The name is read from the project's own tables, along the links written in its `setup`. Pure.
import type { SetupTable } from './projectSchema'

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** The column that names a row of a table: a first name before a whole name before anything that ends in "name". */
function nameColumn(t: SetupTable): string | undefined {
  const find = (re: RegExp) => t.columns.find((c) => re.test(c.name) && /char|text/i.test(c.type))?.name
  return find(/^first_?name$/i) ?? find(/^(full_?)?name$/i) ?? find(/name$/i)
}

/** The query that gives (id, name) for the values of `table.column`; null when its links lead to no name within three tables. */
export function nameQuery(tables: readonly SetupTable[], table: string, column: string): string | null {
  const find = (n: string) => tables.find((t) => same(t.name, n))
  const link = find(table)?.links.find((l) => l.columns.length === 1 && same(l.columns[0], column))
  if (!link || link.toColumns.length !== 1) return null
  let at = find(link.to)
  if (!at) return null
  const from = [`${at.name} a0`]
  const id = `a0.${link.toColumns[0]}`
  for (let hop = 0; hop < 3; hop++) {
    const name = nameColumn(at)
    if (name) return `SELECT ${id}, a${hop}.${name} FROM ${from.join(' ')}`
    // a row that is a row of another table (a vet is an employee): its key is itself a link
    const up: SetupTable['links'][number] | undefined = at.links.find((l) => l.columns.length === 1 && l.toColumns.length === 1 && at!.key.length === 1 && same(l.columns[0], at!.key[0]))
      ?? (at.links.length === 1 && at.links[0].columns.length === 1 && at.links[0].toColumns.length === 1 ? at.links[0] : undefined)
    const next: SetupTable | undefined = up && find(up.to)
    if (!up || !next) return null
    from.push(`JOIN ${next.name} a${hop + 1} ON a${hop + 1}.${up.toColumns[0]} = a${hop}.${up.columns[0]}`)
    at = next
  }
  return null
}

export const namesOf = (rows: readonly (readonly (string | number | null)[])[]) => new Map(rows.filter((r) => r[1] !== null).map((r) => [String(r[0]), String(r[1])]))
