// The library tables answer to every SQL Server spelling: books, dbo.books, exam.dbo.books (database.schema.table),
// [dbo].[books], and the old exam.books. Objects made with dbo. or without are the same object.
import { beforeAll, describe, expect, it } from 'vitest'
import { openExamDb, type ExamDb } from './helpers/examDb'
import { EXAM_SCHEMA_SQL, SEARCH_PATH_SQL } from '../src/data/demo'

let db: ExamDb
beforeAll(async () => {
  db = await openExamDb()
  db.rows('CREATE SCHEMA IF NOT EXISTS demo')
  db.rows(EXAM_SCHEMA_SQL)
  db.rows(SEARCH_PATH_SQL)
}, 90_000)

const n = (sql: string) => Number(db.rows(`SELECT count(*)::INT AS n FROM ${sql}`)[0].n)
const NAMES = ['books', 'dbo.books', 'exam.dbo.books', '[dbo].[books]', '[exam].[dbo].[books]', 'exam.books', 'DBO.Books']

describe('names of a library table', () => {
  it.each(NAMES)('SELECT from %s', async (name) => {
    db.restore()
    expect((await db.run(`SELECT COUNT(*) AS n FROM ${name}`)).data!.rows).toEqual([[16]])
  })
  it.each(NAMES)('INSERT INTO %s', async (name) => {
    db.restore()
    await db.run(`INSERT INTO ${name} (book_id, title, author_id, pages, price) VALUES (99, 'X', 1, 100, 5)`)
    expect(n('exam.books WHERE book_id = 99')).toBe(1)
  })
  it('another database is SQL Server’s own error', async () => {
    db.restore()
    await expect(db.run('SELECT * FROM other.dbo.books')).rejects.toThrow(/Msg 208: Invalid object name 'other\.dbo\.books'/)
  })
})

describe('objects made with and without dbo.', () => {
  const loan = "INSERT INTO loans (book_id, member_id, loaned_at, due_on) VALUES (1, 1, '2026-07-01', '2026-07-15')"
  it.each([
    ['dbo.tr_x', 'dbo.loans', 'dbo.log'],
    ['dbo.tr_x', 'loans', 'log'],
    ['tr_x', 'dbo.loans', 'log'],
    ['tr_x', 'loans', 'dbo.log'],
    ['dbo.tr_x', 'exam.dbo.loans', 'exam.dbo.log'],
  ])('trigger %s ON %s writes to %s and fires', async (trg, on, log) => {
    db.restore()
    const r = await db.run(`CREATE TRIGGER ${trg} ON ${on} AFTER INSERT AS INSERT INTO ${log} (event, book_id) SELECT 'in', book_id FROM inserted;\nGO\n${loan};`)
    expect(n('exam.log')).toBe(1)
    expect(r.trace?.firings.length).toBe(1)
  })
  it.each([
    ['dbo.usp_x', 'dbo.usp_x'],
    ['dbo.usp_x', 'usp_x'],
    ['usp_x', 'dbo.usp_x'],
    ['dbo.usp_x', 'exam.dbo.usp_x'],
  ])('procedure %s runs as EXEC %s', async (make, call) => {
    db.restore()
    const r = await db.run(`CREATE PROCEDURE ${make} AS SELECT COUNT(*) AS n FROM dbo.books;\nGO\nEXEC ${call};`)
    expect(r.data!.rows).toEqual([[16]])
  })
  it.each([
    ['dbo.fn_x', 'dbo.fn_x'],
    ['dbo.fn_x', 'fn_x'],
    ['fn_x', 'dbo.fn_x'],
  ])('function %s is called as %s', async (make, call) => {
    db.restore()
    const r = await db.run(`CREATE FUNCTION ${make}(@a INT) RETURNS INT AS BEGIN RETURN @a + 1; END;\nGO\nSELECT ${call}(1) AS v;`)
    expect(r.data!.rows).toEqual([[2]])
  })
  it('a table made with dbo. is the same as without', async () => {
    db.restore()
    await db.run('CREATE TABLE dbo.tmp_x (a INT);\nINSERT INTO tmp_x VALUES (1);')
    expect((await db.run('SELECT COUNT(*) AS n FROM dbo.tmp_x')).data!.rows).toEqual([[1]])
    db.rows('DROP TABLE IF EXISTS main.tmp_x')
  })
})

describe('what a task makes goes to the library schema, with dbo. or without', () => {
  it.each([['dbo.fees'], ['fees'], ['exam.fees'], ['exam.dbo.fees']])('CREATE TABLE %s', async (name) => {
    db.restore()
    await db.run(`CREATE TABLE ${name} (a INT);\nINSERT INTO dbo.fees VALUES (1);`)
    expect(n('exam.fees')).toBe(1)
    db.restore()
    expect(db.rows("SELECT table_name FROM duckdb_tables() WHERE table_name = 'fees'")).toEqual([])
  })
  it('CREATE VIEW dbo.v and a view over it', async () => {
    db.restore()
    await db.run('CREATE VIEW dbo.v_x AS SELECT book_id FROM dbo.books;')
    expect(n('exam.v_x')).toBe(16)
  })
})
