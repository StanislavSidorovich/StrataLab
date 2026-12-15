// The numbers and the list on the "Checked against SQL Server 2025" page (src/ui/SqlServerCheck.tsx). They come from
// docs/sqlserver-check-2026-12-14.md and docs/sqlserver/full-check-summary.json; tests/sqlserverPage.test.ts checks that they
// add up and that they still agree with that summary.

export const CHECK_DATE = '14 December 2026'
export const CHECK_LAB_VERSION = '0.130'
export const CHECK_SERVER = 'SQL Server 2025 Developer (version 17.0 RTM)'
export const CHECK_COLLATION = 'SQL_Latin1_General_CP1_CI_AS'

export const TOTALS = { total: 410, identical: 367, formatting: 14, undefinedOrder: 3, differ: 26 }

export interface CheckCategory {
  what: string
  scripts: number
  identical: number
  formatting: number
  undefinedOrder: number
  differ: number
}

export const CATEGORIES: CheckCategory[] = [
  { what: 'Reference solutions of the practice tasks', scripts: 84, identical: 77, formatting: 7, undefinedOrder: 0, differ: 0 },
  { what: '"Fix the query" starting code (broken on purpose)', scripts: 8, identical: 7, formatting: 0, undefinedOrder: 1, differ: 0 },
  { what: 'Trap queries (the wrong answers a task tells apart)', scripts: 48, identical: 43, formatting: 4, undefinedOrder: 1, differ: 0 },
  { what: 'Runnable options of the pick-one tasks', scripts: 36, identical: 36, formatting: 0, undefinedOrder: 0, differ: 0 },
  { what: '"Go deeper" examples', scripts: 46, identical: 45, formatting: 0, undefinedOrder: 1, differ: 0 },
  { what: 'Mock-exam questions that contain SQL', scripts: 69, identical: 69, formatting: 0, undefinedOrder: 0, differ: 0 },
  { what: 'Extra cases: errors and behaviour we probed on purpose', scripts: 119, identical: 90, formatting: 3, undefinedOrder: 0, differ: 26 },
]

export interface Difference {
  /** the case id in docs/sqlserver/full-check-summary.json */
  id: string
  what: string
  sqlserver: string
  lab: string
  /** A student could meet it in the course; false: rarer, or only a number or a wording differs */
  course: boolean
}

export const DIFFERENCES: Difference[] = [
  { id: 'err-2627-unique-null-twice', what: 'A second NULL in a UNIQUE column', sqlserver: 'Refuses it (error 2627): in a unique key SQL Server treats NULLs as equal.', lab: 'Accepts the row.', course: true },
  { id: 'err-544-identity-insert', what: 'An explicit value for an IDENTITY column, without SET IDENTITY_INSERT ON', sqlserver: 'Error 544; nothing is inserted.', lab: 'Inserts the row.', course: true },
  { id: 'err-8134-divide-column', what: 'Division by zero over a column, as in pages / (price - price)', sqlserver: 'Error 8134; no rows.', lab: 'NULL in every row, no error. A literal 1 / 0 does raise 8134 in Lab.', course: true },
  { id: 'err-8152-truncate', what: 'A string longer than a VARCHAR(10) column', sqlserver: 'Error 2628 (8152 before SQL Server 2019); nothing is inserted.', lab: 'Stores the whole string.', course: true },
  { id: 'err-alter-add-check-bad-row', what: 'ADD CONSTRAINT ... CHECK on rows that already break it', sqlserver: 'Error 547, and the batch ends.', lab: 'Adds the constraint without looking at the existing rows.', course: false },
  { id: 'err-truncate-fk', what: 'TRUNCATE TABLE on a table that a FOREIGN KEY points to', sqlserver: 'Error 4712, and the batch ends.', lab: 'Error 547 (the message of a DELETE), and the script goes on.', course: false },
  { id: 'err-truncate-identity', what: 'IDENTITY counter after TRUNCATE TABLE', sqlserver: 'Starts again from 1.', lab: 'Keeps counting where it was.', course: false },
  { id: 'err-drop-table-fk', what: 'DROP TABLE on a table that a FOREIGN KEY points to', sqlserver: 'Error 3726.', lab: 'Drops the table.', course: false },
  { id: 'err-2601-unique-index', what: 'A duplicate in a unique index made with CREATE UNIQUE INDEX', sqlserver: 'Error 2601.', lab: 'Error 2627 (the number for a constraint).', course: false },
  { id: 'err-tx-error-no-abort', what: 'An error inside a transaction, without SET XACT_ABORT ON', sqlserver: 'The transaction stays open and the next statements run.', lab: 'Rolls the whole transaction back at the first error and stops the script. Lab says so in Messages.', course: true },
  { id: 'err-tx-xact-abort-on', what: 'An error with SET XACT_ABORT ON', sqlserver: 'Rolls back and ends the batch; the batch after GO still runs.', lab: 'Stops the whole script.', course: false },
  { id: 'err-tx-try-catch', what: 'The text of ERROR_MESSAGE() in a CATCH block that rolls back', sqlserver: 'Names the constraint, for example PK_shelves. The rollback works.', lab: 'The rollback works too, but the text leaves out the constraint name and adds "The statement has been terminated."', course: false },
  { id: 'err-tx-trancount', what: 'A nested BEGIN TRANSACTION', sqlserver: 'Allowed; @@TRANCOUNT goes 0, 1, 2, 1, 0.', lab: 'The second BEGIN TRANSACTION is refused.', course: true },
  { id: 'err-tx-savepoint', what: 'SAVE TRANSACTION and ROLLBACK TRANSACTION to a name', sqlserver: 'Work.', lab: 'Not supported.', course: false },
  { id: 'err-output-clause', what: 'DELETE ... OUTPUT deleted.column', sqlserver: 'Returns the deleted rows.', lab: 'Not supported; the DELETE does not run.', course: true },
  { id: 'err-cte-recursive', what: 'A recursive CTE written as WITH name AS (... UNION ALL ...)', sqlserver: 'Recursive without any extra keyword.', lab: 'Error "Circular reference to CTE" (DuckDB wants WITH RECURSIVE).', course: true },
  { id: 'err-fn-len-trailing', what: "LEN(N'abc  '), trailing spaces", sqlserver: '3 (trailing spaces are not counted).', lab: '5.', course: false },
  { id: 'err-fn-datalength', what: "DATALENGTH(N'abc')", sqlserver: '6.', lab: 'The function does not exist.', course: false },
  { id: 'err-fn-str', what: 'STR(3.14159, 6, 2)', sqlserver: '"  3.14".', lab: 'The function does not exist.', course: false },
  { id: 'err-fn-format-number', what: "FORMAT(1234.5, 'N2')", sqlserver: '1,234.50.', lab: 'Not supported for number formats (date formats like dd/MM/yyyy work).', course: false },
  { id: 'err-fn-isnumeric', what: "ISNUMERIC('12')", sqlserver: '1.', lab: 'The function does not exist.', course: false },
  { id: 'err-fn-isdate', what: "ISDATE('2026-02-30')", sqlserver: '0.', lab: 'The function does not exist.', course: false },
  { id: 'err-fn-datepart-weekday', what: "DATEPART(weekday, '2026-07-01') on a date written as a string", sqlserver: 'Works.', lab: 'Error. It works on a real date column.', course: true },
  { id: 'err-fn-datepart-year', what: "DATEPART(year, '2026-07-01') on a date written as a string", sqlserver: 'Works.', lab: 'Error. It works on a real date column.', course: true },
  { id: 'err-fn-cast-date-to-int', what: 'CAST(0 AS DATETIME)', sqlserver: '1900-01-01.', lab: 'Error.', course: false },
  { id: 'err-fn-iif-choose', what: "CHOOSE(2, 'x', 'y', 'z')", sqlserver: 'y.', lab: 'The function does not exist.', course: false },
]

export const FILES = {
  library: { href: 'sqlserver/library-sqlserver.sql', name: 'library-sqlserver.sql' },
  handCheck: { href: 'sqlserver/trigger-hand-check.sql', name: 'trigger-hand-check.sql' },
}

export interface HandCheck {
  n: number
  title: string
  expect: string
  ssms: { img: string; alt: string }[]
  lab: { img: string; alt: string }[]
}

export const HAND_CHECKS: HandCheck[] = [
  {
    n: 1,
    title: 'A trigger that is on, off and dropped',
    expect: 'The log holds one row: review, book 2, member 10. Three reviews are added, but only the one made while the trigger was on is logged.',
    ssms: [{ img: 'sqlserver/ssms-check1.webp', alt: 'SSMS result grid with one row: event review, book_id 2, member_id 10' }],
    lab: [{ img: 'sqlserver/lab-check1.webp', alt: "Lab's result grid for check 1: one row, event review, book_id 2, member_id 10" }],
  },
  {
    n: 2,
    title: 'The trap: a variable in a trigger holds one row',
    expect: 'Three loans are inserted, with no error, but the log gets one lend row, not three: lend_rows_in_log is 1.',
    ssms: [{ img: 'sqlserver/ssms-check2.webp', alt: 'SSMS result grid: lend_rows_in_log 1' }],
    lab: [{ img: 'sqlserver/lab-check2.webp', alt: "Lab's result grid for check 2: lend_rows_in_log 1" }],
  },
  {
    n: 3,
    title: 'ROLLBACK inside a trigger',
    expect: 'Messages show Msg 50000 "No one-star reviews." and Msg 3609, the line after the insert is not printed, and neither review is kept: kept_reviews is 0.',
    ssms: [
      { img: 'sqlserver/ssms-check3-messages.webp', alt: 'SSMS Messages: Msg 50000 No one-star reviews, then Msg 3609 The transaction ended in the trigger; the status bar shows version 17.0 RTM and database lab_library' },
      { img: 'sqlserver/ssms-check3.webp', alt: 'SSMS result grid: kept_reviews 0' },
    ],
    lab: [{ img: 'sqlserver/lab-check3.webp', alt: "Lab's Messages and result grid for check 3: Msg 50000, Msg 3609, kept_reviews 0" }],
  },
]
