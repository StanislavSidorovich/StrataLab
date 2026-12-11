# Exam practice: difficulty levels (2026-12-11)

For review: the level of each of the 97 tasks on `#practice=exam`. To change one, edit `level` / `trap` on the task in `src/data/examPrep/`.

## The rule

- **Basic**: one idea, one table, close to the section's worked example.
- **Core**: two ideas together (JOIN + GROUP BY) or 2-3 tables.
- **Exam+**: a trap, or three ideas. A trap is something the question does not spell out, where a natural answer is wrong: NULL, repeated rows from a join, integer division, ROLLBACK in a trigger, inserted / deleted, trigger firing, IDENTITY (and a few of the same kind: ties, a date with a time). ORDER BY and the choice of columns do not count as ideas.

These are judgements by this rule, not measured: compare later with first-try solve rates.

## Count per section

| Section | Basic | Core | Exam+ | All |
|---|---|---|---|---|
| 1. Selection and NULL | 4 | 4 | 4 | 12 |
| 2. JOINs | 0 | 4 | 8 | 12 |
| 3. Subqueries | 2 | 6 | 4 | 12 |
| 4. GROUP BY and HAVING | 1 | 2 | 5 | 8 |
| 5. INSERT, UPDATE and DELETE | 3 | 4 | 6 | 13 |
| 6. Constraints | 1 | 4 | 5 | 10 |
| 7. Procedures and triggers | 2 | 1 | 16 | 19 |
| 8. Triggers, cursors and views | 0 | 1 | 10 | 11 |
| **Total** | **13** | **26** | **58** | **97** |

## 1. Selection and NULL

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex1-fix-distinct` | Fix the query: each city once | Basic |  | one idea (DISTINCT), one table, like the example |
| `ex1-and-or` | Cheap Crime or History | Basic |  | one idea (brackets), one table, like the example |
| `ex1-no-city` | Members with no city | Exam+ | = NULL finds nothing | NULL: the natural `city = NULL` runs and returns no rows |
| `ex1-not-lisbon` | Everyone outside Lisbon | Exam+ | <> drops the NULL cities | NULL: a "not equal" filter loses unknown rows |
| `ex1-city-unknown` | A city for everyone | Basic |  | one idea (COALESCE), one table, like the example |
| `ex1-like` | Second letter a | Basic |  | one idea (LIKE), one table, like the example |
| `ex1-not-in-null` | Members who brought nobody | Exam+ | a NULL in a NOT IN list | NULL: one NULL empties the whole NOT IN result |
| `ex1-march` | Loans in March | Exam+ | the last day has a time too | trap: BETWEEN on a DATETIME misses the evening of 31 March |
| `ex1-overdue` | Overdue on 30 June | Core |  | two conditions together (not returned, past due) |
| `ex1-union` | Every place we know | Core |  | two ideas (UNION, NULL filter), two tables |
| `ex1-intersect` | Lent in April and in June | Core |  | two ideas (INTERSECT, date ranges) |
| `ex1-except` | Lent but never reviewed | Core |  | set operator over two tables, direction matters |

## 2. JOINs

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex2-june` | Who borrowed what in June | Core |  | three tables joined, plus a date filter |
| `ex2-comma` | A join written with a comma | Core |  | two tables: join and filter in one WHERE |
| `ex2-fix-left-join` | Fix the query: the member with no loans | Exam+ | an inner join drops the zeros | NULL: a member with no loans disappears without an error |
| `ex2-count-loans` | Loans per member, zeros included | Exam+ | COUNT(*) counts the NULL row | NULL: after a LEFT JOIN, COUNT(*) gives 1 instead of 0 |
| `ex2-never-lent` | Books nobody borrowed | Exam+ | look for the NULLs of a LEFT JOIN | NULL: an inner join gives an empty answer |
| `ex2-referrer` | Who brought whom | Core |  | self join: one table read twice |
| `ex2-both` | Borrowed both books | Exam+ | one loan row cannot be both books | join duplicates, and WHERE with AND returns nothing |
| `ex2-on-where` | June loans, every member | Exam+ | WHERE can undo a LEFT JOIN | NULL: a WHERE on the right table drops the unmatched rows |
| `ex2-book-shelf` | Books with author and shelf | Exam+ | some books have a NULL shelf | NULL key: an inner join silently loses two books |
| `ex2-right` | Books per shelf, with RIGHT JOIN | Exam+ | COUNT(*) gives an empty shelf 1 | NULL, and three ideas (RIGHT JOIN, COUNT, GROUP BY) |
| `ex2-full` | Books and shelves that do not meet | Core |  | two tables, FULL OUTER JOIN plus IS NULL, like the example |
| `ex2-cross` | Every shelf with every genre | Exam+ | three steps: list, pair, filter | three ideas (DISTINCT subquery, CROSS JOIN, filters) |

## 3. Subqueries

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex3-above-avg` | Dearer than average | Basic |  | one scalar subquery, one table, like the example |
| `ex3-in-crime` | Crime reviewers | Core |  | IN subquery with a join, three tables |
| `ex3-join-or-in` | Three of these agree | Exam+ | a join repeats rows | duplicates from a join |
| `ex3-no-review` | Members who never reviewed | Core |  | correlated NOT EXISTS, two tables |
| `ex3-japan` | Lent books from Japan | Core |  | two ideas (IN, EXISTS), three tables |
| `ex3-every` | Authors whose every book was lent | Exam+ | "every" takes two NOT EXISTS | three ideas, and an author with no books passes by accident |
| `ex3-all` | The longest book | Basic |  | one idea (ALL), one table, like the example |
| `ex3-correlated` | The dearest book of each genre | Core |  | two ideas (correlated subquery, MAX) |
| `ex3-any` | Longer than some novel | Core |  | two ideas (ANY, filter on genre) |
| `ex3-in-select` | A count without GROUP BY | Core |  | correlated subquery in SELECT, two tables |
| `ex3-in-from` | How many members have how many loans | Exam+ | group twice, and keep the zeros | three ideas (LEFT JOIN, subquery in FROM, GROUP BY) |
| `ex3-ties` | The busiest borrowers | Exam+ | TOP (1) hides a tie | trap: the query looks right until two rows tie |

## 4. GROUP BY and HAVING

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex4-fix-group-by` | Fix the query: members per city | Basic |  | one idea (GROUP BY), one table, like the example |
| `ex4-per-genre` | Books per genre | Exam+ | COUNT(genre) skips the NULLs | NULL: the group without a genre counts 0 |
| `ex4-sum-min` | Pages and the cheapest book | Core |  | two aggregates and a NULL filter the question names |
| `ex4-fix-having` | Fix the query: authors with 3 books or more | Core |  | two tables, WHERE against HAVING |
| `ex4-having` | Frequent borrowers | Exam+ | join, count, then HAVING | three ideas (JOIN, GROUP BY, HAVING) |
| `ex4-avg-int` | An average of whole numbers | Exam+ | AVG of an INT cuts the decimals | integer division |
| `ex4-where-having` | Recent ratings | Exam+ | AVG of an INT cuts the decimals | integer division, and three ideas (WHERE, GROUP BY, HAVING) |
| `ex4-max-tie` | The busiest borrowers, without TOP | Exam+ | keep every member tied for first | three ideas (JOIN, HAVING, subquery) and ties |

## 5. INSERT, UPDATE and DELETE

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex5-new-member` | A new member | Basic |  | one INSERT, one table; the question says to leave the id out |
| `ex5-two-rows` | Two members in one INSERT | Basic |  | one INSERT, one table |
| `ex5-identity-insert` | An id of your own | Exam+ | IDENTITY refuses your own id | IDENTITY |
| `ex5-subquery-values` | A book without the author id | Core |  | two ideas (INSERT, subquery), two tables |
| `ex5-scope-identity` | A member and their first loan | Exam+ | the new IDENTITY id, not a guess | IDENTITY |
| `ex5-case` | New prices | Exam+ | a CASE with no ELSE gives NULL | NULL: every other book would get no price |
| `ex5-update-join` | A week more for Porto | Core |  | UPDATE with a join, two tables |
| `ex5-swap` | Two dates the wrong way round | Basic |  | one UPDATE, one table |
| `ex5-delete-member` | A member leaves | Exam+ | foreign keys: the order matters | three tables; the wrong order half-deletes |
| `ex5-delete-join` | DELETE with a JOIN | Core |  | DELETE with a join, two tables |
| `ex5-archive` | Archive old loans | Core |  | two ideas (SELECT INTO, DELETE) |
| `ex5-not-in-delete` | Members who never borrowed | Exam+ | a NULL in a NOT IN list | NULL: the DELETE removes nothing and says nothing |
| `ex5-transaction` | Undo one change, keep another | Exam+ | what ROLLBACK undoes, and what not | three ideas (transaction, variable, PRINT) |

## 6. Constraints

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex6-which-insert` | Which review gets in | Core |  | several constraints of one table together |
| `ex6-all-or-nothing` | All or nothing | Basic |  | one idea (a statement is all or nothing) |
| `ex6-check-unknown` | CHECK and NULL | Exam+ | CHECK lets a NULL through | NULL |
| `ex6-cascade` | Deleting a book | Core |  | one DELETE across three tables |
| `ex6-which-delete` | Which DELETE goes through | Core |  | foreign key actions across several tables |
| `ex6-truncate` | DELETE or TRUNCATE | Exam+ | TRUNCATE restarts the IDENTITY | IDENTITY |
| `ex6-unique-null` | UNIQUE and NULL | Exam+ | UNIQUE allows only one NULL | NULL |
| `ex6-create-table` | A table for reservations | Exam+ | six rules in one table | more than three ideas (IDENTITY, keys, CHECK, DEFAULT, UNIQUE) |
| `ex6-alter` | Add constraints to a table | Core |  | two ideas (UNIQUE, DEFAULT) on one table |
| `ex6-type` | A type for emails | Exam+ | a type, a table, and no NULL emails | three ideas (type, CREATE TABLE, INSERT SELECT) |

## 7. Procedures and triggers

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex7-floors` | Shelves per floor | Exam+ | a loop, an IF and text conversion | three ideas (WHILE, IF, CAST into PRINT) |
| `ex7-break` | The first three novels | Exam+ | move on before you CONTINUE | three ideas (WHILE, CONTINUE, BREAK); the loop can hang |
| `ex7-lend` | A procedure that lends a book | Exam+ | set the OUTPUT on both paths | IDENTITY, and three ideas (procedure, EXISTS, OUTPUT) |
| `ex7-default-param` | A parameter with a default | Exam+ | city = NULL counts nobody | NULL |
| `ex7-late-days` | Days late, as a function | Exam+ | early is 0, still out is NULL | NULL, and three ideas (function, DATEDIFF, CASE) |
| `ex7-which-one` | Function or procedure? | Basic |  | one idea (what a function cannot do) |
| `ex7-try` | Catch a broken rule | Core |  | two ideas (TRY/CATCH, error number) |
| `ex7-log-insert` | Log every new loan | Exam+ | inserted can hold many rows | inserted/deleted |
| `ex7-log-price` | Log price changes, old and new | Exam+ | UPDATE(price) is not "it changed" | inserted/deleted |
| `ex7-instead-delete` | Delete an author and their books | Exam+ | the trigger must delete the rows | inserted/deleted, INSTEAD OF |
| `ex7-instead-insert` | Keep the good reviews | Exam+ | inserted may hold many rows, or none | inserted/deleted |
| `ex7-report-refused` | Say which rows were refused | Exam+ | report before you insert | inserted/deleted, and a cursor |
| `ex7-cursor` | Fine late returns, one loan at a time | Exam+ | a procedure, a cursor and a trigger | inserted/deleted, three ideas |
| `ex7-once-per-statement` | How often does it fire? | Exam+ | once per statement, not per row | trigger firing |
| `ex7-one-row` | A trigger that assumes one row | Exam+ | a variable keeps only one row | inserted/deleted |
| `ex7-rollback` | ROLLBACK inside a trigger | Exam+ | ROLLBACK also stops the batch | ROLLBACK in a trigger |
| `ex7-constraint-or-trigger` | Constraint or trigger? | Basic |  | one idea (what a CHECK can see) |
| `ex7-disable` | Off, on, gone | Exam+ | which INSERT does the trigger see? | inserted, and three ideas (disable, enable, drop) |
| `ex7-nested` | A trigger fires a trigger | Exam+ | one trigger can fire another | trigger firing |

## 8. Triggers, cursors and views

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex8-valid-loans` | Lend only books that are in | Exam+ | count the bad rows before inserting | inserted, INSTEAD OF |
| `ex8-sale-mark` | Mark the author when a price drops | Exam+ | compare inserted with deleted | inserted/deleted |
| `ex8-keep-old` | No price may jump | Exam+ | several rows, old prices in deleted | inserted/deleted |
| `ex8-cascade-member` | A member leaves with everything | Exam+ | INSTEAD OF: delete in the right order | inserted/deleted, three tables |
| `ex8-lock-returned` | A returned loan is closed | Exam+ | ROLLBACK undoes every row | ROLLBACK in a trigger |
| `ex8-report` | One line per author | Exam+ | a cursor, two counts and an IF | three ideas |
| `ex8-view-authors` | A summary per author, as a view | Exam+ | the joins repeat the books | duplicates from a join, and NULL |
| `ex8-with` | Above the average, with WITH | Exam+ | AVG of whole numbers is cut | integer division, three ideas |
| `ex8-view-average` | An average from a summary view | Exam+ | an average of averages is wrong | trap: the obvious AVG weighs shelves, not books |
| `ex8-view-delete` | DELETE on a view of two tables | Core |  | two ideas (view, which table a DELETE changes) |
| `ex8-recursive` | A trigger that inserts into its own table | Exam+ | does a trigger fire itself? | trigger firing |
