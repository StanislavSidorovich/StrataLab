// The cases of the full SQL Server check (scripts/mssql-full-check.mjs): every runnable piece of T-SQL Lab ships, as
// { id, kind, code, ordered, ... }. Lab's side runs them in tests/sqlserverCheck.test.ts, SQL Server's in
// scripts/mssql-full-check.ps1. Reads the data files only.
import { readFileSync } from 'node:fs'
import { ALL_SECTIONS } from '../../src/data/examPrep'
import { tasksOf } from '../../src/data/practiceBook'
import { DEEP_THEORY } from '../../src/data/deepTheory'
import { withThen } from '../../src/core/examPrep'

export type CaseKind = 'solution' | 'start' | 'trap' | 'option' | 'deep' | 'bank' | 'error'

export interface CheckCase {
  id: string
  kind: CaseKind
  code: string
  /** the order of the last result matters (a task that says so, or code with ORDER BY) */
  ordered: boolean
  writes?: string[]
  prints?: boolean
  note?: string
  /** an error case: the error numbers SQL Server is documented to raise (the report shows them) */
  expectErrors?: number[]
}

const hasOrder = (code: string) => /\border\s+by\b/i.test(code)

export function taskCases(): CheckCase[] {
  const out: CheckCase[] = []
  for (const s of ALL_SECTIONS)
    for (const t of tasksOf(s)) {
      if (t.choice) {
        for (const [i, o] of t.choice.entries()) {
          if (!o.code) continue
          const code = t.look ? `${o.text.trimEnd().replace(/;?$/, ';')}\n${t.look}` : o.text
          out.push({ id: `${t.id}#opt${i + 1}${o.right ? '*' : ''}`, kind: 'option', code, ordered: hasOrder(t.look ?? code), note: o.right ? 'the right option' : 'a wrong option' })
        }
        continue
      }
      out.push({ id: t.id, kind: 'solution', code: withThen(t.solution, t.then), ordered: t.ordered, writes: t.writes, prints: !!t.prints })
      if (t.start) out.push({ id: `${t.id}#start`, kind: 'start', code: withThen(t.start, t.then), ordered: t.ordered, writes: t.writes, prints: !!t.prints })
      for (const [i, trap] of (t.traps ?? []).entries()) out.push({ id: `${t.id}#trap${i + 1}`, kind: 'trap', code: trap.code, ordered: t.ordered, writes: t.writes })
    }
  return out
}

export function deepCases(): CheckCase[] {
  const out: CheckCase[] = []
  for (const sec of DEEP_THEORY)
    for (const st of sec.steps)
      if (st.example) out.push({ id: st.example.id, kind: 'deep', code: st.example.sql, ordered: hasOrder(st.example.sql), prints: !!st.example.expect.prints })
  return out
}

type BankQ = { id: string; sql?: { options?: boolean }; code?: string; options?: { text: string; code?: boolean; right?: boolean }[] }
export function bankCases(): CheckCase[] {
  const out: CheckCase[] = []
  for (const f of ['dbms', 'dbms-slides', 'dbms-modeling']) {
    const bank = JSON.parse(readFileSync(`src/data/examBanks/${f}.bank.json`, 'utf8')) as { questions: BankQ[] }
    for (const q of bank.questions) {
      if (q.sql?.options && q.options)
        for (const [i, o] of q.options.entries()) out.push({ id: `${q.id}#opt${i + 1}${o.right ? '*' : ''}`, kind: 'bank', code: o.text, ordered: hasOrder(o.text), note: 'mock bank option' })
      else if (q.code) out.push({ id: `${q.id}#code`, kind: 'bank', code: q.code, ordered: hasOrder(q.code), note: 'code shown in the question' })
    }
  }
  return out
}

const L = (id: string, code: string, expectErrors: number[] | undefined, note: string, extra: Partial<CheckCase> = {}): CheckCase => ({
  id: `err-${id}`,
  kind: 'error',
  code,
  ordered: hasOrder(code),
  expectErrors,
  note,
  ...extra,
})
const M = "INSERT INTO exam.members (full_name, email, joined_on) VALUES "

const fn = (id: string, expr: string) => L(`fn-${id}`, `SELECT ${expr} AS v;`, undefined, `function: ${expr}`)
const FUNCTION_CASES: CheckCase[] = [
  fn('len-trailing', "LEN(N'abc  ')"), fn('datalength', "DATALENGTH(N'abc')"), fn('left', "LEFT(N'Lisbon', 3)"), fn('right', "RIGHT(N'Lisbon', 3)"),
  fn('substring', "SUBSTRING(N'Lisbon', 2, 3)"), fn('upper', "UPPER(N'ab')"), fn('replace', "REPLACE(N'a-b', '-', '+')"), fn('charindex', "CHARINDEX('s', 'Lisbon')"),
  fn('trim', "LTRIM(RTRIM('  x '))"), fn('concat-null', "CONCAT('a', NULL, 'b')"), fn('plus-null', "'a' + NULL"), fn('stuff', "STUFF('abcdef', 2, 3, 'X')"),
  fn('reverse', "REVERSE('abc')"), fn('replicate', "REPLICATE('ab', 3)"), fn('str', 'STR(3.14159, 6, 2)'), fn('format-number', "FORMAT(1234.5, 'N2')"),
  fn('string-agg', '(SELECT STRING_AGG(label, \',\') FROM exam.shelves)'), fn('isnumeric', "ISNUMERIC('12')"), fn('concat-ws', "CONCAT_WS('-', 'a', NULL, 'b')"),
  fn('datediff', "DATEDIFF(day, '2026-01-01', '2026-03-01')"), fn('dateadd-month-end', "DATEADD(month, 1, '2026-01-31')"), fn('datepart-weekday', "DATEPART(weekday, '2026-07-01')"),
  fn('datepart-year', "DATEPART(year, '2026-07-01')"), fn('datename-month', "DATENAME(month, '2026-07-01')"), fn('datename-weekday', "DATENAME(weekday, '2026-07-01')"),
  fn('eomonth', "EOMONTH('2026-02-10')"), fn('year', "YEAR('2026-07-01')"), fn('month', "MONTH('2026-07-01')"), fn('day', "DAY('2026-07-01')"),
  fn('format-date', "FORMAT(CAST('2026-07-01' AS DATE), 'dd/MM/yyyy')"), fn('convert-103', "CONVERT(VARCHAR(10), CAST('2026-07-01' AS DATE), 103)"),
  fn('datefromparts', 'DATEFROMPARTS(2026, 7, 1)'), fn('isdate', "ISDATE('2026-02-30')"), fn('datediff-month', "DATEDIFF(month, '2026-01-31', '2026-02-01')"),
  fn('cast-date-to-int', 'CAST(0 AS DATETIME)'), fn('abs-round', 'ROUND(2.567, 1)'), fn('ceiling-floor', 'CEILING(2.1) * 10 + FLOOR(2.9)'), fn('power-sqrt', 'POWER(2, 10) + SQRT(16)'),
  fn('iif-choose', "IIF(1 > 2, 'a', 'b') + CHOOSE(2, 'x', 'y', 'z')"), fn('case-null', "CASE WHEN 1 = 1 THEN NULL ELSE 'x' END"),
]

/** Typical errors and engine behaviours a course asks about. Each runs on a fresh copy of the library. */
export function errorCases(): CheckCase[] {
  return [
    L('512-subquery-many', 'SELECT full_name, (SELECT title FROM exam.books WHERE author_id = a.author_id) AS book FROM exam.authors a;', [512], 'Msg 512: subquery returned more than 1 value'),
    L('assign-many-rows', "DECLARE @t NVARCHAR(100);\nSELECT @t = title FROM exam.books WHERE author_id = 1 ORDER BY book_id;\nPRINT @t;", undefined, 'SELECT @var over many rows: no error, the last row wins'),
    L('515-null-into-notnull', "INSERT INTO exam.books (title, author_id, pages, price) VALUES (NULL, 1, 100, 10.00);\nSELECT COUNT(*) AS n FROM exam.books;", [515], 'Msg 515: NULL into NOT NULL'),
    L('515-update-null', "UPDATE exam.authors SET full_name = NULL WHERE author_id = 1;\nSELECT full_name FROM exam.authors WHERE author_id = 1;", [515], 'Msg 515 on UPDATE'),
    L('547-fk-insert', "INSERT INTO exam.books (title, author_id, pages, price) VALUES (N'Ghost', 99, 100, 10.00);\nSELECT COUNT(*) AS n FROM exam.books;", [547], 'Msg 547: INSERT breaks a FOREIGN KEY'),
    L('547-fk-delete', "DELETE FROM exam.authors WHERE author_id = 1;\nSELECT COUNT(*) AS n FROM exam.authors;", [547], 'Msg 547: DELETE of a parent row with children (NO ACTION)'),
    L('547-check', "UPDATE exam.books SET price = -1 WHERE book_id = 1;\nSELECT price FROM exam.books WHERE book_id = 1;", [547], 'Msg 547: CHECK constraint'),
    L('check-null-passes', "UPDATE exam.loans SET fine = NULL WHERE loan_id = 2;\nSELECT fine FROM exam.loans WHERE loan_id = 2;", undefined, 'CHECK passes when the value is NULL (UNKNOWN)'),
    L('cascade-delete', "DELETE FROM exam.books WHERE book_id = 7;\nSELECT (SELECT COUNT(*) FROM exam.loans WHERE book_id = 7) AS loans, (SELECT COUNT(*) FROM exam.reviews WHERE book_id = 7) AS reviews;", undefined, 'ON DELETE CASCADE'),
    L('set-null-delete', "DELETE FROM exam.reviews WHERE member_id = 4;\nDELETE FROM exam.members WHERE member_id = 4;\nSELECT COUNT(*) AS null_loans FROM exam.loans WHERE member_id IS NULL;", undefined, 'ON DELETE SET NULL'),
    L('2627-pk', "INSERT INTO exam.shelves (shelf_id, label, floor_no) VALUES (1, 'ZZ', 0);\nSELECT COUNT(*) AS n FROM exam.shelves;", [2627], 'Msg 2627: PRIMARY KEY duplicate'),
    L('2627-unique', "INSERT INTO exam.shelves (shelf_id, label, floor_no) VALUES (9, 'A1', 0);\nSELECT COUNT(*) AS n FROM exam.shelves;", [2627], 'Msg 2627: UNIQUE duplicate'),
    L('2627-unique-null-twice', `${M}(N'N One', NULL, '2026-07-01');\nSELECT COUNT(*) AS n FROM exam.members WHERE email IS NULL;`, [2627], 'a second NULL in a UNIQUE column (Carla already has one): SQL Server refuses'),
    L('2627-unique-case', `${M}(N'Case Test', 'RITA@MAIL.PT', '2026-07-01');\nSELECT COUNT(*) AS n FROM exam.members;`, [2627], 'UNIQUE under the case-insensitive collation'),
    L('2601-unique-index', "CREATE UNIQUE INDEX ux_books_title ON exam.books (title);\nINSERT INTO exam.books (title, author_id, pages, price) VALUES (N'The Salt Road', 1, 100, 10.00);\nSELECT COUNT(*) AS n FROM exam.books;", [2601], 'Msg 2601: duplicate key in a unique index'),
    L('8134-divide', "SELECT 1 / 0 AS x;\nPRINT 'after';", [8134], 'Msg 8134: divide by zero; the batch goes on'),
    L('8134-divide-column', 'SELECT book_id, pages / (price - price) AS x FROM exam.books;', [8134], 'divide by zero from a column'),
    L('8134-nullif', 'SELECT book_id, pages / NULLIF(price - price, 0) AS x FROM exam.books WHERE book_id <= 2;', undefined, 'NULLIF avoids it'),
    L('245-convert-int', "SELECT CAST('abc' AS INT) AS x;", [245], 'Msg 245: conversion of a varchar value to int fails'),
    L('245-compare', 'SELECT COUNT(*) AS n FROM exam.books WHERE title = 5;', [245], 'Msg 245 when an NVARCHAR is compared with an INT'),
    L('8114-convert-numeric', "SELECT CAST(N'x1' AS DECIMAL(5,2)) AS x;", [8114], 'Msg 8114: error converting data type to numeric'),
    L('8115-overflow', 'SELECT CAST(100000 AS DECIMAL(5,2)) AS x;', [8115], 'Msg 8115: arithmetic overflow converting to numeric'),
    L('8152-truncate', "INSERT INTO exam.shelves (shelf_id, label, floor_no) VALUES (7, 'TOO-LONG-LABEL', 0);\nSELECT COUNT(*) AS n FROM exam.shelves;", [8152], 'Msg 8152: string would be truncated'),
    L('241-date', "SELECT CAST('2026-13-45' AS DATE) AS d;", [241], 'Msg 241: conversion of a string to a date fails'),
    L('try-cast', "SELECT TRY_CAST('abc' AS INT) AS a, TRY_CONVERT(INT, '12') AS b, TRY_CAST('2026-02-30' AS DATE) AS c;", undefined, 'TRY_CAST returns NULL instead of an error'),
    L('544-identity-insert', `INSERT INTO exam.members (member_id, full_name, email, joined_on) VALUES (20, N'Ana', 'ana@mail.pt', '2026-07-03');\nSELECT COUNT(*) AS n FROM exam.members;`, [544], 'Msg 544: IDENTITY_INSERT is OFF'),
    L('identity-basic', `${M}(N'Id One', 'id1@mail.pt', '2026-07-01');\nSELECT SCOPE_IDENTITY() AS scope_id, @@IDENTITY AS at_identity, IDENT_CURRENT('exam.members') AS cur;`, undefined, 'SCOPE_IDENTITY, @@IDENTITY and IDENT_CURRENT after one INSERT'),
    L('identity-gap-rollback', `BEGIN TRANSACTION;\n${M}(N'Gap One', 'g1@mail.pt', '2026-07-01');\nROLLBACK;\n${M}(N'Gap Two', 'g2@mail.pt', '2026-07-01');\nSELECT member_id FROM exam.members WHERE full_name = N'Gap Two';`, undefined, 'IDENTITY values are not given back by ROLLBACK: the next id is 13'),
    L('identity-gap-error', `${M}(N'Dup', 'rita@mail.pt', '2026-07-01');\n${M}(N'Next', 'next@mail.pt', '2026-07-01');\nSELECT member_id FROM exam.members WHERE full_name = N'Next';`, [2627], 'a failed INSERT still uses an IDENTITY value: the next id is 13'),
    L('identity-multirow', `${M}(N'M1', 'm1@mail.pt', '2026-07-01'), (N'M2', 'm2@mail.pt', '2026-07-01'), (N'M3', 'm3@mail.pt', '2026-07-01');\nSELECT SCOPE_IDENTITY() AS last_id, @@ROWCOUNT AS rc;`, undefined, 'SCOPE_IDENTITY after a multi-row INSERT is the last id'),
    L('tx-rollback', 'BEGIN TRANSACTION;\nDELETE FROM exam.reviews;\nSELECT COUNT(*) AS inside_n FROM exam.reviews;\nROLLBACK;\nSELECT COUNT(*) AS after_n FROM exam.reviews;', undefined, 'ROLLBACK undoes a DELETE'),
    L('tx-commit', 'BEGIN TRANSACTION;\nDELETE FROM exam.reviews WHERE stars = 2;\nCOMMIT;\nSELECT COUNT(*) AS n FROM exam.reviews;', undefined, 'COMMIT keeps it'),
    L('tx-trancount', 'PRINT @@TRANCOUNT;\nBEGIN TRAN;\nPRINT @@TRANCOUNT;\nBEGIN TRAN;\nPRINT @@TRANCOUNT;\nCOMMIT;\nPRINT @@TRANCOUNT;\nROLLBACK;\nPRINT @@TRANCOUNT;', undefined, 'nested BEGIN TRAN counts; ROLLBACK ends all'),
    L('tx-error-no-abort', "BEGIN TRANSACTION;\nDELETE FROM exam.reviews WHERE stars = 2;\nINSERT INTO exam.shelves (shelf_id, label, floor_no) VALUES (1, 'X', 0);\nDELETE FROM exam.reviews WHERE stars = 3;\nCOMMIT;\nSELECT COUNT(*) AS n FROM exam.reviews;", [2627], 'without XACT_ABORT a failed statement does not stop the transaction: both DELETEs are kept'),
    L('tx-xact-abort-on', "SET XACT_ABORT ON;\nBEGIN TRANSACTION;\nDELETE FROM exam.reviews WHERE stars = 2;\nINSERT INTO exam.shelves (shelf_id, label, floor_no) VALUES (1, 'X', 0);\nDELETE FROM exam.reviews WHERE stars = 3;\nCOMMIT;\nGO\nSELECT COUNT(*) AS n FROM exam.reviews;", [2627], 'XACT_ABORT ON: the error rolls the transaction back and ends the batch'),
    L('tx-try-catch', "BEGIN TRY\n  BEGIN TRANSACTION;\n  DELETE FROM exam.reviews WHERE stars = 2;\n  INSERT INTO exam.shelves (shelf_id, label, floor_no) VALUES (1, 'X', 0);\n  COMMIT;\nEND TRY\nBEGIN CATCH\n  IF @@TRANCOUNT > 0 ROLLBACK;\n  PRINT 'Caught ' + CAST(ERROR_NUMBER() AS VARCHAR(10)) + ': ' + ERROR_MESSAGE();\nEND CATCH;\nSELECT COUNT(*) AS n FROM exam.reviews;", undefined, 'TRY/CATCH with ROLLBACK'),
    L('tx-open-at-end', 'BEGIN TRANSACTION;\nDELETE FROM exam.reviews;', undefined, 'a transaction left open: the harness rolls it back before reading the tables'),
    L('tx-savepoint', 'BEGIN TRANSACTION;\nDELETE FROM exam.reviews WHERE stars = 2;\nSAVE TRANSACTION sp1;\nDELETE FROM exam.reviews WHERE stars = 3;\nROLLBACK TRANSACTION sp1;\nCOMMIT;\nSELECT COUNT(*) AS n FROM exam.reviews;', undefined, 'SAVE TRANSACTION and a partial rollback'),
    L('raiserror-throw', "BEGIN TRY\n  RAISERROR('boom %d', 16, 1, 7);\nEND TRY\nBEGIN CATCH\n  PRINT ERROR_MESSAGE();\n  PRINT ERROR_SEVERITY();\nEND CATCH;\nBEGIN TRY\n  THROW 50001, 'thrown', 1;\nEND TRY\nBEGIN CATCH\n  PRINT ERROR_NUMBER();\nEND CATCH;", undefined, 'RAISERROR and THROW inside TRY/CATCH'),
    L('throw-uncaught', "THROW 50001, 'not caught', 1;\nPRINT 'after';", [50001], 'an uncaught THROW (the batch ends)'),
    L('trg-after-insert', "CREATE TRIGGER exam.trg_a1 ON exam.reviews AFTER INSERT AS\nBEGIN\n  INSERT INTO exam.log (event, book_id, member_id, note) SELECT 'review', book_id, member_id, CAST(stars AS VARCHAR(5)) FROM inserted;\nEND;\nGO\nINSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on) VALUES (2, 1, 3, '2026-07-01'), (3, 1, 4, '2026-07-02');\nSELECT event, book_id, member_id, note FROM exam.log ORDER BY member_id;", undefined, 'AFTER INSERT trigger, two rows in one statement'),
    L('trg-after-update', "CREATE TRIGGER exam.trg_a2 ON exam.books AFTER UPDATE AS\nBEGIN\n  INSERT INTO exam.log (event, book_id, note) SELECT 'price', i.book_id, CAST(d.price AS VARCHAR(10)) + ' -> ' + CAST(i.price AS VARCHAR(10)) FROM inserted i JOIN deleted d ON d.book_id = i.book_id WHERE d.price <> i.price;\nEND;\nGO\nUPDATE exam.books SET price = price + 1 WHERE genre = 'Nature';\nSELECT event, book_id, note FROM exam.log ORDER BY book_id;", undefined, 'AFTER UPDATE with inserted and deleted'),
    L('trg-after-delete', "CREATE TRIGGER exam.trg_a3 ON exam.reviews AFTER DELETE AS\nBEGIN\n  INSERT INTO exam.log (event, book_id, member_id) SELECT 'gone', book_id, member_id FROM deleted;\nEND;\nGO\nDELETE FROM exam.reviews WHERE stars <= 2;\nSELECT event, book_id, member_id FROM exam.log;", undefined, 'AFTER DELETE with deleted'),
    L('trg-zero-rows', "CREATE TRIGGER exam.trg_a4 ON exam.books AFTER UPDATE AS\nBEGIN\n  INSERT INTO exam.log (event, note) VALUES ('fired', CAST((SELECT COUNT(*) FROM inserted) AS VARCHAR(5)) + ' rows');\nEND;\nGO\nUPDATE exam.books SET price = 1 WHERE book_id = -1;\nSELECT event, note FROM exam.log;", undefined, 'an UPDATE that touches 0 rows still fires the trigger'),
    L('trg-instead-of-insert', "CREATE TRIGGER exam.trg_i1 ON exam.shelves INSTEAD OF INSERT AS\nBEGIN\n  INSERT INTO exam.shelves (shelf_id, label, floor_no) SELECT shelf_id, UPPER(label), floor_no FROM inserted;\nEND;\nGO\nINSERT INTO exam.shelves (shelf_id, label, floor_no) VALUES (6, 'd1', 3);\nSELECT shelf_id, label FROM exam.shelves ORDER BY shelf_id;", undefined, 'INSTEAD OF INSERT rewrites the row'),
    L('trg-instead-of-view', "CREATE VIEW exam.open_loans AS SELECT loan_id, book_id, member_id FROM exam.loans WHERE returned_at IS NULL;\nGO\nCREATE TRIGGER exam.trg_i2 ON exam.open_loans INSTEAD OF DELETE AS\nBEGIN\n  UPDATE l SET returned_at = '2026-07-01' FROM exam.loans l JOIN deleted d ON d.loan_id = l.loan_id;\nEND;\nGO\nDELETE FROM exam.open_loans WHERE book_id = 11;\nSELECT loan_id, returned_at FROM exam.loans WHERE book_id = 11 ORDER BY loan_id;", undefined, 'INSTEAD OF DELETE on a view'),
    L('trg-rollback-inside', "CREATE TRIGGER exam.trg_r1 ON exam.reviews AFTER INSERT AS\nBEGIN\n  IF EXISTS (SELECT 1 FROM inserted WHERE stars = 1)\n  BEGIN\n    RAISERROR('No one-star reviews.', 16, 1);\n    ROLLBACK TRANSACTION;\n  END\nEND;\nGO\nINSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on) VALUES (2, 1, 1, '2026-07-01');\nSELECT COUNT(*) AS n FROM exam.reviews;", [50000, 3609], 'ROLLBACK inside a trigger undoes the INSERT and aborts the batch'),
    L('trg-update-fn', "CREATE TRIGGER exam.trg_u1 ON exam.books AFTER UPDATE AS\nBEGIN\n  IF UPDATE(price) INSERT INTO exam.log (event, note) VALUES ('price', 'touched');\nEND;\nGO\nUPDATE exam.books SET pages = pages + 1 WHERE book_id = 1;\nUPDATE exam.books SET price = price + 1 WHERE book_id = 1;\nSELECT event, note FROM exam.log;", undefined, 'UPDATE(col) in a trigger'),
    L('trg-nested', "CREATE TRIGGER exam.trg_n1 ON exam.books AFTER UPDATE AS INSERT INTO exam.log (event, note) VALUES ('books', 'updated');\nGO\nCREATE TRIGGER exam.trg_n2 ON exam.log AFTER INSERT AS UPDATE exam.shelves SET floor_no = floor_no WHERE shelf_id = 1;\nGO\nUPDATE exam.books SET pages = pages WHERE book_id = 1;\nSELECT event, note FROM exam.log;", undefined, 'a trigger firing another table\'s trigger'),
    L('trg-scope-identity', `CREATE TRIGGER exam.trg_s1 ON exam.members AFTER INSERT AS\nBEGIN\n  INSERT INTO exam.log (event, member_id) SELECT 'new', member_id FROM inserted;\nEND;\nGO\n${M}(N'Sc One', 'sc1@mail.pt', '2026-07-01');\nSELECT SCOPE_IDENTITY() AS scope_id, @@IDENTITY AS at_identity;`, undefined, '@@IDENTITY sees the trigger\'s INSERT into log (1); SCOPE_IDENTITY the member (12)'),
    L('proc-output', "CREATE PROCEDURE exam.count_loans @member INT, @n INT OUTPUT AS\nBEGIN\n  SELECT @n = COUNT(*) FROM exam.loans WHERE member_id = @member;\nEND;\nGO\nDECLARE @c INT;\nEXEC exam.count_loans 1, @c OUTPUT;\nPRINT 'Loans: ' + CAST(@c AS VARCHAR(5));", undefined, 'procedure with an OUTPUT parameter'),
    L('proc-return-code', "CREATE PROCEDURE exam.check_member @m INT AS\nBEGIN\n  IF NOT EXISTS (SELECT 1 FROM exam.members WHERE member_id = @m) RETURN -1;\n  RETURN 0;\nEND;\nGO\nDECLARE @r INT;\nEXEC @r = exam.check_member 99;\nPRINT @r;\nEXEC @r = exam.check_member 1;\nPRINT @r;", undefined, 'RETURN code'),
    L('proc-already-exists', "CREATE PROCEDURE exam.p AS PRINT 'one';\nGO\nCREATE PROCEDURE exam.p AS PRINT 'two';\nGO\nEXEC exam.p;", [2714], 'Msg 2714: object already exists'),
    L('func-scalar', 'CREATE FUNCTION exam.late_days (@due DATE, @ret DATETIME) RETURNS INT AS\nBEGIN\n  RETURN CASE WHEN @ret IS NULL THEN NULL WHEN DATEDIFF(day, @due, @ret) > 0 THEN DATEDIFF(day, @due, @ret) ELSE 0 END;\nEND;\nGO\nSELECT loan_id, exam.late_days(due_on, returned_at) AS late FROM exam.loans WHERE loan_id <= 6 ORDER BY loan_id;', undefined, 'scalar function'),
    L('func-table', 'CREATE FUNCTION exam.books_of (@a INT) RETURNS TABLE AS RETURN (SELECT book_id, title FROM exam.books WHERE author_id = @a);\nGO\nSELECT * FROM exam.books_of(2) ORDER BY book_id;', undefined, 'inline table function'),
    L('cursor-loop', "DECLARE @s VARCHAR(10), @f INT;\nDECLARE c CURSOR FOR SELECT label, floor_no FROM exam.shelves ORDER BY shelf_id;\nOPEN c;\nFETCH NEXT FROM c INTO @s, @f;\nWHILE @@FETCH_STATUS = 0\nBEGIN\n  PRINT @s + ' on floor ' + CAST(@f AS VARCHAR(5));\n  FETCH NEXT FROM c INTO @s, @f;\nEND\nCLOSE c; DEALLOCATE c;", undefined, 'cursor loop with @@FETCH_STATUS'),
    L('null-aggregates', 'SELECT COUNT(*) AS all_rows, COUNT(genre) AS with_genre, COUNT(DISTINCT genre) AS genres, AVG(published_year) AS avg_year, SUM(published_year) AS sum_year FROM exam.books;', undefined, 'NULL in COUNT/AVG/SUM'),
    L('null-not-in', 'SELECT COUNT(*) AS n FROM exam.members WHERE member_id NOT IN (SELECT referred_by FROM exam.members);', undefined, 'NOT IN with a NULL in the list returns nothing'),
    L('null-functions', "SELECT CASE WHEN NULL = NULL THEN 'eq' WHEN NULL IS NULL THEN 'is null' END AS a, ISNULL(NULL, 5) AS b, COALESCE(NULL, NULL, 7) AS c, NULLIF(3, 3) AS d;", undefined, 'NULL comparisons and the NULL functions'),
    L('int-division', 'SELECT 7 / 2 AS a, 7 % 2 AS b, 7 / 2.0 AS c, CAST(7 AS DECIMAL(5,2)) / 2 AS d, (SELECT AVG(stars) FROM exam.reviews) AS avg_int;', undefined, 'integer division, modulo, AVG of an INT'),
    ...FUNCTION_CASES,
    L('top-ties', 'SELECT TOP 2 WITH TIES title, pages FROM exam.books ORDER BY pages DESC;', undefined, 'TOP WITH TIES'),
    L('offset-fetch', 'SELECT title FROM exam.books ORDER BY book_id OFFSET 2 ROWS FETCH NEXT 2 ROWS ONLY;', undefined, 'OFFSET FETCH'),
    L('merge-basic', "MERGE exam.shelves AS t USING (VALUES (1, 'A1', 0), (9, 'Z9', 4)) AS s (shelf_id, label, floor_no) ON t.shelf_id = s.shelf_id WHEN MATCHED THEN UPDATE SET floor_no = s.floor_no + 10 WHEN NOT MATCHED THEN INSERT (shelf_id, label, floor_no) VALUES (s.shelf_id, s.label, s.floor_no);\nSELECT shelf_id, label, floor_no FROM exam.shelves ORDER BY shelf_id;", undefined, 'MERGE'),
    L('output-clause', 'DELETE FROM exam.reviews OUTPUT deleted.member_id, deleted.book_id WHERE stars = 2;', undefined, 'OUTPUT clause on DELETE'),
    L('cte-recursive', 'WITH chain AS (SELECT member_id, referred_by, 0 AS depth FROM exam.members WHERE member_id = 11 UNION ALL SELECT m.member_id, m.referred_by, c.depth + 1 FROM exam.members m JOIN chain c ON m.member_id = c.referred_by)\nSELECT member_id, depth FROM chain ORDER BY depth;', undefined, 'recursive CTE up a chain of referrals'),
    L('window-functions', 'SELECT book_id, price, RANK() OVER (ORDER BY price DESC) AS rk, ROW_NUMBER() OVER (PARTITION BY genre ORDER BY price DESC) AS rn, SUM(price) OVER (PARTITION BY genre) AS genre_sum FROM exam.books WHERE genre IS NOT NULL ORDER BY book_id;', undefined, 'window functions'),
    L('truncate-fk', 'TRUNCATE TABLE exam.books;\nSELECT COUNT(*) AS n FROM exam.books;', [4712], 'Msg 4712: TRUNCATE a table that a FOREIGN KEY references'),
    L('truncate-identity', "INSERT INTO exam.log (event) VALUES ('a'), ('b');\nTRUNCATE TABLE exam.log;\nINSERT INTO exam.log (event) VALUES ('c');\nSELECT COUNT(*) AS n, IDENT_CURRENT('exam.log') AS cur FROM exam.log;", undefined, 'TRUNCATE resets IDENTITY'),
    L('delete-identity', "INSERT INTO exam.log (event) VALUES ('a'), ('b');\nDELETE FROM exam.log;\nINSERT INTO exam.log (event) VALUES ('c');\nSELECT IDENT_CURRENT('exam.log') AS cur;", undefined, 'DELETE does not reset IDENTITY'),
    L('alter-add-check-bad-row', 'ALTER TABLE exam.books ADD CONSTRAINT CK_books_year CHECK (published_year >= 2012);\nSELECT COUNT(*) AS n FROM exam.books;', [547], 'ADD CONSTRAINT meets old rows that break it (2009, 2011)'),
    L('drop-table-fk', 'DROP TABLE exam.authors;\nSELECT COUNT(*) AS n FROM exam.authors;', [3726], 'Msg 3726: DROP a table that a FOREIGN KEY references'),
    L('syntax-error-batch', 'SELECT 1 AS a;\nSELECT FROM;\nSELECT 2 AS b;', [156], 'a syntax error: nothing of the batch runs'),
    L('syntax-error-go', 'SELECT 1 AS a;\nSELECT FROM;\nGO\nSELECT 2 AS b;', [156], 'a syntax error stops its batch only'),
    L('invalid-object', 'SELECT * FROM exam.nope;', [208], 'Msg 208: invalid object name'),
    L('invalid-column', 'SELECT nope FROM exam.books;', [207], 'Msg 207: invalid column name'),
    L('ambiguous-column', 'SELECT book_id FROM exam.books b JOIN exam.loans l ON l.book_id = b.book_id;', [209], 'Msg 209: ambiguous column name'),
    L('group-by-missing', 'SELECT genre, title, COUNT(*) AS n FROM exam.books GROUP BY genre;', [8120], 'Msg 8120: column not in GROUP BY'),
    L('aggregate-in-where', 'SELECT genre FROM exam.books WHERE COUNT(*) > 1 GROUP BY genre;', [147], 'Msg 147: aggregate in WHERE'),
    L('undeclared-variable', 'PRINT @x;', [137], 'Msg 137: must declare the scalar variable'),
  ]
}

export function allCases(): CheckCase[] {
  return [...taskCases(), ...deepCases(), ...bankCases(), ...errorCases()]
}
