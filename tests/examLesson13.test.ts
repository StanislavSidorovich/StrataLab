// Lesson 13 of the course on the exam prep page: the T-SQL it needs from Lab (GETDATE in date maths, EXEC without `;`,
// DISABLE TRIGGER, ALTER VIEW) and section 8's checks. Through the real translator, interpreter and DuckDB-WASM.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openExamDb, type ExamDb } from './helpers/examDb'
import { SECTIONS } from '../src/data/examPrep'
import { tasksOf } from '../src/data/practiceBook'
import { comparePrints, compareStates, printedLines, withThen } from '../src/core/examPrep'

let db: ExamDb
beforeAll(async () => {
  db = await openExamDb()
}, 90_000)
beforeEach(() => db.restore())

const task = (id: string) => SECTIONS.flatMap((s) => tasksOf(s)).find((t) => t.id === id)!
const errors = (r: Awaited<ReturnType<ExamDb['run']>>) => [...r.messages, ...(r.output ?? []).filter((m) => m.kind === 'error').map((m) => m.text)]

/** What Check does: the code then the task's test, on a fresh library; compared with what the solution leaves. */
async function same(id: string, code: string) {
  const t = task(id)
  const check = async (c: string) => {
    db.restore()
    const r = await db.run(withThen(c, t.then))
    return { states: db.states(t.writes ?? []), prints: printedLines(r.output) }
  }
  const want = await check(t.solution)
  const got = await check(code)
  return compareStates(got.states, want.states, t.writes ?? []).ok && (!t.prints || comparePrints(got.prints, want.prints).ok)
}

// The answers here don't depend on today's date: every loan of the library is from 2026, long before "tomorrow".
describe('GETDATE() in date maths', { timeout: 30_000 }, () => {
  it('DATEADD of GETDATE(), alone, in a WHERE and in a variable', async () => {
    const r = await db.run('SELECT COUNT(*) AS n FROM exam.loans WHERE loaned_at < DATEADD(day, 1, DATEADD(year, 100, GETDATE()));')
    expect(errors(r)).toEqual([])
    expect(r.data!.rows).toEqual([[24]])
    const v = await db.run("DECLARE @limit DATETIME = DATEADD(month, -12, GETDATE());\nIF @limit < GETDATE() PRINT 'earlier';")
    expect(printedLines(v.output)).toEqual(['earlier'])
  })
  it('cast(cast(getdate() as date) as datetime) is today at midnight', async () => {
    const r = await db.run('SELECT DATEDIFF(day, cast(cast(getdate() as date) as datetime), GETDATE()) AS d')
    expect(errors(r)).toEqual([])
    expect(r.data!.rows).toEqual([[0]])
  })
  it('inside a procedure that changes rows; a WHERE that matches nothing changes nothing', async () => {
    const r = await db.run('CREATE PROCEDURE exam.close_old AS UPDATE exam.loans SET fine = 1 WHERE loaned_at < DATEADD(year, -100, GETDATE())\nGO\nEXEC exam.close_old')
    expect(errors(r)).toEqual([])
    expect(db.rows('SELECT count(*)::INT AS n FROM exam.loans WHERE fine = 1')[0].n).toBe(0)
  })
})

describe('EXEC without a semicolon', { timeout: 30_000 }, () => {
  it('a SELECT or a WITH on the next line is the next statement, not an argument', async () => {
    const r = await db.run("CREATE PROCEDURE exam.hello AS PRINT 'hi'\nGO\nEXEC exam.hello\nSELECT 1 AS one")
    expect(errors(r)).toEqual([])
    expect(printedLines(r.output)).toEqual(['hi'])
    expect(r.data!.rows).toEqual([[1]])
    const w = await db.run('EXEC exam.hello\nWITH a AS (SELECT 2 AS two) SELECT two FROM a')
    expect(errors(w)).toEqual([])
    expect(w.data!.rows).toEqual([[2]])
  })
})

describe('DISABLE and ENABLE TRIGGER', { timeout: 30_000 }, () => {
  const make = () => db.run("CREATE TRIGGER exam.trg_shelves ON exam.shelves AFTER UPDATE AS PRINT 'fired'")
  const touch = async () => printedLines((await db.run('UPDATE exam.shelves SET floor_no = 1 WHERE shelf_id = 1')).output)

  it('alone in a run, and it stays disabled after a later CREATE PROCEDURE or CREATE TRIGGER', async () => {
    await make()
    expect(errors(await db.run('DISABLE TRIGGER exam.trg_shelves ON exam.shelves'))).toEqual([])
    await db.run("CREATE PROCEDURE exam.p AS PRINT 'p'")
    await db.run("CREATE TRIGGER exam.trg_books ON exam.books AFTER UPDATE AS PRINT 'books'")
    expect(await touch()).toEqual([])
    await db.run('ENABLE TRIGGER exam.trg_shelves ON exam.shelves')
    expect(await touch()).toEqual(['fired'])
  })
  it('after a statement without a semicolon', async () => {
    await make()
    const r = await db.run('SELECT 1 AS a\nDISABLE TRIGGER exam.trg_shelves ON exam.shelves\nUPDATE exam.shelves SET floor_no = 1 WHERE shelf_id = 1')
    expect(errors(r)).toEqual([])
    expect(printedLines(r.output)).toEqual([])
  })
})

describe('ALTER VIEW', { timeout: 30_000 }, () => {
  it('replaces the view', async () => {
    const r = await db.run('CREATE VIEW exam.v AS SELECT shelf_id FROM exam.shelves\nGO\n-- the labels instead\nALTER VIEW exam.v AS SELECT label FROM exam.shelves WHERE floor_no = 2\nGO\nSELECT * FROM exam.v')
    expect(errors(r)).toEqual([])
    expect(r.data!.rows).toEqual([['C1']])
  })
  it('fails for a view that is not there, and makes none', async () => {
    const r = await db.run('ALTER VIEW exam.nothing AS SELECT 1 AS a').then(errors, (e) => [String(e)])
    expect(r.join('\n')).toMatch(/nothing/)
    expect(db.rows("SELECT count(*)::INT AS n FROM duckdb_views() WHERE view_name = 'nothing'")[0].n).toBe(0)
  })
})

describe('section 8', { timeout: 60_000 }, () => {
  it('every section says how much of the course it covers', () => {
    for (const s of SECTIONS) {
      expect(s.coverage?.percent, s.id).toBeGreaterThan(0)
      expect(s.coverage?.percent, s.id).toBeLessThanOrEqual(100)
      expect(s.coverage?.note, s.id).toBeTruthy()
    }
  })
  it('Restore drops the triggers, views and procedures its tasks make', async () => {
    for (const id of ['ex8-valid-loans', 'ex8-lock-returned', 'ex8-report', 'ex8-view-authors']) await db.run(task(id).solution)
    db.restore()
    expect(db.rows("SELECT count(*)::INT AS n FROM duckdb_views() WHERE schema_name = 'exam'")[0].n).toBe(0)
    expect(db.rows('SELECT count(*)::INT AS n FROM lab_sys.routines')[0].n).toBe(0)
  })
  it('CREATE TRIGGER run twice says the name is taken; Check still passes from a fresh copy', async () => {
    const plain = task('ex8-lock-returned').solution.replace('CREATE OR ALTER', 'CREATE')
    await db.run(plain)
    expect(errors(await db.run(plain)).join('\n')).toMatch(/There is already an object named/)
    expect(await same('ex8-lock-returned', plain)).toBe(true)
  })
  it('other correct answers pass', async () => {
    expect(await same('ex8-keep-old', `CREATE TRIGGER exam.trg_books_limit ON exam.books AFTER UPDATE AS
BEGIN
  DECLARE @n INT;
  UPDATE b SET price = d.price
  FROM exam.books b
  JOIN deleted d ON d.book_id = b.book_id
  WHERE b.price > 1.5 * d.price;
  SET @n = @@ROWCOUNT;
  IF @n > 0 PRINT 'Kept the old price: ' + CAST(@n AS VARCHAR(5));
END`)).toBe(true)
    expect(await same('ex8-view-authors', `CREATE VIEW exam.v_author_summary AS
SELECT a.full_name,
  (SELECT COUNT(*) FROM exam.books b WHERE b.author_id = a.author_id) AS nr_books,
  (SELECT COUNT(*) FROM exam.loans l JOIN exam.books b ON b.book_id = l.book_id WHERE b.author_id = a.author_id) AS nr_loans
FROM exam.authors a`)).toBe(true)
  })
  it('typical wrong answers fail', async () => {
    // counts the refused rows after inserting the good ones
    const late = task('ex8-valid-loans').solution.replace(/ {2}DECLARE @n INT =[\s\S]*?\);\n\n/, '').replace('  IF @n > 0', '  DECLARE @n INT = (SELECT COUNT(*) FROM inserted i WHERE EXISTS (SELECT 1 FROM exam.loans l WHERE l.book_id = i.book_id AND l.returned_at IS NULL));\n  IF @n > 0')
    expect(await same('ex8-valid-loans', late)).toBe(false)
    // marks the author again on a second drop
    expect(await same('ex8-sale-mark', task('ex8-sale-mark').solution.replace("full_name NOT LIKE N'%(on sale)'\n    AND ", ''))).toBe(false)
    // looks at the new values instead of the old ones
    expect(await same('ex8-lock-returned', task('ex8-lock-returned').solution.replace('FROM deleted', 'FROM inserted'))).toBe(false)
    // a table of today's numbers instead of a view
    expect(await same('ex8-view-authors', task('ex8-view-authors').solution.replace('CREATE OR ALTER VIEW exam.v_author_summary AS\n', '').replace('\nFROM exam.authors a', '\nINTO exam.v_author_summary\nFROM exam.authors a'))).toBe(false)
  })
})

describe('section 8: views and recursion (SQL Server 2025 gave the same rows, scratch database lab_check_views)', { timeout: 90_000 }, () => {
  it('a view of one table is changed through: only the pocket books move; a wrong UPDATE on the table fails the check', async () => {
    expect(await same('ex8-view-update', task('ex8-view-update').solution)).toBe(true)
    db.restore()
    await db.run(task('ex8-view-update').solution)
    expect(db.rows('SELECT count(*)::INT AS n FROM exam.books WHERE pages >= 200')[0].n).toBeGreaterThan(0)
    const wrong = 'UPDATE exam.books SET price = price + 1;'
    expect(await same('ex8-view-update', wrong)).toBe(false)
  })
  it('INSTEAD OF DELETE on a join view deletes the books (and their loans), not the authors; without the trigger Msg 4405', async () => {
    const t = task('ex8-view-instead')
    expect(await same('ex8-view-instead', t.solution)).toBe(true)
    db.restore()
    const noTrigger = t.solution.slice(0, t.solution.indexOf('\nGO\n'))
    const r = await db.run(`${noTrigger}\nGO\n${t.then}`)
    expect(errors(r).join('\n') + (r.output ?? []).map((m) => m.text).join('\n')).toMatch(/Msg 4405/)
    db.restore()
    await db.run(`${t.solution}\nGO\n${t.then}`)
    expect(db.rows('SELECT count(*)::INT AS n FROM exam.books WHERE book_id IN (3, 10)')[0].n).toBe(0)
    expect(db.rows('SELECT count(*)::INT AS n FROM exam.loans WHERE book_id IN (3, 10)')[0].n).toBe(0)
  })
  it('RECURSIVE_TRIGGERS ON: 4, 3, 2, 1; no guard is Msg 217 and nothing is kept; OFF gives 4 and 3; Restore turns the option off again', async () => {
    const t = task('ex8-recursive-on')
    expect(await same('ex8-recursive-on', t.solution)).toBe(true)
    db.restore()
    await db.run(`${t.solution}\nGO\n${t.then}`)
    expect(db.rows('SELECT book_id FROM exam.log ORDER BY log_id').map((r) => r.book_id)).toEqual([4, 3, 2, 1])
    const unguarded = t.solution.replace('  IF @@ROWCOUNT = 0 RETURN;\n', '')
    expect(await same('ex8-recursive-on', unguarded)).toBe(false)
    db.restore()
    const r = await db.run(`${unguarded}\nGO\n${t.then}`)
    expect((r.output ?? []).map((m) => m.text).join('\n')).toMatch(/Msg 217/)
    expect(db.rows('SELECT count(*)::INT AS n FROM exam.log')[0].n).toBe(0)
    expect(await same('ex8-recursive-on', t.solution.replace('ALTER DATABASE CURRENT SET RECURSIVE_TRIGGERS ON;\nGO\n', ''))).toBe(false)
    db.restore()
    await db.run(`${t.solution.replace('RECURSIVE_TRIGGERS ON', 'RECURSIVE_TRIGGERS OFF')}\nGO\n${t.then}`)
    expect(db.rows('SELECT book_id FROM exam.log ORDER BY log_id').map((r) => r.book_id)).toEqual([4, 3])
    // a fresh library has the option off again, whatever an earlier task set
    await db.run(t.solution)
    db.restore()
    await db.run(`${t.solution.slice(t.solution.indexOf('CREATE'))}\nGO\n${t.then}`)
    expect(db.rows('SELECT book_id FROM exam.log ORDER BY log_id').map((r) => r.book_id)).toEqual([4, 3])
  })
  it('text compares ignore case on the page: a city written in capitals finds the members, a duplicate e-mail in capitals is refused', async () => {
    db.restore()
    const upper = await db.run("SELECT COUNT(*) AS n FROM exam.members WHERE city = 'LISBON'")
    const lower = await db.run("SELECT COUNT(*) AS n FROM exam.members WHERE city = 'Lisbon'")
    expect(upper.data!.rows).toEqual(lower.data!.rows)
    expect(upper.data!.rows[0][0]).toBeGreaterThan(0)
    const mail = db.rows('SELECT email FROM exam.members WHERE email IS NOT NULL LIMIT 1')[0].email as string
    await expect(db.run(`INSERT INTO exam.members (full_name, email, joined_on) VALUES (N'Copy', '${mail.toUpperCase()}', '2026-01-01');`)).rejects.toThrow(/Msg 2627/)
  })
})
