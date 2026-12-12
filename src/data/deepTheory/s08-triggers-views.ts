// Go deeper, section 8: triggers continued, cursors and views (lesson 13).
import type { DeepSection } from './types'

export const DEEP_TRIGGERS_VIEWS: DeepSection = {
  sectionId: 'triggers-views',
  hard: true,
  minutes: 24,
  steps: [
    {
      id: 'triggers-views-1-instead-of',
      title: 'INSTEAD OF INSERT: you decide which rows get in',
      hard: true,
      body: [
        'An INSTEAD OF trigger replaces the statement. The INSERT does not happen by itself. `inserted` holds the rows that were offered, and your trigger inserts the ones it likes, changed if you want. Use it to keep only the good rows, to tidy values, or to spread one INSERT over several tables.',
        'If the trigger does not insert anything, nothing is inserted, and no error is shown. The INSERT inside an INSTEAD OF trigger on the same table does not fire the trigger again: it goes straight in.',
        'IDENTITY: the new id has not been made when an INSTEAD OF INSERT trigger runs, so the identity column of `inserted` has no real value yet. Leave that column out of the INSERT inside the trigger and the table numbers the rows. The id is made in the trigger\'s own scope, so the caller\'s `SCOPE_IDENTITY()` does not see it.',
        'If the trigger reports refused rows, report them before you insert the good ones: after the insert, the new rows are in the table and may look like the rows you are checking against.',
      ],
      code: 'CREATE OR ALTER TRIGGER exam.trg_members_tidy ON exam.members INSTEAD OF INSERT\nAS\nBEGIN\n  INSERT INTO exam.members (full_name, email, city, joined_on, referred_by)   -- no member_id\n  SELECT LTRIM(RTRIM(full_name)), LOWER(email), city, joined_on, referred_by FROM inserted;\nEND',
      virtual: [
        { caption: 'inserted: what the INSERT offered', columns: ['full_name', 'email'], rows: [['  Nina Costa ', 'NINA@Mail.PT']] },
        { caption: 'exam.members: what the trigger stored', columns: ['member_id', 'full_name', 'email'], rows: [[12, 'Nina Costa', 'nina@mail.pt']] },
      ],
      example: {
        id: 'dt-triggers-views-instead-of',
        title: 'An INSERT, tidied on the way in',
        sql: "CREATE OR ALTER TRIGGER exam.trg_members_tidy ON exam.members INSTEAD OF INSERT\nAS\nBEGIN\n  INSERT INTO exam.members (full_name, email, city, joined_on, referred_by)\n  SELECT LTRIM(RTRIM(full_name)), LOWER(email), city, joined_on, referred_by FROM inserted;\nEND\nGO\nINSERT INTO exam.members (full_name, email, joined_on) VALUES (N'  Nina Costa ', 'NINA@Mail.PT', '2026-07-01');\nSELECT member_id, full_name, email FROM exam.members WHERE member_id > 11;",
        expect: { rows: [[12, 'Nina Costa', 'nina@mail.pt']] },
        sees: 'The name lost its spaces and the email its capitals, and the id 12 came from IDENTITY: the trigger never named it.',
      },
      mistakes: [
        { text: 'Inserting rows by an INSTEAD OF trigger and naming the IDENTITY column, or reading its value from `inserted`.', taskIds: ['ex8-identity-instead'] },
        { text: 'Reading `@@IDENTITY` for the new id when a trigger inserts into another table with an IDENTITY. It returns the trigger\'s id; `SCOPE_IDENTITY()` returns yours.', taskIds: ['ex8-scope-identity'] },
        { text: 'Counting the refused rows after inserting the good ones, so the new rows are counted as "existing".', taskIds: ['ex7-report-refused'] },
        { text: 'Forgetting the INSERT inside: the statement then silently does nothing.', taskIds: ['ex7-instead-insert', 'ex8-valid-loans', 'ex7-instead-delete', 'ex8-cascade-member'] },
      ],
    },
    {
      id: 'triggers-views-2-old-new',
      title: 'Old against new: join inserted with deleted on the key',
      hard: true,
      body: [
        'To see what an UPDATE changed, join `inserted` (new) to `deleted` (old) on the primary key: `FROM inserted i JOIN deleted d ON d.book_id = i.book_id`. Now each row has both versions side by side, and you can compare, log "old to new", put old values back, or refuse a jump.',
        'Comparing nullable columns needs care. `i.genre <> d.genre` is UNKNOWN when either side is NULL, so a change from NULL to \'Novel\' is not seen. Say it out loud: different, or one NULL and the other not. SQL Server 2022 also has `i.genre IS DISTINCT FROM d.genre`, which does exactly that.',
        'To ask about the row as it was before the update (a returned loan may not be changed), look in `deleted`, not in `inserted`: the update that returns the book has a `returned_at` in `inserted`, and must be allowed.',
      ],
      code: 'WHERE i.genre <> d.genre\n   OR (i.genre IS NULL AND d.genre IS NOT NULL)\n   OR (i.genre IS NOT NULL AND d.genre IS NULL)',
      virtual: [
        { caption: 'deleted (book 10 before)', columns: ['book_id', 'title', 'genre'], rows: [[10, 'Small Engines', null]] },
        { caption: 'inserted (book 10 after)', columns: ['book_id', 'title', 'genre'], rows: [[10, 'Small Engines', 'Novel']] },
      ],
      example: {
        id: 'dt-triggers-views-old-new',
        title: 'A change from NULL, seen by one trigger and missed by the other',
        sql: "CREATE OR ALTER TRIGGER exam.trg_genre_naive ON exam.books AFTER UPDATE\nAS\nBEGIN\n  INSERT INTO exam.log (event, book_id)\n  SELECT 'naive', i.book_id FROM inserted i JOIN deleted d ON d.book_id = i.book_id WHERE i.genre <> d.genre;\nEND\nGO\nCREATE OR ALTER TRIGGER exam.trg_genre_exact ON exam.books AFTER UPDATE\nAS\nBEGIN\n  INSERT INTO exam.log (event, book_id)\n  SELECT 'exact', i.book_id FROM inserted i JOIN deleted d ON d.book_id = i.book_id\n  WHERE i.genre <> d.genre OR (i.genre IS NULL AND d.genre IS NOT NULL) OR (i.genre IS NOT NULL AND d.genre IS NULL);\nEND\nGO\nUPDATE exam.books SET genre = 'Novel' WHERE book_id = 10;\nSELECT event, book_id FROM exam.log;",
        expect: { rows: [['exact', 10]] },
        sees: 'Book 10 had no genre and got one. Only the careful trigger noticed.',
      },
      mistakes: [
        { text: 'Comparing `i.col <> d.col` on a column that can be NULL. The change to or from NULL is lost.', taskIds: ['ex1-not-lisbon'] },
        { text: 'Checking `inserted` when the rule is about the row before the update.', taskIds: ['ex8-lock-returned'] },
        { text: 'Joining `inserted` to `deleted` without the key, so every old row meets every new row.', taskIds: ['ex8-sale-mark', 'ex8-keep-old'] },
      ],
    },
    {
      id: 'triggers-views-3-summary',
      title: 'A summary table must follow all three events',
      hard: true,
      body: [
        'Sometimes a table stores a number that could be computed from another, for speed: the number of books per author. A trigger keeps it in step. The trap: the number changes on INSERT, on DELETE, and on UPDATE too (a book moved to another author changes two numbers). A trigger only on INSERT is wrong the moment someone deletes.',
        'The simple, safe pattern: one trigger for `AFTER INSERT, UPDATE, DELETE`, which finds the authors named in `inserted` and in `deleted` (a UNION) and recounts those authors from the real table. It does not matter which event it was.',
        'The summary table also needs a row for an author with no books yet, or the first INSERT finds nothing to update. Building it with a LEFT JOIN and `COUNT(b.book_id)` gives that author a 0.',
      ],
      code: 'WHERE bc.author_id IN (SELECT author_id FROM inserted UNION SELECT author_id FROM deleted)',
      example: {
        id: 'dt-triggers-views-summary',
        title: 'Books per author, kept by a trigger',
        sql: "CREATE TABLE exam.book_counts (author_id INT NOT NULL PRIMARY KEY, books INT NOT NULL);\nINSERT INTO exam.book_counts (author_id, books)\nSELECT a.author_id, COUNT(b.book_id) FROM exam.authors a LEFT JOIN exam.books b ON b.author_id = a.author_id GROUP BY a.author_id;\nGO\nCREATE OR ALTER TRIGGER exam.trg_books_counts ON exam.books AFTER INSERT, UPDATE, DELETE\nAS\nBEGIN\n  SET NOCOUNT ON;\n  UPDATE bc SET books = (SELECT COUNT(*) FROM exam.books b WHERE b.author_id = bc.author_id)\n  FROM exam.book_counts bc\n  WHERE bc.author_id IN (SELECT author_id FROM inserted UNION SELECT author_id FROM deleted);\nEND\nGO\nINSERT INTO exam.books (title, author_id, pages, price) VALUES (N'Island Notes', 8, 120, 11.00);\nUPDATE exam.books SET author_id = 1 WHERE book_id = 4;\nDELETE FROM exam.books WHERE book_id = 14;\nSELECT author_id, books FROM exam.book_counts WHERE author_id IN (1, 2, 6, 8) ORDER BY author_id;",
        expect: { rows: [[1, 3], [2, 2], [6, 1], [8, 1]] },
        sees: 'Author 8 gained a book (INSERT), author 2 gave one to author 1 (UPDATE: two numbers changed) and author 6 lost one (DELETE). One trigger kept all four numbers right.',
      },
      mistakes: [
        { text: 'Maintaining a summary on INSERT only. DELETE and UPDATE break it.', taskIds: ['ex8-summary-counts'] },
        { text: 'Recounting only the authors in `inserted`, so the old author of a moved book keeps a wrong number.', taskIds: ['ex8-summary-counts'] },
      ],
    },
    {
      id: 'triggers-views-4-zero-nested',
      title: 'Zero rows, nested triggers and recursion',
      hard: true,
      body: [
        'A trigger fires for the statement even if the statement touched no rows: an UPDATE whose WHERE matches nothing still runs its AFTER UPDATE trigger, with empty `inserted` and `deleted`. Open with a guard: `IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;`, so a trigger that reports or writes does nothing when there is nothing to do. (`@@ROWCOUNT = 0` at the top does the same.)',
        'Triggers can start triggers. If the trigger on `reviews` inserts into `log`, and `log` has its own trigger, that one fires too. This is "nested triggers" and it is ON by default, up to 32 levels deep.',
        'A trigger that changes its own table does not fire itself again, unless the database setting `RECURSIVE_TRIGGERS` is ON (the default is OFF). When it is ON, a trigger that always writes a new row loops until SQL Server stops it at 32 levels with an error. The guard is the same: end with a WHERE that finds no row, or check that a value really changed. Lab does not have `RECURSIVE_TRIGGERS ON`: try that part in SQL Server.',
      ],
      example: {
        id: 'dt-triggers-views-zero-rows',
        title: 'A trigger with a guard, fired on nothing and on two rows',
        sql: "CREATE OR ALTER TRIGGER exam.trg_books_rows ON exam.books AFTER UPDATE\nAS\nBEGIN\n  DECLARE @n INT = (SELECT COUNT(*) FROM inserted);\n  PRINT 'fired, rows in inserted: ' + CAST(@n AS VARCHAR(5));\n  IF @n = 0 RETURN;\n  INSERT INTO exam.log (event, book_id) SELECT 'price', book_id FROM inserted;\nEND\nGO\nUPDATE exam.books SET price = price + 1 WHERE book_id = 999;\nUPDATE exam.books SET price = price + 1 WHERE genre = 'Nature';\nSELECT COUNT(*) AS log_rows FROM exam.log;",
        expect: { prints: ['fired, rows in inserted: 0', 'fired, rows in inserted: 2'], rows: [[2]] },
        sees: 'The first UPDATE found no book and the trigger still ran, with 0 rows. The guard stopped it before it wrote. The second UPDATE had 2 rows.',
      },
      mistakes: [
        { text: 'Assuming a trigger only runs when rows changed. It also runs for zero rows; a report such as "Refused: 0" is then wrong.', taskIds: ['ex7-instead-insert', 'ex7-once-per-statement', 'ex7-empty-update'] },
        { text: 'A trigger that writes to its own table without a stop condition. With RECURSIVE_TRIGGERS ON it loops.', taskIds: ['ex8-recursive'] },
        { text: 'Thinking triggers never fire from inside a trigger. With the default settings, they do (nested).', taskIds: ['ex7-nested'] },
      ],
    },
    {
      id: 'triggers-views-5-not-fired',
      title: 'What does not fire a trigger',
      body: [
        '`TRUNCATE TABLE` removes every row without logging each one, so DELETE triggers do not run. If a trigger keeps an audit log of deletes, a TRUNCATE leaves no trace. (A table that another table\'s foreign key points at cannot be truncated at all.)',
        'A disabled trigger does not fire: `DISABLE TRIGGER name ON table`, then `ENABLE TRIGGER` to switch it on again, or `DROP TRIGGER` to remove it. Changes made while it was off are never logged afterwards.',
        'Triggers belong to tables (and views). A statement on a different table fires that table\'s triggers, not this one.',
      ],
      example: {
        id: 'dt-triggers-views-truncate',
        title: 'DELETE is logged, TRUNCATE is not',
        sql: "CREATE OR ALTER TRIGGER exam.trg_reviews_gone ON exam.reviews AFTER DELETE\nAS\nBEGIN\n  INSERT INTO exam.log (event, book_id, member_id) SELECT 'gone', book_id, member_id FROM deleted;\nEND\nGO\nDELETE FROM exam.reviews WHERE book_id = 3;\nTRUNCATE TABLE exam.reviews;\nSELECT (SELECT COUNT(*) FROM exam.log) AS log_rows, (SELECT COUNT(*) FROM exam.reviews) AS reviews_left;",
        expect: { rows: [[2, 0]] },
        sees: 'The DELETE removed 2 reviews and the trigger logged 2. The TRUNCATE removed the other 13 and the log still has only 2 rows.',
      },
      mistakes: [
        { text: 'Relying on a DELETE trigger for an audit and then using TRUNCATE.', taskIds: ['ex6-truncate'] },
        { text: 'Forgetting that a trigger was left disabled, so tests pass while the trigger does nothing.', taskIds: ['ex7-disable'] },
      ],
    },
    {
      id: 'triggers-views-6-cursor',
      title: 'A cursor visits rows one at a time',
      body: [
        'Most SQL works on all rows at once. A cursor is the exception: it walks a result row by row, so you can do something that needs one row at a time, such as calling a procedure for each, or printing one line per row.',
        'The recipe has five parts: `DECLARE c CURSOR FOR SELECT …`; `OPEN c`; `FETCH NEXT FROM c INTO @vars` once; `WHILE @@FETCH_STATUS = 0` with the work and a second FETCH at the end; then `CLOSE c` and `DEALLOCATE c`. `@@FETCH_STATUS` is 0 while the last FETCH found a row.',
        'If a job can be one set-based statement (`UPDATE`, `INSERT … SELECT`), do not use a cursor: it is slower and longer. Add `LOCAL` to the cursor in a trigger or procedure so its name belongs to that code only.',
      ],
      code: 'DECLARE c CURSOR LOCAL FOR SELECT … ;\nOPEN c;\nFETCH NEXT FROM c INTO @a, @b;\nWHILE @@FETCH_STATUS = 0\nBEGIN\n  -- work with @a, @b\n  FETCH NEXT FROM c INTO @a, @b;\nEND\nCLOSE c;\nDEALLOCATE c;',
      example: {
        id: 'dt-triggers-views-cursor',
        title: 'One line per Portuguese author',
        sql: "DECLARE @name NVARCHAR(60), @books INT;\nDECLARE c CURSOR LOCAL FOR\n  SELECT a.full_name, COUNT(b.book_id)\n  FROM exam.authors a LEFT JOIN exam.books b ON b.author_id = a.author_id\n  WHERE a.country = N'Portugal'\n  GROUP BY a.author_id, a.full_name\n  ORDER BY a.author_id;\nOPEN c;\nFETCH NEXT FROM c INTO @name, @books;\nWHILE @@FETCH_STATUS = 0\nBEGIN\n  PRINT @name + ': ' + CAST(@books AS VARCHAR(5)) + ' books';\n  FETCH NEXT FROM c INTO @name, @books;\nEND\nCLOSE c;\nDEALLOCATE c;",
        expect: { prints: ['Clara Mendes: 2 books', 'Tomás Reis: 3 books'] },
        sees: 'Two authors, two lines: the loop ran once for each row of the cursor.',
      },
      mistakes: [
        { text: 'Leaving out the second FETCH inside the loop. `@@FETCH_STATUS` never changes and the loop never ends.', taskIds: ['ex8-report', 'ex7-cursor'] },
        { text: 'A SELECT and a FETCH INTO with different columns or a different order.', taskIds: ['ex8-report'] },
      ],
    },
    {
      id: 'triggers-views-7-views',
      title: 'A view is a saved SELECT; WITH names a step inside one query',
      body: [
        'A view stores no rows, only a query. Every time you select from it, the query runs again, so it always shows the current data. It hides joins behind a name, and it can show a student only some columns. In a view you cannot use `ORDER BY` (unless it has `TOP`), and `CREATE VIEW` must be the first statement of its batch.',
        'A `DELETE` on a view that joins two tables changes only one of them. Writing through a view is limited, and an INSTEAD OF trigger on a view is the usual way around it. Lab does not run those: practise them in SQL Server.',
        '`WITH name AS (SELECT …) SELECT … FROM name` gives a step a name for the length of one statement: the same idea as a view, without saving it. It is often the clearest way to say "first this, then that".',
        'Mind what you do on top of a summary. An average of per-group averages is not the average of the rows, unless every group has the same size: a shelf with 2 books counts as much as a shelf with 5.',
      ],
      code: 'WITH per_shelf AS (\n  SELECT shelf_id, AVG(price) AS avg_price FROM exam.books WHERE shelf_id IS NOT NULL GROUP BY shelf_id\n)\nSELECT AVG(avg_price) FROM per_shelf;   -- an average of averages',
      example: {
        id: 'dt-triggers-views-average',
        title: 'The average of averages is not the average',
        sql: "WITH per_shelf AS (\n  SELECT shelf_id, AVG(price) AS avg_price FROM exam.books WHERE shelf_id IS NOT NULL GROUP BY shelf_id\n)\nSELECT CAST(CAST((SELECT AVG(avg_price) FROM per_shelf) AS DECIMAL(6,2)) AS VARCHAR(10)) AS avg_of_shelf_averages,\n       CAST(CAST((SELECT AVG(price) FROM exam.books WHERE shelf_id IS NOT NULL) AS DECIMAL(6,2)) AS VARCHAR(10)) AS avg_of_books;",
        expect: { rows: [['20.30', '20.19']] },
        sees: 'Two numbers for what sounds like one question. The shelf with 3 books counts as much as the shelf with 4, so the first is off.',
      },
      mistakes: [
        { text: 'Counting books after joining a view to loans: each book repeats once per loan, so the count is too high. Count `DISTINCT`.', taskIds: ['ex8-view-authors'] },
        { text: 'An average of a summary view\'s averages.', taskIds: ['ex8-view-average'] },
        { text: 'Expecting a DELETE on a join view to delete from both tables.', taskIds: ['ex8-view-delete'] },
        { text: 'Putting ORDER BY in a view. It is refused unless the SELECT has TOP.', taskIds: [] },
        { text: 'Starting `WITH` right after another statement without a `;` before it, or using the step name outside the one statement.', taskIds: ['ex8-with'] },
      ],
    },
  ],
}
