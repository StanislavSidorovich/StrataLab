// "Allowed values" beside a blank that takes a text: the lists of the CHECK constraints of the rule's tables, all of them side by
// side, so that nothing says which one is wanted. Pure.

export interface ValueList {
  table: string
  column: string
  values: string[]
}

/** The `CHECK (column IN ('a', 'b'))` of each table of the setup script. */
export function checkLists(setup: string): ValueList[] {
  const out: ValueList[] = []
  for (const part of setup.split(/(?=\bCREATE\s+TABLE\b)/i)) {
    const table = /^CREATE\s+TABLE\s+(?:\[?dbo\]?\.)?\[?(\w+)/i.exec(part)?.[1]
    if (!table) continue
    for (const m of part.split(/;\s*(?:\n|$)/)[0].matchAll(/\bCHECK\s*\(\s*\[?(\w+)\]?\s+IN\s*\(((?:\s*N?'(?:[^']|'')*'\s*,?)+)\)/gi))
      out.push({ table, column: m[1], values: [...m[2].matchAll(/N?'((?:[^']|'')*)'/g)].map((v) => v[1].replace(/''/g, "'")) })
  }
  return out
}

/** The lists of the tables of a rule. */
export const listsOf = (lists: readonly ValueList[], tables: readonly string[]) => {
  const mine = new Set(tables.map((t) => t.toLowerCase()))
  return lists.filter((l) => mine.has(l.table.toLowerCase()))
}

/** True when there are two lists or more and no value stands in two of them. */
export function disjoint(lists: readonly ValueList[]): boolean {
  if (lists.length < 2) return false
  const seen = new Set<string>()
  for (const l of lists)
    for (const v of new Set(l.values.map((x) => x.toLowerCase()))) {
      if (seen.has(v)) return false
      seen.add(v)
    }
  return true
}
