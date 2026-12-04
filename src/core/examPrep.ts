// The exam prep page (`#practice=exam`): the rules that need no DuckDB. How the made-up library is built from its
// translated script, how a task that changes data is judged (the tables it names, after the learner's script and after
// the solution, each run on a fresh copy), and what a picked option says. The page itself: src/ui/PracticeBook.tsx;
// running and restoring: src/ui/examRun.ts; tasks: src/data/examPrep/.
import type { TranslatedStatement } from '../dialects/tsql'
import { compareResults, type ResultData, type Verdict } from './check'
import { fkCommentSql } from './fkActions'
import { runOrder } from './pdScript'
import { quoteString } from './sql'

/**
 * The DuckDB statements that build the library from its translated script, in order. Two things differ from a plain
 * run of the script in a T-SQL tab:
 * - the IDENTITY sequences go into the schema too (the translator makes them in main), so that dropping the schema takes
 *   them along and SCOPE_IDENTITY() / IDENT_CURRENT() find them next to their table;
 * - each sequence is moved past the ids the script wrote, as SQL Server does after SET IDENTITY_INSERT.
 * The comments that keep ON DELETE actions (src/core/fkActions.ts) come last.
 */
export function examSeedSql(statements: TranslatedStatement[], schema: string): string[] {
  const sequences = new Set(statements.flatMap((st) => (st.identity ?? []).map((i) => i.sequence)))
  const qualify = (sql: string) => {
    let out = sql
    for (const seq of sequences) {
      out = out
        .replace(new RegExp(`(CREATE OR REPLACE SEQUENCE\\s+)${seq}\\b`, 'gi'), `$1${schema}.${seq}`)
        .replace(new RegExp(`NEXTVAL\\('${seq}'\\)`, 'gi'), `NEXTVAL('${schema}.${seq}')`)
    }
    return out
  }
  const run = statements.filter((st) => st.target && !st.error).map((st) => qualify(st.target!))
  const sync = statements.flatMap((st) =>
    (st.identity ?? []).map(({ sequence, table, column }) => `SELECT count(nextval(${quoteString(`${schema}.${sequence}`)})) AS moved FROM range((SELECT coalesce(max(${column}), 0) FROM ${table}))`),
  )
  return [...run, ...sync, ...fkCommentSql(statements)]
}

/** A table's rows in a fixed order, so two states can be compared (and shown) row by row. */
export const snapshotSql = (schema: string, table: string) => `SELECT * FROM ${schema}.${table} ORDER BY ALL`

/** The tables of the schema after a script: the rows of each, or null for a table that is not there. */
export type TableStates = Record<string, ResultData | null>

export type StateVerdict =
  | { ok: true; tables: string[] }
  | { ok: false; table: string; problem: 'missing' | 'extra' }
  | { ok: false; table: string; problem: 'differs'; verdict: Exclude<Verdict, { ok: true }>; got: ResultData; expected: ResultData }

/**
 * The learner's tables against the solution's, in the order the task names them. Rows are compared as a set (a table
 * has no order); numbers to the decimals the answer shows, like the reading tasks. The first table that differs is the
 * one reported.
 */
export function compareStates(got: TableStates, expected: TableStates, tables: string[]): StateVerdict {
  for (const t of tables) {
    const g = got[t] ?? null
    const e = expected[t] ?? null
    if (!e && !g) continue
    if (!g) return { ok: false, table: t, problem: 'missing' }
    if (!e) return { ok: false, table: t, problem: 'extra' }
    const v = compareResults(g, e, false)
    if (!v.ok) return { ok: false, table: t, problem: 'differs', verdict: v, got: g, expected: e }
  }
  return { ok: true, tables }
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** What a state check says, the way a reading task's check says it. */
export function describeState(v: StateVerdict, schema: string): { title: string; detail: string } {
  if (v.ok) return { title: 'Correct!', detail: `The tables ${v.tables.map((t) => `${schema}.${t}`).join(', ')} look exactly as the answer leaves them.` }
  const name = `${schema}.${v.table}`
  if (v.problem === 'missing') return { title: `${name} is not there`, detail: `The answer makes ${name}. Write the schema in front of the name (${name}), or the table goes somewhere else.` }
  if (v.problem !== 'differs') return { title: `${name} should not be there`, detail: `After the answer ${name} no longer exists.` }
  const x = v.verdict
  if (x.problem === 'rows')
    return {
      title: `${name} has ${plural(x.got, 'row')}, the answer leaves ${x.expected}`,
      detail:
        x.got > x.expected
          ? 'More rows than the answer: did a DELETE miss rows, an INSERT run twice, or a statement fail and the script go on without it? Look at the messages under Run.'
          : 'Fewer rows than the answer: did a DELETE take too much (a WHERE too wide, a cascade), or an INSERT not run?',
    }
  if (x.problem === 'columns') return { title: `${name} has ${plural(x.got, 'column')}, the answer leaves ${x.expected}`, detail: `The answer's columns: ${x.expectedHeader.join(', ')}.` }
  if (x.problem === 'values') return { title: `In ${name}, ${x.wrong} of ${plural(x.expected, 'row')} differ`, detail: 'Same number of rows, other values: check what the UPDATE sets and which rows its WHERE picks.' }
  return { title: `${name} differs`, detail: 'Compare your rows with the answer below.' }
}

/** Tables a script may have changed: it writes, so the page says the data is no longer as it was. */
export const CHANGES_DATA = /\b(insert|update|delete|merge|truncate|drop|alter|create|into)\b/i

/** One option of a pick-one task. */
export interface ChoiceOption {
  /** what is picked: a statement (shown as code) or a short sentence */
  text: string
  /** shown as code, and runnable on the library */
  code?: boolean
  right?: boolean
  /** why it is right or wrong: shown for the picked wrong one, and for all of them once the task is solved */
  why: string
}

/** The letter of the n-th option: A, B, C, D. */
export const optionLetter = (i: number) => String.fromCharCode(65 + i)

/** What running a script on the page needs from the engine: the browser's DuckDB (src/ui/examRun.ts) or a test's. */
export interface ExamIo<T> {
  translate: (code: string) => Promise<TranslatedStatement[]>
  run: (sql: string) => Promise<T>
  /** the result has columns (a SELECT), not only a count */
  hasColumns: (t: T) => boolean
  inTransaction: () => Promise<boolean>
  rollback: () => Promise<void>
  isCancelled: (e: unknown) => boolean
}

export interface ExamRun<T> {
  /** the last result with columns, if any */
  table: T | null
  /** statements that failed (SQL Server's words first), and what Lab did about a transaction */
  messages: string[]
  /** what the translation says, once each */
  notes: string[]
}

const firstLine = (s: string) => s.split('\n')[0]

/**
 * Runs a learner's T-SQL as a T-SQL tab does: a failed statement does not stop the script (as in SSMS), unless a
 * transaction is open (DuckDB aborts it: Lab rolls back and stops). A transaction left open at the end is rolled back,
 * so the next Run and Restore start clean. A single statement that fails, or a script where every statement failed,
 * throws with the error to show.
 */
export async function runExamScript<T>(code: string, io: ExamIo<T>, sqlServerError: (raw: string, sql: string) => string | null): Promise<ExamRun<T>> {
  const translated = await io.translate(code)
  const bad = translated.find((st) => st.error)
  if (bad) throw new Error(bad.refused ? String(bad.error) : `This could not be read as T-SQL: ${bad.error}`)
  const statements = translated.filter((st) => st.target)
  if (!statements.length) throw new Error('There is no query to run yet.')
  const notes = [...new Set(translated.flatMap((st) => st.notes))]
  const messages: string[] = []
  let table: T | null = null
  let ran = 0
  const order = runOrder(translated)
  for (const [i, sql] of order.entries()) {
    try {
      const t = await io.run(sql)
      ran++
      if (io.hasColumns(t) || table === null) table = t
    } catch (e) {
      if (io.isCancelled(e)) throw e
      const raw = String(e instanceof Error ? e.message : e)
      const server = sqlServerError(raw, sql)
      const said = server ? `${server}\nDuckDB: ${firstLine(raw)}` : raw
      if (order.length === 1) throw new Error(said)
      const open = await io.inTransaction().catch(() => false)
      messages.push(`Statement ${i + 1}: ${server ? `${firstLine(server)} (DuckDB: ${firstLine(raw)})` : firstLine(raw)}`)
      if (open) {
        await io.rollback().catch(() => {})
        messages.push('It failed inside a transaction: DuckDB aborts the whole transaction at the first error, so Lab rolled it back and stopped here. SSMS would go on with the next statement (unless SET XACT_ABORT ON).')
        break
      }
    }
  }
  if (!ran && messages.length) throw new Error(messages.join('\n'))
  if (await io.inTransaction().catch(() => false)) {
    await io.rollback().catch(() => {})
    messages.push('A transaction was still open at the end, so Lab rolled it back: nothing since BEGIN TRANSACTION was kept. In SQL Server it would stay open until COMMIT or ROLLBACK.')
  }
  const failed = messages.filter((m) => m.startsWith('Statement ')).length
  return { table, messages: failed ? [`${failed} of ${order.length} statements failed; the others ran, as in SSMS.`, ...messages] : messages, notes }
}

/** Restore tables: the schema made again from the seed, as it was when the page opened. */
export const restoreSql = (schema: string, seed: string[]) => [`DROP SCHEMA IF EXISTS ${schema} CASCADE`, `CREATE SCHEMA ${schema}`, ...seed]
