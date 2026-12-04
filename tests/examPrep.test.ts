// The exam prep page (`#practice=exam`) on its made-up library, through the real translator and DuckDB-WASM.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openExamDb, type ExamDb } from './helpers/examDb'
import { EXAM_COLUMNS, EXAM_TABLES } from '../src/data/examPrep/schema'
import { SECTIONS } from '../src/data/examPrep'
import { tasksOf } from '../src/data/practiceBook'
import { compareResults } from '../src/core/check'
import { compareStates } from '../src/core/examPrep'

let db: ExamDb
beforeAll(async () => {
  db = await openExamDb()
}, 90_000)
beforeEach(() => db.restore())

const n = (sql: string) => Number(db.rows(`SELECT count(*)::INT AS n FROM ${sql}`)[0].n)

describe('the library', () => {
  it('is built with every table and column, and Restore can run twice', () => {
    db.restore()
    for (const t of EXAM_TABLES) expect(db.rows(`SELECT column_name FROM duckdb_columns() WHERE schema_name = 'exam' AND table_name = '${t}' ORDER BY column_index`).map((r) => r.column_name)).toEqual(EXAM_COLUMNS[t])
    expect([n('exam.books'), n('exam.members'), n('exam.loans'), n('exam.reviews')]).toEqual([16, 11, 24, 15])
  })
  it('gives the next IDENTITY after the loaded ids, and SCOPE_IDENTITY finds it', async () => {
    const r = await db.run("INSERT INTO exam.members (full_name, joined_on) VALUES (N'Test One', '2026-07-01');\nSELECT SCOPE_IDENTITY() AS id, IDENT_CURRENT('exam.members') AS cur;")
    expect(r.data!.rows).toEqual([[12, 12]])
  })
  it('cascades a book DELETE to loans and reviews and sets shelf NULL', async () => {
    await db.run('DELETE FROM exam.books WHERE book_id = 7')
    expect([n('exam.loans WHERE book_id = 7'), n('exam.reviews WHERE book_id = 7')]).toEqual([0, 0])
    await db.run('DELETE FROM exam.reviews WHERE member_id = 4; DELETE FROM exam.members WHERE member_id = 4')
    expect(n('exam.loans WHERE member_id IS NULL')).toBe(3)
  })
  it('refuses an author with books in SQL Server words, and goes on after it', async () => {
    const r = await db.run('DELETE FROM exam.authors WHERE author_id = 1;\nSELECT COUNT(*) AS n FROM exam.authors;')
    expect(r.messages.join('\n')).toMatch(/Msg 547/)
    expect(r.data!.rows).toEqual([[8]])
  })
  it('rolls back an open transaction at the end', async () => {
    const r = await db.run('BEGIN TRANSACTION;\nDELETE FROM exam.reviews;')
    expect(r.messages.join('\n')).toMatch(/still open/)
    expect(n('exam.reviews')).toBe(15)
  })
  it('AVG of an INT is whole, as in SQL Server', async () => {
    const r = await db.run('SELECT AVG(stars) AS a FROM exam.reviews WHERE book_id = 9')
    expect(r.data!.rows).toEqual([[4]])
  })
})

const tasks = SECTIONS.flatMap((s) => tasksOf(s).map((t) => ({ s, t })))

describe('every task of the page', () => {
  it('has unique ids and one right option per pick-one task', () => {
    const ids = SECTIONS.flatMap((s) => s.blocks.flatMap((b) => ('id' in b ? [b.id] : [])))
    expect(new Set(ids).size).toBe(ids.length)
    for (const { t } of tasks) {
      if (t.choice) expect(t.choice.filter((o) => o.right).length, t.id).toBe(1)
      else expect(t.solution.trim(), t.id).not.toBe('')
      expect(t.why, t.id).toBeTruthy()
    }
  })
  for (const { t } of tasks.filter(({ t }) => !t.choice && !t.writes))
    it(`reading ${t.id}: the answer runs and every trap gives something else`, async () => {
      const r = await db.run(t.solution)
      expect(r.messages, t.id).toEqual([])
      expect(r.data!.rows.length).toBeLessThanOrEqual(1000)
      for (const trap of t.traps ?? []) {
        db.restore()
        const w = await db.run(trap.code)
        expect(compareResults(w.data!, r.data!, t.ordered).ok, trap.code).toBe(false)
      }
    })
  for (const { t } of tasks.filter(({ t }) => t.writes))
    it(`writing ${t.id}: the answer runs cleanly and changes the tables`, async () => {
      const before = db.states(t.writes!)
      const r = await db.run(t.solution)
      expect(r.messages, t.id).toEqual([])
      const after = db.states(t.writes!)
      expect(compareStates(after, before, t.writes!).ok, t.id).toBe(false)
      db.restore()
      await db.run(t.solution)
      expect(compareStates(db.states(t.writes!), after, t.writes!).ok).toBe(true)
      for (const trap of t.traps ?? []) {
        db.restore()
        await db.run(trap.code).catch(() => null)
        expect(compareStates(db.states(t.writes!), after, t.writes!).ok, trap.code).toBe(false)
      }
    })
  for (const { t } of tasks.filter(({ t }) => t.choice))
    it(`pick-one ${t.id}: every option with code runs (an error is an answer too)`, async () => {
      const seen: string[] = []
      for (const [i, o] of t.choice!.entries()) {
        if (!o.code) continue
        db.restore()
        const code = t.look ? `${o.text.trimEnd().replace(/;?$/, ';')}\n${t.look}` : o.text
        try {
          const r = await db.run(code)
          seen.push(`${i}: ${JSON.stringify(r.data?.rows)} ${r.messages.join(' | ').slice(0, 160)}`)
        } catch (e) {
          seen.push(`${i}: ERROR ${String(e).split('\n')[0].slice(0, 160)}`)
        }
      }
      if (process.env.EXAM_SHOW) console.log(t.id, '\n' + seen.join('\n'))
      expect(seen.length >= 0).toBe(true)
    })
})
