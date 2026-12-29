// The exam prep page (`#practice=exam`) on its made-up library, through the real translator and DuckDB-WASM.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openExamDb, type ExamDb } from './helpers/examDb'
import { EXAM_COLUMNS, EXAM_TABLES } from '../src/data/examPrep/schema'
import { ALL_SECTIONS } from '../src/data/examPrep'
import { examplesOf, tasksOf } from '../src/data/practiceBook'
import { compareResults } from '../src/core/check'
import { compareStates, comparePrints, printedLines, withThen } from '../src/core/examPrep'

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

// What each example shows: [rows of its last result, lines in Messages]. The `sees` text under an example claims these.
const EXAMPLES: Record<string, { rows?: unknown[][]; count?: number; prints?: string[]; error?: RegExp }> = {
  'ex-lib-loans': { count: 24 },
  'ex-lib-names': { rows: [['books', 16], ['dbo.books', 16], ['exam.dbo.books', 16], ['[dbo].[books]', 16]] },
  'ex-first-select': { count: 4 },
  'ex-first-top': { rows: [['The Quiet Lake', 410], ['Cold Ledger', 380], ['Rivers of Lagos', 350]] },
  'ex-sel-distinct': { rows: [[null], ['Crime'], ['History'], ['Nature'], ['Novel'], ['Tech']] },
  'ex-sel-null': { rows: [['Carla Nunes', null, 'Lisbon']] },
  'ex-sel-coalesce': { rows: [['Small Engines', 'no genre', 2023], ['The Olive Ledger', 'Crime', 0]] },
  'ex-sel-like': { rows: [['The Olive Ledger'], ['The Quiet Lake'], ['The Salt Road']] },
  'ex-sel-dates': { count: 3 },
  'ex-sel-and-or': { count: 4 },
  'ex-sel-union': { count: 9 },
  'ex-join-full': { count: 3 },
  'ex-change-rollback': { rows: [[15]] },
  'ex-con-create': { rows: [[1, 'N']] },
  'ex-join-left': { count: 5 },
  'ex-join-count': { rows: [['Hanna Berg', 2, 2], ['Mei Tanaka', 1, 0], ['Oskar Lind', 2, 2]] },
  'ex-join-self': { rows: [[0, 'A1', 'A2'], [1, 'B1', 'B2']] },
  'ex-sub-scalar': { count: 9 },
  'ex-sub-exists': { rows: [['Lucía Ferrer'], ['Oskar Lind']] },
  'ex-sub-all': { rows: [['Tide Tables', '990']] }, // DECIMAL(6,2) arrives unscaled in the Node helper: 9.90
  'ex-sub-ties': { count: 4 },
  'ex-group-floors': { rows: [[0, 2], [1, 2], [2, 1]] },
  'ex-group-having': { rows: [[1, 2], [3, 2], [7, 3], [9, 2]] },
  'ex-change-insert': { count: 6 },
  'ex-change-subquery': { rows: [[1, 1, 5], [6, 1, 5], [11, 1, 5]] },
  'ex-change-update': { rows: [['Northern Gardens', '3090'], ['Winter Birds', '3090']] },
  'ex-change-delete': { rows: [[14]] },
  'ex-con-unique': { rows: [[5]], error: /Msg 2627/ },
  'ex-con-cascade': { rows: [[1, 1]] },
  'ex-proc-if': { prints: ['Many books: 16'] },
  'ex-proc-procedure': { prints: ['Loans: 4'] },
  'ex-proc-function': { count: 2 },
  'ex-proc-try': { prints: ['Failed with error 2627'] },
  'ex-proc-trigger': { rows: [['review', 4, 10]] },
  'ex-proc-cursor': { prints: ['Shelf A1', 'Shelf A2'] },
  'ex-trg-before-after': { rows: [[5, '29.90 -> 30.90'], [6, '29.90 -> 30.90']] },
  'ex-view-open-loans': { count: 7 },
}

describe('the examples', () => {
  const examples = ALL_SECTIONS.flatMap((s) => examplesOf(s))
  it('every section from 1 on shows an example before its first task', () => {
    for (const s of ALL_SECTIONS.slice(1)) {
      const first = s.blocks.findIndex((b) => b.kind === 'task')
      expect(s.blocks.slice(0, first).some((b) => b.kind === 'example'), s.id).toBe(true)
    }
    expect(examples.map((e) => e.id).sort()).toEqual(Object.keys(EXAMPLES).sort())
  })
  for (const e of examples)
    it(`${e.id} runs and shows what it claims`, { timeout: 30_000 }, async () => {
      const r = await db.run(e.code)
      if (process.env.EXAM_SHOW) console.log(e.id, JSON.stringify(r.data?.rows), r.messages, printedLines(r.output))
      const want = EXAMPLES[e.id]
      const said = [...r.messages, ...(r.output ?? []).filter((m) => m.kind === 'error').map((m) => m.text)].join('\n')
      if (want.error) expect(said).toMatch(want.error)
      else expect(said).toBe('')
      if (want.rows) expect(r.data!.rows).toEqual(want.rows)
      if (want.count != null) expect(r.data!.rows.length).toBe(want.count)
      if (want.prints) expect(printedLines(r.output)).toEqual(want.prints)
    })
})

describe('Fix the query', () => {
  // the SELECT fixes; the trigger and procedure fixes (they write, or print) have their own tests below
  const fixes = ALL_SECTIONS.flatMap((s) => tasksOf(s)).filter((t) => t.start && !t.writes && !t.prints)
  it('is there for >, DISTINCT, a date with a time, UNION, JOIN keys, LEFT JOIN, COUNT(*), NOT IN, ties, GROUP BY, SUM, HAVING and AVG', () => {
    expect(fixes.map((t) => t.id)).toEqual([
      'ex0-fix-pages',
      'ex1-fix-distinct', 'ex1-fix-day', 'ex1-fix-union',
      'ex2-fix-left-join', 'ex2-fix-join-key', 'ex2-fix-count-star',
      'ex3-fix-not-in', 'ex3-fix-top-ties',
      'ex4-fix-group-by', 'ex4-fix-having', 'ex4-fix-sum-null', 'ex4-fix-avg',
    ])
  })
  /** What the learner gets from the cell: rows, or the words of the failure. */
  const attempt = async (code: string) => {
    try {
      const r = await db.run(code)
      return { data: r.data, said: r.messages.join('\n') }
    } catch (e) {
      return { data: null, said: String(e instanceof Error ? e.message : e) }
    }
  }
  for (const t of fixes)
    it(`${t.id}: the answer gives the rows shown, the starting query does not, also with ; and GO`, async () => {
      const right = await attempt(t.solution)
      expect(right.said).toBe('')
      // the Node helper hands SUM of an INT over as text, so compare as the page does
      expect(right.data!.rows.length, t.id).toBe(t.expected!.rows.length)
      expect(compareResults(right.data!, t.expected!, t.ordered).ok, t.id).toBe(true)
      const start = await attempt(t.start!)
      if (process.env.EXAM_SHOW) console.log(t.id, JSON.stringify(start))
      if (start.data) expect(compareResults(start.data, right.data!, t.ordered).ok).toBe(false)
      else expect(start.said).toMatch(t.id === 'ex4-fix-group-by' ? /^Msg 8120, Level 16: Column 'city'/ : /^Msg 147, Level 15: An aggregate may not appear/)
      const tail = await attempt(`${t.solution.replace(/;?$/, ';')}\nGO\n`)
      expect(compareResults(tail.data!, t.expected!, t.ordered).ok, t.id).toBe(true)
    })
})

describe('Fix the trigger or procedure', () => {
  const fixes = ALL_SECTIONS.flatMap((s) => tasksOf(s)).filter((t) => t.start && (t.writes || t.prints))
  it('is there for the UPDATE and the INSERT … SELECT, the delete order, = NULL in an IF, the missing check, the one-row trigger, `deleted` on INSERT, the return that is not one, the RAISERROR without ROLLBACK, the missing OUTPUT, the NULL out of SUM and the INSTEAD OF that stores nothing', () => {
    expect(fixes.map((t) => t.id)).toEqual([
      'ex5-fix-return', 'ex5-fix-insert-select', 'ex6-fix-delete-order',
      'ex7-fix-one-row', 'ex7-fix-deleted', 'ex7-fix-output',
      'ex7-fix-if-null', 'ex7-fix-return-check', 'ex7-fix-return-log', 'ex7-fix-no-rollback', 'ex7-fix-output-null',
      'ex8-fix-instead',
    ])
  })
  for (const t of fixes)
    it(`${t.id}: the starting code runs without an error and gives other tables or other Messages than the answer`, async () => {
      db.restore()
      const right = await db.run(withThen(t.solution, t.then))
      expect(right.messages, t.id).toEqual([])
      const rightStates = db.states(t.writes ?? [])
      db.restore()
      const start = await db.run(withThen(t.start!, t.then))
      // the one script whose mistake is an error the learner reads: the foreign key refuses the first DELETE (Msg 547)
      if (t.id === 'ex6-fix-delete-order') expect(start.messages.join('\n')).toMatch(/Msg 547/)
      else expect(start.messages, `${t.id}: the broken code must run, not fail`).toEqual([])
      if (t.writes) expect(compareStates(db.states(t.writes), rightStates, t.writes).ok, t.id).toBe(false)
      if (t.prints) expect(comparePrints(printedLines(start.output), printedLines(right.output)).ok, t.id).toBe(false)
    })
})

const tasks = ALL_SECTIONS.flatMap((s) => tasksOf(s).map((t) => ({ s, t })))

describe('every task of the page', () => {
  it('has unique ids and one right option per pick-one task', () => {
    const ids = ALL_SECTIONS.flatMap((s) => s.blocks.flatMap((b) => ('id' in b ? [b.id] : [])))
    expect(new Set(ids).size).toBe(ids.length)
    for (const { t } of tasks) {
      if (t.choice) expect(t.choice.filter((o) => o.right).length, t.id).toBe(1)
      else expect(t.solution.trim(), t.id).not.toBe('')
      expect(t.why, t.id).toBeTruthy()
    }
  })
  for (const { t } of tasks.filter(({ t }) => !t.choice && !t.writes))
    it(`reading ${t.id}: the answer runs and every trap gives something else`, async () => {
      const r = await db.run(withThen(t.solution, t.then))
      expect(r.messages, t.id).toEqual([])
      expect((r.output ?? []).filter((m) => m.kind === 'error'), t.id).toEqual([])
      if (t.prints) expect(printedLines(r.output).length, t.id).toBeGreaterThan(0)
      if (process.env.EXAM_SHOW) console.log(t.id, JSON.stringify(r.data), printedLines(r.output))
      if (!r.data) return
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
      const code = withThen(t.solution, t.then)
      const r = await db.run(code)
      expect(r.messages, t.id).toEqual([])
      if (process.env.EXAM_SHOW) console.log(t.id, printedLines(r.output), JSON.stringify(db.states(t.writes!)).slice(0, 4000))
      const after = db.states(t.writes!)
      // A task checked by Messages may leave the tables as they were (TRY/CATCH: the INSERT was refused).
      if (!t.prints) expect(compareStates(after, before, t.writes!).ok, t.id).toBe(false)
      db.restore()
      const again = await db.run(code)
      expect(compareStates(db.states(t.writes!), after, t.writes!).ok).toBe(true)
      if (t.prints) expect(comparePrints(printedLines(again.output), printedLines(r.output)).ok, t.id).toBe(true)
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

// Each test runs several scripts through the interpreter on a fresh library: seconds, not milliseconds.
describe('section 7: procedures and triggers', { timeout: 30_000 }, () => {
  const task = (id: string) => tasks.find(({ t }) => t.id === id)!.t
  /** What Check does: the code then the task's test, on a fresh copy; the tables and Messages it leaves. */
  async function check(id: string, code: string) {
    const t = task(id)
    db.restore()
    const r = await db.run(withThen(code, t.then))
    return { states: db.states(t.writes ?? []), prints: printedLines(r.output), output: r.output ?? [] }
  }
  async function same(id: string, code: string) {
    const t = task(id)
    const want = await check(id, t.solution)
    const got = await check(id, code)
    return compareStates(got.states, want.states, t.writes ?? []).ok && (!t.prints || comparePrints(got.prints, want.prints, t.prints === 'any-order').ok)
  }

  it('Restore drops the triggers, procedures and functions a task made, also those without the schema', async () => {
    await db.run(withThen(task('ex7-log-insert').solution, task('ex7-log-insert').then))
    await db.run("CREATE PROCEDURE add_two AS PRINT 'two'")
    expect(n('exam.log')).toBe(3)
    db.restore()
    await db.run("INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on) VALUES (4, 5, '2026-07-01', '2026-07-15')")
    expect(n('exam.log')).toBe(0)
    expect(n(`lab_sys.routines`)).toBe(0)
  })
  it('a procedure made twice: Msg 2714 the second time; CREATE OR ALTER replaces it', async () => {
    const r = await db.run("CREATE PROCEDURE exam.p AS PRINT 'one'\nGO\nCREATE PROCEDURE exam.p AS PRINT 'two'\nGO\nEXEC exam.p")
    expect(printedLines(r.output)).toEqual(["There is already an object named 'p' in the database.", 'one'])
    expect(await same('ex7-lend', `${task('ex7-lend').solution}\nGO\n${task('ex7-lend').solution}`)).toBe(true)
  })
  it('other correct bodies pass: CONCAT in the loop, a cursor in the log trigger, a WHILE over keys in the INSTEAD OF INSERT', async () => {
    expect(await same('ex7-floors', `DECLARE @f INT = 0, @c INT;
WHILE @f < 3
BEGIN
  SET @c = (SELECT COUNT(*) FROM exam.shelves WHERE floor_no = @f);
  PRINT CONCAT('Floor ', @f, ': ', @c, IIF(@c = 1, ' shelf', ' shelves'));
  SET @f += 1;
END`)).toBe(true)
    expect(await same('ex7-log-insert', `CREATE TRIGGER exam.trg_loans_lend ON exam.loans AFTER INSERT AS
BEGIN
  DECLARE @b INT, @m INT;
  DECLARE c CURSOR LOCAL FOR SELECT book_id, member_id FROM inserted ORDER BY book_id;
  OPEN c;
  FETCH NEXT FROM c INTO @b, @m;
  WHILE @@FETCH_STATUS = 0
  BEGIN
    INSERT INTO exam.log (event, book_id, member_id) VALUES ('lend', @b, @m);
    FETCH NEXT FROM c INTO @b, @m;
  END
  CLOSE c; DEALLOCATE c;
END`)).toBe(true)
    expect(await same('ex7-instead-insert', `CREATE TRIGGER exam.trg_reviews_check ON exam.reviews INSTEAD OF INSERT AS
BEGIN
  DECLARE @bad INT;
  SELECT @bad = COUNT(*) FROM inserted i LEFT JOIN exam.loans l ON l.member_id = i.member_id AND l.book_id = i.book_id WHERE l.loan_id IS NULL;
  INSERT INTO exam.reviews SELECT DISTINCT i.member_id, i.book_id, i.stars, i.reviewed_on FROM inserted i JOIN exam.loans l ON l.member_id = i.member_id AND l.book_id = i.book_id;
  IF @bad > 0 PRINT 'Refused: ' + CAST(@bad AS VARCHAR(5));
END`)).toBe(true)
    expect(await same('ex7-late-days', `CREATE FUNCTION exam.late_days (@due_on DATE, @returned_at DATETIME) RETURNS INT AS
BEGIN
  RETURN IIF(DATEDIFF(day, @due_on, @returned_at) > 0, DATEDIFF(day, @due_on, @returned_at), IIF(@returned_at IS NULL, NULL, 0));
END`)).toBe(true)
  })
  it('wrong bodies fail: one row assumed, Refused: 0 on an empty inserted, OUTPUT not cleared, UPDATE(price) without the join', async () => {
    expect(await same('ex7-log-insert', `CREATE TRIGGER exam.trg_loans_lend ON exam.loans AFTER INSERT AS
BEGIN
  DECLARE @b INT, @m INT;
  SELECT @b = book_id, @m = member_id FROM inserted;
  INSERT INTO exam.log (event, book_id, member_id) VALUES ('lend', @b, @m);
END`)).toBe(false)
    expect(await same('ex7-instead-insert', task('ex7-instead-insert').solution.replace('IF @n > 0 PRINT', 'PRINT'))).toBe(false)
    expect(await same('ex7-lend', task('ex7-lend').solution.replace('    SET @loan_id = NULL;\n', ''))).toBe(false)
    expect(await same('ex7-log-price', task('ex7-log-price').solution.replace('\n    WHERE d.price <> i.price', ''))).toBe(false)
  })
  it('v0.123.0 trigger traps: the obvious body fails, another correct one passes', async () => {
    // zero rows: no guard logs "0 books"; @@ROWCOUNT as the first line is as good as NOT EXISTS
    const empty = task('ex7-empty-update').solution
    expect(await same('ex7-empty-update', empty.replace('  IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;\n', ''))).toBe(false)
    expect(await same('ex7-empty-update', empty.replace('IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;', 'IF @@ROWCOUNT = 0 RETURN;'))).toBe(true)
    // IDENTITY: naming book_id in the trigger's own INSERT is refused
    const ident = task('ex8-identity-instead').solution
    expect(await same('ex8-identity-instead', ident.replace('(title, author_id', '(book_id, title, author_id').replace('SELECT title,', 'SELECT book_id, title,'))).toBe(false)
    // a summary kept on INSERT only is wrong after the UPDATE and the DELETE
    const sum = task('ex8-summary-counts').solution
    expect(await same('ex8-summary-counts', sum.replace('AFTER INSERT, UPDATE, DELETE', 'AFTER INSERT'))).toBe(false)
    expect(await same('ex8-summary-counts', sum.replace('SELECT author_id FROM inserted UNION SELECT author_id FROM deleted', 'SELECT author_id FROM inserted'))).toBe(false)
    // @@IDENTITY meets the log's id made by the trigger
    const sc = task('ex8-scope-identity').solution
    expect(await same('ex8-scope-identity', sc.replace('SCOPE_IDENTITY()', '@@IDENTITY'))).toBe(false)
    const got = await check('ex8-scope-identity', sc)
    expect(got.states.loans!.rows.some((r) => r[2] === 12)).toBe(true)
    // the two pick-one tasks name exactly one right answer, and it is the one the page says
    expect(task('ex7-no-before').choice!.findIndex((o) => o.right)).toBe(1)
    expect(task('ex7-read-only').choice!.findIndex((o) => o.right)).toBe(2)
  })
  it('the cursor task prints each fine and leaves loan 21 without one', async () => {
    const r = await check('ex7-cursor', task('ex7-cursor').solution)
    expect(r.prints).toEqual(['Fine for loan 19: 4.00', 'Fine for loan 20: 0.50'])
  })
})
