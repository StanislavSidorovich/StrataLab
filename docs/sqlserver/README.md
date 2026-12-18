# The Lab library on your own SQL Server

Quaera Lab's exam practice page (https://lab.quaera.app/#practice=exam) works on a small made-up library: shelves,
authors, books, members, loans, reviews and an empty log. `library-sqlserver.sql` builds the very same database in SQL
Server, so you can run any Lab task in SSMS and see what the real engine says.

## Open it in SSMS

1. Open SQL Server Management Studio and connect to your server (a local Developer or Express edition is fine;
   SQL Server 2016 or newer).
2. File → Open → File, choose `library-sqlserver.sql`.
3. Press **F5** (Execute).

The script creates a database called `exam` if it is not there yet and builds the library in its schema `dbo`, loading
every table and row. Nothing outside `exam` is touched. At the end it shows a small table of row
counts; they should read shelves 5, authors 8, books 16, members 11, loans 24, reviews 15, log 0, the same as Lab.

Running the script again is safe. It first removes the library's own tables (their triggers with them) and any procedures,
functions and views you made in `dbo`, then builds everything fresh. That is your "Restore tables" button. No schema is
dropped. If you already had a database called `exam`, do not keep your own procedures, functions or views in its `dbo`.

## What you get

| Table | Rows | Notes |
|---|---|---|
| `dbo.shelves` | 5 | label is UNIQUE |
| `dbo.authors` | 8 | one author has no country |
| `dbo.books` | 16 | IDENTITY id; CHECK on pages and price; some NULL genre, year or shelf |
| `dbo.members` | 11 | IDENTITY id; email UNIQUE (Carla Nunes has no email); `referred_by` names another member |
| `dbo.loans` | 24 | ON DELETE CASCADE from books, ON DELETE SET NULL from members; loan 22 has its dates the wrong way round, loan 24 has no member |
| `dbo.reviews` | 15 | key is (member, book); stars 1 to 5 |
| `dbo.log` | 0 | empty; the trigger tasks write here |

The script is generated from Lab's own source (`src/data/examPrep/schema.ts`) by `scripts/make-library-sql.mjs`, so it
always matches what Lab runs. The file is saved as UTF-8 with a byte-order mark so SSMS shows names such as Tomás and
Lucía correctly.

## Try any Lab task

1. On the Lab page, open a task and copy its solution (or your own answer).
2. In SSMS, open a new query window, make sure the database box shows `exam` (or type `USE exam;` first).
3. Paste and press F5. The grid shows the result, the **Messages** tab shows PRINT lines, "(n rows affected)" and errors
   with their Msg number, which is what Lab shows too.
4. After a task that changes data, run `library-sqlserver.sql` again to get the original rows back.

Tips: the tables are in `dbo`, so `books` and `dbo.books` both work, as in Lab. A task that creates a trigger or procedure can only be created
once; the restore script removes it. Lab runs the case-insensitive comparison SQL Server uses by default
(`SQL_Latin1_General_CP1_CI_AS`); if your server was installed with another collation, text comparisons may differ.

How closely Lab agrees with SQL Server, task by task: see `docs/sqlserver-check-2026-12-14.md`.
