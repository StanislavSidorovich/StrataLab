// The exam prep page's link to the engine: the library in the schema `exam` (made once from its T-SQL script, made
// again by Restore tables), and Run / Check of a learner's script as a T-SQL tab runs it (SQL Server's integer maths,
// ON DELETE actions carried out, a failed statement does not stop the script). Rules: src/core/examPrep.ts.
import type { Table } from 'apache-arrow'
import { create } from 'zustand'
import { checkpoint, inTransaction, isCancelled, query, queryLimited, rollback } from '../db/engine'
import { resultRows } from '../db/export'
import { translateTsql, type TranslatorProgress } from '../dialects/tsql'
import { sqlServerError } from '../core/dialect'
import { CHANGES_DATA, examSeedSql, restoreSql, runExamScript, snapshotSql, type TableStates } from '../core/examPrep'
import { EXAM_SCHEMA, EXAM_SCRIPT, EXAM_TABLES } from '../data/examPrep/schema'
import { refreshCatalog, STOPPED } from './store'

/** The page says when the tables are no longer as Restore left them, and offers Restore. */
export const useExamTables = create<{ changed: boolean; restoring: boolean }>(() => ({ changed: false, restoring: false }))

const ROWS = 10_000

let seed: string[] | null = null
async function seedSql(onProgress?: (p: TranslatorProgress) => void): Promise<string[]> {
  if (seed) return seed
  const translated = await translateTsql(EXAM_SCRIPT, onProgress)
  const bad = translated.find((st) => st.error)
  if (bad) throw new Error(`The library could not be made: ${bad.error}`)
  seed = examSeedSql(translated, EXAM_SCHEMA)
  return seed
}

/** One Restore at a time: a second click while one runs waits for it instead of starting another. */
let restoring: Promise<void> | null = null

/** Makes the library again, as it was: an open transaction is rolled back first, temporary tables (#t) are dropped. */
export function restoreExam(onProgress?: (p: TranslatorProgress) => void): Promise<void> {
  restoring ??= (async () => {
    useExamTables.setState({ restoring: true })
    try {
      const sqls = await seedSql(onProgress)
      if (await inTransaction().catch(() => false)) await rollback().catch(() => {})
      // #temp tables of an earlier script (SELECT … INTO #t) would make the same script fail the next time.
      const temps = (await query('SELECT table_name FROM duckdb_tables() WHERE temporary')).toArray().map((r) => String(r.toJSON().table_name))
      for (const t of temps) await query(`DROP TABLE IF EXISTS temp.main."${t.replace(/"/g, '""')}"`).catch(() => {})
      for (const sql of restoreSql(EXAM_SCHEMA, sqls)) await query(sql)
      await checkpoint()
      useExamTables.setState({ changed: false })
    } finally {
      useExamTables.setState({ restoring: false })
      restoring = null
    }
    await refreshCatalog()
  })()
  return restoring
}

/**
 * The library as Restore makes it, once per visit (the first Run or Check of the page): every visit starts from the same
 * tables. A schema of that name that is not the library is replaced only after the learner says so.
 */
let ensured: Promise<void> | null = null
export function ensureExam(onProgress?: (p: TranslatorProgress) => void): Promise<void> {
  ensured ??= (async () => {
    const have = (await query(`SELECT table_name FROM duckdb_tables() WHERE schema_name = '${EXAM_SCHEMA}'`)).toArray().map((r) => String(r.toJSON().table_name))
    const ours = EXAM_TABLES.every((t) => have.includes(t))
    if (have.length && !ours && !confirm(`There is already a schema called ${EXAM_SCHEMA} with the table${have.length === 1 ? '' : 's'} ${have.join(', ')}. The exam prep page replaces it with its own library and ${have.length === 1 ? 'that table is' : 'those tables are'} lost. Go on?`))
      throw new Error(`The exam prep page needs its own schema ${EXAM_SCHEMA}, which was left as it is.`)
    await restoreExam(onProgress)
  })().catch((e) => {
    ensured = null
    throw e
  })
  return ensured
}

export interface ExamResult {
  table: Table | null
  more: boolean
  messages: string[]
  notes: string[]
}

/** Runs a learner's T-SQL on the library; throws with the message to show. */
export async function runExam(code: string, tag: string, isStopped: () => boolean, onProgress?: (p: TranslatorProgress) => void): Promise<ExamResult> {
  await ensureExam(onProgress)
  if (restoring) await restoring
  let more = false
  try {
    const r = await runExamScript<Table>(
      code,
      {
        translate: (c) => translateTsql(c, onProgress, { sqlServerInts: true, referentialActions: true }),
        run: async (sql) => {
          const res = await queryLimited(sql, tag, isStopped, ROWS)
          // A streamed SELECT with no rows comes back without its columns; asked again in one piece it keeps them,
          // and "no rows" can then be compared with an answer that has none.
          if (res.table.numCols === 0 && /^\s*(?:\(\s*)?(?:select|with)\b/i.test(sql)) return query(sql)
          if (res.table.numCols > 0) more = res.more
          return res.table
        },
        hasColumns: (t) => t.numCols > 0 && !(t.numCols === 1 && t.schema.fields[0].name === 'Count'),
        inTransaction: () => inTransaction(),
        rollback: () => rollback(),
        isCancelled,
      },
      sqlServerError,
    )
    return { ...r, more }
  } catch (e) {
    if (isCancelled(e)) throw new Error(STOPPED)
    throw e
  } finally {
    if (CHANGES_DATA.test(code)) {
      useExamTables.setState({ changed: true })
      await checkpoint().catch(() => {})
      await refreshCatalog().catch(() => {})
    }
  }
}

/** The rows of each table now, or null for a table that is not there. */
export async function examStates(tables: string[]): Promise<TableStates> {
  const out: TableStates = {}
  for (const t of tables) {
    try {
      out[t] = resultRows(await query(snapshotSql(EXAM_SCHEMA, t)))
    } catch {
      out[t] = null
    }
  }
  return out
}

/** What the solution leaves, per task: computed once per visit (the library is the same every time). */
const expectedStates = new Map<string, TableStates>()

/**
 * Check of a task that changes data: the solution on a fresh copy, then a fresh copy again for the learner's script
 * (run by `runMine`, which shows its result in the cell). The learner's tables stay as the script left them.
 */
export async function checkExamWrite(taskId: string, solution: string, tables: string[], runMine: () => Promise<boolean>): Promise<{ got: TableStates; expected: TableStates } | null> {
  await ensureExam()
  let expected = expectedStates.get(taskId)
  if (!expected) {
    await restoreExam()
    await runExam(solution, `exam-${taskId}-answer`, () => false)
    expected = await examStates(tables)
    expectedStates.set(taskId, expected)
  }
  await restoreExam()
  if (!(await runMine())) return null
  return { got: await examStates(tables), expected }
}
