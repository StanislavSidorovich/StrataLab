// Triggers, stage C of the T-SQL interpreter (src/core/tsqlRun.ts): reading the DuckDB statement a T-SQL INSERT,
// UPDATE or DELETE was translated into, so Lab can write down the rows it touches into the trigger's `inserted` and
// `deleted` tables. Pure: text in, DuckDB SQL out.
//
// How the rows are found (DuckDB has no triggers and no DML inside a query, so no INSERT … RETURNING into a table):
// - DELETE: before it runs, the same FROM / USING / WHERE as a SELECT of the target's rows → `deleted`.
// - UPDATE: before it runs, the same as a SELECT → `deleted`, and the SET expressions over those rows → `inserted`
//   (computed from the old values, as UPDATE itself does; no rowid needed, so an UPDATE of the key works too).
// - INSERT: the highest rowid before; after it runs, the rows above it → `inserted` (DuckDB appends new rows at the
//   end, also inside a transaction). INSTEAD OF INSERT: the same INSERT into an empty copy of the table.
import { lex, unquote, type Token } from './tsqlScript'

export type DmlVerb = 'INSERT' | 'UPDATE' | 'DELETE'

export interface DmlShape {
  verb: DmlVerb
  /** the target as the DuckDB statement writes it ('main.ORDERS', '"Order Lines"') */
  target: string
  /** where the target name is in the statement (to put another table in its place) */
  targetStart: number
  targetEnd: number
  /** the trigger key of the target table: 'orders', or 'sales.orders' for another schema */
  key: string
  /** the alias the statement gives the target, or null */
  alias: string | null
  /** UPDATE: column (lower case, unquoted) → DuckDB expression */
  sets: { column: string; expr: string }[]
  /** UPDATE … FROM x / DELETE … USING x: the extra tables, as a FROM list ('' when none) */
  from: string
  /** the WHERE condition ('' when none) */
  where: string
}

const isName = (t: Token | undefined) => !!t && (t.type === 'word' || t.type === 'name')

/**
 * 'main.ORDERS' → 'orders'; 'shop.ORDERS' → 'shop.orders'; '"Order Lines"' → 'order lines'. In a database
 * (`database`, after USE) a name without a schema, or with dbo, is that database's. Outside one, `homes` says which
 * default schema beyond main a bare name is found in ('books' → 'exam').
 */
export function tableKey(name: string, database?: string | null, homes?: ReadonlyMap<string, string>): string {
  const parts = lex(name)
    .filter((t) => t.text !== '.')
    .map((t) => unquote(t.text).toLowerCase())
  const table = parts[parts.length - 1] ?? ''
  let schema = parts.length > 1 ? parts[parts.length - 2] : ''
  if (schema === 'dbo' || !schema) schema = parts.length > 2 ? parts[parts.length - 3] : (database?.toLowerCase() ?? '')
  if (!schema) schema = homes?.get(table) ?? ''
  return schema && !['main', 'master', 'temp'].includes(schema) ? `${schema}.${table}` : table
}

/** The shape of a DuckDB INSERT / UPDATE / DELETE, or null for anything else (a CTE before it, MERGE, …). */
export function dmlShape(sql: string, database?: string | null, homes?: ReadonlyMap<string, string>): DmlShape | null {
  const t = lex(sql)
  const verb = t[0]?.up
  let i = 1
  if (verb === 'INSERT') {
    if (t[i]?.up === 'OR') i += 2
    if (t[i]?.up !== 'INTO') return null
    i++
  } else if (verb === 'DELETE') {
    if (t[i]?.up !== 'FROM') return null
    i++
  } else if (verb !== 'UPDATE') return null
  if (!isName(t[i])) return null
  const s = i
  i++
  while (t[i]?.text === '.' && isName(t[i + 1])) i += 2
  const target = sql.slice(t[s].start, t[i - 1].end)
  const shape: DmlShape = { verb: verb as DmlVerb, target, targetStart: t[s].start, targetEnd: t[i - 1].end, key: tableKey(target, database, homes), alias: null, sets: [], from: '', where: '' }
  if (verb === 'INSERT') return shape
  if (t[i]?.up === 'AS' && isName(t[i + 1])) {
    shape.alias = t[i + 1].text
    i += 2
  } else if (isName(t[i]) && !['SET', 'USING', 'WHERE', 'RETURNING'].includes(t[i].up)) {
    shape.alias = t[i].text
    i++
  }
  // The clauses at bracket depth 0.
  const at = (words: string[], from: number) => {
    let depth = 0
    for (let k = from; k < t.length; k++) {
      if (t[k].text === '(') depth++
      else if (t[k].text === ')') depth--
      else if (!depth && words.includes(t[k].up)) return k
    }
    return t.length
  }
  const slice = (a: number, b: number) => (b > a ? sql.slice(t[a].start, t[b - 1].end) : '')
  if (verb === 'UPDATE') {
    if (t[i]?.up !== 'SET') return null
    const end = at(['FROM', 'WHERE', 'RETURNING'], i + 1)
    let depth = 0
    let from = i + 1
    for (let k = i + 1; k <= end; k++) {
      const tok = t[k]
      if (tok?.text === '(') depth++
      else if (tok?.text === ')') depth--
      if (k === end || (!depth && tok.text === ',')) {
        const eq = t.findIndex((x, n) => n >= from && n < k && x.text === '=')
        if (eq < 0) return null
        const col = t[eq - 1]
        shape.sets.push({ column: unquote(col.text).toLowerCase(), expr: slice(eq + 1, k) })
        from = k + 1
      }
    }
    i = end
    if (t[i]?.up === 'FROM') {
      const e = at(['WHERE', 'RETURNING'], i + 1)
      shape.from = slice(i + 1, e)
      i = e
    }
  } else if (t[i]?.up === 'USING') {
    const e = at(['WHERE', 'RETURNING'], i + 1)
    shape.from = slice(i + 1, e)
    i = e
  }
  if (t[i]?.up === 'WHERE') shape.where = slice(i + 1, at(['RETURNING'], i + 1))
  return shape
}

const ref = (s: DmlShape) => s.alias ?? s.target.split('.').pop()!

/** FROM … WHERE … of the rows an UPDATE / DELETE touches. */
function source(s: DmlShape): string {
  return `FROM ${s.target}${s.alias ? ` AS ${s.alias}` : ''}${s.from ? `, ${s.from}` : ''}${s.where ? ` WHERE ${s.where}` : ''}`
}

/** A SELECT of the rows an UPDATE / DELETE will touch, as they are now (one per row even when a join repeats it). */
export function rowsBefore(s: DmlShape): string {
  const r = ref(s)
  if (!s.from) return `SELECT ${r}.* ${source(s)}`
  return `SELECT * EXCLUDE (__lab_rid) FROM (SELECT DISTINCT ON (${r}.rowid) ${r}.rowid AS __lab_rid, ${r}.* ${source(s)})`
}

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`

/** A SELECT of the rows an UPDATE will leave: its SET expressions over the rows it touches, in the table's columns and types. */
export function rowsAfterUpdate(s: DmlShape, columns: { name: string; type: string }[]): string {
  const r = ref(s)
  const cols = columns.map((c) => {
    const set = s.sets.find((x) => x.column === c.name.toLowerCase())
    if (!set) return `${r}.${quoteIdent(c.name)}`
    const expr = /^\s*DEFAULT\s*$/i.test(set.expr) ? 'NULL' : set.expr
    return `CAST((${expr}) AS ${c.type}) AS ${quoteIdent(c.name)}`
  })
  if (!s.from) return `SELECT ${cols.join(', ')} ${source(s)}`
  return `SELECT * EXCLUDE (__lab_rid) FROM (SELECT DISTINCT ON (${r}.rowid) ${r}.rowid AS __lab_rid, ${cols.join(', ')} ${source(s)})`
}

/** The INSERT with another table (an empty copy of the target) in the target's place: INSTEAD OF INSERT reads its rows from it. */
export function insertInto(sql: string, s: DmlShape, table: string): string {
  return sql.slice(0, s.targetStart) + table + sql.slice(s.targetEnd)
}
