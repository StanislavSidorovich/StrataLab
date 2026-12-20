// Lab's side of the full SQL Server check. Skipped unless MSSQL_CHECK_OUT is set (local, slow, writes a file):
//   MSSQL_CHECK_OUT=some/lab-side.json npx vitest run tests/sqlserverCheck.test.ts
// scripts/mssql-full-check.mjs does this and the SQL Server side, then compares.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { openExamDb, type ExamDb } from './helpers/examDb'
import { allCases } from './helpers/sqlserverCases'
import { EXAM_TABLES } from '../src/data/examPrep/schema'

const out = process.env.MSSQL_CHECK_OUT
const only = process.env.MSSQL_CHECK_ONLY ? new RegExp(process.env.MSSQL_CHECK_ONLY) : null
const ROWS_AFFECTED = /^\(\d+ rows? affected\)$/

describe.runIf(out)('Lab side of the SQL Server check', () => {
  let db: ExamDb
  beforeAll(async () => {
    db = await openExamDb()
  }, 90_000)

  it('runs every case on a fresh library', { timeout: 1_800_000 }, async () => {
    // MSSQL_CHECK_CASES=<file.json> runs that list instead of allCases() (scripts/dbms-bank-run.mjs does)
    const own = process.env.MSSQL_CHECK_CASES
    const cases = (own ? (JSON.parse(readFileSync(own, 'utf8')) as ReturnType<typeof allCases>) : allCases()).filter((c) => !only || only.test(c.id))
    const results: unknown[] = []
    for (const c of cases) {
      db.restore()
      let rec: Record<string, unknown>
      try {
        const r = await db.run(c.code)
        const info = (r.output ?? []).filter((m) => m.kind === 'info' && !ROWS_AFFECTED.test(m.text) && m.text !== 'Commands completed successfully.').map((m) => m.text.trim())
        const errors = (r.output ?? []).filter((m) => m.kind === 'error').map((m) => m.text)
        rec = { id: c.id, data: r.data, prints: info, errors: errors.length ? errors : r.messages.filter((m) => /Msg \d+/.test(m)), messages: r.messages, states: db.states([...EXAM_TABLES]) }
      } catch (e) {
        rec = { id: c.id, thrown: String(e instanceof Error ? e.message : e), states: db.states([...EXAM_TABLES]) }
      }
      results.push(rec)
    }
    mkdirSync(dirname(out!), { recursive: true })
    writeFileSync(out!, JSON.stringify({ cases, results }))
    expect(results.length).toBe(cases.length)
  })
})
