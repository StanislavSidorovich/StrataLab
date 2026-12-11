# Exam practice (`#practice=exam`): coverage of DBMS lessons 9–13 (2026-12-11)

NOVA IMS DBMS 2026/2027; the exam is in January, on SQL Server. This table says which course topics have a task on the page.

**Covered** = a task makes the student do it (or decide it, for a pick-one task). **Partly** = a close task, or only a note, example or explanation. **Not** = nothing. A percentage is (covered + half of partly) / all topics of the lesson. The split into topics is ours, so read the numbers as ±5.

| Lesson | Topic area | Covered |
|---|---|---|
| 9 | SELECT, joins, set operations, NULL | **65%** |
| 10 | kinds of JOIN, subqueries, GROUP BY | **65%** |
| 11 | changing data | **77%** |
| 12 | constraints, procedures, triggers | **60%** |
| 13 | triggers, cursors, recursion, views | **65%** |

Sources: lesson 13 from the slides (`Class13-without_solutions.pdf`, text only, solution slides not seen) and the Lab gap run of 2026-12-10. Lessons 9–12 from the slide audit of 2026-12-10, checked against today's task ids; lesson 10 gained COUNT(DISTINCT) through section 8.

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
| Join with a comma in FROM | | not | no task written; Lab runs it |
| UNION / UNION ALL | | not | no task written; Lab runs it |
| INTERSECT | | not | same |
| EXCEPT | | not | same |
| AND before OR | | not | no task written |
| "Both X and Y" (two copies, or INTERSECT) | | not | no task written |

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
| Aggregates | section 4 | covered | SUM and MIN have no task |
| COUNT(*) against COUNT(column) | `ex2-count-loans` | covered | |
| GROUP BY | `ex4-per-genre` | covered | |
| HAVING | `ex4-having` | covered | |
| COUNT(DISTINCT) | `ex8-view-authors` | covered | |
| Subquery or JOIN + DISTINCT | `ex3-in-crime` (explanation) | partly | |
| Subquery in FROM | `ex4-max-tie` (hint), `ex8-with` (as WITH) | partly | |
| Subquery in SELECT | section 6 example | partly | |
| CROSS JOIN | `ex8-with` (solution only) | not | no task about it; Lab runs it |
| RIGHT JOIN | | not | no task written; Lab runs it |
| FULL OUTER JOIN | | not | same |
| ANY | | not | same |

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
| Several rows in VALUES, DEFAULT | `ex6-all-or-nothing` | partly | |
| SET IDENTITY_INSERT | note of section 5 | partly | Lab does not enforce it |
| "Never did X" by double negation | | not | no task written |
| DELETE alias FROM … JOIN | | not | no task written |
| BEGIN TRANSACTION … ROLLBACK | | not | only ROLLBACK in triggers; after an error inside a transaction Lab differs from SQL Server |

## Lesson 12

| Topic | Tasks | Status | Why not |
|---|---|---|---|
| NOT NULL, UNIQUE and NULL | `ex6-unique-null` | covered | |
| CHECK and UNKNOWN | `ex6-check-unknown` | covered | |
| PK / FK refuse a row | `ex6-which-insert` | covered | |
| Delete actions, cascade | `ex6-cascade` | covered | |
| DEFAULT | `ex6-check-unknown` | partly | |
| Writing a constraint (CREATE TABLE, ALTER TABLE ADD) | | not | Lab does not enforce a CHECK or FOREIGN KEY added by ALTER TABLE |
| CREATE TYPE | | not | no task written |
| Variables, IF, WHILE | `ex7-floors` | covered | |
| BREAK / CONTINUE | | not | no task written; Lab runs it |
| Procedure with OUTPUT | `ex7-lend` | covered | |
| Default parameter values | | not | no task written; Lab runs it |
| Scalar function | `ex7-late-days` | covered | |
| Function or procedure | note of section 7 | partly | |
| AFTER INSERT | `ex7-log-insert` | covered | |
| AFTER UPDATE, inserted and deleted | `ex7-log-price` | covered | |
| INSTEAD OF DELETE | `ex7-instead-delete` | covered | |
| INSTEAD OF INSERT | `ex7-instead-insert` | covered | |
| Once per statement | `ex7-once-per-statement` | covered | |
| One variable for many rows (the bug) | `ex7-one-row` | covered | |
| ROLLBACK in a trigger | `ex7-rollback` | covered | |
| A trigger calls a procedure per row | `ex7-cursor` | covered | |
| Reporting refused rows | `ex7-instead-insert`, `ex7-rollback` | partly | |
| Constraint or trigger | | not | no task written |
| DISABLE / ENABLE / DROP TRIGGER | | not | no task written; Lab runs it since today |
| Nested triggers, firing order | | not | `sp_settriggerorder` is not in Lab |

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
| Banks | AFTER UPDATE creating rows in two tables | | partly | `ex7-cursor` and `ex5-scope-identity` practise the parts |
| E3 | Cursor in a procedure with a parameter | `ex8-report` (no parameter) | partly | |
| Recursion, R1, R2 | Recursive triggers | `ex8-recursive` (pick one, OFF) | partly | **Lab not yet:** `RECURSIVE_TRIGGERS ON` |
| Updatable views | Which changes a view allows | `ex8-view-delete` (pick one) | partly | **Lab not yet:** UPDATE / INSERT / DELETE through a view |
| House Rentals ix | A procedure that closes old rows with GETDATE() | | not | the answer would depend on today's date; Lab runs it since today |
| Nested and recursive | TRIGGER_NESTLEVEL(), ALTER DATABASE, sys.databases | | not | **Lab not yet** |
| When the view says no, V1, V2, PromotionSummary | INSTEAD OF trigger on a view | | not | **Lab not yet** (1–2 days of work) |
| Views | WITH ENCRYPTION, SCHEMABINDING | | not | Lab accepts them but protects nothing |

## Lab against SQL Server for lesson 13

Fixed on 2026-12-11: `DATEADD(…, GETDATE())` and `CAST(CAST(GETDATE() AS DATE) AS DATETIME)`; `EXEC proc` without `;` before a SELECT; `DISABLE / ENABLE TRIGGER` on its own, and a later CREATE no longer switches disabled triggers back on; `ALTER VIEW`; WHILE limit raised from 1,000 to 10,000 rounds.

Still different: INSTEAD OF triggers on views; changing data through a view; recursive triggers; text compares are case-sensitive (E3 with `'CAPICUA'`); a trigger cascade inside an explicit transaction; table variables; `GETDATE() + 1`.

Section 8's examples and code tasks gave the same rows and messages in Lab and SQL Server 2025 (SQL Server adds its "Null value is eliminated" warning on `ex8-view-authors`); the claims of its three pick-one tasks were run on SQL Server too.
