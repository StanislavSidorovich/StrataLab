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
