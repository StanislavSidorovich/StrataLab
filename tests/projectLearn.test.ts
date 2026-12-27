// The learning helps of the trigger project: the progress as a file and two tabs, "Build the condition", the scripts for SQL
// Server, and the rounds of a WHILE loop from a real run.
import { beforeAll, describe, expect, test } from 'vitest'
import { allCasesScript, caseScript } from '../src/core/caseScript'
import { complete, conditionCode, conditionProblems, lineRight, options, whyWrong } from '../src/core/projectCondition'
import { loadedRaw, mergeStep, parseRaw, progressFile, progressSum, readProgressFile, readRaw, sumText } from '../src/core/projectProgress'
import { readProgress } from '../src/core/triggerProject'
import { changedColumns, changedRows } from '../src/core/triggerTrace'
import { KAYAKS } from '../src/data/triggerProject/kayaks'
import { KAYAK_LESSONS } from '../src/data/triggerProject/lessons'
import type { ProjectDb } from '../src/db/projectRun'
import { openProjectDb } from './helpers/projectDb'

const ids = KAYAKS.steps.map((s) => s.id)

describe('progress file', () => {
  const raw = { closed: { draft: 'x', passed: { code: 'y', from: 'own' }, later: 1 }, 'from-the-future': { draft: 'z' } }
  const at = new Date('2026-12-27T10:00:00Z')

  test('round trip keeps every id and field', () => {
    const read = readProgressFile(progressFile('kayaks', raw, at), 'kayaks')
    expect(read).toEqual({ ok: true, raw, savedAt: at.toISOString() })
  })

  test('refuses what is not a progress of this project', () => {
    const file = progressFile('kayaks', raw, at)
    for (const [source, part] of [['', 'empty'], ['{', 'not JSON'], ['{"format":"quaera-trigger-project"}', 'not a progress file'], [file.replace('"version": 1', '"version": 9'), 'newer'], [file.replace('"project": "kayaks"', '"project": "other"'), 'another project']] as const) {
      const read = readProgressFile(source, 'kayaks')
      expect(read.ok, source.slice(0, 20)).toBe(false)
      expect(read.ok ? '' : read.error).toContain(part)
    }
  })

  test('one step is changed, the rest and unknown ids stay', () => {
    const next = mergeStep(parseRaw(JSON.stringify(raw)), 'closed', { draft: undefined, hints: 1 })
    expect(next).toEqual({ closed: { passed: { code: 'y', from: 'own' }, later: 1, hints: 1 }, 'from-the-future': { draft: 'z' } })
    expect(parseRaw('not json')).toEqual({})
    expect(parseRaw('[1]')).toEqual({})
  })

  test('a load replaces the steps of this project and keeps ids nobody knows, twice the same', () => {
    const current = { closed: { draft: 'now' }, status: { draft: 'only here' }, unknown: { a: 1 } }
    const once = loadedRaw(current, { closed: { draft: 'file' } }, ids)
    expect(once).toEqual({ closed: { draft: 'file' }, unknown: { a: 1 } })
    expect(loadedRaw(once, { closed: { draft: 'file' } }, ids)).toEqual(once)
  })

  test('says what is in it', () => {
    expect(sumText(progressSum(KAYAKS.steps, readRaw(raw, ids)))).toBe('1 of 6 rules passed')
    expect(sumText(progressSum(KAYAKS.steps, {}))).toBe('0 of 6 rules passed')
  })

  test('the picks of a condition are read back', () => {
    expect(readProgress(JSON.stringify({ closed: { built: { picks: { '0': ['a\n=\nb'] }, open: true } } }), ids).closed.built).toEqual({ picks: { '0': ['a\n=\nb'] }, open: true })
    expect(readProgress(JSON.stringify({ closed: { built: { picks: { '0': [1] } } } }), ids).closed.built).toEqual({})
  })
})

describe('build the condition', () => {
  const all = Object.entries(KAYAK_LESSONS).flatMap(([id, l]) => (l!.conditions ?? []).map((c) => [id, c] as const))

  test('the lessons have some, of both kinds, with no problem', () => {
    expect(new Set(all.map(([, c]) => c.looks))).toEqual(new Set(['other', 'same']))
    for (const [id, c] of all) {
      expect(conditionProblems([c]), id).toEqual([])
      const offered = options(c)
      for (const l of c.lines) {
        expect(offered.left).toContain(l.left)
        if (l.right) expect(offered.right).toContain(l.right)
      }
    }
  })

  const overlap = all.find(([id]) => id === 'twice')![1]
  const starts = overlap.lines[2]

  test('a line is right both ways round, and touching edges are explained', () => {
    expect(lineRight(starts, { left: 'o.start_hour', op: '<', right: 'i.end_hour' })).toBe(true)
    expect(lineRight(starts, { left: 'i.end_hour', op: '>', right: 'o.start_hour' })).toBe(true)
    expect(lineRight(starts, { left: 'i.end_hour', op: '<', right: 'o.start_hour' })).toBe(false)
    expect(whyWrong(starts, { left: 'o.start_hour', op: '<=', right: 'i.end_hour' })).toContain('12 <= 12')
    expect(whyWrong(starts, { left: 'i.end_hour', op: '>=', right: 'o.start_hour' })).toContain('12 <= 12')
    expect(whyWrong(starts, { left: 'o.kayak_id', op: '<', right: 'i.end_hour' })).toBe(starts.why)
  })

  test('IS NULL needs no right side', () => {
    const nulls = all.find(([id]) => id === 'closed')![1].lines[1]
    expect(complete({ left: 'd.returned_at', op: 'IS NOT NULL', right: '' })).toBe(true)
    expect(complete({ left: 'd.returned_at', op: '=', right: '' })).toBe(false)
    expect(lineRight(nulls, { left: 'd.returned_at', op: 'IS NOT NULL', right: '' })).toBe(true)
    expect(lineRight(nulls, { left: 'd.returned_at', op: 'IS NULL', right: '' })).toBe(false)
  })

  test('makes the code', () => {
    expect(conditionCode(all.find(([id]) => id === 'closed')![1])).toBe('NOT EXISTS (\n  SELECT 1 FROM deleted d\n  WHERE d.rental_id = r.rental_id\n    AND d.returned_at IS NOT NULL\n)')
  })

  test('a broken line is said', () => {
    expect(conditionProblems([{ ...overlap, lines: [{ ask: 'a', left: 'a', op: '=', why: 'w' }] }])).toEqual(['conditions[1].lines[1].right is missing: "=" compares two sides.'])
  })
})

describe('scripts for SQL Server', () => {
  const closed = KAYAKS.steps.find((s) => s.id === 'closed')!

  test('one case: a transaction, the statement, the SELECT with the expected rows, a rollback', () => {
    const script = caseScript(KAYAKS, closed.cases[0])
    expect(script).toBe([
      '-- Run "Download .sql" first: it makes the database river_kayaks, its rows and your triggers.', 'USE river_kayaks;', 'GO', '',
      '-- Case 5a: a kayak is brought back', 'BEGIN TRAN;', 'GO', closed.cases[0].do, 'GO',
      `${closed.cases[0].look};`, '-- Expected (rental_id | hours | returned_at):', '--   1 | 2 | 2026-07-01 11:00', '--   2 | 3 | 2026-06-20 13:00', 'GO', 'IF @@TRANCOUNT > 0 ROLLBACK;', 'GO', '',
    ].join('\n'))
  })

  test('all cases, no rows expected, and a refused statement', () => {
    const script = allCasesScript(KAYAKS, KAYAKS.steps.find((s) => s.id === 'only-in')!)
    expect(script.match(/BEGIN TRAN;/g)).toHaveLength(4)
    expect(script).toContain('--   no rows')
    expect(caseScript(KAYAKS, { ...closed.cases[0], fails: true })).toContain('-- Expected: the statement is refused with an error, and then')
  })
})

test('what a round changed: rows that left and came, equal rows counted', () => {
  const table = (rows: (string | null)[][]) => new Map([['t', { columns: ['a'], rows }]])
  expect(changedRows(table([['1'], ['1'], ['2']]), table([['1'], ['2'], ['3'], [null]]))).toEqual([{ table: 't', columns: ['a'], before: [['1']], after: [['3'], [null]] }])
  expect(changedRows(table([['1']]), table([['1']]))).toEqual([])
  expect(changedRows(table([['1']]), null)).toEqual([])
})

test('a round shows the key and the columns that changed', () => {
  expect(changedColumns({ table: 't', columns: ['id', 'a', 'b'], before: [['1', 'x', '2']], after: [['1', 'x', '3']] })).toEqual({ table: 't', columns: ['id', 'b'], before: [['1', '2']], after: [['1', '3']] })
  const inserted = { table: 't', columns: ['id', 'a'], before: [], after: [['1', 'x']] }
  expect(changedColumns(inserted)).toEqual(inserted)
})

describe('the rounds of a WHILE loop', () => {
  let db: ProjectDb
  beforeAll(async () => void (db = await openProjectDb(KAYAKS.database)), 120_000)

  // made up for the test: a rental shorter than three hours is made longer, one hour a round
  const trigger = `CREATE OR ALTER TRIGGER trg_rentals_longer ON rentals AFTER INSERT AS
BEGIN
  SET NOCOUNT ON;
  WHILE EXISTS (SELECT 1 FROM rentals WHERE rental_id > 2 AND hours < 3)
  BEGIN
    UPDATE rentals SET hours = hours + 1 WHERE rental_id > 2 AND hours < 3;
  END
END`
  const run = async (hours: number) => {
    await db.fresh(KAYAKS.setup, [trigger])
    return db.run(`INSERT INTO rentals (kayak_id, customer_id, start_at, hours) VALUES (1, 1, '2026-07-10T10:00:00', ${hours});`)
  }

  test('every round with the rows it changed, and why it stopped', async () => {
    const done = await run(1)
    expect(done.errors).toEqual([])
    const loop = done.trace!.firings[0].loops![0]
    expect(loop.total).toBe(2)
    expect(loop.ended).toBe('condition')
    const column = (rows: (string | null)[][], name: string) => rows.map((r) => r[loop.rounds[0][0].columns.indexOf(name)])
    expect(loop.rounds.map((r) => [column(r[0].before, 'hours'), column(r[0].after, 'hours')])).toEqual([[['1'], ['2']], [['2'], ['3']]])
    expect(loop.condition).toContain('EXISTS')
  }, 120_000)

  test('a loop with no round', async () => {
    const loop = (await run(5)).trace!.firings[0].loops![0]
    expect(loop).toMatchObject({ total: 0, rounds: [], ended: 'condition' })
  }, 120_000)
})
