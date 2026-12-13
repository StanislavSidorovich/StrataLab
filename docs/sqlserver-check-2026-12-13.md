# SQL Server check of Lab v0.124.0 content, 2026-12-13

Reference: SQL Server 2025 Developer on the owner's PC. Every script ran in its **own fresh database** (library script from
`src/data/examPrep/schema.ts` plus `CREATE SCHEMA exam`), through `scripts/mssql-compare.ps1`; Lab's side is the page's own
engine (`tests/helpers/examDb.ts`). Compared: rows of the last result, PRINT lines, error numbers, and for data-changing tasks the
full tables the task writes (`writes`). Harness notes: `log_id` is not compared (as the page does); DECIMAL and datetime
formatting differs only in how the two harnesses print them.

## 1. The six trigger-trap tasks (v0.123.0)

| id | Lab result | SQL Server result | verdict | fix |
|---|---|---|---|---|
| `ex7-no-before` | pick 2 right: `BEFORE INSERT` refused, INSTEAD OF works | `CREATE TRIGGER … BEFORE INSERT` → **Msg 195, 'BEFORE' is not a recognized trigger** (not a plain syntax error 102); no trigger made (`sys.triggers` count 0). An AFTER trigger sees the new row (25 loans inside it). An INSTEAD OF trigger that leaves out book 2 writes only book 3 (25 loans). Options 1, 3, 4 are wrong as stated | correct option is right, each wrong option fails; wording "A syntax error" was inexact | options now say "An error"; `why` names Msg 195 |
| `ex7-read-only` | pick 3 right: error | `UPDATE inserted …` → **Msg 286** "The logical tables INSERTED and DELETED cannot be updated", in AFTER and in INSTEAD OF triggers, already at CREATE TRIGGER time (not when rows are inserted). The join-to-`exam.books` form works: price 5.00 → 10.00 | correct, wrong options fail | `why` says the error comes when the trigger is created |
| `ex7-empty-update` | log: `2 books`, `3 books` | identical. Without the guard: `2 books`, `0 books`, `3 books` (so the trap is real). `IF @@ROWCOUNT = 0 RETURN;` gives the same two rows as the solution | match | none |
| `ex8-identity-instead` | books 17 (Free Verse, 9.90), 18 (Paid Verse, 12.00) | identical (18 rows). Naming `book_id` in the trigger's INSERT → **Msg 544**, 16 books left, as the `why` says | match | none |
| `ex8-summary-counts` | counts 1:3, 2:3, 3:2, 4:2, 5:3, 6:2, 7:2, 8:1 | identical. INSERT-only trigger gives author 1 = 2 (wrong); recounting only `inserted` gives author 1 = 3 but the old author of the moved book (author 2 = 3) and of the deleted one (author 6 = 2) stay wrong | match | none |
| `ex8-scope-identity` | Nina = member 12, loan 25 for member 12, log row `new / 12` | **differed**: `INSERT INTO exam.members (full_name, joined_on) …` → **Msg 2627**, UNIQUE KEY `UQ_members_email`, duplicate key `<NULL>` (Carla Nunes, member 3, already has a NULL email); nothing inserted, no loan, empty log. Lab lets a second NULL through (known difference, same as `ex5-scope-identity` earlier). With an email: identical to Lab. With `@@IDENTITY` the loan goes to member **1** (the log row's id), as the `why` says | task stood on a Lab-vs-SQL-Server difference | text, solution now give `'nina@mail.pt'`; the test that `@@IDENTITY` fails still holds |

## 2. Go deeper examples (`src/data/deepTheory/`, 46 runnable examples in 48 steps)

All 46 ran on SQL Server, sections 1 to 8. 44 identical, 1 fixed, 1 same text with a different channel.

| example | expected | SQL Server | verdict | fix |
|---|---|---|---|---|
| `dt-select-null-unknown` | rows [[4,5,2,11]] | same | ok |  |
| `dt-select-null-is-null` | rows [[0,2]] | same | ok |  |
| `dt-select-null-not-in` | rows [[0,2]] | same | ok |  |
| `dt-select-null-time` | rows [[3,4]] | same | ok |  |
| `dt-select-null-brackets` | rows [[4,3]] | same | ok |  |
| `dt-select-null-sets` | rows [[13]] | same | ok |  |
| `dt-joins-left` | rows [["Irene Lopes",13],["Irene Lopes",22],["João Faria",null],["Kátia Reis",null]] | same | ok |  |
| `dt-joins-never` | rows [["Cork and Stone"],["The Olive Ledger"]] | same | ok |  |
| `dt-joins-count` | rows [["Irene Lopes",2,2],["João Faria",1,0]] | same | ok |  |
| `dt-joins-on-where` | rows [[11,5]] | same | ok |  |
| `dt-joins-self` | rows [["Bruno Dias","Rita Alves"],["Carla Nunes","Rita Alves"]] | same | ok |  |
| `dt-joins-full` | rows [["C1",null],[null,"Data Without Tears"],[null,"The Olive Ledger"]] | same | ok |  |
| `dt-subqueries-scalar` | rows [[6]] | same | ok |  |
| `dt-subqueries-exists` | rows [["Irene Lopes"],["João Faria"],["Kátia Reis"]] | same | ok |  |
| `dt-subqueries-all` | rows [["The Quiet Lake"]] | same | ok |  |
| `dt-subqueries-every` | rows [["Clara Mendes"],["Hanna Berg"],["Oskar Lind"],["Amara Okafor"],["Daniel Kraus"],["M | same | ok |  |
| `dt-subqueries-ties` | rows [[1,4],[2,4]] | same | ok |  |
| `dt-group-by-collapse` | rows [["Crime",3],["Tech",2]] | same | ok |  |
| `dt-group-by-having` | rows [[1,4],[2,4],[3,3]] | same | ok |  |
| `dt-group-by-nulls` | rows [["Crime",3,2],[null,1,1]] | same | ok |  |
| `dt-group-by-int-avg` | rows [[4,4.5]] | same | ok |  |
| `dt-group-by-max` | rows [[1,4],[2,4]] | same | ok |  |
| `dt-change-insert` | rows [[12,"Nina Costa"]] | **differed**: second NULL email breaks UNIQUE (Msg 2627), result empty | fixed | Fixed: example, snippet and text now give an email (nina@mail.pt) |
| `dt-change-update` | rows [["Northern Gardens","30.90"],["Winter Birds","30.90"]] | same | ok |  |
| `dt-change-delete` | rows [[3,null],[10,null],[19,null]] | same | ok |  |
| `dt-change-transaction` | prints ["inside the transaction: 14","after ROLLBACK: 15"] | same | ok |  |
| `dt-change-copy` | rows [[12]] | same | ok |  |
| `dt-constraints-check` | rows [[16]] | same | ok |  |
| `dt-constraints-check-null` | rows [[20]] | same | ok |  |
| `dt-constraints-cascade` | rows [[0,0]] | same | ok |  |
| `dt-constraints-truncate` | rows [[3]] | same | ok |  |
| `dt-constraints-create` | rows [[1,1,"2026-07-01",1]] | same | ok |  |
| `dt-procedures-function` | rows [[2,4],[5,12],[15,7]] | same | ok |  |
| `dt-procedures-try-catch` | prints ["Caught error 547","The batch goes on"] | same | ok |  |
| `dt-procedures-first-trigger` | rows [["gone",3,3],["gone",6,3]] | same | ok |  |
| `dt-procedures-inserted-deleted` | rows [["insert","inserted 1, deleted 0"],["update","inserted 1, deleted 1"],["delete","ins | same | ok |  |
| `dt-procedures-one-row` | rows [[3,1]] | same | ok |  |
| `dt-procedures-update-col` | rows [["naive",2]] | same | ok |  |
| `dt-procedures-rollback` | rows [[15]] | Match. Lab lists the two error texts under PRINT lines; SQL Server shows them as Msg 50000 and Msg 3609 in Messages, same texts, nothing printed after, 15 reviews | ok | none |
| `dt-triggers-views-instead-of` | rows [[12,"Nina Costa","nina@mail.pt"]] | same | ok |  |
| `dt-triggers-views-old-new` | rows [["exact",10]] | same | ok |  |
| `dt-triggers-views-summary` | rows [[1,3],[2,2],[6,1],[8,1]] | same | ok |  |
| `dt-triggers-views-zero-rows` | rows [[2]] | same | ok |  |
| `dt-triggers-views-truncate` | rows [[2,0]] | same | ok |  |
| `dt-triggers-views-cursor` | prints ["Clara Mendes: 2 books","Tomás Reis: 3 books"] | same | ok |  |
| `dt-triggers-views-average` | rows [["20.30","20.19"]] | same | ok |  |

Notes on the examples: SQL Server returns `SCOPE_IDENTITY()` as `numeric(38,0)`; Lab shows `12`, the harness printed `"12"`, same value.
In `dt-procedures-rollback` the page's `prints` holds "No one-star reviews." and Msg 3609's text; on SQL Server those are error
messages (RAISERROR severity 16 and the abort), no PRINT output at all. What the student reads in Messages is the same.
Edge cases: each script ran from a fresh database (no leftovers between tasks); the failed INSERT in `ex8-identity-instead` (Msg 544) leaves the table unchanged; the server's collation is `SQL_Latin1_General_CP1_CI_AS` (case-insensitive) and every example matched on it; the PRINT lines of the trigger examples in section 8 came in the order Lab shows.

## 3. Result

Data fixed: `ex8-scope-identity` (task text and solution), `dt-change-insert` (example, code snippet and body text of step
`change-1-insert`), wording of `ex7-no-before` / `ex7-read-only`. No engine change needed: the one engine difference found
(second NULL under UNIQUE) was already in the ROADMAP list. Unit 2549 (2502 passed, 47 skipped as before), `npm run build` green.

Not checked here (outside this task): the other 100 tasks' solutions on SQL Server. Only five other places insert a member
(`ex5-*`) and they all give an email.
