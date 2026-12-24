// The lessons of River Kayaks (src/data/triggerProject/lessons/): every lesson that is there is run, so a text can't promise what the
// code does not do. Also what Check says about a draft that can't be checked, and that the downloaded file runs.
import { beforeAll, describe, expect, it } from 'vitest'
import { notesFit } from '../src/core/annotated'
import { assemble, blanksOf, blockProblems, continuationProblems, gapProblems, levelCode, levelsOf, LEVELS, tilesOf } from '../src/core/projectLevels'
import { bare, commonError, draftProblem, projectFile, readProgress, rowsText } from '../src/core/triggerProject'
import { KAYAKS } from '../src/data/triggerProject/kayaks'
import { KAYAK_LESSONS } from '../src/data/triggerProject/lessons'
import type { ProjectDb } from '../src/db/projectRun'
import { openProjectDb } from './helpers/projectDb'

let db: ProjectDb
beforeAll(async () => {
  db = await openProjectDb(KAYAKS.database)
}, 120_000)

/** the steps with code: the two that are only read have no lesson */
const CODE = KAYAKS.steps.filter((s) => !s.read)
const step1 = CODE[0]
const good = step1.solution[0]

it('every step has a lesson, and every lesson belongs to a step', () => {
  expect(Object.keys(KAYAK_LESSONS)).toEqual(CODE.map((s) => s.id))
})

it('rules 2 to 4 start from the solution of the step before, with blanks at the new places', () => {
  const flat = (sql: string) => sql.replace(/;/g, '').replace(/\s+/g, ' ').trim()
  for (const i of [1, 2, 3]) {
    const step = CODE[i]
    // every part of the skeleton between two blanks is in the step's solution, in the same order
    const parts = flat(KAYAK_LESSONS[step.id]!.start).split('____').map((x) => x.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    expect(flat(step.solution[0]), step.id).toMatch(new RegExp(`^${parts.join('.*?')}$`))
  }
})

for (const step of CODE) {
  const lesson = KAYAK_LESSONS[step.id]
  if (!lesson) continue
  describe(`lesson ${step.id}`, { timeout: 60_000 }, () => {
    it('the example gives what it says, on a table that is not the project\'s', async () => {
      const e = lesson.example
      expect(notesFit(e.code, e.notes)).toBe(true)
      for (const t of KAYAKS.tables) expect(bare(e.setup + e.code + e.then)).not.toMatch(new RegExp(`\\b${t.name}\\b`, 'i'))
      await db.fresh(e.setup, [e.code])
      const r = await db.run(e.then)
      expect(r.errors).toEqual([])
      expect(rowsText(r.table!.rows)).toBe(e.expect)
      expect(r.trace?.firings.length).toBeGreaterThan(0)
    })
    it('Guess first: the engine saves exactly the rows marked yes', async () => {
      const g = lesson.guess
      await db.fresh(KAYAKS.setup, step.solution)
      expect((await db.run(g.statement)).errors).toEqual([])
      expect(rowsText((await db.run(g.look)).table!.rows)).toBe(g.rows.filter((r) => r.yes).map((r) => r.key).join(';'))
      expect(g.rows.some((r) => r.yes) && g.rows.some((r) => !r.yes), 'something to tick and something to leave').toBe(true)
    })
    it('the start is not the answer, the mistake is one of the wrong answers, the texts are clean', () => {
      expect(draftProblem(lesson.start, step.trigger)?.kind).toBe('blank')
      expect(step.wrong.map((w) => w.id)).toContain(lesson.mistake.wrong)
      expect(JSON.stringify(lesson)).not.toMatch(/[\u2013\u2014]/)
      for (const h of lesson.hints) expect(h.length).toBeGreaterThan(20)
    })
  })
}

/** The rules that have all five levels. The others have the editor only. */
const LEVELLED = ['only-in', 'voucher', 'price']

describe('the levels of the first three rules', { timeout: 120_000 }, () => {
  it('each has all five, the others the editor only', () => {
    for (const s of CODE) expect(levelsOf(s, KAYAK_LESSONS[s.id]!), s.id).toEqual(LEVELLED.includes(s.id) ? [...LEVELS] : ['blank'])
  })
  for (const id of LEVELLED) {
    const step = CODE.find((s) => s.id === id)!
    const lesson = KAYAK_LESSONS[id]!
    const passes = async (code: string) => {
      for (const c of step.cases) if (!(await db.runCase(KAYAKS, [code], c)).ok) return false
      return true
    }
    it(`${id}: gaps, parts and notes fit the solution, and each filled level gives it back`, () => {
      expect([...gapProblems(step, lesson.gaps!), ...blockProblems(step, lesson.blocks!), ...continuationProblems(step, lesson)]).toEqual([])
      expect(notesFit(step.solution[0], lesson.solutionNotes)).toBe(true)
      // a note at every line but BEGIN, END and the second line of a command
      const bare = step.solution[0].split('\n').filter((_, i) => !lesson.solutionNotes![i] && !lesson.continues?.includes(i + 1))
      expect(bare).toEqual(['BEGIN', 'END'])
      for (const level of ['tiles', 'type', 'lines'] as const) {
        const code = levelCode(step, lesson, level)
        const made = assemble(code, Object.fromEntries(blanksOf(code).map((b) => [b.key, b.text])))
        // the second line of a command of two keeps its indent from the field, not from the file
        const flat = (sql: string) => sql.replace(/\n\s+/g, '\n')
        expect({ ...made, code: flat(made.code) }).toEqual({ code: flat(step.solution[0]), missing: [] })
      }
      expect(lesson.defence!.length).toBeGreaterThanOrEqual(2)
      expect(lesson.defence!.length).toBeLessThanOrEqual(3)
      expect(lesson.defence!.some((q) => q.question.startsWith('Where else'))).toBe(true)
    })
    it(`${id}: every extra tile, in any blank that had it as an extra, fails a case`, async () => {
      const code = levelCode(step, lesson, 'tiles')
      const blanks = blanksOf(code)
      const right = Object.fromEntries(blanks.map((b) => [b.key, b.text]))
      expect(await passes(assemble(code, right).code)).toBe(true)
      const extras = blanks.flatMap((b) => b.decoys.map((d) => [b.key, d] as const))
      expect(extras.length).toBeGreaterThanOrEqual(2)
      for (const [key, tile] of extras) {
        expect(tilesOf(blanks)).toContain(tile)
        expect(await passes(assemble(code, { ...right, [key]: tile }).code), tile).toBe(false)
      }
    })
  }
})

it('the reading steps: a right answer to every question, no long dashes, no marks the page would show as they are', () => {
  for (const s of KAYAKS.steps.filter((x) => x.read)) {
    expect(s.read!.quiz.every((q) => q.options.filter((o) => o.right).length === 1), s.id).toBe(true)
    expect(JSON.stringify(s)).not.toMatch(/[\u2013\u2014]|\*\*/)
  }
})

it('the rows the reading step shows are the rows of the tables', async () => {
  const shown = KAYAKS.steps.find((s) => s.id === 'data')!.read!.blocks
  await db.fresh(KAYAKS.setup, [])
  const rows = async (sql: string) => rowsText((await db.run(sql)).table!.rows)
  const text = (title: string) => rowsText(shown.find((b) => b.title === title)!.table!.rows)
  expect(await rows('SELECT kayak_id, name, kind, status FROM kayaks ORDER BY kayak_id')).toBe(text('kayaks'))
  expect(await rows("SELECT rate_id, kind, CONVERT(VARCHAR(10), valid_from, 120), CONVERT(VARCHAR(10), valid_to, 120), CAST(price_per_hour AS VARCHAR(10)) FROM rates ORDER BY rate_id")).toBe(text('rates'))
  expect(await rows('SELECT code, percent_off FROM vouchers ORDER BY percent_off')).toBe(text('vouchers'))
  expect(await rows("SELECT rental_id, kayak_id, customer_id, CONVERT(VARCHAR(16), start_at, 120), hours, voucher_code, CAST(price AS VARCHAR(10)), CONVERT(VARCHAR(16), returned_at, 120) FROM rentals ORDER BY rental_id")).toBe(text('rentals and customers'))
  expect(await rows('SELECT full_name FROM customers ORDER BY customer_id')).toBe('Rita Lopes;Tomas Reis;Ines Duarte')
})

describe('a draft Check can\'t judge', { timeout: 60_000 }, () => {
  const kind = async (draft: string) => (await db.tryDraft(KAYAKS, [], draft, step1))?.kind ?? null
  it('the solution can be checked, also with a plain CREATE and a schema', async () => {
    expect(await kind(good)).toBeNull()
    expect(await kind(good.replace('CREATE OR ALTER TRIGGER ', 'CREATE TRIGGER dbo.'))).toBeNull()
  })
  it('no END, the wrong table, a statement of its own after the trigger', async () => {
    expect(await kind(good.replace(/END$/, ''))).toBe('error')
    expect(await kind(good.replace('ON rentals', 'ON kayaks'))).toBe('table')
    expect(await kind(`${good}\nGO\nDELETE FROM rentals;`)).toBe('data')
  })
  it('a typo inside the body is one error with the line of the student\'s code, not four FAILs', async () => {
    const typo = good.replace('FROM inserted i', 'FORM inserted i')
    expect(await kind(typo)).toBeNull()
    const results = []
    for (const c of step1.cases) results.push(await db.runCase(KAYAKS, [typo], c))
    const line = typo.split('\n').findIndex((l) => l.includes('FORM')) + 1
    expect(commonError(results)).toContain(`line ${line})`)
  })
  it('a trigger that never ends its loop or leaves a transaction open fails, and the next case starts clean', async () => {
    for (const bad of ['WHILE 1 = 1 SET NOCOUNT ON;', 'BEGIN TRANSACTION;']) {
      const r = await db.runCase(KAYAKS, [good.replace('SET NOCOUNT ON;', bad)], step1.cases[0])
      expect(r.ok).toBe(false)
      expect(r.errors.length).toBeGreaterThan(0)
      expect((await db.runCase(KAYAKS, [good], step1.cases[0])).ok).toBe(true)
    }
  })
  it('a trigger that calls another round of itself through a second trigger stops at the nesting limit', async () => {
    const ping = 'CREATE TRIGGER trg_ping ON rentals AFTER INSERT AS UPDATE kayaks SET name = name;'
    const pong = 'CREATE TRIGGER trg_pong ON kayaks AFTER UPDATE AS INSERT INTO rentals (kayak_id, customer_id, start_at, hours) SELECT TOP 1 kayak_id, 1, GETDATE(), 1 FROM inserted;'
    const r = await db.runCase(KAYAKS, [ping, pong], step1.cases[0])
    expect(r.ok).toBe(false)
    expect(r.errors[0]).toMatch(/nesting level exceeded/i)
  })
})

it('the downloaded file with every solution runs twice in a row and keeps the rules', async () => {
  const passed = Object.fromEntries(CODE.map((s) => [s.id, { passed: { code: s.solution[s.solution.length - 1], from: 'own' as const } }]))
  const file = projectFile(KAYAKS, passed)
  await db.fresh('SELECT 1 AS x', [])
  for (let i = 0; i < 2; i++) expect((await db.run(file)).errors).toEqual([])
  const last = CODE[5].cases[0]
  expect((await db.run(last.do)).errors).toEqual([])
  expect(rowsText((await db.run(last.look)).table!.rows)).toBe(last.expect)
}, 60_000)

describe('folded stages in the saved progress', () => {
  it('keeps the stages 1 to 4, leaves out anything else and old progress has none', () => {
    const read = (s: object) => readProgress(JSON.stringify({ a: s }), ['a']).a
    expect(read({ folded: [1, 4] })?.folded).toEqual([1, 4])
    for (const folded of [[5], [0], 'x', [1, '2'], []]) expect(read({ folded })?.folded).toBeUndefined()
    expect(read({ draft: 'x' })).toEqual({ draft: 'x' })
  })
})
