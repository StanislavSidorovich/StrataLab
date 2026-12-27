// Trigger trace: what the interpreter (src/core/tsqlRun.ts) writes down each time a trigger fires, so a page can show it.
// Pure: types, caps and the words of the one-line summary. No DuckDB, no React.

/** Rows of `inserted` / `deleted` kept per firing. */
export const TRACE_ROWS = 50
/** Rows of each table the page draws before "+N more". */
export const TRACE_SHOWN = 20
/** Firings kept per run: a runaway recursion cannot grow the trace (or the page) without end. */
export const TRACE_FIRINGS = 100

/** A capped copy of `inserted` or `deleted` as it was for one firing. */
export interface TraceTable {
  columns: string[]
  /** at most TRACE_ROWS rows, every value as text (null stays null) */
  rows: (string | null)[][]
  /** how many rows the table really held */
  total: number
}

/** Rounds of a WHILE loop kept with their rows; the rest are only counted. */
export const TRACE_ROUNDS = 20

/** The rows of one table that a round of a loop changed: as they were, and as they are after it. */
export interface RoundChange {
  table: string
  columns: string[]
  before: (string | null)[][]
  after: (string | null)[][]
}

/** A WHILE loop of a trigger as it ran (kept only where the engine asks for it: the trigger project). */
export interface LoopTrace {
  /** the condition as it is written */
  condition: string
  rounds: RoundChange[][]
  /** how many rounds ran in all */
  total: number
  /** why it stopped: its condition was no longer true, or BREAK */
  ended: 'condition' | 'break' | 'stopped'
}

export interface TriggerFiring {
  /** the script's top-level statement that started it, counted from 1 across the batches of one run */
  statement: number
  /** the trigger, as it was created */
  trigger: string
  timing: 'AFTER' | 'INSTEAD OF'
  event: 'INSERT' | 'UPDATE' | 'DELETE'
  /** the table or view it is on, schema-qualified when it is not the default one */
  target: string
  /** 1 for a trigger fired by the script's own statement, 2 for one fired by a trigger's statement, … (TRIGGER_NESTLEVEL()) */
  level: number
  inserted: TraceTable
  deleted: TraceTable
  /** ROLLBACK ran in this trigger: the statement was undone */
  rolledBack: boolean
  /** an error ended the trigger (or one it fired): the statement was undone */
  failed: boolean
  loops?: LoopTrace[]
}

export interface TriggerTrace {
  firings: TriggerFiring[]
  /** more than TRACE_FIRINGS firings happened: the rest are not listed */
  cut: boolean
  /** how many firings happened in all (more than firings.length when cut) */
  total: number
}

export const emptyTable = (): TraceTable => ({ columns: [], rows: [], total: 0 })

const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`

/** The practice library's schema is shown as SQL Server's dbo. */
export const shownTarget = (target: string) => target.replace(/^exam\./i, 'dbo.')

/** What a round changed, per table that has a difference: the rows that left and the rows that came. */
export function changedRows(before: ReadonlyMap<string, { columns: string[]; rows: (string | null)[][] }>, after: ReadonlyMap<string, { columns: string[]; rows: (string | null)[][] }> | null): RoundChange[] {
  if (!after) return []
  const out: RoundChange[] = []
  for (const [table, was] of before) {
    const now = after.get(table)
    if (!now) continue
    const left = now.rows.map((r) => JSON.stringify(r))
    const gone = was.rows.filter((r) => {
      const at = left.indexOf(JSON.stringify(r))
      if (at < 0) return true
      left.splice(at, 1)
      return false
    })
    const came = now.rows.filter((r) => {
      const at = left.indexOf(JSON.stringify(r))
      if (at < 0) return false
      left.splice(at, 1)
      return true
    })
    if (gone.length || came.length) out.push({ table, columns: now.columns, before: gone, after: came })
  }
  return out
}

/** For a change of the same number of rows: the first column (the key) and the columns that differ, so the table stays narrow. */
export function changedColumns(c: RoundChange): RoundChange {
  if (!c.before.length || c.before.length !== c.after.length) return c
  const keep = c.columns.map((_, i) => i).filter((i) => i === 0 || c.before.some((r, at) => r[i] !== c.after[at][i]))
  const cut = (rows: (string | null)[][]) => rows.map((r) => keep.map((i) => r[i]))
  return { table: c.table, columns: keep.map((i) => c.columns[i]), before: cut(c.before), after: cut(c.after) }
}

/** `trg_log_loans fired · AFTER INSERT on dbo.loans · inserted 2 rows · deleted 0 rows · level 1` (and how it ended, when not well). */
export function firingLine(f: TriggerFiring): string {
  const parts = [`${f.trigger} fired`, `${f.timing} ${f.event} on ${shownTarget(f.target)}`, `inserted ${plural(f.inserted.total, 'row')}`, `deleted ${plural(f.deleted.total, 'row')}`, `level ${f.level}`]
  if (f.rolledBack) parts.push('rolled back')
  else if (f.failed) parts.push('failed, statement undone')
  return parts.join(' · ')
}

/** The line shown when the cap was hit. */
export const cutLine = (t: TriggerTrace) => `trace cut at ${TRACE_FIRINGS} firings (${t.total.toLocaleString('en-US')} happened)`

/** The firings grouped by the statement that began them, in order. */
export function byStatement(t: TriggerTrace): { statement: number; firings: TriggerFiring[] }[] {
  const out: { statement: number; firings: TriggerFiring[] }[] = []
  for (const f of t.firings) {
    const last = out[out.length - 1]
    if (last && last.statement === f.statement) last.firings.push(f)
    else out.push({ statement: f.statement, firings: [f] })
  }
  return out
}
