// The schema slide of a question pack (Jorge's Music Festivals and the like): the tables of the pack's schema as the database has them
// (columns, primary key, foreign keys), read from DuckDB's catalog by the UI and shaped here. Pure: no DuckDB, no React.

export interface PackColumn {
  name: string
  type: string
}
export interface PackConstraint {
  table: string
  /** 'PRIMARY KEY' | 'FOREIGN KEY' | 'UNIQUE' | … as duckdb_constraints() says */
  type: string
  columns: string[]
  refTable?: string | null
  refColumns?: string[] | null
}
export interface PackLink {
  columns: string[]
  to: string
  toColumns: string[]
}
export interface PackCard {
  name: string
  columns: PackColumn[]
  key: string[]
  links: PackLink[]
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/**
 * One card per table, in catalog order: its columns, its primary key (the columns in key order) and the foreign keys it holds.
 * Constraints of tables not in the list are left out; a foreign key to a table outside the list is kept (the card says where it points).
 */
export function packCards(tables: readonly { name: string; columns: readonly PackColumn[] }[], constraints: readonly PackConstraint[]): PackCard[] {
  return tables.map((t) => {
    const mine = constraints.filter((c) => same(c.table, t.name))
    const pk = mine.find((c) => c.type === 'PRIMARY KEY')
    const links: PackLink[] = []
    for (const c of mine) {
      if (c.type !== 'FOREIGN KEY' || !c.refTable) continue
      // the same key from the database and from the script is shown once
      if (links.some((l) => same(l.to, c.refTable!) && l.columns.join(',').toLowerCase() === c.columns.join(',').toLowerCase())) continue
      links.push({ columns: [...c.columns], to: c.refTable, toColumns: [...(c.refColumns ?? [])] })
    }
    return { name: t.name, columns: [...t.columns], key: pk ? [...pk.columns] : [], links }
  })
}

/**
 * Cards for Lab's own tables (the demo shop, Kaiyo Trading), whose keys and links are written down in the lesson data rather than read
 * from the database: the same shape as `packCards`, so the schema slide draws them as the pack's model. The key is the first column;
 * `typeOf` gives a column's type ('' when the tables are not loaded yet).
 */
export function staticCards(
  tables: readonly { name: string; columns: readonly string[]; key: string; links: readonly { from: string; to: string; toColumn: string }[] }[],
  typeOf: (table: string, column: string) => string = () => '',
): PackCard[] {
  return tables.map((t) => ({
    name: t.name,
    columns: t.columns.map((c) => ({ name: c, type: typeOf(t.name, c) })),
    key: [t.key],
    links: t.links.map((l) => ({ columns: [l.from], to: l.to, toColumns: [l.toColumn] })),
  }))
}

/** "CONCERTS.IDFESTIVAL → FESTIVALS" (the target column only when its name differs). */
export function packLinkText(table: string, l: PackLink): string {
  const from = l.columns.join(', ')
  const to = l.toColumns.join(', ')
  return `${table}.${from} → ${l.to}${to && to.toLowerCase() !== from.toLowerCase() ? `.${to}` : ''}`
}

/** Tables a set of queries names (FROM, JOIN, INTO, UPDATE, DELETE FROM), case-insensitive, in the cards' order. */
export function packTablesUsed(sqls: readonly string[], names: readonly string[]): string[] {
  const text = sqls.join('\n').replace(/--[^\n]*/g, ' ').replace(/'(?:[^'\n]|'')*'/g, "''")
  return names.filter((n) => {
    const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`\\b(?:FROM|JOIN|INTO|UPDATE)\\s+(?:\\[?\\w+\\]?\\.)?\\[?"?${esc}"?\\]?(?![\\w])`, 'i').test(text)
  })
}

/** At most this many tables stand under a question before Reveal. */
export const QUESTION_TABLES_MAX = 3

/**
 * The tables to show under one question, in the order its text meets them: first the question's own text (a short query in it), then the
 * right option's query, then the other options'. At most `max`. A question that names no known table gives none.
 */
export function questionTables(question: string, rightSql: string | undefined, otherSqls: readonly (string | undefined)[], names: readonly string[], max = QUESTION_TABLES_MAX): string[] {
  const out: string[] = []
  for (const text of [question, rightSql ?? '', ...otherSqls.map((s) => s ?? '')]) {
    const clean = text.replace(/--[^\n]*/g, ' ').replace(/'(?:[^'\n]|'')*'/g, "''")
    packTablesUsed([text], names)
      // where the query names it (FROM books), not where the prose happens to say the word
      .map((n) => ({ n, at: clean.search(new RegExp(`\\b(?:FROM|JOIN|INTO|UPDATE)\\s+(?:\\[?\\w+\\]?\\.)?\\[?"?${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`, 'i')) }))
      .sort((a, b) => a.at - b.at)
      .forEach(({ n }) => out.includes(n) || out.push(n))
  }
  return out.slice(0, max)
}

/**
 * Foreign keys a T-SQL script adds with `ALTER TABLE x ADD CONSTRAINT n FOREIGN KEY (a) REFERENCES y (b)` (PowerDesigner's scripts):
 * DuckDB cannot add a foreign key to an existing table, so the database never has them; the slide reads them from the pack's setup.
 * Brackets, `dbo.` and quotes are dropped; `WITH CHECK`/`NOCHECK` between the table and ADD is allowed.
 */
export function scriptForeignKeys(script: string): PackConstraint[] {
  const name = String.raw`(?:\[?\w+\]?\.)?\[?"?(\w+)"?\]?`
  const cols = String.raw`\(([^)]*)\)`
  const re = new RegExp(
    String.raw`alter\s+table\s+${name}\s+(?:with\s+(?:no)?check\s+)?add\s+(?:constraint\s+\[?\w+\]?\s+)?foreign\s+key\s*${cols}\s*references\s+${name}\s*${cols}`,
    'gi',
  )
  const list = (s: string) => s.split(',').map((c) => c.trim().replace(/^[[("]+|[\])"]+$/g, '')).filter(Boolean)
  const out: PackConstraint[] = []
  for (const m of script.replace(/--[^\n]*/g, ' ').matchAll(re))
    out.push({ table: m[1], type: 'FOREIGN KEY', columns: list(m[2]), refTable: m[3], refColumns: list(m[4]) })
  return out
}

/** duckdb_constraints() returns lists as arrays or as Arrow vectors: plain strings either way. */
export function toNames(v: unknown): string[] {
  if (v == null) return []
  if (Array.isArray(v)) return v.map(String)
  const it = v as { toArray?: () => unknown[] }
  if (typeof it.toArray === 'function') return Array.from(it.toArray(), String)
  return [String(v)]
}

/**
 * The tables a pack waits for before its options can run (and before the check on open): the tables its `setup` creates when it has one
 * (the script makes them all at once), else the tables its right options read or write (a wrong option may name a table on purpose).
 * Names a query makes itself (a CTE, a CREATE TABLE of the same query), table functions (`read_csv(…)`) and names qualified with another
 * schema (`information_schema.tables`) are left out; `dbo.` and the pack's own schema count as unqualified. Case kept from the first use.
 */
export function packTablesNeeded(rightSqls: readonly string[], setup?: string, schema = 'main'): string[] {
  const clean = (s: string) => s.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/'(?:[^']|'')*'/g, "''")
  const ident = String.raw`(?:(\[[^\]]+\]|"[^"]+"|\w+)\s*\.\s*)?(\[[^\]]+\]|"[^"]+"|\w+)`
  const bare = (s: string) => s.replace(/^[["]|[\]"]$/g, '')
  const own = (q: string | undefined) => !q || ['dbo', schema.toLowerCase()].includes(bare(q).toLowerCase())
  const out: string[] = []
  const add = (n: string) => {
    if (!out.some((o) => same(o, n))) out.push(n)
  }
  const created = (text: string) =>
    [...text.matchAll(new RegExp(String.raw`\bcreate\s+(?:or\s+replace\s+)?table\s+(?:if\s+not\s+exists\s+)?${ident}`, 'gi'))].filter((m) => own(m[1])).map((m) => bare(m[2]))
  if (setup && setup.trim()) {
    created(clean(setup)).forEach(add)
    if (out.length) return out
  }
  for (const raw of rightSqls) {
    const text = clean(raw)
    const made = new Set([
      ...created(text).map((n) => n.toLowerCase()),
      ...[...text.matchAll(/(?:\bwith(?:\s+recursive)?|,)\s+(\w+)\s*(?:\([^)]*\)\s*)?as\s*(?:not\s+)?(?:materialized\s*)?\(/gi)].map((m) => m[1].toLowerCase()),
    ])
    for (const m of text.matchAll(new RegExp(String.raw`\b(?:from|join|into|update)\s+${ident}(?![\w.]|\s*\()`, 'gi'))) {
      const name = bare(m[2])
      if (!own(m[1]) || made.has(name.toLowerCase()) || /^(?:select|values|lateral|unnest)$/i.test(name)) continue
      add(name)
    }
  }
  return out
}

/**
 * The pack's own tables, for its model slide and the tables under its questions: what its `setup` creates plus what any of its options'
 * queries names (right or wrong; rules of packTablesNeeded), so a leftover table in the same schema (`main.mini_customers`) stays off
 * the slide. Empty when the pack names none (no setup, no query): then the caller shows the whole schema.
 */
export function packOwnTables(sqls: readonly string[], setup?: string, schema = 'main'): string[] {
  const out = setup && setup.trim() ? packTablesNeeded([], setup, schema) : []
  for (const n of packTablesNeeded(sqls, undefined, schema)) if (!out.some((o) => same(o, n))) out.push(n)
  return out
}

/** The tables of the schema that are the pack's own (case-blind), in catalog order; all of them when the pack names none. */
export function onlyPackTables<T extends { name: string }>(tables: readonly T[], own: readonly string[]): T[] {
  return own.length ? tables.filter((t) => own.some((o) => same(o, t.name))) : [...tables]
}

/** Every table the pack waits for is in the schema (case-blind); nothing to wait for: loaded. */
export function packTablesLoaded(needed: readonly string[], have: readonly string[]): boolean {
  return needed.every((n) => have.some((h) => same(h, n)))
}

/**
 * The model slide's columns of boxes: a table that holds foreign keys stands left of the tables it points at, so every line runs
 * left to right. Column = the longest chain of foreign keys that reaches the table (a table nobody points at and that points at
 * nothing goes to the first column). A cycle (or a table pointing at itself) is cut where it closes. Inside a column the tables are
 * ordered by where the lines to them start: the place of the table in the column before, then the row of the foreign key in it
 * (fewer crossing lines), ties in catalog order.
 * No links at all: one column per table is no use, so `null` (the slide wraps the boxes as a grid).
 */
export function packLayers(cards: readonly PackCard[]): string[][] | null {
  const names = cards.map((c) => c.name)
  const idx = (n: string) => names.findIndex((x) => same(x, n))
  const edges: [number, number, number][] = [] // from, to, row of the foreign key's first column in `from`
  cards.forEach((c, i) => {
    for (const l of c.links) {
      const j = idx(l.to)
      const row = Math.max(0, c.columns.findIndex((col) => same(col.name, l.columns[0] ?? '')))
      if (j >= 0 && j !== i && !edges.some(([a, b]) => a === i && b === j)) edges.push([i, j, row])
    }
  })
  if (edges.length === 0) return null
  // longest path from a table nobody points at; a back edge found by the search is dropped (cycle cut)
  const layer = names.map(() => 0)
  const keep: [number, number, number][] = []
  const state = names.map(() => 0) // 0 new, 1 on the stack, 2 done
  const visit = (i: number) => {
    state[i] = 1
    for (const e of edges.filter(([a]) => a === i)) {
      if (state[e[1]] === 1) continue // closes a cycle
      keep.push(e)
      if (state[e[1]] === 0) visit(e[1])
    }
    state[i] = 2
  }
  names.forEach((_, i) => state[i] === 0 && !edges.some(([, b]) => b === i) && visit(i))
  names.forEach((_, i) => state[i] === 0 && visit(i))
  for (let pass = 0; pass < names.length; pass++) for (const [a, b] of keep) if (layer[b] < layer[a] + 1) layer[b] = layer[a] + 1
  const cols: number[][] = []
  layer.forEach((l, i) => (cols[l] ??= []).push(i))
  const pos = names.map(() => 0)
  const out: number[][] = []
  for (const col of cols.filter(Boolean)) {
    const prev = out[out.length - 1]
    const score = (i: number) => {
      const near = keep.filter(([a, b]) => b === i && prev?.includes(a)).map(([a, , row]) => pos[a] * 1000 + row)
      return near.length ? near.reduce((s, x) => s + x, 0) / near.length : Number.POSITIVE_INFINITY
    }
    const sorted = [...col].sort((a, b) => {
      const d = score(a) - score(b)
      return Number.isNaN(d) || d === 0 ? a - b : d
    })
    sorted.forEach((i, k) => (pos[i] = k))
    out.push(sorted)
  }
  return out.map((c) => c.map((i) => names[i]))
}

/**
 * Column types as the script that made the tables writes them (`numeric`, `varchar(50)`, `datetime`): the course's own words, which the
 * class knows from SQL Server, rather than DuckDB's (`DECIMAL(18,0)`, `TIMESTAMP`). Keys are lower-case table and column names.
 */
export function scriptColumnTypes(script: string): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {}
  const text = script.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ')
  const head = /\bcreate\s+table\s+(?:(?:\[[^\]]+\]|"[^"]+"|\w+)\s*\.\s*)?(\[[^\]]+\]|"[^"]+"|\w+)\s*\(/gi
  for (const m of text.matchAll(head)) {
    // the body up to the bracket that closes the one after the name
    let depth = 1
    let k = m.index! + m[0].length
    const start = k
    for (; k < text.length && depth > 0; k++) depth += text[k] === '(' ? 1 : text[k] === ')' ? -1 : 0
    const body = text.slice(start, k - 1)
    const parts: string[] = []
    let cur = ''
    let d = 0
    for (const ch of body) {
      if (ch === ',' && d === 0) {
        parts.push(cur)
        cur = ''
        continue
      }
      d += ch === '(' ? 1 : ch === ')' ? -1 : 0
      cur += ch
    }
    parts.push(cur)
    const table: Record<string, string> = {}
    for (const p of parts) {
      const c = p.trim().match(/^(\[[^\]]+\]|"[^"]+"|\w+)\s+(\w+(?:\s*\(\s*[\w\s,]+\))?)/)
      if (!c || /^(?:constraint|primary|foreign|unique|check|index)$/i.test(c[1])) continue
      table[c[1].replace(/^[["]|[\]"]$/g, '').toLowerCase()] = c[2].replace(/\s+/g, '').toLowerCase()
    }
    out[m[1].replace(/^[["]|[\]"]$/g, '').toLowerCase()] = table
  }
  return out
}

/** DuckDB's type, short and lower-case for a box on the slide: DECIMAL(18,0) → numeric, VARCHAR → varchar, TIMESTAMP → datetime. */
export function shortType(t: string): string {
  const u = t.trim().toUpperCase()
  if (/^DECIMAL\(\d+,\s*0\)$/.test(u)) return 'numeric'
  if (u.startsWith('DECIMAL') || u.startsWith('NUMERIC')) return u.toLowerCase().replace(/\s+/g, '')
  if (u === 'TIMESTAMP' || u.startsWith('TIMESTAMP ')) return 'datetime'
  if (u === 'DOUBLE' || u === 'FLOAT') return 'float'
  if (u === 'INTEGER') return 'int'
  if (u === 'BOOLEAN') return 'bit'
  return u.toLowerCase()
}
