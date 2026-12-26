// The exam prep page's engine in Node: Pyodide with translate.py and DuckDB-WASM, run the way src/ui/examRun.ts runs
// them in the browser (the same core functions, only the IO differs). Used by tests/examPrep.test.ts.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { loadPyodide, type PyodideInterface } from 'pyodide'
import type { Table } from 'apache-arrow'
import { SQLGLOT_VERSION, type TranslatedStatement } from '../../src/dialects/tsql'
import { foldKeys } from '../../src/core/pdScript'
import { refuseAliases } from '../../src/core/tsqlScript'
import { FK_COMMENTS_SQL, FK_CONSTRAINTS_SQL, fkContext, type CommentRow, type ConstraintRow } from '../../src/core/fkActions'
import { sqlServerError } from '../../src/core/dialect'
import { examRoutinesWhere, examSeedSql, restoreSql, runExamScript, snapshotSql, type ExamIo, type TableStates } from '../../src/core/examPrep'
import { dmlNeedsInterpreter, ROUTINES_TABLE, runTsqlScript, type QueryResult, type TsqlMessage } from '../../src/core/tsqlRun'
import { EXAM_SCHEMA_SQL, SEARCH_PATH_SQL } from '../../src/data/demo'
import { EXAM_NOT_COMPARED, EXAM_SCHEMA, EXAM_SCRIPT, type ExamTable } from '../../src/data/examPrep/schema'
import type { ResultData } from '../../src/core/check'
import type { TriggerTrace } from '../../src/core/triggerTrace'

const require = createRequire(import.meta.url)
type Duck = { query: (sql: string) => Table }

export interface ExamDb {
  /** runs a learner's script as the page does */
  run: (code: string) => Promise<{ data: ResultData | null; messages: string[]; notes: string[]; output?: TsqlMessage[]; trace?: TriggerTrace }>
  restore: () => void
  states: (tables: string[]) => TableStates
  rows: (sql: string) => Record<string, unknown>[]
  translate: (code: string) => TranslatedStatement[]
}

const asData = (t: Table): ResultData => ({
  header: t.schema.fields.map((f) => f.name),
  rows: t.toArray().map((r) => t.schema.fields.map((f) => {
    const v = (r.toJSON() as Record<string, unknown>)[f.name]
    if (v == null) return null
    if (typeof v === 'bigint') return Number(v)
    if (typeof v === 'number') return f.type.toString().startsWith('Date') || f.type.toString().startsWith('Timestamp') ? new Date(v).toISOString().replace('T', ' ').replace(/\.000Z$/, '').replace(/ 00:00:00$/, '') : v
    return typeof v === 'object' ? String(v) : (v as string | number)
  })),
})

export async function openExamDb(): Promise<ExamDb> {
  const py: PyodideInterface = await loadPyodide()
  py.unpackArchive(new Uint8Array(readFileSync(`public/sqlglot/sqlglot-${SQLGLOT_VERSION}-py3-none-any.whl`)), 'wheel')
  py.runPython(readFileSync('src/dialects/translate.py', 'utf8'))
  const duckdb = require('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs')
  const dist = resolve('node_modules/@duckdb/duckdb-wasm/dist')
  const db = await duckdb.createDuckDB({ mvp: { mainModule: `${dist}/duckdb-mvp.wasm`, mainWorker: '' }, eh: { mainModule: `${dist}/duckdb-eh.wasm`, mainWorker: '' } }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME)
  await db.instantiate()
  const duck: Duck = db.connect()
  const rows = (sql: string) => duck.query(sql).toArray().map((r) => r.toJSON() as Record<string, unknown>)
  const columnTypes = () => {
    const out: Record<string, Record<string, string>> = {}
    for (const r of rows('SELECT schema_name, table_name, column_name, data_type FROM duckdb_columns() WHERE NOT internal')) (out[`${r.schema_name}.${r.table_name}`.toLowerCase()] ??= {})[String(r.column_name).toLowerCase()] = String(r.data_type)
    return out
  }
  // As translateTsql(…, { sqlServerInts: true, referentialActions: true, caseInsensitive: true }) in the browser.
  const translate = (code: string, vars?: object): TranslatedStatement[] => {
    const ctx = fkContext(rows(FK_CONSTRAINTS_SQL) as unknown as ConstraintRow[], rows(FK_COMMENTS_SQL) as unknown as CommentRow[])
    py.globals.set('_script', code)
    py.globals.set('_ctx', JSON.stringify({ ints: true, ci: true, home: 'exam', columns: columnTypes(), ...ctx, inTransaction: false, ...(vars ? { vars } : {}) }))
    return foldKeys(refuseAliases(code, JSON.parse(py.runPython('import json\njson.dumps(translate(_script, context=json.loads(_ctx)))'))))
  }
  // As the app asks (src/db/engine.ts): two reads of the transaction id agree only inside a transaction. A BEGIN probe
  // would abort a transaction that is open (the interpreter wraps a statement and its triggers in one).
  const inTransaction = () => {
    try {
      const txid = () => duck.query('SELECT txid_current() AS t').getChildAt(0)?.get(0)
      return txid() === txid()
    } catch {
      return true
    }
  }

  // As the app opens a connection (src/db/demo.ts): the schemas and the search path that lets a bare name find the library.
  duck.query('CREATE SCHEMA IF NOT EXISTS demo')
  duck.query(EXAM_SCHEMA_SQL)
  duck.query(SEARCH_PATH_SQL)
  const seed = examSeedSql(translate(EXAM_SCRIPT))
  /** procedures, functions and triggers the tests made without a schema in front (the page keeps such a list) */
  const made = new Set<string>()
  const routineKeys = () => {
    try {
      return rows(`SELECT key FROM ${ROUTINES_TABLE}`).map((r) => String(r.key))
    } catch {
      return []
    }
  }
  const restore = () => {
    if (inTransaction()) duck.query('ROLLBACK')
    try {
      const where = examRoutinesWhere(EXAM_SCHEMA, [...made])
      for (const r of rows(`SELECT undo FROM ${ROUTINES_TABLE} WHERE ${where}`)) if (r.undo) duck.query(String(r.undo))
      duck.query(`DELETE FROM ${ROUTINES_TABLE} WHERE ${where}`)
    } catch {
      /* no routines yet */
    }
    for (const r of rows('SELECT table_name FROM duckdb_tables() WHERE temporary')) duck.query(`DROP TABLE IF EXISTS temp.main."${r.table_name}"`)
    for (const sql of restoreSql(EXAM_SCHEMA, seed)) duck.query(sql)
  }
  const io: ExamIo<Table> = {
    translate: async (code) => translate(code),
    run: async (sql) => duck.query(sql),
    hasColumns: (t) => t.numCols > 0 && !(t.numCols === 1 && t.schema.fields[0].name === 'Count'),
    inTransaction: async () => inTransaction(),
    rollback: async () => void duck.query('ROLLBACK'),
    isCancelled: () => false,
    interpret: async (code) => {
      const before = new Set(routineKeys())
      const num = (v: unknown) => (typeof v === 'bigint' ? Number(v) : v)
      try {
        return await runTsqlScript(code, {
          translate: async (sql, vars) => translate(sql, vars),
          query: async (sql): Promise<QueryResult> => {
            const t = duck.query(sql)
            return { columns: t.schema.fields.map((f) => f.name), rowCount: t.numRows, get: (r, c) => num(t.getChildAt(c)?.get(r)), table: t }
          },
          stopped: () => false,
          inTransaction: async () => inTransaction(),
        })
      } finally {
        for (const k of routineKeys()) if (!before.has(k)) made.add(k)
      }
    },
    hasTriggers: (code) => dmlNeedsInterpreter(code, async (q) => Number(Object.values(rows(q)[0])[0])),
  }
  const runIt = async (code: string) => {
    const r = await runExamScript(code, io, sqlServerError)
    return { data: r.table && r.table.numCols > 0 ? asData(r.table) : null, messages: r.messages, notes: r.notes, output: r.output, trace: r.trace }
  }
  return {
    run: async (code) => {
      // as runExam: text compares ignore case for the length of the run
      duck.query("SET default_collation = 'NOCASE'")
      try {
        return await runIt(code)
      } finally {
        duck.query('RESET default_collation')
      }
    },
    restore,
    states: (tables) => Object.fromEntries(tables.map((t) => {
      try {
        return [t, asData(duck.query(snapshotSql(EXAM_SCHEMA, t, EXAM_NOT_COMPARED[t as ExamTable])))]
      } catch {
        return [t, null]
      }
    })),
    rows,
    translate,
  }
}
