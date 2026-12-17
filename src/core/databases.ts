// T-SQL databases in the T-SQL tab. A database is a DuckDB schema that Lab made for CREATE DATABASE and wrote down
// in lab_sys.databases, so that datasets and Lab's own schemas (demo, exam, quaera) are never taken for one.
// USE makes it the schema of the DuckDB search path for that tab; master (or no USE at all) is Lab's usual path.
//
// translate.py turns CREATE / DROP DATABASE and USE into LAB_DATABASE('create' | 'drop' | 'use', 'name'), which is
// not DuckDB SQL: the T-SQL tab (the plain run and the interpreter) hands it to runDatabaseOp. Pure: SQL goes out
// through the engine it is given.
import { SEARCH_PATH_SQL } from '../data/demo'
import { quoteIdent, quoteString } from './sql'

export const DATABASES_TABLE = 'lab_sys.databases'

const DDL = [
  'CREATE SCHEMA IF NOT EXISTS lab_sys',
  `CREATE TABLE IF NOT EXISTS ${DATABASES_TABLE} (key VARCHAR PRIMARY KEY, name VARCHAR NOT NULL, id INTEGER NOT NULL)`,
]

/** SQL Server's own databases and their ids. Lab has none of them: USE of one goes back to the default (main). */
const SYSTEM: Record<string, number> = { master: 1, tempdb: 2, model: 3, msdb: 4 }
/** Schemas a script may not take as a database. */
const RESERVED = new Set([...Object.keys(SYSTEM), 'main', 'temp', 'system', 'information_schema', 'pg_catalog', 'lab_sys', 'demo', 'exam', 'dbo'])
/** SQL Server numbers a user's databases from 5. */
const FIRST_ID = 5

export interface DatabaseOp {
  op: 'create' | 'drop' | 'use'
  name: string
  ifExists: boolean
}

const OP = /^\s*LAB_DATABASE\(\s*'(create|drop|use)'\s*,\s*'((?:[^']|'')*)'(\s*,\s*'if exists')?\s*\)\s*;?\s*$/i

/** The database operation a translated statement stands for; null for ordinary SQL. */
export function parseDatabaseOp(sql: string): DatabaseOp | null {
  const m = OP.exec(sql)
  return m ? { op: m[1].toLowerCase() as DatabaseOp['op'], name: m[2].replace(/''/g, "'"), ifExists: !!m[3] } : null
}

/** The database a tab is in; null is master (DuckDB's main). */
export interface DbSession {
  current: string | null
  /** a run chose where it is: a USE, or the DROP of the database it was in */
  chosen?: boolean
}

/**
 * The database last used, which a new T-SQL tab starts in, after a run that began with `previous`: where the run ended,
 * if in a database; master only when the run chose it (USE master), so a run in a tab that never left master forgets nothing.
 */
export function lastDatabaseAfter(previous: string | null, session: DbSession): string | null {
  return session.current ?? (session.chosen ? null : previous)
}

/**
 * The database for a new T-SQL tab: the last one used, if it is still there (spelled as it is now); null is master.
 * `there` is null while the list is not known yet: the tab's first run checks again.
 */
export function newTabDatabase(last: string | null, there: readonly string[] | null): string | null {
  if (!last || !there) return last
  return there.find((d) => d.toLowerCase() === last.toLowerCase()) ?? null
}

export interface DatabaseInfo {
  name: string
  id: number
}

export interface DatabaseEngine {
  /** Runs DuckDB SQL; the rows as arrays of values. */
  rows(sql: string): Promise<unknown[][]>
  inTransaction(): Promise<boolean>
}

/** SQL Server's error for a database statement. */
export class DatabaseError extends Error {
  constructor(
    message: string,
    public number: number,
    public level = 16,
    public state = 1,
  ) {
    super(message)
  }
}

export const searchPathSql = (database: string | null) => (database ? `SET search_path = ${quoteString(quoteIdent(database))}` : SEARCH_PATH_SQL)

const LIST_SQL =
  `SELECT s.schema_name, d.id FROM ${DATABASES_TABLE} d JOIN duckdb_schemas() s ` +
  `ON lower(s.schema_name) = d.key AND s.database_name = current_database() ORDER BY lower(s.schema_name)`

/** The databases that are there now (a schema deleted in the tree is gone, whatever the list says). */
export async function listDatabases(engine: Pick<DatabaseEngine, 'rows'>): Promise<DatabaseInfo[]> {
  // Asked first: a query on a table that is not there would abort an open transaction.
  const made = await engine.rows(`SELECT 1 FROM duckdb_tables() WHERE database_name = current_database() AND schema_name = 'lab_sys' AND table_name = 'databases'`)
  if (!made.length) return []
  return (await engine.rows(LIST_SQL)).map((r) => ({ name: String(r[0]), id: Number(r[1]) }))
}

const find = (list: DatabaseInfo[], name: string) => list.find((d) => d.name.toLowerCase() === name.toLowerCase())

/** DB_ID('name'), or DB_ID() of the current database: a number, null when there is no such database. */
export async function databaseId(engine: Pick<DatabaseEngine, 'rows'>, name: string | null, session: DbSession): Promise<number | null> {
  const wanted = name ?? session.current ?? 'master'
  const system = SYSTEM[wanted.toLowerCase()]
  if (system) return system
  return find(await listDatabases(engine), wanted)?.id ?? null
}

async function schemaNamed(engine: DatabaseEngine, name: string): Promise<string | null> {
  const r = await engine.rows(`SELECT schema_name FROM duckdb_schemas() WHERE database_name = current_database() AND lower(schema_name) = ${quoteString(name.toLowerCase())}`)
  return r.length ? String(r[0][0]) : null
}

/** Procedures, functions and triggers of a database: their keys start with its name (src/core/tsqlRun.ts). */
async function forgetRoutines(engine: DatabaseEngine, name: string) {
  const prefix = quoteString(`${name.toLowerCase()}.`)
  const made = await engine.rows(`SELECT 1 FROM duckdb_columns() WHERE database_name = current_database() AND schema_name = 'lab_sys' AND table_name = 'routines' AND column_name = 'parent'`)
  if (made.length) await engine.rows(`DELETE FROM lab_sys.routines WHERE starts_with(key, ${prefix}) OR starts_with(coalesce(parent, ''), ${prefix})`)
  else {
    const plain = await engine.rows(`SELECT 1 FROM duckdb_tables() WHERE database_name = current_database() AND schema_name = 'lab_sys' AND table_name = 'routines'`)
    if (plain.length) await engine.rows(`DELETE FROM lab_sys.routines WHERE starts_with(key, ${prefix})`)
  }
}

/**
 * CREATE DATABASE / DROP DATABASE / USE. Changes `session.current` and the search path with it.
 * Returns a line for Messages when there is something to say; throws DatabaseError with SQL Server's message.
 */
export async function runDatabaseOp({ op, name, ifExists }: DatabaseOp, session: DbSession, engine: DatabaseEngine): Promise<string | null> {
  const key = name.toLowerCase()
  if (op === 'use') {
    if (SYSTEM[key] || key === 'main') {
      session.current = null
      session.chosen = true
      await engine.rows(searchPathSql(null))
      return null
    }
    const schema = RESERVED.has(key) && key !== 'demo' ? null : await schemaNamed(engine, name)
    if (!schema)
      throw new DatabaseError(`Database '${name}' does not exist. Make sure that the name is entered correctly. (In Lab, run the script that makes it, with CREATE DATABASE ${name}, first.)`, 911)
    session.current = schema
    session.chosen = true
    await engine.rows(searchPathSql(schema))
    return null
  }
  if (await engine.inTransaction()) throw new DatabaseError(`${op.toUpperCase()} DATABASE statement not allowed within multi-statement transaction.`, 226, 16, 6)
  const databases = await listDatabases(engine)
  if (op === 'create') {
    if (SYSTEM[key] || find(databases, name)) throw new DatabaseError(`Database '${name}' already exists. Choose a different database name.`, 1801, 16, 3)
    if (RESERVED.has(key)) throw new DatabaseError(`Database '${name}' already exists. Choose a different database name. (Lab keeps this name for itself.)`, 1801, 16, 3)
    if (await schemaNamed(engine, name))
      throw new DatabaseError(`Database '${name}' already exists. Choose a different database name. (In Lab it is a dataset of that name: delete or rename it in the tree on the left.)`, 1801, 16, 3)
    for (const sql of DDL) await engine.rows(sql)
    // A database of this name deleted in the tree may have left procedures behind.
    await forgetRoutines(engine, name)
    const next = Math.max(FIRST_ID - 1, ...databases.map((d) => d.id)) + 1
    await engine.rows(`CREATE SCHEMA ${quoteIdent(name)}`)
    await engine.rows(`INSERT OR REPLACE INTO ${DATABASES_TABLE} VALUES (${quoteString(key)}, ${quoteString(name)}, ${next})`)
    return null
  }
  if (SYSTEM[key]) throw new DatabaseError(`Cannot drop the database '${name}' because it is a system database.`, 3708, 16, 4)
  const database = find(databases, name)
  if (!database) {
    if (ifExists) return null
    throw new DatabaseError(`Cannot drop the database '${name}', because it does not exist or you do not have permission.`, 3701, 11, 1)
  }
  const wasCurrent = session.current?.toLowerCase() === key
  if (wasCurrent) {
    session.current = null
    session.chosen = true
    await engine.rows(searchPathSql(null))
  }
  await engine.rows(`DROP SCHEMA ${quoteIdent(database.name)} CASCADE`)
  await forgetRoutines(engine, database.name)
  await engine.rows(`DELETE FROM ${DATABASES_TABLE} WHERE key = ${quoteString(key)}`)
  return wasCurrent ? `Note: ${database.name} was the current database, so this tab is back in master. (SQL Server would refuse to drop it while it is in use.)` : null
}
