// `exam` plays dbo's part: every solution of the exam page, with `exam.` taken off the names it uses (not off the
// names of new objects, which would go to main), passes the task's own check on the app's search path.
import { beforeAll, describe, expect, it } from 'vitest'
import { openExamDb, type ExamDb } from './helpers/examDb'
import { SECTIONS } from '../src/data/examPrep'
import { tasksOf } from '../src/data/practiceBook'
import { compareResults } from '../src/core/check'
import { compareStates, comparePrints, printedLines, withThen } from '../src/core/examPrep'
import { EXAM_SCHEMA_SQL, SEARCH_PATH_SQL } from '../src/data/demo'
import { EXAM_TABLES } from '../src/data/examPrep/schema'

let db: ExamDb
beforeAll(async () => {
  db = await openExamDb()
  db.rows('CREATE SCHEMA IF NOT EXISTS demo')
  db.rows(EXAM_SCHEMA_SQL)
  db.rows(SEARCH_PATH_SQL)
}, 90_000)

/** `exam.` removed before a library table (not where the script makes a table of that name). */
const strip = (sql: string) => sql.replace(new RegExp(`(?<!\\bCREATE\\s+TABLE\\s+)\\bexam\\.(?=(?:${EXAM_TABLES.join('|')})\\b)`, 'gi'), '')

const tasks = SECTIONS.flatMap((s) => tasksOf(s))

describe('solutions without exam.', () => {
  it('every task with a query passes its own check', async () => {
    const failed: string[] = []
    const noQuery: string[] = []
    let stripped = 0
    for (const t of tasks) {
      // Tasks answered by picking an option: the solution is a comment, there is nothing to run.
      if (!t.solution.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, '').trim()) {
        noQuery.push(t.id)
        continue
      }
      const mine = strip(t.solution)
      if (mine !== t.solution) stripped++
      try {
        const run = async (code: string) => (db.restore(), db.run(code))
        // As Check does it (tests/examPrep.test.ts): a writing task by its tables and Messages, else by its result.
        const want = await run(withThen(t.solution, t.then))
        const wantStates = db.states(t.writes ?? [])
        const got = await run(withThen(mine, t.then))
        const prints = () => comparePrints(printedLines(got.output), printedLines(want.output), t.prints === 'any-order').ok
        const ok = t.writes?.length
          ? compareStates(db.states(t.writes), wantStates, t.writes).ok && (!t.prints || prints())
          : want.data && got.data
            ? compareResults(got.data, want.data, t.ordered).ok && (!t.prints || prints())
            : prints()
        if (!ok) failed.push(`${t.id}: ${got.messages.join(' | ')}`)
      } catch (e) {
        failed.push(`${t.id}: ${String(e).split('\n')[0]}`)
      }
    }
    console.log(`${tasks.length} tasks, ${stripped} with a prefix removed, ${noQuery.length} without a query; failed: ${failed.length}\n${failed.join('\n')}`)
    expect(failed).toEqual([])
  }, 600_000)
})

describe('bare names behave like the prefixed ones', () => {
  const n = (sql: string) => Number(db.rows(`SELECT count(*)::INT AS n FROM ${sql}`)[0].n)

  it('DELETE FROM books carries out the ON DELETE actions', async () => {
    db.restore()
    await db.run('DELETE FROM books WHERE book_id = 7')
    expect([n('exam.books'), n('exam.loans WHERE book_id = 7'), n('exam.reviews WHERE book_id = 7')]).toEqual([15, 0, 0])
  })
  it('a trigger on a bare table fires for a bare and for a prefixed INSERT, and the trace shows its rows', async () => {
    for (const [on, into] of [['loans', 'loans'], ['loans', 'exam.loans'], ['exam.loans', 'loans']]) {
      db.restore()
      const r = await db.run(`CREATE TRIGGER trg_t ON ${on} AFTER INSERT AS INSERT INTO log (event, book_id) SELECT 'in', book_id FROM inserted;\nGO\nINSERT INTO ${into} (book_id, member_id, loaned_at, due_on) VALUES (1, 1, '2026-07-01', '2026-07-15');\nSELECT SCOPE_IDENTITY() AS id;`)
      expect([on, into, n('exam.log')]).toEqual([on, into, 1])
      expect(r.trace?.firings.length).toBe(1)
      expect(r.data!.rows).toEqual([[25]])
    }
  })
  it('a table of the user’s own in main wins, and writing to it leaves the library alone', async () => {
    db.restore()
    db.rows('CREATE TABLE main.books (book_id INT)')
    db.rows('INSERT INTO main.books VALUES (7)')
    try {
      expect((await db.run('SELECT COUNT(*) AS n FROM books')).data!.rows).toEqual([[1]])
      await db.run('DELETE FROM books WHERE book_id = 7')
      expect([n('main.books'), n('exam.books'), n('exam.loans')]).toEqual([0, 16, 24])
    } finally {
      db.rows('DROP TABLE main.books')
    }
  })
})
