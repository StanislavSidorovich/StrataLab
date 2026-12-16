// The phone's engine for a "Fix the query" step: DuckDB in memory with the demo shop, nothing saved and no workbench. Loaded only when
// such a step opens (src/ui/FixPhone.tsx). The T-SQL translator is downloaded only for a T-SQL spelling (needsTranslator).
import { cancelQuery, getEngine, keepInMemory, query, queryLimited, type EngineProgress } from '../db/engine'
import { resultRows } from '../db/export'
import type { ResultData } from '../core/check'
import { sqlServerError } from '../core/dialect'
import { readableError } from '../core/sqlPractice'
import { runOrder } from '../core/pdScript'
import { needsTranslator, straightQuotes } from '../core/lessonFix'
import { DEMO_SQL, EXAM_SCHEMA_SQL, SEARCH_PATH_SQL } from '../data/demo'

const TAG = 'lesson-fix'
/** rows read back: enough to compare, not enough to freeze a phone */
const MAX_ROWS = 500

let ready: Promise<void> | null = null

export function prepareFix(onProgress: (p: EngineProgress) => void): Promise<void> {
  ready ??= (async () => {
    keepInMemory()
    await getEngine(onProgress)
    await query(DEMO_SQL)
    await query(EXAM_SCHEMA_SQL)
    await query(SEARCH_PATH_SQL)
  })().catch((e) => {
    ready = null
    throw e
  })
  return ready
}

export async function runFix(sql: string, stopped: () => boolean): Promise<ResultData & { more: boolean }> {
  let text = straightQuotes(sql).trim().replace(/;[\s;]*$/, '')
  try {
    if (needsTranslator(text)) {
      const { translateTsql } = await import('../dialects/tsql')
      const translated = await translateTsql(text)
      const bad = translated.find((s) => s.error)
      if (bad) throw new Error(String(bad.error))
      text = runOrder(translated).join(';\n')
    }
    const run = await queryLimited(text, TAG, stopped, MAX_ROWS)
    // a streamed result with no rows comes without its columns
    const table = run.table.numCols === 0 ? await query(text) : run.table
    return { ...resultRows(table, MAX_ROWS), more: run.more }
  } catch (e) {
    const raw = readableError(String(e instanceof Error ? e.message : e))
    const server = sqlServerError(raw)
    throw new Error(server ? `${server}\n${raw}` : raw)
  }
}

export const stopFix = () => void cancelQuery(TAG)
