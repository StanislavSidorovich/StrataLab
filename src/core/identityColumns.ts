// Which tables of the database have an IDENTITY column. A T-SQL IDENTITY is a DuckDB sequence used as the column's
// default (src/dialects/translate.py), named …_<column>_seq (DBCC CHECKIDENT's new ones too: src/core/tsqlRun.ts).
// The translator needs this for INSERT without a column list: SQL Server fills every column but the IDENTITY one.

/** One row per column of every table, in the table's order. */
export const IDENTITY_COLUMNS_SQL =
  'SELECT schema_name, table_name, column_name, data_type, column_default FROM duckdb_columns() WHERE NOT internal ORDER BY schema_name, table_name, column_index'

export interface ColumnRow {
  schema_name: string
  table_name: string
  column_name: string
  column_default?: string | null
}

export interface IdentityTable {
  /** the IDENTITY column */
  column: string
  /** every other column, in the table's order */
  others: string[]
}

const word = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}_]/gu, '_')

/** The sequence of a column's default when that default makes it an IDENTITY column here, else null. */
export function identitySequence(column: string, columnDefault: unknown): string | null {
  const m = /^nextval\('((?:[^']|'')*)'\)$/i.exec(String(columnDefault ?? '').trim())
  if (!m) return null
  const name = m[1].replace(/''/g, "'")
  return word(name.replace(/"/g, '')).endsWith(`_${word(column)}_seq`) ? name : null
}

/** 'schema.table' (lower case) → its IDENTITY column and the others. Tables without one are left out. */
export function identityTables(rows: ColumnRow[]): Record<string, IdentityTable> {
  const tables = new Map<string, ColumnRow[]>()
  for (const r of rows) {
    const key = `${r.schema_name}.${r.table_name}`.toLowerCase()
    const list = tables.get(key)
    if (list) list.push(r)
    else tables.set(key, [r])
  }
  const out: Record<string, IdentityTable> = {}
  for (const [key, cols] of tables) {
    const id = cols.find((c) => identitySequence(c.column_name, c.column_default))
    if (id) out[key] = { column: id.column_name, others: cols.filter((c) => c !== id).map((c) => c.column_name) }
  }
  return out
}
