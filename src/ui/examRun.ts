// The exam prep page's link to the engine: the library in the schema `exam` (made once from its T-SQL script, made
// again by Restore tables), and Run / Check of a learner's script as a T-SQL tab runs it (SQL Server's integer maths,
// ON DELETE actions carried out, a failed statement does not stop the script). Rules: src/core/examPrep.ts.
import type { Table } from 'apache-arrow'
import { create } from 'zustand'
import { checkpoint, inTransaction, isCancelled, query, queryLimited, rollback, withCaseInsensitive } from '../db/engine'
import { resultRows } from '../db/export'
import { translateTsql, translateWith, tsqlContext, type TranslatorProgress } from '../dialects/tsql'
import { clauseOrderHint, sqlNameHint, sqlServerError, type NamedTable } from '../core/dialect'
import { CHANGES_DATA, printedLines, examRoutinesWhere, examSeedSql, restoreSql, routinesMade, runExamScript, snapshotSql, type TableStates } from '../core/examPrep'
import type { TriggerTrace } from '../core/triggerTrace'
import { dmlNeedsInterpreter, ROUTINES_TABLE, runTsqlScript, type QueryResult, type TsqlMessage } from '../core/tsqlRun'
import { EXAM_NOT_COMPARED, EXAM_SCHEMA, EXAM_SCRIPT, EXAM_TABLES, type ExamTable } from '../data/examPrep/schema'
import { SECTIONS } from '../data/examPrep'
import { tasksOf } from '../data/practiceBook'
import { refreshCatalog, STOPPED } from './store'

/** The page says when the tables are no longer as Restore left them, and offers Restore. */
export const useExamTables = create<{ changed: boolean; restoring: boolean }>(() => ({ changed: false, restoring: false }))

const ROWS = 10_000

let seed: string[] | null = null
async function seedSql(onProgress?: (p: TranslatorProgress) => void): Promise<string[]> {
  if (seed) return seed
  const translated = await translateTsql(EXAM_SCRIPT, onProgress, { caseInsensitive: true })
  const bad = translated.find((st) => st.error)
  if (bad) throw new Error(`The library could not be made: ${bad.error}`)
  seed = examSeedSql(translated)
  return seed
}

/**
 * Procedures, functions and triggers made on this page without the schema in front (CREATE PROCEDURE add_loan): Restore
 * drops them along with those in the schema and on its tables. Kept in localStorage so a reload still knows them; where
 * there is none, the names the page's own solutions use are still dropped.
 */
const MADE_KEY = 'stratalab.exam-routines.v1'
const made = new Set<string>(SECTIONS.flatMap((s) => tasksOf(s).flatMap((t) => routinesMade(`${t.solution}
${t.then ?? ''}`))))
try {
  for (const k of JSON.parse(localStorage.getItem(MADE_KEY) ?? '[]') as string[]) made.add(k)
} catch {
  /* no localStorage: the solutions' names only */
}
function remember(keys: string[]) {
  let added = false
  for (const k of keys) if (!made.has(k)) (made.add(k), (added = true))
  if (!added) return
  try {
    localStorage.setItem(MADE_KEY, JSON.stringify([...made]))
  } catch {
    /* remembered for this visit */
  }
}

async function routineKeys(): Promise<string[]> {
  try {
    return (await query(`SELECT key FROM ${ROUTINES_TABLE}`)).toArray().map((r) => String(r.toJSON().key))
  } catch {
    return []
  }
}

/** Drops the page's procedures, functions and triggers: no trigger is left to fire in the next task. */
async function dropExamRoutines() {
  const where = examRoutinesWhere(EXAM_SCHEMA, [...made])
  let undo: string[]
  try {
    undo = (await query(`SELECT undo FROM ${ROUTINES_TABLE} WHERE ${where}`)).toArray().map((r) => String(r.toJSON().undo ?? ''))
  } catch {
    return // no routines kept yet
  }
  for (const sql of undo) if (sql) await query(sql).catch(() => {})
  await query(`DELETE FROM ${ROUTINES_TABLE} WHERE ${where}`)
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
      await dropExamRoutines()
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
    // The library of an earlier version (without exam.log) is ours too: it is made again anyway.
    const ours = EXAM_TABLES.filter((t) => t !== 'log').every((t) => have.includes(t))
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
  output?: TsqlMessage[]
  trace?: TriggerTrace
}

/** Lab's T-SQL interpreter on the page, as a T-SQL tab runs it (src/ui/store.ts runInterpreted). */
async function interpret(code: string, tag: string, isStopped: () => boolean, onProgress?: (p: TranslatorProgress) => void) {
  let context: object | undefined
  const before = new Set(await routineKeys())
  try {
    return await runTsqlScript(code, {
      async translate(text, vars) {
        context ??= (await tsqlContext({ sqlServerInts: true, referentialActions: true, caseInsensitive: true, home: EXAM_SCHEMA })) ?? {}
        return translateWith(text, { ...context, vars }, onProgress)
      },
      async query(st): Promise<QueryResult> {
        const { table } = await queryLimited(st, tag, isStopped, ROWS)
        return {
          columns: table.schema.fields.map((f) => f.name),
          rowCount: table.numRows,
          get: (row, col) => {
            const v = table.getChildAt(col)?.get(row)
            return typeof v === 'bigint' ? Number(v) : v
          },
          table,
        }
      },
      stopped: isStopped,
      inTransaction: () => inTransaction(),
      schemaChanged: () => {
        context = undefined
      },
    })
  } finally {
    remember((await routineKeys()).filter((k) => !before.has(k)))
  }
}

const hasTriggers = (code: string) => dmlNeedsInterpreter(code, async (q) => Number((await query(q)).getChildAt(0)?.get(0) ?? 0))

/** Runs a learner's T-SQL on the library; throws with the message to show. */
export async function runExam(code: string, tag: string, isStopped: () => boolean, onProgress?: (p: TranslatorProgress) => void): Promise<ExamResult> {
  await ensureExam(onProgress)
  if (restoring) await restoring
  // Text compares ignore case, as in SQL Server, for the length of the run (src/db/engine.ts).
  return withCaseInsensitive(() => runExamIn(code, tag, isStopped, onProgress))
}

async function runExamIn(code: string, tag: string, isStopped: () => boolean, onProgress?: (p: TranslatorProgress) => void): Promise<ExamResult> {
  let more = false
  try {
    const r = await runExamScript<Table>(
      code,
      {
        translate: (c) => translateTsql(c, onProgress, { sqlServerInts: true, referentialActions: true, caseInsensitive: true, home: EXAM_SCHEMA }),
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
        interpret: (c) => interpret(c, tag, isStopped, onProgress),
        hasTriggers,
      },
      sqlServerError,
    )
    return { ...r, more }
  } catch (e) {
    if (isCancelled(e)) throw new Error(STOPPED)
    throw await withHints(e, code)
  } finally {
    if (CHANGES_DATA.test(code)) {
      useExamTables.setState({ changed: true })
      await checkpoint().catch(() => {})
      await refreshCatalog().catch(() => {})
    }
  }
}

/** The error with Lab's hints after it: a table of another schema ("Did you mean exam.books?") and a clause out of order. */
async function withHints(e: unknown, code: string): Promise<unknown> {
  const raw = String(e instanceof Error ? e.message : e)
  let tables: NamedTable[] = []
  try {
    tables = (await query(`SELECT table_schema AS s, table_name AS n FROM information_schema.tables`)).toArray().map((r) => ({ schema: String(r.s), name: String(r.n) }))
  } catch {
    /* no catalog (a transaction the error doomed): the clause hint needs none */
  }
  const hints = [sqlNameHint(raw, tables), clauseOrderHint(raw, code)].filter(Boolean)
  return hints.length ? new Error(`${raw}\n${hints.join('\n')}`) : e
}

/** The rows of each table now, or null for a table that is not there. */
export async function examStates(tables: string[]): Promise<TableStates> {
  const out: TableStates = {}
  for (const t of tables) {
    try {
      out[t] = resultRows(await query(snapshotSql(EXAM_SCHEMA, t, EXAM_NOT_COMPARED[t as ExamTable])))
    } catch {
      out[t] = null
    }
  }
  return out
}

/** What the solution leaves and prints, per task: computed once per visit (the library is the same every time). */
const expectedStates = new Map<string, { states: TableStates; prints: string[] }>()

/**
 * Check of a task that changes data: the solution on a fresh copy, then a fresh copy again for the learner's script
 * (run by `runMine`, which shows its result in the cell). The learner's tables stay as the script left them.
 */
export async function checkExamWrite(
  taskId: string,
  solution: string,
  tables: string[],
  runMine: () => Promise<{ output?: TsqlMessage[] } | null>,
): Promise<{ got: TableStates; expected: TableStates; gotPrints: string[]; expectedPrints: string[] } | null> {
  await ensureExam()
  let expected = expectedStates.get(taskId)
  if (!expected) {
    await restoreExam()
    const r = await runExam(solution, `exam-${taskId}-answer`, () => false)
    expected = { states: await examStates(tables), prints: printedLines(r.output) }
    expectedStates.set(taskId, expected)
  }
  await restoreExam()
  const mine = await runMine()
  if (!mine) return null
  return { got: await examStates(tables), expected: expected.states, gotPrints: printedLines(mine.output), expectedPrints: expected.prints }
}
