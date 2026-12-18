# Exam practice: difficulty levels (2026-12-11)

For review: the level of each of the 132 tasks on `#practice=exam`. To change one, edit `level` / `trap` on the task in `src/data/examPrep/`.

## The rule

- **Basic**: one idea, close to the section's worked example or note.
- **Core**: two or more ideas together, or several tables, with no trap. Using `inserted` / `deleted` is Core by itself.
- **Exam+**: the answer a student would write first gives a wrong result or an error (`= NULL`, COUNT(*) after a LEFT JOIN, an inner join that drops the zeros, integer division, a trigger that assumes one row, ROLLBACK, how often a trigger fires).
- A section's first task is never Exam+.

These are judgements by this rule, not measured: compare later with first-try solve rates.

## Count per section

| Section | Basic | Core | Exam+ | All |
|---|---|---|---|---|
| 0. The library and first queries | 5 | 1 | 0 | 6 |
| 1. Selection and NULL | 6 | 3 | 5 | 14 |
| 2. JOINs | 2 | 7 | 5 | 14 |
| 3. Subqueries | 3 | 6 | 5 | 14 |
| 4. GROUP BY and HAVING | 2 | 4 | 4 | 10 |
| 5. INSERT, UPDATE and DELETE | 2 | 7 | 6 | 15 |
| 6. Constraints | 2 | 6 | 3 | 11 |
| 7. Procedures and triggers | 3 | 14 | 13 | 30 |
| 8. Triggers, cursors and views | 2 | 9 | 7 | 18 |
| **Total** | **27** (20%) | **57** (43%) | **48** (36%) | **132** |

## 0. The library and first queries

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex0-columns` | Titles and prices | Basic |  | one idea (columns and AS), like the example |
| `ex0-novels` | Cheap novels | Basic |  | one idea (WHERE with AND), like the example |
| `ex0-fix-pages` | Fix the query: more than 300 pages | Basic |  | one idea (> against >=), two books sit on the boundary |
| `ex0-or` | Nature or Tech | Basic |  | one idea (OR), like the example |
| `ex0-top-cheap` | The five cheapest books | Basic |  | one idea (TOP after ORDER BY), like the example |
| `ex0-top-ties` | The three dearest, ties included | Core | | two ideas together: DESC and WITH TIES |

## 1. Selection and NULL

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex1-fix-distinct` | Fix the query: each city once | Basic |  | one idea (DISTINCT), like the example |
| `ex1-and-or` | Cheap Crime or History | Basic |  | one idea (brackets), the example shows it |
| `ex1-no-city` | Members with no city | Exam+ | = NULL finds nothing | obvious `city = NULL` returns no rows |
| `ex1-not-lisbon` | Everyone outside Lisbon | Exam+ | <> drops the NULL cities | obvious `<>` loses the members with no city |
| `ex1-city-unknown` | A city for everyone | Basic |  | one idea (COALESCE), like the example |
| `ex1-like` | Second letter a | Basic |  | one idea (LIKE), like the example |
| `ex1-not-in-null` | Members who brought nobody | Exam+ | a NULL in a NOT IN list | obvious NOT IN returns nothing |
| `ex1-march` | Loans in March | Exam+ | the last day has a time too | obvious BETWEEN misses the evening of 31 March |
| `ex1-overdue` | Overdue on 30 June | Core |  | two conditions together |
| `ex1-union` | Every place we know | Core |  | two ideas (UNION, NULL filter), two tables |
| `ex1-intersect` | Lent in April and in June | Core |  | two ideas (INTERSECT, date ranges) |
| `ex1-except` | Lent but never reviewed | Basic |  | one idea, the note shows this very query |
| `ex1-fix-day` | Fix the query: loans made on 10 June | Exam+ | a date also has a time | obvious `= '2026-06-10'` finds nothing, the loans have a time of day |
| `ex1-fix-union` | Fix the query: books to check, each once | Basic | | one idea (UNION against UNION ALL), the note shows both |

## 2. JOINs

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex2-june` | Who borrowed what in June | Core |  | three tables and a date filter |
| `ex2-comma` | A join written with a comma | Core |  | two tables, join and filter in one WHERE |
| `ex2-fix-left-join` | Fix the query: the member with no loans | Exam+ | an inner join drops the zeros | obvious JOIN loses the member with no loans |
| `ex2-count-loans` | Loans per member, zeros included | Exam+ | COUNT(*) counts the NULL row | obvious COUNT(*) gives 1 instead of 0 |
| `ex2-never-lent` | Books nobody borrowed | Core |  | two ideas (LEFT JOIN, IS NULL) |
| `ex2-referrer` | Who brought whom | Basic |  | one idea (self join), the note shows the join |
| `ex2-both` | Borrowed both books | Exam+ | one loan row cannot be both books | obvious `book_id = 1 AND book_id = 7` returns nothing |
| `ex2-on-where` | June loans, every member | Exam+ | WHERE can undo a LEFT JOIN | obvious WHERE on the date drops members |
| `ex2-book-shelf` | Books with author and shelf | Core |  | three tables, two kinds of join; the question asks to keep all books |
| `ex2-right` | Books per shelf, with RIGHT JOIN | Core |  | two ideas (RIGHT JOIN, count with zeros), taught just before |
| `ex2-full` | Books and shelves that do not meet | Basic |  | the worked example is almost the answer |
| `ex2-cross` | Every shelf with every genre | Core |  | CROSS JOIN with a subquery |
| `ex2-fix-join-key` | Fix the query: who has the books that are out | Core | | three tables; the third ON compares the wrong columns |
| `ex2-fix-count-star` | Fix the query: books per shelf | Exam+ | COUNT(*) counts the NULL row | obvious COUNT(*) gives 1 for the empty shelf |

## 3. Subqueries

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex3-above-avg` | Dearer than average | Basic |  | one scalar subquery, like the example |
| `ex3-in-crime` | Crime reviewers | Core |  | IN subquery with a join, three tables |
| `ex3-join-or-in` | Three of these agree | Core |  | comparing a join with IN and EXISTS |
| `ex3-no-review` | Members who never reviewed | Basic |  | one idea (NOT EXISTS), the note shows this condition |
| `ex3-japan` | Lent books from Japan | Core |  | two ideas (IN, EXISTS), three tables |
| `ex3-every` | Authors whose every book was lent | Exam+ | "every" takes two NOT EXISTS | obvious EXISTS answers "at least one" |
| `ex3-all` | The longest book | Basic |  | one idea (ALL), like the example |
| `ex3-correlated` | The dearest book of each genre | Core |  | two ideas (correlated subquery, MAX) |
| `ex3-any` | Longer than some novel | Core |  | two ideas (ANY, filter on genre) |
| `ex3-in-select` | A count without GROUP BY | Core |  | correlated subquery in SELECT, two tables |
| `ex3-in-from` | How many members have how many loans | Exam+ | an inner join loses the zeros | obvious JOIN inside drops the members with 0 loans |
| `ex3-ties` | The busiest borrowers | Exam+ | TOP (1) hides a tie | obvious TOP (1) returns one of two leaders |
| `ex3-fix-not-in` | Fix the query: members who never borrowed | Exam+ | NOT IN meets a NULL | obvious NOT IN returns nothing, loan 24 has no member |
| `ex3-fix-top-ties` | Fix the query: the dearest Nature books | Exam+ | TOP (1) hides a tie | obvious TOP (1) shows one of two books at the same price |

## 4. GROUP BY and HAVING

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex4-fix-group-by` | Fix the query: members per city | Basic |  | one idea (GROUP BY), like the example |
| `ex4-per-genre` | Books per genre | Core |  | grouping with a NULL group, two sort keys |
| `ex4-sum-min` | Pages and the cheapest book | Core |  | two aggregates and a filter |
| `ex4-fix-having` | Fix the query: authors with 3 books or more | Basic |  | one idea (HAVING), like the example |
| `ex4-having` | Frequent borrowers | Core |  | three ideas (JOIN, GROUP BY, HAVING), no trap |
| `ex4-avg-int` | An average of whole numbers | Exam+ | AVG of an INT cuts the decimals | obvious answer 4.5 is wrong: SQL Server gives 4 |
| `ex4-where-having` | Recent ratings | Exam+ | AVG of an INT cuts the decimals | obvious AVG(stars) gives whole numbers |
| `ex4-max-tie` | The busiest borrowers, without TOP | Core |  | three ideas (JOIN, HAVING, ALL), no trap |
| `ex4-fix-sum-null` | Fix the query: pages lent per member | Exam+ | SUM of no rows is NULL | obvious SUM gives NULL, not 0, for a member with no loans |
| `ex4-fix-avg` | Fix the query: average stars per book | Exam+ | AVG of an INT cuts the decimals | obvious AVG(stars) gives 3 for 3.5 |

## 5. INSERT, UPDATE and DELETE

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex5-new-member` | A new member | Basic |  | one INSERT, like the example |
| `ex5-two-rows` | Two members in one INSERT | Basic |  | one INSERT with two rows |
| `ex5-identity-insert` | An id of your own | Exam+ | IDENTITY refuses your own id | obvious answer "id 20" is wrong: the INSERT fails |
| `ex5-subquery-values` | A book without the author id | Core |  | two ideas (INSERT, subquery) |
| `ex5-scope-identity` | A member and their first loan | Core |  | two INSERTs linked by SCOPE_IDENTITY() |
| `ex5-case` | New prices | Exam+ | a CASE with no ELSE gives NULL | obvious CASE without ELSE fails on NOT NULL |
| `ex5-update-join` | A week more for Porto | Core |  | UPDATE with a join, two tables |
| `ex5-swap` | Two dates the wrong way round | Core |  | swapping two columns in one SET |
| `ex5-delete-member` | A member leaves | Exam+ | foreign keys: the order matters | obvious DELETE of the member is refused |
| `ex5-delete-join` | DELETE with a JOIN | Core |  | DELETE with a join, two tables |
| `ex5-archive` | Archive old loans | Core |  | two ideas (SELECT INTO, DELETE) |
| `ex5-not-in-delete` | Members who never borrowed | Exam+ | a NULL in a NOT IN list | obvious NOT IN deletes nobody |
| `ex5-transaction` | Undo one change, keep another | Core |  | three ideas (transaction, variable, PRINT), no trap |
| `ex5-fix-return` | Fix the query: one loan comes back | Exam+ | a book has many loans | obvious `WHERE book_id = 8` also changes another member's loan |
| `ex5-fix-insert-select` | Fix the script: loans still out, copied to the log | Exam+ | INSERT … SELECT goes by position | the swapped ids give no error |

## 6. Constraints

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex6-which-insert` | Which review gets in | Core |  | several constraints together |
| `ex6-all-or-nothing` | All or nothing | Basic |  | one idea, the example shows it |
| `ex6-check-unknown` | CHECK and NULL | Exam+ | CHECK lets a NULL through | obvious answer "NULL is refused" is wrong |
| `ex6-cascade` | Deleting a book | Basic |  | one idea (CASCADE), the note and example say it |
| `ex6-which-delete` | Which DELETE goes through | Core |  | key actions across several tables |
| `ex6-truncate` | DELETE or TRUNCATE | Exam+ | TRUNCATE restarts the IDENTITY | obvious answer "25, as after DELETE" is wrong |
| `ex6-unique-null` | UNIQUE and NULL | Exam+ | UNIQUE allows only one NULL | obvious answer "NULLs never clash" is wrong |
| `ex6-create-table` | A table for reservations | Core |  | many constraints in one table, no trap |
| `ex6-alter` | Add constraints to a table | Core |  | two constraints added to one table |
| `ex6-type` | A type for emails | Core |  | type, table and INSERT SELECT, no trap |
| `ex6-fix-delete-order` | Fix the script: remove an author and her books | Core | | two ideas (foreign key, order of the DELETEs); the error message names the problem |

## 7. Procedures and triggers

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex7-floors` | Shelves per floor | Core |  | loop, IF and text conversion |
| `ex7-break` | The first three novels | Core |  | loop with CONTINUE and BREAK |
| `ex7-lend` | A procedure that lends a book | Core |  | procedure with a check, OUTPUT and RETURN |
| `ex7-default-param` | A parameter with a default | Exam+ | city = NULL counts nobody | obvious `city = @city` counts 0 with no city given |
| `ex7-late-days` | Days late, as a function | Core |  | function with DATEDIFF and CASE |
| `ex7-which-one` | Function or procedure? | Basic |  | one idea (what a function cannot do) |
| `ex7-try` | Catch a broken rule | Basic |  | one idea (TRY/CATCH), like the example |
| `ex7-log-insert` | Log every new loan | Core |  | simple trigger reading inserted |
| `ex7-log-price` | Log price changes, old and new | Exam+ | UPDATE(price) is not "it changed" | obvious UPDATE(price) alone logs unchanged prices |
| `ex7-instead-delete` | Delete an author and their books | Core |  | INSTEAD OF DELETE, two steps |
| `ex7-instead-insert` | Keep the good reviews | Core |  | INSTEAD OF INSERT with a count |
| `ex7-report-refused` | Say which rows were refused | Exam+ | report before you insert | inserting first makes the new rows look refused |
| `ex7-cursor` | Fine late returns, one loan at a time | Core |  | procedure, cursor and trigger, no trap |
| `ex7-once-per-statement` | How often does it fire? | Exam+ | once per statement, not per row | obvious answer "three times" is wrong |
| `ex7-one-row` | A trigger that assumes one row | Exam+ | a variable keeps only one row | the trigger assumes one row in inserted |
| `ex7-rollback` | ROLLBACK inside a trigger | Exam+ | ROLLBACK also stops the batch | obvious answer "the PRINT still runs" is wrong |
| `ex7-constraint-or-trigger` | Constraint or trigger? | Basic |  | one idea (what a CHECK can see) |
| `ex7-disable` | Off, on, gone | Core |  | trigger switched off, on and dropped |
| `ex7-nested` | A trigger fires a trigger | Core |  | one trigger firing another, with the default setting |
| `ex7-no-before` | BEFORE INSERT in SQL Server | Exam+ | SQL Server has no BEFORE trigger | obvious `BEFORE INSERT` is a syntax error |
| `ex7-read-only` | Changing inserted | Exam+ | inserted and deleted are read-only | obvious `UPDATE inserted` is refused |
| `ex7-empty-update` | One line per UPDATE, none for nothing | Exam+ | it also runs when no row changed | obvious trigger logs `0 books` for an UPDATE that changed nothing |
| `ex7-fix-one-row` | Fix the trigger: three reviews, one log row | Core |  | one known bug to find (one row read into variables), the fix is the pattern of the note |
| `ex7-fix-deleted` | Fix the trigger: it logs nothing | Core |  | one known bug (`deleted` on INSERT), the fix is one word |
| `ex7-fix-output` | Fix the call: the answer does not come back | Core |  | one known bug (OUTPUT missing at the call), the procedure is given |
| `ex7-fix-if-null` | Fix the script: the IF that never says "no fine" | Exam+ | = NULL in an IF | obvious `@fine = NULL` takes the ELSE branch, no error |
| `ex7-fix-return-check` | Fix the procedure: return a loan that is not open | Core | | two ideas (IF NOT EXISTS, RETURN); the missing check is visible in Messages |
| `ex7-fix-return-log` | Fix the trigger: only a return is a return | Exam+ | an UPDATE is not always a return | obvious `inserted` alone also logs a fine on a loan returned long ago |
| `ex7-fix-no-rollback` | Fix the trigger: the fourth loan stays | Exam+ | RAISERROR does not undo | obvious RAISERROR leaves the loan in the table |
| `ex7-fix-output-null` | Fix the procedure: a member with no loans | Exam+ | SUM of no rows is NULL | obvious SUM into the OUTPUT parameter gives NULL |

## 8. Triggers, cursors and views

| Task | Title | Level | Trap shown to students | Why this level |
|---|---|---|---|---|
| `ex8-valid-loans` | Lend only books that are in | Core |  | INSTEAD OF INSERT with a count |
| `ex8-sale-mark` | Mark the author when a price drops | Core |  | inserted joined to deleted, updates another table |
| `ex8-keep-old` | No price may jump | Core |  | inserted joined to deleted, puts old values back |
| `ex8-cascade-member` | A member leaves with everything | Core |  | INSTEAD OF DELETE across three tables |
| `ex8-lock-returned` | A returned loan is closed | Exam+ | check the row as it was before | obvious check of inserted refuses the return itself |
| `ex8-report` | One line per author | Core |  | cursor with two counts and an IF, no trap |
| `ex8-view-authors` | A summary per author, as a view | Exam+ | the joins repeat the books | obvious COUNT counts a book once per loan |
| `ex8-with` | Above the average, with WITH | Core |  | two WITH steps; the question gives the decimal AVG |
| `ex8-view-average` | An average from a summary view | Exam+ | an average of averages is wrong | obvious AVG weighs shelves, not books |
| `ex8-view-delete` | DELETE on a view of two tables | Basic |  | one idea (a DELETE changes one table) |
| `ex8-recursive` | A trigger that inserts into its own table | Basic |  | one idea, the question states the setting |
| `ex8-view-update` | Change a view, not the table | Core |  | two ideas (view, UPDATE through it), one base table |
| `ex8-view-instead` | An INSTEAD OF trigger on a join view | Core |  | view of three tables plus INSTEAD OF DELETE across them, no trap |
| `ex8-recursive-on` | A recursive trigger with the setting ON | Exam+ | a trigger also runs on 0 rows | obvious trigger never stops (Msg 217) |
| `ex8-identity-instead` | No free books, and the ids stay automatic | Exam+ | leave the IDENTITY column out | obvious INSERT from `inserted` names `book_id` and fails |
| `ex8-summary-counts` | A summary that follows every change | Exam+ | INSERT alone is not enough | obvious AFTER INSERT trigger goes wrong at the first UPDATE or DELETE |
| `ex8-scope-identity` | The new id, with a trigger in the way | Exam+ | @@IDENTITY sees the trigger's id | obvious `@@IDENTITY` gives the log's id, not the member's |
| `ex8-fix-instead` | Fix the trigger: new members vanish | Core |  | one known bug (INSTEAD OF without its own INSERT), plus trimming and lower case |
