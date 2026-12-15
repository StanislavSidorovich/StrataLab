# Lab against SQL Server 2025: full check, 2026-12-14

Reference engine: SQL Server 2025 Developer on the owner's PC, collation `SQL_Latin1_General_CP1_CI_AS` (case-insensitive),
Windows authentication. Lab side: the exam page's own engine (`tests/helpers/examDb.ts`: Lab's T-SQL interpreter over
DuckDB-WASM). Every case ran on **its own fresh copy** of the library (a scratch database `lab_check_run`, dropped and
rebuilt for each case, loaded from `docs/sqlserver/library-sqlserver.sql`), so no case saw another's leftovers.

How the engine under test is built: [tsql-engine.md](tsql-engine.md).

How to rerun (local only, about 8 minutes): `node scripts/mssql-full-check.mjs`. Pieces: `scripts/make-library-sql.mjs`
(library file from `schema.ts`), `tests/helpers/sqlserverCases.ts` (the case list), `tests/sqlserverCheck.test.ts` (Lab's
side, skipped unless `MSSQL_CHECK_OUT` is set), `scripts/mssql-full-check.ps1` (SQL Server's side). Verdict per case:
`docs/sqlserver/full-check-summary.json`.

## 1. Headline

**410 scripts run on both engines.**

| | scripts |
|---|---|
| Identical | **367** |
| Same result, differ only in formatting or a Lab note | **14** |
| SQL Server itself does not define the result (row order) | **3** |
| **Real differences** | **26** |

| What was run | scripts | identical | formatting only | undefined in SQL Server | real difference |
|---|---|---|---|---|---|
| Reference solutions of the T-SQL practice tasks (`src/data/examPrep`) | 84 | 77 | 7 | 0 | **0** |
| "Fix the query" starting code (broken on purpose) | 8 | 7 | 0 | 1 | **0** |
| Trap queries (wrong answers a task tells apart) | 48 | 43 | 4 | 1 | **0** |
| Runnable options of the pick-one tasks | 36 | 36 | 0 | 0 | **0** |
| "Go deeper" examples (`src/data/deepTheory`) | 46 | 45 | 0 | 1 | **0** |
| Mock-exam questions with SQL (every option, and code shown in a question) | 69 | 69 | 0 | 0 | **0** |
| Extra error and behaviour cases (section 3) | 119 | 90 | 3 | 0 | **26** |

So: every answer, option, example and mock-bank query that the site ships behaves as in SQL Server. The 26 real
differences all sit in the extra cases, which probe things the course may ask about and the site's content avoids
(section 3).

What is compared, per script: the rows of the last result (order only when the script has `ORDER BY`, or the task says
so; never for trap and option scripts), the PRINT lines in order, the **error numbers** raised (as a set), and **all seven
library tables after the run** (everything a data-changing task could have written, `log_id` left out as the page does).
A transaction left open is rolled back before the tables are read, on both sides.

Not compared: the **wording** of error messages (Lab writes its own text and keeps the Msg number; for example Lab's
Msg 2627 leaves out the constraint name that SQL Server shows), execution plans, timings, and the column types of a
result.

How cases were classified:
- *Formatting* (11 scripts): the values are the same, but the Node test helper prints a DECIMAL as its unscaled integer
  (9.90 as 990). The browser page shows them correctly (`tests/examPrep.test.ts` notes the same). Dates and datetimes
  (`2026-01-19` against `2026-01-19 00:00:00.000`) are normalised before comparing and count as identical. In 3 more
  scripts (`ex7-instead-delete`, `ex8-cascade-member`, `ex8-view-instead`) the result is identical and Lab adds one
  explanatory line ("Note: DuckDB rejects a parent row's DELETE in the same transaction..."): see difference D-note below.
- *Undefined* (3 scripts: `ex7-fix-one-row#start`, `ex7-fix-one-row#trap1`, `dt-procedures-one-row`): the deliberately
  broken trigger does `SELECT @b = book_id FROM inserted` on a three-row INSERT. SQL Server does not say which row it
  takes (2025 took the first, Lab the last). Both are valid; the tasks already say the code is wrong because it assumes one row.

## 2. Real differences in the solutions, options, examples and bank

None. The earlier check (`docs/sqlserver-check-2026-12-13.md`) had found two places where content stood on a Lab difference
(`ex8-scope-identity` and `dt-change-insert` inserted a second member with NULL email); both were fixed that day and now
pass.

## 3. The extra error and behaviour cases: the 26 real differences

119 extra scripts cover: Msg 512, 515, 547 (FK insert and delete, CHECK, CHECK with NULL, CASCADE, SET NULL), 2627, 2601,
8134, 245, 8114, 8115, 8152/2628, 241, 544, IDENTITY with `SCOPE_IDENTITY` / `@@IDENTITY` / `IDENT_CURRENT` (single row,
multi-row, after ROLLBACK, after a failed INSERT, with a trigger, after TRUNCATE and DELETE), transactions (ROLLBACK,
COMMIT, nested `@@TRANCOUNT`, error without and with `XACT_ABORT ON`, TRY/CATCH with ROLLBACK, savepoint, left open),
AFTER and INSTEAD OF triggers with `inserted` and `deleted` (insert, update, delete, 0 rows, on a view, `UPDATE()`,
nested, ROLLBACK inside), procedures (OUTPUT, RETURN), functions, cursor, NULL behaviour, 40 single-function probes
(string, date, math), MERGE, OUTPUT, recursive CTE, window functions, TRUNCATE, ALTER and DROP with keys, syntax
errors, undeclared names. 93 of the 119 agree (identical or formatting only).

Severity: **A** = a student can meet it in the course and would see a wrong result or a missing error; **B** = rarer or
only the number or text differs.

| id | what SQL Server does | what Lab does | sev | suggested fix |
|---|---|---|---|---|
| `err-2627-unique-null-twice` | A second NULL in a UNIQUE column: **Msg 2627** (SQL Server treats NULLs as equal in a UNIQUE index) | accepts the row (members 12 rows, not 11) | A | known (ROADMAP list). In the T-SQL translation of `UNIQUE` on a nullable column, add a uniqueness check that treats NULL as a value (a partial unique index over `col IS NULL`), or check in the interpreter before INSERT/UPDATE |
| `err-544-identity-insert` | `INSERT` of an explicit value into an IDENTITY column without `SET IDENTITY_INSERT ... ON`: **Msg 544**, nothing inserted | inserts the row with id 20 (the next id then jumps) | A | refuse an explicit IDENTITY value unless the session turned IDENTITY_INSERT ON for that table (the page's `ex5-identity-insert` task teaches exactly this; Lab shows a pick-one instead of the real error). The ROADMAP/coverage note says "does not require SET IDENTITY_INSERT" |
| `err-8134-divide-column` | `pages / (price - price)` over table rows: **Msg 8134**, no rows | returns NULL for every row, no error (DuckDB's division by zero gives NULL). A *literal* `1 / 0` does raise 8134 in Lab (`err-8134-divide` is identical) | A | translate `/` and `%` so that a zero divisor raises 8134 also for columns, e.g. `CASE WHEN d = 0 THEN error(...)`; or at least add the note "Lab returns NULL here" |
| `err-8152-truncate` | String longer than `VARCHAR(10)`: **Msg 2628** (SQL Server 2019+; 8152 on older versions), nothing inserted. My expectation of 8152 was out of date; SQL Server 2025 raises 2628 | stores the 14-character label untouched (shelves 6 rows) | A | enforce declared `VARCHAR(n)` / `NVARCHAR(n)` lengths on INSERT and UPDATE (a `CHECK (length(col) <= n)` added by the translator; error 2628 "String or binary data would be truncated in table 'db.exam.shelves', column 'label'. Truncated value: '...'") |
| `err-alter-add-check-bad-row` | `ALTER TABLE ... ADD CONSTRAINT ... CHECK` over rows that break it: **Msg 547**; the error also **ends the batch** (the next SELECT does not run) | adds the constraint without checking existing rows, no error | B | validate existing rows when adding a CHECK or FOREIGN KEY (`WITH CHECK` is SQL Server's default) |
| `err-truncate-fk` | `TRUNCATE TABLE` on a table a FOREIGN KEY references: **Msg 4712**, batch ends | Msg **547** (a DELETE message), then goes on | B | map to Msg 4712 "Cannot truncate table 'exam.books' because it is being referenced by a FOREIGN KEY constraint." and stop the batch |
| `err-truncate-identity` | `TRUNCATE` resets the IDENTITY seed: `IDENT_CURRENT` is 1 after one new row | `IDENT_CURRENT` is 3 (the seed is not reset) | B | reset the sequence on TRUNCATE (not on DELETE: `err-delete-identity` already agrees) |
| `err-drop-table-fk` | `DROP TABLE exam.authors` while books reference it: **Msg 3726** | drops the table, no error | B | refuse DROP TABLE of a table referenced by a FOREIGN KEY, with Msg 3726 |
| `err-2601-unique-index` | duplicate in a *unique index* made with `CREATE UNIQUE INDEX`: **Msg 2601** | Msg **2627** (the constraint number) | B | when the violated key is an index and not a constraint, use 2601 and "Cannot insert duplicate key row in object ... with unique index ..." |
| `err-tx-error-no-abort` | An error inside a transaction (without XACT_ABORT) does not end it: the next statements run and COMMIT keeps both DELETEs (reviews 12) | rolls back the whole transaction at the first error and stops the script (reviews 15) | A | known, engine limit: DuckDB aborts a transaction at its first error. Lab already says so in Messages ("SSMS would go on..."). A fix means running a statement and its error handling inside a savepoint-like wrapper; large |
| `err-tx-xact-abort-on` | With `SET XACT_ABORT ON` the error rolls the transaction back and ends the **batch**; the batch after `GO` still runs (reviews 15) | stops the whole script, so the SELECT after GO never runs | B | after an aborted transaction continue with the next batch (after `GO`) instead of stopping the script |
| `err-tx-try-catch` | TRY/CATCH with ROLLBACK in CATCH works; message text `Violation of PRIMARY KEY constraint 'PK_shelves'. ...` | works (the changes are undone, rows equal); message **text without the constraint name** `'PK_shelves'` and with the extra clause "The statement has been terminated." | B | add the constraint name to `ERROR_MESSAGE()` for 2627/547 (the name is known: `PK_`, `UQ_`, `FK_`, `CK_` in the script) |
| `err-tx-trancount` | Nested `BEGIN TRAN` is allowed: `@@TRANCOUNT` prints 0,1,2,1,0 | second `BEGIN TRANSACTION` fails (Msg 50000 "cannot start a transaction within a transaction"); prints 0,1 | A | keep a counter in the interpreter: only the outermost BEGIN/COMMIT reaches DuckDB, an inner COMMIT only decrements, ROLLBACK ends all |
| `err-tx-savepoint` | `SAVE TRANSACTION sp1` and `ROLLBACK TRANSACTION sp1` | "could not be read as T-SQL" | B | unsupported syntax; DuckDB has no savepoints. Say so in the unsupported list; or emulate with a copy |
| `err-output-clause` | `DELETE ... OUTPUT deleted.col ... WHERE` returns the deleted rows | "could not be read as T-SQL"; the DELETE does not run | A | translate `OUTPUT` to DuckDB's `RETURNING` (INSERT/UPDATE/DELETE) with `inserted.`/`deleted.` mapped |
| `err-cte-recursive` | `WITH chain AS (anchor UNION ALL recursive part)` is recursive without any keyword | "Circular reference to CTE" (DuckDB needs `WITH RECURSIVE`) | A | when a CTE references itself, add `RECURSIVE` in the translator (sqlglot can do it). Recursion appears in the DBMS course |
| `err-fn-len-trailing` | `LEN(N'abc  ')` is 3 (trailing spaces are not counted) | 5 | B | translate `LEN(x)` to `length(rtrim(x))` |
| `err-fn-datalength` | `DATALENGTH(N'abc')` is 6 | function does not exist | B | add `DATALENGTH` (bytes: 2 per character for NVARCHAR) |
| `err-fn-str` | `STR(3.14159, 6, 2)` is `  3.14` | function does not exist | B | add `STR` |
| `err-fn-format-number` | `FORMAT(1234.5, 'N2')` is `1,234.50` | function does not exist (`number_to_str`) | B | map the common .NET formats (`N2`, `C`, `P`, `dd/MM/yyyy` already works) |
| `err-fn-isnumeric` | `ISNUMERIC('12')` is 1 | function does not exist | B | add `ISNUMERIC` (use `TRY_CAST ... IS NOT NULL`) |
| `err-fn-isdate` | `ISDATE('2026-02-30')` is 0 | function does not exist | B | add `ISDATE` |
| `err-fn-datepart-weekday` and `err-fn-datepart-year` | `DATEPART(weekday, '2026-07-01')` and `DATEPART(year, '2026-07-01')` work on a date given as a string literal | Binder Error: `date_part(STRING_LITERAL, STRING_LITERAL)`; with a DATE column it works (the `datename` and `year()` probes agree) | A | cast a string argument to TIMESTAMP in the `DATEPART`/`DATENAME` translation |
| `err-fn-cast-date-to-int` | `CAST(0 AS DATETIME)` is 1900-01-01 | "Unimplemented type for cast (INTEGER -> TIMESTAMP)" | B | translate to `TIMESTAMP '1900-01-01' + n days` |
| `err-fn-iif-choose` | `CHOOSE(2, 'x', 'y', 'z')` is `y` | function does not exist | B | translate `CHOOSE(i, a, b, ...)` to a `CASE` |

D-note (the 3 formatting-only scripts with a Lab note): in `ex7-instead-delete`, `ex8-cascade-member` and
`ex8-view-instead`, Lab runs a DELETE together with its trigger **without a surrounding transaction**, because DuckDB
refuses to delete a parent row in the same transaction that deleted its child rows. Result and tables are identical to
SQL Server. The difference shows only when the trigger itself fails (then SQL Server undoes the DELETE, Lab does not),
and Lab says so in Messages.

Observation (UI, not an engine difference): for `ex5-delete-member` the grid's column header showed
`"error"('The DELETE statement conflicted with the REFERENCE constraint "FK_reviews_MEMBERS" ... (Lab checked this before
changing anything: no row was deleted.)')` although the answer ran correctly and the tables match SQL Server. It looks as
if Lab's first attempt at a DELETE with a dependent row leaves its own message text in the header of the returned
(empty) grid. Worth a look in the browser; the numbers in this report are not affected.

## 4. Where the check is limited

- Only schema `exam` (the library) and T-SQL that Lab's T-SQL tab accepts. The other datasets (Northwind, Chinook,
  AdventureWorks, Sakila) were not run against SQL Server here.
- Error **numbers** are compared, not message wording (see section 1). A student comparing the exact text will see
  differences in detail (constraint names, "(DuckDB: ...)" hints Lab appends).
- Server-dependent things were not probed: collations other than the default, `SET LANGUAGE` / date formats, parallel
  sessions, locking, permissions, performance.
- The reference is one server: SQL Server 2025 Developer. Older versions differ in places (for example Msg 8152 became
  2628 in 2019).
- The DECIMAL unscaling is a quirk of the Node test helper, so decimal results were compared by value, not by display.
- The wrong-answer ("trap") and option scripts are compared without row order; ties in an `ORDER BY` can come out in a
  different order on the two engines.
- The 410 scripts are what the site ships plus 119 probes I chose. They are not "every possible T-SQL".

## 5. Draft paragraph for the public page

> **Checked against SQL Server 2025.** Every answer, option, worked example and mock-exam query on this site (410
> scripts in all, 291 of them from the exam practice, "Go deeper" and mock-exam material) was run on both Quaera Lab and a
> real SQL Server 2025 Developer instance, each on its own fresh copy of the same database. We compared the rows, the
> printed messages, the error numbers and the final contents of every table. Of those, 367 were identical, 14 differed only in
> formatting, and in 3 SQL Server itself does not define the order of the result. None of the answers in the course
> content differs. Lab is not SQL Server, though: in a further set of 119 probe scripts we found 26 behaviours where it
> differs, for example nested transactions and savepoints, `OUTPUT` clauses, `VARCHAR(n)` length limits, explicit
> `IDENTITY` values, NULLs in UNIQUE columns, and a few functions. We list them openly, we fix them where we can, and the
> practice pages avoid them. The check was run on 14 December 2026 and is repeatable
> (`node scripts/mssql-full-check.mjs`). You can load the same database into SSMS yourself from
> `docs/sqlserver/library-sqlserver.sql`.

(Wording to check before publishing: "291" is 84 + 8 + 48 + 36 + 46 + 69 = 291 scripts of site content; the 119 probes are
ours, not the site's. Update the numbers after the fixes above.)
