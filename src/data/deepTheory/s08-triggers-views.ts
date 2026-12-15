// Go deeper, section 8: INSTEAD OF triggers, comparing old and new, what does not fire a trigger, recursion, summaries,
// cursors and views (lesson 13). Code is shown with a note beside each line (src/core/annotated.ts).
import { annotate } from '../../core/annotated'
import type { DeepSection } from './types'

const TIDY = annotate([
  ['CREATE OR ALTER TRIGGER exam.trg_members_tidy ON exam.members INSTEAD OF INSERT', 'It replaces every `INSERT` into `exam.members`.'],
  ['AS', null],
  ['BEGIN', null],
  ['  INSERT INTO exam.members (full_name, email, city, joined_on, referred_by)', 'The real insert, done by the trigger. `member_id` is left out: the table numbers the row.'],
  ['  SELECT LTRIM(RTRIM(full_name)), LOWER(email), city, joined_on, referred_by FROM inserted;', 'Tidy the values on the way: no spaces around the name, a lower case email.'],
  ['END', 'Without that insert, nothing would be stored and no error shown.'],
  ['GO', null],
  ["INSERT INTO exam.members (full_name, email, joined_on) VALUES (N'  Nina Costa ', 'NINA@Mail.PT', '2026-07-01');", 'The messy row you write.'],
  ['SELECT member_id, full_name, email FROM exam.members WHERE member_id > 11;', 'What was stored.'],
])

const OLDNEW_NAIVE = annotate([
  ['CREATE OR ALTER TRIGGER exam.trg_genre_naive ON exam.books AFTER UPDATE', 'The naive trigger.'],
  ['AS', null],
  ['BEGIN', null],
  ['  INSERT INTO exam.log (event, book_id)', null],
  ["  SELECT 'naive', i.book_id FROM inserted i JOIN deleted d ON d.book_id = i.book_id WHERE i.genre <> d.genre;", 'NULL <> \'Novel\' is UNKNOWN, so a change from NULL is not seen.'],
  ['END', null],
  ['GO', null],
  ['CREATE OR ALTER TRIGGER exam.trg_genre_exact ON exam.books AFTER UPDATE', 'The careful trigger.'],
  ['AS', null],
  ['BEGIN', null],
  ['  INSERT INTO exam.log (event, book_id)', null],
  ["  SELECT 'exact', i.book_id FROM inserted i JOIN deleted d ON d.book_id = i.book_id", 'Pair old and new by the key.'],
  ['  WHERE i.genre <> d.genre OR (i.genre IS NULL AND d.genre IS NOT NULL) OR (i.genre IS NOT NULL AND d.genre IS NULL);', 'Different, or one side NULL and the other not.'],
  ['END', null],
  ['GO', null],
  ["UPDATE exam.books SET genre = 'Novel' WHERE book_id = 10;", 'Book 10 had no genre.'],
  ['SELECT event, book_id FROM exam.log;', 'Only the careful trigger wrote a row.'],
])

const TRUNC = annotate([
  ['CREATE OR ALTER TRIGGER exam.trg_reviews_gone ON exam.reviews AFTER DELETE', 'Logs each deleted review.'],
  ['AS', null],
  ['BEGIN', null],
  ["  INSERT INTO exam.log (event, book_id, member_id) SELECT 'gone', book_id, member_id FROM deleted;", null],
  ['END', null],
  ['GO', null],
  ['DELETE FROM exam.reviews WHERE book_id = 3;', 'A `DELETE` fires the trigger: 2 reviews, 2 log rows.'],
  ['TRUNCATE TABLE exam.reviews;', 'Removes the other 13 rows without firing any `DELETE` trigger.'],
  ['SELECT (SELECT COUNT(*) FROM exam.log) AS log_rows, (SELECT COUNT(*) FROM exam.reviews) AS reviews_left;', 'The log still has only 2 rows.'],
])

const ZERO = annotate([
  ['CREATE OR ALTER TRIGGER exam.trg_books_rows ON exam.books AFTER UPDATE', null],
  ['AS', null],
  ['BEGIN', null],
  ['  DECLARE @n INT = (SELECT COUNT(*) FROM inserted);', 'How many rows did the statement touch?'],
  ["  PRINT 'fired, rows in inserted: ' + CAST(@n AS VARCHAR(5));", 'Show it, so you can see the trigger ran.'],
  ['  IF @n = 0 RETURN;', 'The guard: with nothing to do, stop before writing anything.'],
  ["  INSERT INTO exam.log (event, book_id) SELECT 'price', book_id FROM inserted;", 'Only reached when there are rows.'],
  ['END', null],
  ['GO', null],
  ['UPDATE exam.books SET price = price + 1 WHERE book_id = 999;', 'No book 999: zero rows. The trigger still fires.'],
  ["UPDATE exam.books SET price = price + 1 WHERE genre = 'Nature';", 'Two books: the trigger fires once, with two rows.'],
  ['SELECT COUNT(*) AS log_rows FROM exam.log;', null],
])

const SUMMARY = annotate([
  ['CREATE TABLE exam.book_counts (author_id INT NOT NULL PRIMARY KEY, books INT NOT NULL);', 'The summary table: one row per author.'],
  ['INSERT INTO exam.book_counts (author_id, books)', null],
  ['SELECT a.author_id, COUNT(b.book_id) FROM exam.authors a LEFT JOIN exam.books b ON b.author_id = a.author_id GROUP BY a.author_id;', '`LEFT JOIN` and `COUNT(b.book_id)` give an author with no books a 0, not a missing row.'],
  ['GO', null],
  ['CREATE OR ALTER TRIGGER exam.trg_books_counts ON exam.books AFTER INSERT, UPDATE, DELETE', 'One trigger for all three events.'],
  ['AS', null],
  ['BEGIN', null],
  ['  SET NOCOUNT ON;', 'Keep the "rows affected" message of this write away from the caller.'],
  ['  UPDATE bc SET books = (SELECT COUNT(*) FROM exam.books b WHERE b.author_id = bc.author_id)', 'Recount from the real table. It does not matter which event it was.'],
  ['  FROM exam.book_counts bc', null],
  ['  WHERE bc.author_id IN (SELECT author_id FROM inserted UNION SELECT author_id FROM deleted);', 'Only the authors that appear in either table: after a move, both the old and the new author.'],
  ['END', null],
  ['GO', null],
  ["INSERT INTO exam.books (title, author_id, pages, price) VALUES (N'Island Notes', 8, 120, 11.00);", 'Author 8 gets a book.'],
  ['UPDATE exam.books SET author_id = 1 WHERE book_id = 4;', 'A book moves from author 2 to author 1: two numbers change.'],
  ['DELETE FROM exam.books WHERE book_id = 14;', 'Author 6 loses a book.'],
  ['SELECT author_id, books FROM exam.book_counts WHERE author_id IN (1, 2, 6, 8) ORDER BY author_id;', null],
])

const CURSOR_SKELETON = annotate([
  ['DECLARE c CURSOR LOCAL FOR SELECT … ;', 'Name the query to walk. `LOCAL` keeps the name private to this code.'],
  ['OPEN c;', 'Run the query.'],
  ['FETCH NEXT FROM c INTO @a, @b;', 'Read the first row into variables.'],
  ['WHILE @@FETCH_STATUS = 0', '0 means the last `FETCH` found a row.'],
  ['BEGIN', null],
  ['  -- work with @a, @b', 'One row at a time.'],
  ['  FETCH NEXT FROM c INTO @a, @b;', 'Read the next row. Without this line the loop never ends.'],
  ['END', null],
  ['CLOSE c;', 'Let go of the rows.'],
  ['DEALLOCATE c;', 'Remove the cursor.'],
])

const CURSOR = annotate([
  ['DECLARE @name NVARCHAR(60), @books INT;', 'One variable for each column of the cursor, in the same order.'],
  ['DECLARE c CURSOR LOCAL FOR', null],
  ['  SELECT a.full_name, COUNT(b.book_id)', null],
  ['  FROM exam.authors a LEFT JOIN exam.books b ON b.author_id = a.author_id', null],
  ["  WHERE a.country = N'Portugal'", null],
  ['  GROUP BY a.author_id, a.full_name', null],
  ['  ORDER BY a.author_id;', null],
  ['OPEN c;', null],
  ['FETCH NEXT FROM c INTO @name, @books;', 'The first row.'],
  ['WHILE @@FETCH_STATUS = 0', null],
  ['BEGIN', null],
  ["  PRINT @name + ': ' + CAST(@books AS VARCHAR(5)) + ' books';", 'One line per row.'],
  ['  FETCH NEXT FROM c INTO @name, @books;', 'The next row.'],
  ['END', null],
  ['CLOSE c;', null],
  ['DEALLOCATE c;', null],
])

const VIEW_BASIC = annotate([
  ['CREATE OR ALTER VIEW exam.v_cheap AS', 'Save a name for a query. No rows are stored.'],
  ['SELECT book_id, title, price FROM exam.books WHERE price < 20;', 'No `ORDER BY` here: a view may not sort.'],
  ['GO', '`CREATE VIEW` must be the first statement of its batch.'],
  ['SELECT book_id, title FROM exam.v_cheap WHERE book_id <= 8 ORDER BY title;', 'Use it like a table: filter and sort here, when you read it.'],
])

const AVG = annotate([
  ['WITH per_shelf AS (', '`WITH` names a step for this one statement.'],
  ['  SELECT shelf_id, AVG(price) AS avg_price FROM exam.books WHERE shelf_id IS NOT NULL GROUP BY shelf_id', 'One average per shelf.'],
  [')', null],
  ['SELECT CAST(CAST((SELECT AVG(avg_price) FROM per_shelf) AS DECIMAL(6,2)) AS VARCHAR(10)) AS avg_of_shelf_averages,', 'The average of the shelf averages.'],
  ['       CAST(CAST((SELECT AVG(price) FROM exam.books WHERE shelf_id IS NOT NULL) AS DECIMAL(6,2)) AS VARCHAR(10)) AS avg_of_books;', 'The average of the books themselves.'],
])

export const DEEP_TRIGGERS_VIEWS: DeepSection = {
  sectionId: 'triggers-views',
  hard: true,
  minutes: 30,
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
      flow: {
        caption: 'What happens when you INSERT into a table that has an INSTEAD OF INSERT trigger',
        steps: [
          { title: 'You run the INSERT', text: 'The rows you offered are held in `inserted`. Nothing is in the table yet.' },
          { title: 'The trigger runs instead', text: 'The original INSERT does not happen. Only the trigger body runs.' },
          { title: 'The trigger inserts what it likes', text: 'Its own INSERT writes the good rows, tidied if you want. It does not fire the trigger again.' },
          { title: 'Constraints are checked', text: 'For the rows the trigger inserted, as for any INSERT.' },
        ],
      },
      virtual: [
        { caption: 'inserted: what the INSERT offered', columns: ['full_name', 'email'], rows: [['  Nina Costa ', 'NINA@Mail.PT']] },
        { caption: 'exam.members: what the trigger stored', columns: ['member_id', 'full_name', 'email'], rows: [[12, 'Nina Costa', 'nina@mail.pt']] },
      ],
      example: {
        id: 'dt-triggers-views-instead-of',
        title: 'An INSERT, tidied on the way in',
        sql: TIDY.code,
        notes: TIDY.notes,
        expect: { rows: [[12, 'Nina Costa', 'nina@mail.pt']] },
        sees: 'The name lost its spaces and the email its capitals, and the id 12 came from IDENTITY: the trigger never named it.',
      },
      quizzes: [
        {
          kind: 'bug',
          ask: 'A student ported a MySQL trigger that trims the name before an insert. What goes wrong in SQL Server?',
          code: annotate([
            ['CREATE TRIGGER exam.trg_trim ON exam.members', null],
            ['BEFORE INSERT', 'There is no `BEFORE` trigger here.'],
            ['AS', null],
            ['BEGIN', null],
            ['  UPDATE inserted SET full_name = LTRIM(RTRIM(full_name));', '`inserted` is read-only.'],
            ['END', null],
          ]).code,
          answer: [
            'Two errors. SQL Server has no `BEFORE`: use `INSTEAD OF INSERT`. And `inserted` and `deleted` cannot be updated (Msg 286).',
            'The way out: inside an `INSTEAD OF INSERT` trigger, insert the tidy values yourself with `INSERT … SELECT LTRIM(RTRIM(full_name)), … FROM inserted`, as the fixed code does.',
          ],
          fixed: {
            sql: "CREATE OR ALTER TRIGGER exam.trg_trim ON exam.members INSTEAD OF INSERT\nAS\nBEGIN\n  INSERT INTO exam.members (full_name, email, city, joined_on, referred_by)\n  SELECT LTRIM(RTRIM(full_name)), email, city, joined_on, referred_by FROM inserted;\nEND\nGO\nINSERT INTO exam.members (full_name, email, joined_on) VALUES (N'  Nina Costa ', 'nina@mail.pt', '2026-07-01');\nSELECT member_id, full_name FROM exam.members WHERE member_id > 11;",
            expect: { rows: [[12, 'Nina Costa']] },
          },
        },
      ],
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
      notes: ['Different in the usual way. Both sides must have a value.', 'Was NULL, now has a value.', 'Had a value, now NULL.'],
      virtual: [
        { caption: 'deleted (book 10 before)', columns: ['book_id', 'title', 'genre'], rows: [[10, 'Small Engines', null]] },
        { caption: 'inserted (book 10 after)', columns: ['book_id', 'title', 'genre'], rows: [[10, 'Small Engines', 'Novel']] },
      ],
      example: {
        id: 'dt-triggers-views-old-new',
        title: 'A change from NULL, seen by one trigger and missed by the other',
        sql: OLDNEW_NAIVE.code,
        notes: OLDNEW_NAIVE.notes,
        expect: { rows: [['exact', 10]] },
        sees: 'Book 10 had no genre and got one. Only the careful trigger noticed.',
      },
      quizzes: [
        {
          kind: 'bug',
          ask: 'Book 14 moves from no shelf (NULL) to shelf 3. Why does this trigger log nothing?',
          code: annotate([
            ['CREATE OR ALTER TRIGGER exam.trg_shelf ON exam.books AFTER UPDATE', null],
            ['AS', null],
            ['BEGIN', null],
            ["  INSERT INTO exam.log (event, book_id, note) SELECT 'shelf', i.book_id, 'moved'", null],
            ['  FROM inserted i JOIN deleted d ON d.book_id = i.book_id', null],
            ['  WHERE d.shelf_id <> i.shelf_id;', 'The line to look at.'],
            ['END', null],
            ['GO', null],
            ['UPDATE exam.books SET shelf_id = 3 WHERE book_id = 14;', null],
            ['SELECT COUNT(*) AS log_rows FROM exam.log;', null],
          ]).code,
          expect: { rows: [[0]] },
          answer: [
            '`d.shelf_id` was NULL, and `NULL <> 3` is UNKNOWN. A WHERE keeps only TRUE, so the row is dropped.',
            'For a column that can be NULL, say it in full: different, or one side NULL and the other not. The fixed trigger does.',
          ],
          fixed: {
            sql: "CREATE OR ALTER TRIGGER exam.trg_shelf ON exam.books AFTER UPDATE\nAS\nBEGIN\n  INSERT INTO exam.log (event, book_id, note) SELECT 'shelf', i.book_id, 'moved'\n  FROM inserted i JOIN deleted d ON d.book_id = i.book_id\n  WHERE d.shelf_id <> i.shelf_id OR (d.shelf_id IS NULL AND i.shelf_id IS NOT NULL) OR (d.shelf_id IS NOT NULL AND i.shelf_id IS NULL);\nEND\nGO\nUPDATE exam.books SET shelf_id = 3 WHERE book_id = 14;\nSELECT COUNT(*) AS log_rows FROM exam.log;",
            expect: { rows: [[1]] },
          },
        },
      ],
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
      notes: ['Every author named in either virtual table: the new one and the old one.'],
      example: {
        id: 'dt-triggers-views-summary',
        title: 'Books per author, kept by a trigger',
        sql: SUMMARY.code,
        notes: SUMMARY.notes,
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
        sql: ZERO.code,
        notes: ZERO.notes,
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
        sql: TRUNC.code,
        notes: TRUNC.notes,
        expect: { rows: [[2, 0]] },
        sees: 'The DELETE removed 2 reviews and the trigger logged 2. The TRUNCATE removed the other 13 and the log still has only 2 rows.',
      },
      quizzes: [
        {
          kind: 'output',
          ask: 'How many rows are in `exam.log` at the end? Member 10 has not reviewed books 1, 2 or 3.',
          code: annotate([
            ['CREATE OR ALTER TRIGGER exam.trg_rev_log ON exam.reviews AFTER INSERT AS', null],
            ["  INSERT INTO exam.log (event, book_id) SELECT 'rev', book_id FROM inserted;", null],
            ['GO', null],
            ['DISABLE TRIGGER exam.trg_rev_log ON exam.reviews;', 'Off.'],
            ["INSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on) VALUES (10, 1, 5, '2026-07-01');", 'Book 1.'],
            ['ENABLE TRIGGER exam.trg_rev_log ON exam.reviews;', 'On again. `ON table` is required.'],
            ["INSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on) VALUES (10, 2, 5, '2026-07-01');", 'Book 2.'],
            ['DROP TRIGGER exam.trg_rev_log;', 'Removed for good. No `ON table` here.'],
            ["INSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on) VALUES (10, 3, 5, '2026-07-01');", 'Book 3.'],
            ['SELECT COUNT(*) AS log_rows FROM exam.log;', null],
          ]).code,
          expect: { rows: [[1]] },
          answer: ['1 row, for book 2. All three reviews are saved, but the trigger was off for the first and already dropped for the third.'],
        },
      ],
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
      code: CURSOR_SKELETON.code,
      notes: CURSOR_SKELETON.notes,
      example: {
        id: 'dt-triggers-views-cursor',
        title: 'One line per Portuguese author',
        sql: CURSOR.code,
        notes: CURSOR.notes,
        expect: { prints: ['Clara Mendes: 2 books', 'Tomás Reis: 3 books'] },
        sees: 'Two authors, two lines: the loop ran once for each row of the cursor.',
      },
      quizzes: [
        {
          kind: 'output',
          ask: 'Which lines appear in Messages? Floor 0 has two shelves.',
          code: annotate([
            ['DECLARE @label VARCHAR(10);', null],
            ['DECLARE c CURSOR LOCAL FOR', null],
            ['  SELECT label FROM exam.shelves WHERE floor_no = 0 ORDER BY label;', null],
            ['OPEN c;', null],
            ['FETCH NEXT FROM c INTO @label;', null],
            ['WHILE @@FETCH_STATUS = 0', null],
            ['BEGIN', null],
            ["  PRINT 'Shelf ' + @label;", null],
            ['  FETCH NEXT FROM c INTO @label;', null],
            ['END', null],
            ['CLOSE c;', null],
            ['DEALLOCATE c;', null],
          ]).code,
          expect: { prints: ['Shelf A1', 'Shelf A2'] },
          answer: ['Two lines: `Shelf A1` and `Shelf A2`, sorted by label.', 'The loop runs once for each row of the cursor. Take the second `FETCH` out and it never ends: `@@FETCH_STATUS` stays 0.'],
        },
      ],
      mistakes: [
        { text: 'Leaving out the second FETCH inside the loop. `@@FETCH_STATUS` never changes and the loop never ends.', taskIds: ['ex8-report', 'ex7-cursor'] },
        { text: 'A SELECT and a FETCH INTO with different columns or a different order.', taskIds: ['ex8-report'] },
      ],
    },
    {
      id: 'triggers-views-8-view-basics',
      title: 'A view is a saved SELECT',
      body: [
        'A view stores no rows, only a query. Every time you select from it, the query runs again, so it always shows the current data. It hides joins behind a name, and it can show a student only some columns.',
        'In a view you cannot use `ORDER BY` (unless it has `TOP`): sort when you read from it. `CREATE VIEW` must be the first statement of its batch, so a `GO` goes before it.',
        'A simple view of one table can take an INSERT, UPDATE or DELETE. Rows you insert through a view may not match its WHERE: `WITH CHECK OPTION` refuses them (Msg 550). A view that joins two tables is harder to write through: a `DELETE` changes only one table, and an INSTEAD OF trigger on the view is the usual way around it. Lab does not run those: practise them in SQL Server.',
      ],
      example: {
        id: 'dt-triggers-views-view',
        title: 'The smallest view',
        sql: VIEW_BASIC.code,
        notes: VIEW_BASIC.notes,
        expect: { rows: [[8, 'Cold Ledger'], [2, 'Harbour Lights'], [7, 'The Quiet Lake'], [1, 'The Salt Road']] },
        sees: 'Four of the cheap books, sorted by title: the sorting happens when you read the view, not inside it.',
      },
      mistakes: [
        { text: 'Putting ORDER BY in a view. It is refused unless the SELECT has TOP.', taskIds: [] },
        { text: 'Expecting a DELETE on a join view to delete from both tables.', taskIds: ['ex8-view-delete'] },
      ],
    },
    {
      id: 'triggers-views-7-views',
      title: 'WITH names a step, and an average of averages is not the average',
      body: [
        '`WITH name AS (SELECT …) SELECT … FROM name` gives a step a name for the length of one statement: the same idea as a view, without saving it. It is often the clearest way to say "first this, then that".',
        'Mind what you do on top of a summary. An average of per-group averages is not the average of the rows, unless every group has the same size: a shelf with 2 books counts as much as a shelf with 5.',
      ],
      example: {
        id: 'dt-triggers-views-average',
        title: 'The average of averages is not the average',
        sql: AVG.code,
        notes: AVG.notes,
        expect: { rows: [['20.30', '20.19']] },
        sees: 'Two numbers for what sounds like one question. The shelf with 3 books counts as much as the shelf with 4, so the first is off.',
      },
      quizzes: [
        {
          kind: 'bug',
          ask: 'A summary view `exam.v_pages(genre, shelf_id, total_pages, nr_books)` exists. Find two errors.',
          code: annotate([
            ['CREATE OR ALTER VIEW exam.v_sorted AS', null],
            ['SELECT title, price FROM exam.books ORDER BY price;', 'Error 1.'],
            ['GO', null],
            ['SELECT genre, AVG(total_pages / nr_books) AS avg_pages', 'Error 2.'],
            ['FROM exam.v_pages', null],
            ['GROUP BY genre;', null],
          ]).code,
          answer: [
            'Error 1: `ORDER BY` is not allowed inside a view unless the SELECT has `TOP` (Msg 1033). Sort when you select from the view.',
            'Error 2: this averages averages. A shelf with one book counts as much as a shelf with ten, and whole-number division cuts the decimals. Keep totals and counts in the view and divide at the end: `1.0 * SUM(total_pages) / SUM(nr_books)`.',
          ],
        },
      ],
      mistakes: [
        { text: 'Counting books after joining a view to loans: each book repeats once per loan, so the count is too high. Count `DISTINCT`.', taskIds: ['ex8-view-authors'] },
        { text: 'An average of a summary view\'s averages.', taskIds: ['ex8-view-average'] },
        { text: 'Starting `WITH` right after another statement without a `;` before it, or using the step name outside the one statement.', taskIds: ['ex8-with'] },
      ],
    },
  ],
}
