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

/** "CONCERTS.IDFESTIVAL → FESTIVALS" (the target column only when its name differs). */
export function packLinkText(table: string, l: PackLink): string {
  const from = l.columns.join(', ')
  const to = l.toColumns.join(', ')
  return `${table}.${from} → ${l.to}${to && to.toLowerCase() !== from.toLowerCase() ? `.${to}` : ''}`
}

/** Tables a set of queries names (FROM, JOIN, INTO, UPDATE, DELETE FROM), case-insensitive, in the cards' order. */
export function packTablesUsed(sqls: readonly string[], names: readonly string[]): string[] {
  const text = sqls.join('\n').replace(/--[^\n]*/g, ' ').replace(/'(?:[^']|'')*'/g, "''")
  return names.filter((n) => {
    const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`\\b(?:FROM|JOIN|INTO|UPDATE)\\s+(?:\\[?\\w+\\]?\\.)?\\[?"?${esc}"?\\]?(?![\\w])`, 'i').test(text)
  })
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

/** Every table the pack waits for is in the schema (case-blind); nothing to wait for: loaded. */
export function packTablesLoaded(needed: readonly string[], have: readonly string[]): boolean {
  return needed.every((n) => have.some((h) => same(h, n)))
}
