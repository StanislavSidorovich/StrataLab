# Exam practice (`#practice=exam`): coverage of DBMS lessons 9–13 (2026-12-11)

NOVA IMS DBMS 2026/2027; the exam is in January, on SQL Server. This table says which course topics have a task on the page.

**Covered** = a task makes the student do it (or decide it, for a pick-one task). **Partly** = a close task, or only a note, example or explanation. **Not** = nothing. A percentage is (covered + half of partly) / all topics of the lesson. The split into topics is ours, so read the numbers as ±5. 100% means every topic in our list has at least one task, not that one task is enough practice.

| Lesson | Topic area | Covered |
|---|---|---|
| 9 | SELECT, joins, set operations, NULL | **100%** |
| 10 | kinds of JOIN, subqueries, GROUP BY | **100%** |
| 11 | changing data | **100%** |
| 12 | constraints, procedures, triggers | **96%** |
| 13 | triggers, cursors, recursion, views | **90%** |

Sources: lesson 13 from the slides (`Class13-without_solutions.pdf`, text only, solution slides not seen) and the Lab gap run of 2026-12-10. Lessons 9–12 from the slide audit of 2026-12-10, checked against today's task ids; lesson 10 gained COUNT(DISTINCT) through section 8. Later the same day tasks were added for the gaps of lessons 9–12; the new answers gave the same rows and messages in Lab and SQL Server 2025.

The same numbers per section of the page are in the data (`coverage` on each section, `src/data/examPrep/`). Sections are cut by topic, not by lesson, so their percentages differ from the table above.

## Lesson 9

| Topic | Tasks | Status | Why not |
|---|---|---|---|
| SELECT, WHERE, AND / OR / NOT | `ex1-overdue` | covered | |
| Column and table aliases | `ex2-referrer` | covered | |
| LIKE | `ex1-like` | covered | |
| Integer division, CAST | `ex4-avg-int`, `ex4-where-having` | covered | |
| DISTINCT | `ex1-fix-distinct` | covered | |
| IS NULL / IS NOT NULL | `ex1-no-city` | covered | |
| ORDER BY two keys, DESC | `ex3-above-avg` | covered | |
| JOIN … ON over three tables | `ex2-june` | covered | |
| Self join | `ex2-referrer` | covered | |
| NULL and three-valued logic | `ex1-not-lisbon` | covered | |
| Delete order under foreign keys | `ex5-delete-member` | covered | |
| Join with a comma in FROM | `ex2-comma` | covered | |
| UNION / UNION ALL | `ex1-union`, example `ex-sel-union` | covered | |
| INTERSECT | `ex1-intersect` | covered | |
| EXCEPT | `ex1-except` | covered | |
| AND before OR | `ex1-and-or` | covered | |
| "Both X and Y" (two copies, or INTERSECT) | `ex2-both` | covered | |

## Lesson 10

| Topic | Tasks | Status | Why not |
|---|---|---|---|
| INNER JOIN of several tables | `ex2-june`, `ex2-book-shelf` | covered | |
| LEFT JOIN | `ex2-fix-left-join` | covered | |
| "Never": LEFT JOIN + IS NULL | `ex2-never-lent` | covered | |
| Condition in ON or WHERE | `ex2-on-where` | covered | |
| IN | `ex3-in-crime` | covered | |
| NOT IN with NULL | `ex1-not-in-null` | covered | |
| EXISTS / NOT EXISTS | `ex3-no-review`, `ex3-japan` | covered | |
| ALL | `ex3-all` | covered | |
| Aggregates | section 4, `ex4-sum-min` | covered | |
| COUNT(*) against COUNT(column) | `ex2-count-loans` | covered | |
| GROUP BY | `ex4-per-genre` | covered | |
| HAVING | `ex4-having` | covered | |
| COUNT(DISTINCT) | `ex8-view-authors` | covered | |
| Subquery or JOIN + DISTINCT | `ex3-join-or-in` | covered | |
| Subquery in FROM | `ex3-in-from` | covered | |
| Subquery in SELECT | `ex3-in-select` | covered | |
| CROSS JOIN | `ex2-cross` | covered | |
| RIGHT JOIN | `ex2-right` | covered | |
| FULL OUTER JOIN | `ex2-full` | covered | |
| ANY | `ex3-any` | covered | |

## Lesson 11

| Topic | Tasks | Status | Why not |
|---|---|---|---|
| Maximum with ties, without TOP | `ex4-max-tie` | covered | |
| TOP WITH TIES | `ex3-ties` | covered | |
| INSERT … VALUES | `ex5-new-member` | covered | |
| INSERT … SELECT | `ex7-log-insert` | covered | |
| No hard-coded ids | `ex5-subquery-values` | covered | |
| SCOPE_IDENTITY() | `ex5-scope-identity` | covered | |
| SELECT … INTO | `ex5-archive` | covered | |
| DELETE with a subquery | `ex5-not-in-delete` | covered | |
| Children first, then parents | `ex5-delete-member` | covered | |
| ON DELETE CASCADE / SET NULL | `ex6-cascade`, `ex6-which-delete` | covered | |
| DELETE or TRUNCATE | `ex6-truncate` | covered | |
| UPDATE with CASE | `ex5-case` | covered | |
| UPDATE … FROM with a JOIN | `ex5-update-join` | covered | |
| Several columns at once | `ex5-swap` | covered | |
| DATEADD | `ex5-update-join` | covered | |
| A statement is all or nothing | `ex6-all-or-nothing` | covered | |
| NOT IN with NULL in DELETE | `ex5-not-in-delete` | covered | |
| Several rows in VALUES, DEFAULT | `ex5-two-rows` | covered | |
| SET IDENTITY_INSERT | `ex5-identity-insert` (pick one) | covered | Lab does not require it |
| "Never did X" by double negation | `ex3-every` | covered | |
| DELETE alias FROM … JOIN | `ex5-delete-join` | covered | |
| BEGIN TRANSACTION … ROLLBACK | `ex5-transaction` | covered | After an error inside a transaction Lab differs from SQL Server |

## Lesson 12

| Topic | Tasks | Status | Why not |
|---|---|---|---|
| NOT NULL, UNIQUE and NULL | `ex6-unique-null` | covered | |
| CHECK and UNKNOWN | `ex6-check-unknown` | covered | |
| PK / FK refuse a row | `ex6-which-insert` | covered | |
| Delete actions, cascade | `ex6-cascade` | covered | |
| DEFAULT | `ex6-create-table`, `ex6-alter` | covered | |
| Writing constraints in CREATE TABLE | `ex6-create-table` | covered | |
| ALTER TABLE ADD CONSTRAINT | `ex6-alter` (UNIQUE, DEFAULT) | partly | **Lab not yet:** a CHECK or FOREIGN KEY added this way is not enforced |
| CREATE TYPE | `ex6-type` | covered | **Lab not yet:** NOT NULL written on the type is ignored, and a variable cannot have the type |
| Variables, IF, WHILE | `ex7-floors` | covered | |
| BREAK / CONTINUE | `ex7-break` | covered | |
| Procedure with OUTPUT | `ex7-lend` | covered | |
| Default parameter values | `ex7-default-param` | covered | |
| Scalar function | `ex7-late-days` | covered | |
| Function or procedure | `ex7-which-one` (pick one) | covered | |
| AFTER INSERT | `ex7-log-insert` | covered | |
| AFTER UPDATE, inserted and deleted | `ex7-log-price` | covered | |
| INSTEAD OF DELETE | `ex7-instead-delete` | covered | |
| INSTEAD OF INSERT | `ex7-instead-insert` | covered | |
| Once per statement | `ex7-once-per-statement` | covered | |
| One variable for many rows (the bug) | `ex7-one-row` | covered | |
| ROLLBACK in a trigger | `ex7-rollback` | covered | |
| A trigger calls a procedure per row | `ex7-cursor` | covered | |
| Reporting refused rows | `ex7-report-refused`, `ex7-instead-insert` | covered | |
| Constraint or trigger | `ex7-constraint-or-trigger` (pick one) | covered | |
| DISABLE / ENABLE / DROP TRIGGER | `ex7-disable` | covered | |
| Nested triggers | `ex7-nested` (pick one) | covered | |
| Firing order, `sp_settriggerorder` | `ex7-nested` (explanation only) | partly | **Lab not yet:** triggers fire in the order they were made |
| No BEFORE trigger in SQL Server | `ex7-no-before` (pick one) | covered | |
| `inserted` and `deleted` are read-only | `ex7-read-only` (pick one) | covered | Lab's error text differs from Msg 286; the task does not show it |
| A trigger that runs on zero rows | `ex7-empty-update`, `ex7-instead-insert` | covered | |
| Find the bug in given trigger and procedure code | `ex7-fix-one-row`, `ex7-fix-deleted`, `ex7-fix-output` (Fix the trigger / call), `ex7-fix-if-null`, `ex7-fix-return-check`, `ex7-fix-return-log`, `ex7-fix-no-rollback`, `ex7-fix-output-null` | covered | First three added 2026-12-14, each checked on SQL Server 2025; the other five are the Fix pack (`research/exam-bank/out/fix-pack-check.sql`) |
| Find the bug in a given query (NULL, dates, joins, ties, aggregates, data changes) | `ex1-fix-day`, `ex1-fix-union`, `ex2-fix-join-key`, `ex2-fix-count-star`, `ex3-fix-not-in`, `ex3-fix-top-ties`, `ex4-fix-sum-null`, `ex4-fix-avg`, `ex5-fix-return`, `ex5-fix-insert-select`, `ex6-fix-delete-order` | covered | Fix pack: one plausible mistake per task, the expected rows shown |
| Hands-on `inserted` / `deleted` / OUTPUT | Try it blocks under the Triggers and Stored procedures notes (`try-trg-*`, `try-proc-output`) | covered | Run in the topic card, 9 scripts checked on SQL Server 2025 |

## Lesson 13

| Slides | Topic | Tasks | Status | Why not |
|---|---|---|---|---|
| Example 1, House Rentals viii | Cascade by hand, INSTEAD OF DELETE | `ex8-cascade-member`, `ex7-instead-delete` | covered | Inside BEGIN TRANSACTION this fails in Lab (a DuckDB limit); run it without |
| Example 2, House Rentals i, iii, iv | Insert only the valid rows, report the rest | `ex8-valid-loans`, `ex7-instead-insert` | covered | |
| Example 3, House Rentals ii, vi | A change here updates another table | `ex8-sale-mark` | covered | |
| Example 5 | A trigger calls a procedure per row | `ex7-cursor` | covered | |
| House Rentals vii | Forbid a change with ROLLBACK | `ex8-lock-returned`, `ex7-rollback` | covered | |
| E1 | Before and after: keep the old value | `ex8-keep-old`, `ex7-log-price` | covered | |
| The cursor recipe, E2 | Cursor in a procedure | `ex8-report`, `ex7-cursor` | covered | |
| Views | CREATE / ALTER VIEW | `ex8-view-authors`, example `ex-view-open-loans` | covered | |
| WITH | Local views (CTE), one using another | `ex8-with` | covered | |
| Views V2 | Rewrite a query on a view | `ex8-view-average` | covered | |
| Example 4 | A procedure that generates dated rows in a loop | `ex7-floors` (WHILE only) | partly | no task with DATEADD in a loop |
| House Rentals v | Only some columns may change, `UPDATE(col)` | `ex7-log-price` (`UPDATE(price)`) | partly | no task that blocks by column |
| Go deeper, section 8 | IDENTITY inside an INSTEAD OF INSERT trigger | `ex8-identity-instead` | covered | Lab's error for a named identity column differs from SQL Server's Msg 544; the task compares tables, not the message |
| Go deeper, section 8 | A summary table kept on INSERT, UPDATE and DELETE | `ex8-summary-counts` | covered | |
| Go deeper, section 5 and 8 | `SCOPE_IDENTITY()` against `@@IDENTITY` when a trigger inserts elsewhere | `ex8-scope-identity` | covered | Same in Lab and SQL Server (`@@IDENTITY` gives the log's id) |
| Banks | AFTER UPDATE creating rows in two tables | | partly | `ex7-cursor` and `ex5-scope-identity` practise the parts |
| E3 | Cursor in a procedure with a parameter | `ex8-report` (no parameter) | partly | |
| Recursion, R1, R2 | Recursive triggers | `ex8-recursive` (pick one, OFF), `ex8-recursive-on` | covered | Lab runs `RECURSIVE_TRIGGERS ON` / `OFF`, 32 levels, Msg 217 (v0.121.0) |
| Updatable views | Which changes a view allows | `ex8-view-delete` (pick one), `ex8-view-update` | covered | UPDATE / INSERT / DELETE through a view of one table, Msgs 4403 / 4405 / 4406 otherwise (v0.121.0); a join view is refused for UPDATE |
| House Rentals ix | A procedure that closes old rows with GETDATE() | | not | the answer would depend on today's date; Lab runs it since today |
| Nested and recursive | TRIGGER_NESTLEVEL(), ALTER DATABASE, sys.databases | `ex8-recursive-on` | covered | `TRIGGER_NESTLEVEL()` without an argument, `ALTER DATABASE … SET RECURSIVE_TRIGGERS`, `sys.databases.is_recursive_triggers_on` |
| When the view says no, V1, V2, PromotionSummary | INSTEAD OF trigger on a view | `ex8-view-instead` | covered | INSERT / UPDATE / DELETE; AFTER on a view is Msg 8197 |
| Views | WITH ENCRYPTION, SCHEMABINDING | | not | Lab accepts them but protects nothing |

## Lab not yet, lessons 9–12

- `ALTER TABLE … ADD` a CHECK or FOREIGN KEY: accepted, not enforced.
- `CREATE TYPE … NOT NULL`: the NOT NULL is ignored; `DECLARE @x` of a user type fails.
- `sp_settriggerorder`: changes nothing; triggers fire in the order they were made.
- An error inside a transaction: Lab rolls it back, SQL Server keeps it open.
- An INSERT into an IDENTITY column works without `SET IDENTITY_INSERT ON`.
- A UNIQUE column takes a second NULL; SQL Server refuses it (`ex6-unique-null` says so).

## Lab against SQL Server for lesson 13

Fixed on 2026-12-11: `DATEADD(…, GETDATE())` and `CAST(CAST(GETDATE() AS DATE) AS DATETIME)`; `EXEC proc` without `;` before a SELECT; `DISABLE / ENABLE TRIGGER` on its own, and a later CREATE no longer switches disabled triggers back on; `ALTER VIEW`; WHILE limit raised from 1,000 to 5,000 rounds.

Fixed in v0.121.0 (checked against SQL Server 2025, scratch database): changing data through a view, INSTEAD OF triggers on views, recursive and nested triggers (limit 32, Msg 217), text compares ignore case in the T-SQL tab and on the exam page (`=`, `<>`, IN, JOIN, GROUP BY, DISTINCT, ORDER BY, UNION, LIKE, CHARINDEX; a UNIQUE column refuses `'ANA'` after `'Ana'`).

Still different: `'a ' = 'a'` is false in Lab (true in SQL Server); `COUNT(DISTINCT)`, REPLACE and PATINDEX stay case-sensitive; a `COLLATE …_CS_AS` column is ignored; UPDATE and INSERT through a join view are refused; WITH CHECK OPTION is not enforced; ON DELETE CASCADE does not run for a DELETE through a view; a trigger cascade inside an explicit transaction; table variables; `GETDATE() + 1`.

Section 8's examples and code tasks gave the same rows and messages in Lab and SQL Server 2025 (SQL Server adds its "Null value is eliminated" warning on `ex8-view-authors`); the claims of its three pick-one tasks were run on SQL Server too. The six tasks added in v0.123.0 (`ex7-no-before`, `ex7-read-only`, `ex7-empty-update`, `ex8-identity-instead`, `ex8-summary-counts`, `ex8-scope-identity`) are verified in Lab only: not yet run on SQL Server.
