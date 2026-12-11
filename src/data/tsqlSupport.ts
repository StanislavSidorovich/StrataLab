// What Lab's T-SQL runs, what runs with a difference from SQL Server, and what is not in Lab yet: one list for every
// place a learner meets it (the T-SQL practice pages, the T-SQL tab's "What works" dialog, About, the link under an
// unsupported statement's error). Checked 2026-12-09 (v0.110.0) by running each item through the real translator and
// interpreter (Pyodide + DuckDB-WASM, as the tests do); the differences were also run on SQL Server 2025. Databases
// added 2026-12-10 (v0.113.0, tests/tsqlDatabases.test.ts).
// Keep an item here only when it is true today: when a gap closes, move it up and say so in ROADMAP.

export type SupportGroup = { id: 'works' | 'differs' | 'not-yet'; title: string; items: string[] }

export const TSQL_SUPPORT: SupportGroup[] = [
  {
    id: 'works',
    title: 'Works',
    items: [
      'SELECT with WHERE, ORDER BY, TOP (also WITH TIES and PERCENT), OFFSET / FETCH, CASE',
      'Joins (INNER, LEFT, RIGHT, FULL), subqueries (also correlated and EXISTS), UNION, EXCEPT, INTERSECT',
      'GROUP BY, HAVING, ROLLUP, window functions (ROW_NUMBER, RANK, OVER), WITH (CTE), PIVOT',
      'Common functions: CAST, CONVERT, ISNULL, COALESCE, IIF, TRY_CAST, DATEADD, DATEDIFF, YEAR, DATENAME, LEN, SUBSTRING, CHARINDEX, STRING_AGG, GETDATE',
      'CREATE, ALTER and DROP for tables, views and indexes; SELECT INTO; #temp tables; computed columns',
      'PRIMARY KEY, FOREIGN KEY, UNIQUE, CHECK, NOT NULL, DEFAULT, IDENTITY (with SET IDENTITY_INSERT and SCOPE_IDENTITY), ON DELETE CASCADE and SET NULL',
      'INSERT, UPDATE, DELETE (also with a JOIN), TRUNCATE',
      'INSERT without a column list into a table with an IDENTITY column, DBCC CHECKIDENT (also RESEED)',
      'BEGIN TRAN, COMMIT, ROLLBACK',
      'CREATE DATABASE, USE, DROP DATABASE, DB_ID and Database.dbo.Table: a script that drops and makes its database starts from a clean slate every time',
      "PowerDesigner's SQL Server scripts, with their if exists (… sysobjects …) drop guards and column descriptions",
      'Variables, IF / ELSE, WHILE, BREAK, CONTINUE, PRINT, @@ROWCOUNT',
      'Stored procedures (parameters, defaults, OUTPUT, RETURN) and functions (scalar and inline table)',
      'TRY / CATCH, THROW, RAISERROR, ERROR_MESSAGE() and ERROR_NUMBER()',
      'Triggers on tables: AFTER (FOR) and INSTEAD OF, for INSERT, UPDATE, DELETE, with inserted, deleted and UPDATE(column)',
      'Read-only cursors: DECLARE, OPEN, FETCH NEXT, @@FETCH_STATUS, CLOSE, DEALLOCATE',
    ],
  },
  {
    id: 'differs',
    title: 'Works with differences',
    items: [
      "Text is compared case-sensitively: 'abc' = 'ABC' and LIKE 'abc%' miss 'ABC' in Lab, match in SQL Server",
      "Trailing spaces count: 'a' = 'a ' is false in Lab, true in SQL Server",
      'VARCHAR(n) length is not checked: Lab stores a longer value, SQL Server refuses it (Msg 2628)',
      'A UNIQUE column takes several NULLs in Lab; SQL Server allows one',
      'Without ORDER BY, rows can come in a different order than in SQL Server',
      'Several SELECTs in one run: the grid shows the last one, a note says how many (SSMS shows each)',
      'An error inside BEGIN TRAN stops the rest of the script; SQL Server goes on unless XACT_ABORT is ON (TRY / CATCH still works)',
      'Error numbers and wording follow SQL Server, without constraint and database names',
      'Integer division (7 / 2 = 3) follows SQL Server, except on columns of inserted and deleted inside a trigger',
      'MERGE runs but fires no triggers',
      'A database is a schema of the one database in your browser: DROP DATABASE of the one in use works (SQL Server refuses it), and a name it does not have can still find a table made outside any database',
      'A FOREIGN KEY or CHECK added with ALTER TABLE after the CREATE TABLE is not checked in a script with IF, variables or triggers (PowerDesigner scripts add their keys this way)',
      'SET IDENTITY_INSERT is not enforced: your own value for an IDENTITY column is kept even when it is OFF (SQL Server: Msg 544)',
      'A function with more than one statement runs on its own (SET @v = dbo.f(1)), not once per row inside a SELECT',
      'SELECT @s = @s + col FROM t keeps only the last row',
      'FORMAT works on dates, not on numbers',
      'Cursors are always STATIC and end with each Run',
      'SET TRANSACTION ISOLATION LEVEL is accepted and changes nothing (one user, no locks)',
    ],
  },
  {
    id: 'not-yet',
    title: 'Not yet',
    items: [
      'Table variables (DECLARE @t TABLE): use a #temp table',
      "Dynamic SQL: EXEC('…'), sp_executesql",
      'CROSS APPLY and OUTER APPLY',
      'Recursive CTEs (a WITH that refers to itself)',
      'The OUTPUT clause (OUTPUT inserted.id)',
      'ON UPDATE CASCADE',
      'System procedures and views: sp_help, sp_rename, sys.tables (INFORMATION_SCHEMA works)',
      'UPDATE, INSERT or DELETE through a view, and triggers on views',
      'DDL triggers, COLUMNS_UPDATED(), TRIGGER_NESTLEVEL()',
      'SCROLL cursors (FETCH PRIOR, LAST) and updatable cursors (WHERE CURRENT OF)',
      'SAVE TRANSACTION (savepoints)',
      'DBCC commands other than CHECKIDENT',
      'Sequences (NEXT VALUE FOR), GOTO, WAITFOR',
      'GRANT, REVOKE, logins and users',
    ],
  },
]

export const TSQL_SUPPORT_TITLE = "What works in Lab's T-SQL"
/** One line under the title, so the closed panel still says the main thing. */
export const TSQL_SUPPORT_SUMMARY = 'Lab runs T-SQL on DuckDB in your browser, not on SQL Server. Most course T-SQL runs; a few things differ or are not in Lab yet.'
export const TSQL_REFERENCE = 'For the exam, SQL Server is the reference. If Lab and SQL Server disagree, tell us:'
export const TSQL_FEEDBACK_URL = 'https://github.com/StanislavSidorovich/StrataLab/issues'
export const TSQL_FEEDBACK_LABEL = 'GitHub issues'
/** Where the practice pages run what: the plain translator in practice cells, the interpreter in a T-SQL tab. */
export const TSQL_WHERE_NOTE = 'Procedures, triggers, cursors and variables run in a T-SQL tab of the workbench and on the Database Development (T-SQL) practice page.'

/** The words of the link under an error Lab gave because it does not run that statement. */
export const UNSUPPORTED_LINK = 'Not supported in Lab yet: see what works'
/** The words of the link under a syntax error that may come from a T-SQL feature Lab lacks. */
export const MAYBE_UNSUPPORTED_LINK = 'If SQL Server runs this, it may not be in Lab yet: see what works'
