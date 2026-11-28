// Runs a homework query on the demo shop in this browser: the same path as the practice page (T-SQL translated, run by DuckDB),
// SELECT only, a 10 s limit, the first 1000 rows. The result is what the page shows and what is fingerprinted (core/homeNormalize.ts).
import { cancelQuery } from '../db/engine'
import { resultRows } from '../db/export'
import { HOME_QUERY_TIMEOUT_MS, HOME_ROW_LIMIT, namesKaiyo, onlySelect, type HomeCell } from '../core/homeNormalize'
import { STOPPED, runPracticeQuery, useLab } from './store'

export type RunProblem = 'select-only' | 'kaiyo' | 'timeout' | 'engine' | 'sql' | 'empty'

export class HomeRunError extends Error {
  readonly problem: RunProblem
  constructor(problem: RunProblem, message: string) {
    super(message)
    this.problem = problem
  }
}

export interface HomeResult {
  header: string[]
  rows: HomeCell[][]
  /** the result has more rows than were read */
  more: boolean
}

let warm: Promise<void> | null = null

/** Loads the engine's pieces (the demo shop, the T-SQL translator) once, so the 10 s limit is spent on the query. Rejects with an `engine` error. */
export function warmUp(): Promise<void> {
  warm ??= (async () => {
    try {
      await runPracticeQuery('SELECT 1 AS ok FROM demo.customers WHERE 1 = 0', 'home-warm', () => false)
    } catch (e) {
      warm = null
      throw new HomeRunError('engine', e instanceof Error ? e.message : String(e))
    }
  })()
  return warm
}

export const engineFailed = (): boolean => useLab.getState().engine.status === 'error'

let seq = 0

/** One query. Throws HomeRunError: the text is what the student reads. */
export async function runHomeQuery(sql: string): Promise<HomeResult> {
  if (sql.trim() === '') throw new HomeRunError('empty', 'Type a query first.')
  if (!onlySelect(sql)) {
    const first = /[A-Za-z_]+/.exec(sql.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, ' '))?.[0]
    throw new HomeRunError('select-only', `Only SELECT here${first && !/^(select|with)$/i.test(first) ? ` (this starts with ${first.toUpperCase()})` : ''}. A query on this page only reads the demo shop, it never changes it.`)
  }
  if (namesKaiyo(sql)) throw new HomeRunError('kaiyo', 'This test uses the demo tables (demo.customers, demo.orders, ...), not the quaera schema.')
  if (engineFailed()) throw new HomeRunError('engine', 'The query engine did not load. Reload the page.')
  await warmUp()
  const tag = `home-${++seq}`
  let stopped = false
  const timer = setTimeout(() => {
    stopped = true
    void cancelQuery(tag)
  }, HOME_QUERY_TIMEOUT_MS)
  try {
    // bare table names find the demo shop too; the marker keeps the run from loading the big Kaiyo dataset
    const { table, more } = await runPracticeQuery(`/* demo. */ ${sql}`, tag, () => stopped)
    const { header, rows } = resultRows(table, HOME_ROW_LIMIT)
    return { header, rows, more: more || table.numRows > HOME_ROW_LIMIT }
  } catch (e) {
    const text = e instanceof Error ? e.message : String(e)
    if (stopped || text === STOPPED) throw new HomeRunError('timeout', `The query ran longer than ${HOME_QUERY_TIMEOUT_MS / 1000} seconds and was stopped. Try a simpler one.`)
    throw new HomeRunError('sql', text)
  } finally {
    clearTimeout(timer)
  }
}
