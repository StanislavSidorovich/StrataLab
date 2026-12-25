// The checks of the SQL Server 2025 run of "River Kayaks" (0 failed there), on Lab's own T-SQL interpreter: every solution passes the
// cases of its step and of every earlier step; every typical wrong answer fails at least one case of its own step, and exactly the
// ones it fails on SQL Server. Split by step over two test files, so the two run side by side.
import { beforeAll, describe, expect, it } from 'vitest'
import { KAYAKS } from '../../src/data/triggerProject/kayaks'
import type { ProjectDb } from '../../src/db/projectRun'
import { rowsText } from '../../src/core/triggerProject'
import { openProjectDb } from './projectDb'

/** The cases each wrong answer fails, as printed by the SQL Server run. */
const CAUGHT: Record<string, string[]> = {
  'only-in/after-rollback': ['1b', '1c'],
  'only-in/one-variable': ['1c'],
  'voucher/inner-join': ['2b', '2c'],
  'voucher/keeps-code': ['2c'],
  'price/no-open-end': ['3a', '3c', '3d'],
  'price/time-of-day': ['3b'],
  'price/null-percent': ['3a', '3b', '3c', '3d'],
  'twice/not-compared': ['4a', '4c', '4d'],
  'twice/same-customer': ['4a', '4c', '4d'],
  'twice/only-pairs': ['4c'],
  'closed/new-value': ['5a', '5d', '5e'],
  'closed/no-filter': ['5b', '5c', '5d', '5e', '5f'],
  'closed/copies-more': ['5f'],
  'closed/rollback-all': ['5b', '5c', '5d', '5e', '5f'],
  'status/any-update': ['6d'],
  'status/repair-lost': ['6c', '6g'],
  'status/one-kayak': ['6g'],
}


export function packChecks(stepIds: string[]) {
  let db: ProjectDb
  beforeAll(async () => {
    db = await openProjectDb(KAYAKS.database)
  }, 120_000)
  describe('the pack on the interpreter', { timeout: 60_000 }, () => {
    KAYAKS.steps.forEach((step, n) => {
      if (!stepIds.includes(step.id)) return
      for (const c of KAYAKS.steps.slice(0, n + 1).flatMap((s) => s.cases))
        it(`solution of ${step.id}: case ${c.id}, ${c.what}`, async () => {
          const r = await db.runCase(KAYAKS, step.solution, c)
          expect({ rows: rowsText(r.rows), errors: r.errors }).toEqual({ rows: c.expect, errors: [] })
          expect(r.ok).toBe(true)
          for (const row of r.rows) expect(row).toHaveLength(c.columns.length)
        })
      for (const w of step.wrong)
        it(`wrong answer ${step.id}/${w.id} is caught by the same cases as on SQL Server`, async () => {
          const caught: string[] = []
          for (const c of step.cases) if (!(await db.runCase(KAYAKS, w.sql, c)).ok) caught.push(c.id)
          expect(caught.length, `${w.id} passes every case`).toBeGreaterThan(0)
          expect(caught).toEqual(CAUGHT[`${step.id}/${w.id}`])
        })
    })
  })
}
