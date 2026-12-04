// ON DELETE / ON UPDATE actions of foreign keys, for the T-SQL tab (src/dialects/translate.py, "Referential actions").
// DuckDB keeps a foreign key but not its action (CASCADE, SET NULL, SET DEFAULT): the translation drops it. So that a
// DELETE in a later Run can still carry the action out, Lab writes it into a comment on the key's first column (a comment
// lives and dies with the table, so a table made again without the action loses it) and reads it back, together with
// DuckDB's own list of keys, before each translation in the T-SQL tab.
import type { TranslatedStatement } from '../dialects/tsql'
import { quoteString } from './sql'

/** A key a CREATE TABLE / ALTER TABLE of the script made (translate.py's fkActions). */
export interface FkAction {
  /** the child table as DuckDB SQL names it (FESTIVALS, music_festivals.EDITIONS) */
  childSql: string
  columns: string[]
  /** 'schema.table' of the parent, lower case */
  parent: string
  refColumns: string[]
  onDelete: string
  onUpdate: string
  name: string | null
}

/** A key the database holds, as translate.py reads it from the context. */
export interface DbFk {
  /** 'schema.table', lower case */
  child: string
  childSql: string
  columns: string[]
  parent: string
  refColumns: string[]
  onDelete: string
  onUpdate: string
  name: string | null
}

export const FK_COMMENT = 'lab:fk '

interface Kept {
  ref: string
  cols: string[]
  del: string
  upd: string
  name: string | null
}

const lower = (xs: string[]) => xs.map((x) => x.toLowerCase())
const same = (a: string[], b: string[]) => a.length === b.length && lower(a).every((x, i) => x === b[i].toLowerCase())
const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`

/**
 * The COMMENT ON COLUMN statements that keep the actions of the keys a script made, one per first column. A key without
 * a name and without an action needs none. Run after the script, with the search path it ran with.
 */
export function fkCommentSql(statements: TranslatedStatement[]): string[] {
  const byColumn = new Map<string, { table: string; column: string; kept: Kept[] }>()
  for (const st of statements) {
    if (!st.target || st.error) continue
    for (const fk of st.fkActions ?? []) {
      if (!fk.columns.length || (fk.onDelete === 'NO ACTION' && fk.onUpdate === 'NO ACTION' && !fk.name)) continue
      const key = `${fk.childSql.toLowerCase()}|${fk.columns[0].toLowerCase()}`
      const entry = byColumn.get(key) ?? { table: fk.childSql, column: fk.columns[0], kept: [] }
      const ref = fk.parent.split('.').pop()!
      entry.kept = entry.kept.filter((k) => !(k.ref === ref && same(k.cols, fk.columns)))
      entry.kept.push({ ref, cols: fk.columns, del: fk.onDelete, upd: fk.onUpdate, name: fk.name })
      byColumn.set(key, entry)
    }
  }
  return [...byColumn.values()].map(({ table, column, kept }) => `COMMENT ON COLUMN ${table}.${quoteIdent(column)} IS ${quoteString(FK_COMMENT + JSON.stringify(kept))}`)
}

/** What the comments hold, or [] for a comment that is not Lab's (or was changed by hand into something else). */
export function readFkComment(comment: unknown): Kept[] {
  if (typeof comment !== 'string' || !comment.startsWith(FK_COMMENT)) return []
  try {
    const v = JSON.parse(comment.slice(FK_COMMENT.length))
    return Array.isArray(v) ? v.filter((k) => k && typeof k.ref === 'string' && Array.isArray(k.cols)) : []
  } catch {
    return []
  }
}

export interface ConstraintRow {
  schema_name: string
  table_name: string
  constraint_type: string
  /** a DuckDB LIST: an array, or an Arrow vector straight from the query */
  constraint_column_names: unknown
  referenced_table: string | null
  referenced_column_names: unknown
}

/** A DuckDB LIST from Arrow (a Vector) or JSON as a plain array of strings. */
const listOf = (v: unknown): string[] =>
  v == null ? [] : Array.isArray(v) ? v.map(String) : typeof (v as { toArray?: unknown }).toArray === 'function' ? Array.from((v as { toArray: () => ArrayLike<unknown> }).toArray(), String) : []

export interface CommentRow {
  schema_name: string
  table_name: string
  column_name: string
  comment: string | null
}

/** The keys of the database with their actions (NO ACTION where no comment says otherwise), and every primary key. */
export function fkContext(constraints: ConstraintRow[], comments: CommentRow[]): { fks: DbFk[]; pks: Record<string, string[]> } {
  const kept = new Map<string, Kept[]>()
  for (const c of comments) kept.set(`${c.schema_name}.${c.table_name}.${c.column_name}`.toLowerCase(), readFkComment(c.comment))
  const fks: DbFk[] = []
  const pks: Record<string, string[]> = {}
  const seen = new Set<string>()
  for (const r of constraints) {
    const schema = String(r.schema_name)
    const child = `${schema}.${r.table_name}`.toLowerCase()
    const cols = listOf(r.constraint_column_names)
    if (r.constraint_type === 'PRIMARY KEY') {
      pks[child] = cols
      continue
    }
    if (r.constraint_type !== 'FOREIGN KEY' || !r.referenced_table || !cols.length) continue
    const refCols = listOf(r.referenced_column_names)
    const parent = `${schema}.${r.referenced_table}`.toLowerCase()
    const id = `${child}|${lower(cols).join(',')}|${parent}`
    if (seen.has(id)) continue
    seen.add(id)
    const k = (kept.get(`${child}.${cols[0].toLowerCase()}`) ?? []).find((x) => x.ref.toLowerCase() === String(r.referenced_table).toLowerCase() && same(x.cols, cols))
    fks.push({
      child,
      childSql: schema === 'main' ? quoteIdent(String(r.table_name)) : `${quoteIdent(schema)}.${quoteIdent(String(r.table_name))}`,
      columns: cols,
      parent,
      refColumns: refCols,
      onDelete: k?.del ?? 'NO ACTION',
      onUpdate: k?.upd ?? 'NO ACTION',
      name: k?.name ?? null,
    })
  }
  return { fks, pks }
}

/** The queries fkContext reads. */
export const FK_CONSTRAINTS_SQL =
  "SELECT schema_name, table_name, constraint_type, constraint_column_names, referenced_table, referenced_column_names FROM duckdb_constraints() WHERE database_name = current_database() AND constraint_type IN ('FOREIGN KEY', 'PRIMARY KEY')"
export const FK_COMMENTS_SQL = `SELECT schema_name, table_name, column_name, comment FROM duckdb_columns() WHERE database_name = current_database() AND comment LIKE '${FK_COMMENT}%'`
