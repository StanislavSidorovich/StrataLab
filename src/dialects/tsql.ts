// T-SQL → DuckDB (stage 4): asks the sqlglot worker to translate a script, statement by statement.
import { foldKeys, runOrder } from '../core/pdScript'
import type { TranslateRequest } from './sqlglotWorker'
import { FK_COMMENTS_SQL, FK_CONSTRAINTS_SQL, fkContext, type CommentRow, type ConstraintRow, type DbFk, type FkAction } from '../core/fkActions'

export interface TranslatedStatement {
  /** the T-SQL as written */
  source: string
  /** where it starts in the script */
  at: number
  /** DuckDB SQL; null when sqlglot could not read the statement, empty when there is nothing to run for it */
  target: string | null
  notes: string[]
  error: string | null
  /** The error is not a misreading: valid T-SQL that Lab won't run (procedures, variables, …), the error says why */
  refused?: boolean
  /** Where it runs when that is not its place in the script (PowerDesigner scripts: see core/pdScript.ts) */
  rank?: number
  /** The database a CREATE DATABASE / USE in front of it named (Lab has one database: offered as the dataset's name) */
  database?: string
  /** IDENTITY columns (start 1, step 1) this CREATE TABLE turned into sequences: see core/identitySync.ts */
  identity?: { sequence: string; table: string; column: string }[]
  /** Foreign keys this CREATE / ALTER TABLE made, with the actions DuckDB drops (T-SQL tab only): see core/fkActions.ts */
  fkActions?: FkAction[]
}

export type TranslatorProgress = 'download' | 'start'

export const SQLGLOT_VERSION = '30.23.0'

let worker: Worker | null = null
let nextId = 0
const waiting = new Map<number, { resolve: (r: TranslatedStatement[]) => void; reject: (e: Error) => void }>()
let onProgress: ((p: TranslatorProgress) => void) | null = null

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./sqlglotWorker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e) => {
    const { id, result, error, progress } = e.data
    if (progress) return onProgress?.(progress)
    const w = waiting.get(id)
    waiting.delete(id)
    if (!w) return
    if (error) w.reject(new Error(error))
    else w.resolve(result)
  }
  return worker
}

let loaded = false
/** True once Python and sqlglot are up (a translation then takes milliseconds). */
export const translatorReady = () => loaded

/**
 * What translate.py may know beyond the script. `ints`: compute as SQL Server does with integers (7 / 2 = 3,
 * AVG of an integer column is an integer), for which `columns` gives the type of each column of the tables
 * loaded now ("schema.table" → column → DuckDB type). Only the T-SQL tab asks for it: practice pages, lesson
 * mode and homework keep DuckDB's decimal answers their content was written for.
 */
export interface TranslateContext {
  ints: boolean
  columns: Record<string, Record<string, string>>
  /** Keys of the database (T-SQL tab): with them, a DELETE carries out ON DELETE CASCADE / SET NULL / SET DEFAULT */
  fks?: DbFk[]
  /** Primary keys of the database, 'schema.table' → columns */
  pks?: Record<string, string[]>
  /** An earlier Run left a transaction open */
  inTransaction?: boolean
  /** The interpreter's variables in scope: '@name' → DuckDB variable and T-SQL type (src/core/tsqlRun.ts) */
  vars?: Record<string, { v: string; t: string }>
}

export interface TranslateOptions {
  /** SQL Server's integer division and AVG, using the column types of the database (the T-SQL tab) */
  sqlServerInts?: boolean
  /** Carry out the referential actions DuckDB lacks (the T-SQL tab): the keys of the database go to the translator */
  referentialActions?: boolean
  /** An earlier Run left a transaction open (a note on what DuckDB does with a cascade inside one) */
  inTransaction?: boolean
}

/** Column types of every table loaded now, for TranslateContext; {} when the database can't be asked. */
async function columnTypes(): Promise<Record<string, Record<string, string>>> {
  const out: Record<string, Record<string, string>> = {}
  try {
    const { query } = await import('../db/engine')
    const table = await query('SELECT schema_name, table_name, column_name, data_type FROM duckdb_columns() WHERE NOT internal')
    for (const row of table.toArray()) {
      const r = row.toJSON() as Record<string, string>
      const key = `${r.schema_name}.${r.table_name}`.toLowerCase()
      ;(out[key] ??= {})[String(r.column_name).toLowerCase()] = String(r.data_type)
    }
  } catch {
    /* no database yet: the script's own CREATE TABLEs still give types */
  }
  return out
}

/** The keys of the database and the actions Lab kept for them; none when the database can't be asked. */
async function foreignKeys(): Promise<{ fks: DbFk[]; pks: Record<string, string[]> }> {
  try {
    const { query } = await import('../db/engine')
    const rows = async <T>(sql: string) => (await query(sql)).toArray().map((r) => r.toJSON() as T)
    return fkContext(await rows<ConstraintRow>(FK_CONSTRAINTS_SQL), await rows<CommentRow>(FK_COMMENTS_SQL))
  } catch {
    return { fks: [], pks: {} }
  }
}

/** The translator's context for the T-SQL tab: column types (SQL Server's integers) and keys (referential actions). */
export async function tsqlContext(options: TranslateOptions = {}): Promise<TranslateContext | undefined> {
  let context: TranslateContext | undefined = options.sqlServerInts ? { ints: true, columns: await columnTypes() } : undefined
  if (options.referentialActions) context = { ints: false, columns: {}, ...context, ...(await foreignKeys()), inTransaction: !!options.inTransaction }
  return context
}

/** Translates with a context already read (the interpreter translates statement by statement: src/core/tsqlRun.ts). */
export function translateWith(script: string, context: object | undefined, progress?: (p: TranslatorProgress) => void): Promise<TranslatedStatement[]> {
  onProgress = progress ?? null
  const id = ++nextId
  const base = new URL('.', document.baseURI)
  const req: TranslateRequest = {
    id,
    script,
    indexURL: new URL('pyodide/', base).href,
    wheelURL: new URL(`sqlglot/sqlglot-${SQLGLOT_VERSION}-py3-none-any.whl`, base).href,
    context,
  }
  return new Promise<TranslatedStatement[]>((resolve, reject) => {
    waiting.set(id, { resolve, reject })
    getWorker().postMessage(req)
  }).then((r) => {
    loaded = true
    return foldKeys(r)
  })
}

export async function translateTsql(script: string, progress?: (p: TranslatorProgress) => void, options: TranslateOptions = {}): Promise<TranslatedStatement[]> {
  return translateWith(script, await tsqlContext(options), progress)
}

/** The DuckDB script to run: every translated statement, in the order they run. */
export function duckdbScript(statements: TranslatedStatement[]): string {
  return runOrder(statements).join(';\n\n') + ';'
}
