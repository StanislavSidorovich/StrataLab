# Lab's T-SQL engine

Engineering write-up, state of 2026-12-15 (Lab v0.133.0). Everything below was read off the code in `src/core/tsql*.ts`, `src/dialects/translate.py` and the SQL Server check report; where a number comes from a report it says which one.

## 1. What it is

The **SQL Server (T-SQL)** tab of [Quaera Lab](https://lab.quaera.app) runs T-SQL **in the browser, with no server**. There is no SQL Server behind it. Two pieces do the work:

- a **translator** (`src/dialects/translate.py`, about 1,900 lines of Python on top of [sqlglot](https://github.com/tobymao/sqlglot), run by Pyodide in a Web Worker) that turns one T-SQL statement into DuckDB SQL;
- an **interpreter** (`src/core/tsqlScript.ts`, `tsqlRun.ts`, `tsqlTriggers.ts`, `tsqlViews.ts`, about 3,500 lines of TypeScript) that reads a whole script, runs it statement by statement the way SQL Server runs a batch, and supplies what DuckDB does not have: variables in control flow, procedures, triggers, `TRY/CATCH`, error numbers.

The data lives in [DuckDB-WASM](https://github.com/duckdb/duckdb-wasm). The interpreter is pure TypeScript with no React and no DuckDB import: the translator and DuckDB come in through a small `TsqlEngine` interface (`tsqlRun.ts`), so the same code runs in the app and in Node tests.

It was built to practise for a university database course taught on SQL Server. It is **not** SQL Server and does not claim to be: section 4 lists what differs.

## 2. What it supports

Each row was checked against the code (file in the last column) and has a test in `tests/tsql*.test.ts` unless stated.

| Area | What works | Where |
|---|---|---|
| Batches | Scripts split at `GO` on its own line, including `GO n` (the batch runs n times) | `tsqlScript.ts` |
| Statement boundaries | No semicolons needed: a statement ends where the next keyword that cannot belong to it starts | `tsqlScript.ts` |
| Variables | `DECLARE @x`, `SET`, `SELECT @x = ...`; each is a DuckDB variable. `@@ROWCOUNT`, `@@ERROR`, `@@TRANCOUNT`, `@@FETCH_STATUS` | `tsqlRun.ts` |
| Control flow | `IF / ELSE`, `WHILE`, `BREAK`, `CONTINUE`, `BEGIN ... END`, `RETURN`. A `NULL` condition is not true. A `WHILE` stops after 5,000 rounds (Lab's own limit; SQL Server has none) | `tsqlRun.ts` |
| Output | `PRINT` lines shown in a Messages pane next to the grid | `tsqlRun.ts` |
| Errors | `TRY ... CATCH`, `THROW` (number range 50000 and up checked), `RAISERROR`, `ERROR_NUMBER()`, `ERROR_MESSAGE()` and the other `ERROR_*` functions. Engine errors are mapped to SQL Server numbers (for example Msg 515, 547, 2627, 8134 for a literal divide by zero) | `tsqlRun.ts`, `src/core/dialect.ts` |
| Procedures and functions | `CREATE / ALTER / CREATE OR ALTER PROCEDURE` and `FUNCTION`, parameters, `OUTPUT` parameters, `RETURN`; nesting limit 32 (Msg 217) | `tsqlRun.ts`, `tsqlScript.ts` |
| Triggers | `AFTER` / `FOR` and `INSTEAD OF` for `INSERT`, `UPDATE`, `DELETE`, with the `inserted` and `deleted` tables, `UPDATE(col)`, `TRIGGER_NESTLEVEL()`, nesting up to 32 levels | `tsqlRun.ts`, `tsqlTriggers.ts` |
| Recursive triggers | `ALTER DATABASE ... SET RECURSIVE_TRIGGERS ON / OFF` (default OFF as in SQL Server), kept with the database, readable from `sys.databases` | `tsqlRun.ts` |
| Trigger trace | A line per trigger firing with its `inserted` and `deleted` rows, indented by nesting level; capped at 100 firings, 50 rows per table, 20 shown | `triggerTrace.ts` |
| Transactions | `BEGIN TRAN`, `COMMIT`, `ROLLBACK`; an error or `ROLLBACK` inside a trigger undoes the statement and the transaction (SQL Server runs triggers with `XACT_ABORT ON`); `XACT_STATE()` | `tsqlRun.ts` |
| Views | `CREATE / ALTER / CREATE OR ALTER / DROP VIEW`. `INSERT / UPDATE / DELETE` through a **simple updatable view** (one base table, no aggregates, `DISTINCT`, `GROUP BY`) act on the base table; views over views nest. Errors 4403, 4405, 4406 otherwise | `tsqlViews.ts` |
| Triggers on views | `INSTEAD OF` on a view works; `AFTER` / `FOR` on a view is refused with Msg 8197; `DROP VIEW` drops its triggers | `tsqlRun.ts` |
| Cursors | Named, **read-only, forward-only** cursors: `DECLARE c CURSOR FOR`, `OPEN`, `FETCH NEXT ... INTO`, `CLOSE`, `DEALLOCATE`, `@@FETCH_STATUS`. The rows are written down when the cursor opens (static) | `tsqlRun.ts` |
| IDENTITY | `IDENTITY(seed, step)` columns, `SCOPE_IDENTITY()`, `@@IDENTITY`, `IDENT_CURRENT`, `DBCC CHECKIDENT`; an `INSERT` without a column list skips the IDENTITY column | `identityColumns.ts`, `identitySync.ts`, `tsqlRun.ts` |
| Constraints | `PRIMARY KEY`, `UNIQUE`, `CHECK`, `FOREIGN KEY` with `ON DELETE` / `ON UPDATE` `CASCADE` and `SET NULL` carried out by Lab (the action is kept as a column comment, `fkActions.ts`); Msg 547 and 2627 | `fkActions.ts`, `translate.py` |
| Databases | `CREATE DATABASE`, `USE`, `DROP DATABASE`, `DB_ID()`, `sys.databases`; a name without schema, or `dbo`, belongs to the database in use | `databases.ts` |
| Translation | `TOP`, `[brackets]`, `ISNULL`, `GETDATE()`, `DATEPART` and many more functions, `UPDATE / DELETE ... JOIN`, `WITH TIES`, `#temp` tables, integer division as in SQL Server | `translate.py` |

Not in the table because the code does not have them: `WITH CHECK OPTION` on views, `COLUMNS_UPDATED()`, `SET IDENTITY_INSERT`, `MERGE`.

## 3. How it works

```mermaid
flowchart TD
  A[T-SQL script] --> B[lex and split at GO<br/>tsqlScript.ts]
  B --> C[parse into statements and blocks<br/>IF WHILE TRY/CATCH routines triggers]
  C --> D{each statement, in order<br/>tsqlRun.ts}
  D -->|plain DML or DDL| E[translate.py<br/>sqlglot plus own rewrites]
  D -->|control flow, variables, PRINT, THROW| F[evaluated by the interpreter<br/>as small SELECTs]
  D -->|INSERT UPDATE DELETE with a trigger or a view| G[tsqlTriggers.ts / tsqlViews.ts<br/>find the rows, build inserted and deleted,<br/>rewrite onto the base table]
  E --> H[DuckDB-WASM]
  F --> H
  G --> H
  H --> I[rows, Messages, error number,<br/>trigger trace]
```

**Reading.** `tsqlScript.ts` has its own lexer (the T-SQL needs: `@vars`, `#temp`, `[names]`, `N'...'`) and a parser that keeps plain statements as their original text and builds nodes only for blocks and routines. It does not parse expressions.

**Running.** `tsqlRun.ts` walks the nodes. A variable is a DuckDB variable; an `IF` condition or a `PRINT` becomes a `SELECT`. Each plain statement goes to the translator together with the variables in scope, and the DuckDB result comes back as rows, messages or an error. DuckDB errors are mapped to SQL Server's Msg numbers where Lab knows them.

**Translation.** `translate.py` calls sqlglot with the T-SQL dialect as input and DuckDB as output, then adds rewrites sqlglot does not do: constraint and IDENTITY handling, integer maths, `SCOPE_IDENTITY`, delete and update through joins, SSMS-style "continue after an error", and notes that tell the learner what changed.

**Triggers.** DuckDB has none. Before an `INSERT`, `UPDATE` or `DELETE` that a trigger watches, `tsqlTriggers.ts` reads the translated statement and works out which rows it will touch: `deleted` is a `SELECT` of the target's rows, `inserted` for an `UPDATE` is the `SET` expressions over those rows, for an `INSERT` it is the rows above the previous highest rowid. These become temporary tables the trigger body can read. The interpreter then runs the trigger body, nests firings, and records each firing for the trace. An `INSTEAD OF` trigger runs its body in place of the statement.

**Views.** `tsqlViews.ts` re-writes the view's `SELECT` as a derived table that also carries the base table's `rowid`, so a user's `WHERE` and `SET` (written in the view's column names) mean what they mean in SQL Server, then changes the base table by rowid.

**Routing.** Only the T-SQL tab uses the interpreter. A script with `INSERT / UPDATE / DELETE` goes through it when the database keeps a trigger or the target is a view (`dmlNeedsInterpreter`); other scripts run through the translator alone.

## 4. What it does not do

**The 26 measured differences** (report `docs/sqlserver-check-2026-12-14.md`, section 3, found by 119 extra probe scripts; grouped here):

| Group | Differences |
|---|---|
| Transactions | An error inside a transaction rolls it back and stops the script, where SQL Server keeps it open (DuckDB limit; Lab says so in Messages). With `SET XACT_ABORT ON` the script stops instead of continuing with the batch after `GO`. Nested `BEGIN TRAN` and `@@TRANCOUNT` counting, `SAVE TRANSACTION` and savepoints are not supported |
| Constraints and types | A second `NULL` in a `UNIQUE` column is accepted (SQL Server: Msg 2627). `VARCHAR(n)` length is not enforced (SQL Server: Msg 2628). An explicit value for an IDENTITY column is accepted without `IDENTITY_INSERT` (Msg 544). Adding a `CHECK` or `FOREIGN KEY` does not validate existing rows. A duplicate in a unique index gives Msg 2627, not 2601. The constraint name is missing from the text of Msg 547 and 2627 |
| DDL | `TRUNCATE` on a referenced table gives Msg 547, not 4712; `TRUNCATE` does not reset the IDENTITY seed; `DROP TABLE` of a referenced table is allowed (SQL Server: Msg 3726) |
| Data-changing syntax | The `OUTPUT` clause of `INSERT / UPDATE / DELETE` is not read ("could not be read as T-SQL"); procedure `OUTPUT` parameters work |
| Queries | A recursive CTE without the `RECURSIVE` keyword fails ("Circular reference") |
| Arithmetic | Division by zero on columns returned `NULL` in the check, no Msg 8134 (a literal `1 / 0` raises it) |
| Functions | `LEN` counts trailing spaces; missing: `DATALENGTH`, `STR`, `FORMAT` with number formats, `ISNUMERIC`, `ISDATE`, `CHOOSE`, `CAST(0 AS DATETIME)`; `DATEPART` on a string literal fails (a `DATE` column works) |

The report is dated 2026-12-14; its suggested fixes are listed there and some may have been done since, so read it with the date in mind.

**Gaps that are refused with a message** (`REFUSED` in `tsqlRun.ts`): cursor variables (`DECLARE @c CURSOR`), updatable and scrollable cursors (`WHERE CURRENT OF`, `FETCH PRIOR / LAST / ABSOLUTE`), DDL triggers, table variables (`DECLARE @t TABLE`), dynamic SQL (`EXEC('...')`, `sp_executesql`), `GOTO`, `WAITFOR`.

**Known limits from the earlier gap list** (`remaining-gaps-2026-12-04`, estimates then, not measured; some may be closed): `INSERT ... INSTEAD OF` `inserted` lacks IDENTITY and DEFAULT values; integer division on `inserted` / `deleted` columns; `SELECT @s = @s + col` takes the last row only; `@@ROWCOUNT` after a cascade counts the parent only; `ON UPDATE CASCADE` is limited because DuckDB refuses to update a referenced key; a cascade inside an `INSTEAD OF` trigger cannot run in one transaction (DuckDB refuses a parent's `DELETE` in a transaction that deleted its children, so Lab runs that case without a surrounding transaction and says so).

**Out of scope**: locks, isolation levels, execution plans, collations other than DuckDB's default (SQL Server's `CI_AS` case-insensitivity is not emulated), parallel sessions, permissions.

## 5. How it is checked

**Against a real SQL Server.** On 2026-12-14, 410 scripts were run on both Lab and SQL Server 2025 Developer, each case on its own fresh copy of the same seven-table database. Compared: the rows of the last result, the `PRINT` lines, the set of error numbers, and all seven tables afterwards. Not compared: message wording, plans, timings, column types.

| Result | Scripts |
|---|---|
| Identical | 367 |
| Same result, differ only in formatting or a Lab note | 14 |
| SQL Server does not define the result (row order) | 3 |
| Real differences | 26 |

All 26 real differences sit in the 119 extra probe scripts (section 4). The 291 scripts of shipped content (practice answers, options, worked examples, mock-exam queries) had none. Details: [`sqlserver-check-2026-12-14.md`](sqlserver-check-2026-12-14.md).

To rerun it (local only, about 8 minutes, needs a SQL Server instance with Windows authentication):

```
node scripts/mssql-full-check.mjs
```

It builds the library script from `src/data/examPrep/schema.ts`, runs the case list (`tests/helpers/sqlserverCases.ts`) on SQL Server (`scripts/mssql-full-check.ps1`) and on Lab (`tests/sqlserverCheck.test.ts`, skipped unless `MSSQL_CHECK_OUT` is set), and writes the verdict to `docs/sqlserver/full-check-summary.json`.

**Unit and integration tests.** Ten files, `tests/tsql*.test.ts` (script reading, run, write, constraints, identity, databases, triggers, views, course scripts), hold about 280 test cases (counted as `it(` lines). They run the real translator under Pyodide and a real DuckDB-WASM through `tests/helpers/examDb.ts`, the same engine the exam practice page uses in the browser, with only the input and output differing.

## 6. History

All in one week of December 2026 (first commit of the interpreter 2026-12-04):

- 12-04: reader and runner (batches, variables, `PRINT`, procedures, functions, `TRY/CATCH`), then triggers and read-only cursors;
- 12-10: `IDENTITY` and `DBCC CHECKIDENT`, `CREATE / USE / DROP DATABASE`;
- 12-11: `WHILE` limit lowered to 5,000;
- 12-12: DML through views, `INSTEAD OF` triggers on views, `RECURSIVE_TRIGGERS`, trigger trace;
- 12-14: the 410-script comparison with SQL Server 2025.

## 7. Licence and dependencies

Lab's code is Apache-2.0 (`LICENSE`); learning content is CC BY-NC-SA 4.0 (`LICENSE-CONTENT`). Runtime dependencies of the engine:

- [sqlglot](https://github.com/tobymao/sqlglot) 30.23.0 (`SQLGLOT_VERSION` in `src/dialects/tsql.ts`), MIT;
- [DuckDB-WASM](https://github.com/duckdb/duckdb-wasm), MIT (`licenses/duckdb.txt`);
- [Pyodide](https://pyodide.org), which runs sqlglot in the page, MPL-2.0 (`licenses/pyodide-mpl-2.0.txt`).

The interpreter itself has no dependency beyond these.
