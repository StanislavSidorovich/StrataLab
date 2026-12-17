// Section 8 of the exam prep page: the course's trigger patterns (keep the good rows, change another table, compare
// before and after, cascade, refuse with ROLLBACK), a cursor and views. Run by Lab's T-SQL interpreter like section 7,
// and checked the same way: the tables a task names and/or its Messages, each on a fresh library. A view task names the
// view as its "table", so Check compares what the view shows. No answer depends on today's date.
// Each answer was compared with SQL Server 2025 (scripts/mssql-compare.ps1).
import type { PracticeSection } from '../practiceBook'

// "Fix the trigger" task: the broken code is the cell's starting text.
const FIX_TIDY = `CREATE OR ALTER TRIGGER exam.trg_members_tidy ON exam.members INSTEAD OF INSERT
AS
BEGIN
  DECLARE @rows INT = (SELECT COUNT(*) FROM inserted);
  PRINT CONCAT(@rows, ' member(s) tidied');
END`
const FIX_TIDY_THEN = `INSERT INTO exam.members (full_name, email, city, joined_on) VALUES
  (N'  Rui Pinto ', 'RUI.PINTO@Mail.PT', N'Porto', '2026-07-02'),
  (N'Eva Lund ', 'EVA.LUND@Mail.PT', NULL, '2026-07-02');`

export const TRIGGERS_VIEWS: PracticeSection = {
  id: 'triggers-views',
  n: 8,
  title: 'Triggers, cursors and views',
  coverage: { percent: 90, note: 'Lesson 13: the trigger patterns, cursors, views and WITH, now also changing data through a view, INSTEAD OF triggers on views, recursive triggers (RECURSIVE_TRIGGERS ON) and case-insensitive text. Left: TRIGGER_NESTLEVEL with an argument, ALTER DATABASE options other than RECURSIVE_TRIGGERS, sp_settriggerorder.' },
  why: {
    title: 'Why this topic: automatic rules and saved queries',
    buildsOn: 'Builds on 7: procedures and triggers; now INSTEAD OF, cursors and views.',
    problem: 'A book can\'t be lent twice. Checking it in every query is easy to forget; a trigger is a rule the database checks by itself, whoever writes the INSERT. This section goes further: triggers that replace the action (INSTEAD OF), cursors that walk through rows one at a time, and views. A view is a saved query that you use like a table.',
    atWork: 'Triggers: a change log, blocking bad data, keeping totals up to date. Views: a simple, safe "table" for a report or an app, which shows only the columns and rows it needs and is always current.',
    strip: {
      inputs: [
        { sql: "SELECT loan_id, book_id, member_id, CASE WHEN returned_at IS NULL THEN 'out' ELSE 'back' END AS status FROM exam.loans WHERE book_id = 8 ORDER BY loan_id", table: { caption: 'loans of book 8 (2 of 24 rows)', columns: ['loan_id', 'book_id', 'member_id', 'status'], rows: [[8, 8, 2, 'out'], [22, 8, 9, 'back']] } },
      ],
      setup: `CREATE TRIGGER exam.trg_one_loan ON exam.loans INSTEAD OF INSERT
AS
BEGIN
  IF EXISTS (SELECT 1 FROM inserted i JOIN exam.loans l ON l.book_id = i.book_id AND l.returned_at IS NULL)
    THROW 50001, 'This book is already out.', 1;
  INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on)
  SELECT book_id, member_id, loaned_at, due_on FROM inserted;
END;`,
      query: "INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on)\nVALUES (8, 1, '2026-07-10 10:00', '2026-07-24');",
      note: 'The trigger `trg_one_loan` was saved once. Book 8 is out (loan 8 was never returned).',
      output: { kind: 'refused', code: 50001, text: 'This book is already out.' },
    },
    inside: ['INSTEAD OF, and old against new', 'Summary tables, zero rows, nesting', 'Cursors', 'Views and WITH'],
    trap: 'An INSTEAD OF trigger replaces the statement. If the trigger does not run the INSERT itself, nothing is inserted, and no error tells you.',
  },
  blocks: [
    {
      kind: 'note',
      topic: 'Which trigger for which rule',
      text: 'Five jobs come up again and again. Keep only the good rows: `INSTEAD OF INSERT`, then insert what passes. Change another table: `AFTER`, and read `inserted`. Compare old and new: join `inserted` with `deleted` on the key. Delete what points at a row first: `INSTEAD OF DELETE`. Refuse the whole statement: `AFTER`, then `ROLLBACK TRANSACTION`.',
      syntax: 'CREATE OR ALTER TRIGGER exam.trg ON exam.books AFTER UPDATE\nAS\nBEGIN\n  -- before: deleted, after: inserted\n  SELECT d.book_id, d.price AS old_price, i.price AS new_price\n  FROM inserted i\n  JOIN deleted d ON d.book_id = i.book_id;\nEND',
      trap: 'One statement can touch many rows, or none, and the trigger runs once either way. Write it with `inserted` and `deleted` as tables, and print a message only when there is something to say.',
      tryIt: [
        {
          id: 'try-instead-of',
          title: 'INSTEAD OF: the trigger decides which rows go in',
          code: 'CREATE OR ALTER TRIGGER exam.trg_try_good ON exam.reviews INSTEAD OF INSERT\nAS\nBEGIN\n  INSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on)\n  SELECT member_id, book_id, stars, reviewed_on FROM inserted WHERE stars >= 3;\nEND\nGO\nINSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on) VALUES\n  (2, 1, 5, \'2026-07-01\'), (2, 2, 1, \'2026-07-01\');\nSELECT member_id, book_id, stars FROM exam.reviews WHERE member_id = 2 AND book_id IN (1, 2) ORDER BY book_id;',
          sees: 'Two rows were offered, one was stored: the 1-star row never reached the table, and no error was raised. The trigger replaced the INSERT with its own.',
          expect: { rows: [[2, 1, 5]], fired: ['trg_try_good'] },
        },
        {
          id: 'try-after-rollback',
          title: 'AFTER: the rows are already in; ROLLBACK refuses them all',
          code: 'CREATE OR ALTER TRIGGER exam.trg_try_refuse ON exam.reviews AFTER INSERT\nAS\nBEGIN\n  DECLARE @n INT = (SELECT COUNT(*) FROM exam.reviews);\n  PRINT CONCAT(\'inside the trigger the table already has \', @n, \' reviews\');\n  IF EXISTS (SELECT 1 FROM inserted WHERE stars = 1)\n  BEGIN\n    RAISERROR(\'No one-star reviews.\', 16, 1);\n    ROLLBACK TRANSACTION;\n  END\nEND\nGO\nINSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on) VALUES\n  (2, 1, 4, \'2026-07-01\'), (2, 2, 1, \'2026-07-01\');\nGO\nSELECT COUNT(*) AS reviews FROM exam.reviews;',
          sees: 'Inside the trigger the table already had 17 rows (15 and the 2 new ones). One of them was bad, so ROLLBACK undid the whole INSERT: afterwards the table has its 15 reviews again, the good row too.',
          expect: { rows: [[15]], prints: ['inside the trigger the table already has 17 reviews', 'No one-star reviews.', 'The transaction ended in the trigger. The batch has been aborted.'], error: 'Msg 50000', fired: ['trg_try_refuse'] },
        },
      ],
    },
    {
      kind: 'example',
      id: 'ex-trg-before-after',
      title: 'Old and new, side by side',
      code: "CREATE OR ALTER TRIGGER exam.trg_books_show ON exam.books AFTER UPDATE\nAS\nBEGIN\n  INSERT INTO exam.log (event, book_id, note)\n  SELECT 'seen', i.book_id, CONCAT(d.price, ' -> ', i.price)\n  FROM inserted i\n  JOIN deleted d ON d.book_id = i.book_id;\nEND\nGO\nUPDATE exam.books SET price = price + 1 WHERE genre = 'Nature';\n\nSELECT book_id, note FROM exam.log ORDER BY book_id;",
      sees: 'Two rows, one per Nature book: the price before (from `deleted`) and after (from `inserted`). One UPDATE, one run of the trigger, two rows in each.',
    },
    {
      kind: 'task',
      id: 'ex8-valid-loans',
      title: 'Lend only books that are in',
      level: 'core',
      question:
        'A book that is out (it has a loan with `returned_at` NULL) cannot be lent again. Write `exam.trg_loans_free` on `exam.loans`, INSTEAD OF INSERT: insert the rows whose book is in, leave the others out, and when some were left out PRINT `Refused: ` and how many (`Refused: 2`).',
      ordered: false,
      hints: [
        'The good rows: `INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on) SELECT … FROM inserted i WHERE NOT EXISTS (SELECT 1 FROM exam.loans l WHERE l.book_id = i.book_id AND l.returned_at IS NULL);`',
        'Count the bad rows BEFORE you insert the good ones: afterwards the good books are out too.',
        '`DECLARE @n INT = (SELECT COUNT(*) FROM inserted i WHERE EXISTS (…));` then `IF @n > 0 PRINT CONCAT(\'Refused: \', @n);`',
      ],
      solution: `CREATE OR ALTER TRIGGER exam.trg_loans_free ON exam.loans INSTEAD OF INSERT
AS
BEGIN
  DECLARE @n INT = (SELECT COUNT(*) FROM inserted i
                    WHERE EXISTS (SELECT 1 FROM exam.loans l WHERE l.book_id = i.book_id AND l.returned_at IS NULL));

  INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on)
  SELECT i.book_id, i.member_id, i.loaned_at, i.due_on
  FROM inserted i
  WHERE NOT EXISTS (SELECT 1 FROM exam.loans l WHERE l.book_id = i.book_id AND l.returned_at IS NULL);

  IF @n > 0 PRINT CONCAT('Refused: ', @n);
END`,
      then: `INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on) VALUES
  (4, 5, '2026-07-01 10:00', '2026-07-15'),
  (8, 5, '2026-07-01 10:00', '2026-07-15'),
  (12, 7, '2026-07-01 10:00', '2026-07-15');
INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on) VALUES (4, 2, '2026-07-02 09:00', '2026-07-16');
INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on)
SELECT book_id, member_id, loaned_at, due_on FROM exam.loans WHERE loan_id < 0;`,
      writes: ['loans'],
      prints: true,
      why: 'Books 8 and 12 are out, so the first INSERT keeps one row of three. The second is refused because book 4 went out a moment ago. The third inserts no rows: the trigger still runs, and must print nothing. Count first, insert second: after the INSERT every book you just lent looks "out", and the count would include the good rows.',
    },
    {
      kind: 'task',
      id: 'ex8-sale-mark',
      title: 'Mark the author when a price drops',
      level: 'core',
      question:
        "When the price of a book goes down, add ` (on sale)` to the end of its author's `full_name` in `exam.authors`, unless it is there already. Write `exam.trg_books_sale` on `exam.books`, AFTER UPDATE. One statement may change several books.",
      ordered: false,
      hints: [
        'A price went down where `inserted.price < deleted.price` for the same `book_id`.',
        '`UPDATE exam.authors SET full_name = full_name + N\' (on sale)\' WHERE author_id IN (SELECT i.author_id FROM inserted i JOIN deleted d ON … WHERE …)`',
        "Not twice: add `AND full_name NOT LIKE N'%(on sale)'`.",
      ],
      solution: `CREATE OR ALTER TRIGGER exam.trg_books_sale ON exam.books AFTER UPDATE
AS
BEGIN
  UPDATE exam.authors
  SET full_name = full_name + N' (on sale)'
  WHERE full_name NOT LIKE N'%(on sale)'
    AND author_id IN (SELECT i.author_id
                      FROM inserted i
                      JOIN deleted d ON d.book_id = i.book_id
                      WHERE i.price < d.price);
END`,
      then: `UPDATE exam.books SET price = price - 2 WHERE book_id IN (5, 7, 8);
UPDATE exam.books SET price = price - 1 WHERE book_id = 6;
UPDATE exam.books SET price = price + 5 WHERE book_id = 1;`,
      writes: ['authors', 'books'],
      why: 'Three books drop in the first UPDATE, but they have two authors: `IN` marks each author once, however many of their books are in `inserted`. Book 6 belongs to an author already marked, and book 1 goes up: neither changes a name.',
    },
    {
      kind: 'task',
      id: 'ex8-keep-old',
      title: 'No price may jump',
      level: 'core',
      question:
        'A price may not rise by more than half (new price above `1.5 *` old price). Write `exam.trg_books_limit` on `exam.books`, AFTER UPDATE: the books that break the rule get their old price back, the others keep the new one. When some did, PRINT `Kept the old price: ` and how many. No cursor needed.',
      ordered: false,
      hints: [
        'Old price: `deleted`. New price: `inserted`. Join them on `book_id`.',
        '`UPDATE exam.books SET price = d.price FROM deleted d JOIN inserted i ON i.book_id = d.book_id WHERE exam.books.book_id = d.book_id AND i.price > 1.5 * d.price;`',
        'Right after the UPDATE, `@@ROWCOUNT` says how many rows it changed: keep it in a variable at once.',
      ],
      solution: `CREATE OR ALTER TRIGGER exam.trg_books_limit ON exam.books AFTER UPDATE
AS
BEGIN
  DECLARE @n INT = (SELECT COUNT(*) FROM inserted i
                    JOIN deleted d ON d.book_id = i.book_id
                    WHERE i.price > 1.5 * d.price);
  IF @n > 0
  BEGIN
    UPDATE exam.books
    SET price = d.price
    FROM deleted d
    JOIN inserted i ON i.book_id = d.book_id
    WHERE exam.books.book_id = d.book_id AND i.price > 1.5 * d.price;
    PRINT CONCAT('Kept the old price: ', @n);
  END
END`,
      then: `UPDATE exam.books SET price = price + 8 WHERE genre IN ('Crime', 'Novel');
UPDATE exam.books SET price = price - 1 WHERE book_id = 1;`,
      writes: ['books'],
      prints: true,
      why: 'The three Crime books were cheap, so 8 more is over half: they go back. The five Novels keep the new price. A trigger cannot stop part of an UPDATE, but it can put the old values back from `deleted`. Its own UPDATE does not fire it again (RECURSIVE_TRIGGERS is OFF by default).',
    },
    {
      kind: 'task',
      id: 'ex8-cascade-member',
      title: 'A member leaves with everything',
      level: 'core',
      question:
        "Deleting a member with reviews fails (Msg 547). Write `exam.trg_members_delete` on `exam.members`, INSTEAD OF DELETE, that cascades by hand: first delete the members' reviews, then their loans, then the members. It must work for several members at once.",
      ordered: false,
      hints: [
        '`deleted` holds the members the DELETE asked for: `WHERE member_id IN (SELECT member_id FROM deleted)`.',
        'Rows that point at a member first, the member last.',
        'INSTEAD OF means the DELETE itself did not happen: the last statement of the trigger must delete the members.',
      ],
      solution: `CREATE OR ALTER TRIGGER exam.trg_members_delete ON exam.members INSTEAD OF DELETE
AS
BEGIN
  DELETE FROM exam.reviews WHERE member_id IN (SELECT member_id FROM deleted);
  DELETE FROM exam.loans WHERE member_id IN (SELECT member_id FROM deleted);
  DELETE FROM exam.members WHERE member_id IN (SELECT member_id FROM deleted);
END`,
      then: 'DELETE FROM exam.members WHERE member_id IN (4, 5);',
      writes: ['members', 'loans', 'reviews'],
      why: "The loans would survive without the trigger's second line: their key says ON DELETE SET NULL. The task asks for them to go, so the trigger deletes them while they still have a `member_id`. An AFTER trigger could not do this: the foreign key stops the DELETE before an AFTER trigger ever runs.",
    },
    {
      kind: 'task',
      id: 'ex8-lock-returned',
      title: 'A returned loan is closed',
      level: 'exam',
      trap: 'check the row as it was before',
      question:
        'Once a book is back, nothing about that loan may change. Write `exam.trg_loans_closed` on `exam.loans`, AFTER UPDATE: if any of the updated rows had a `returned_at` before the update, show a message with `RAISERROR` and undo the whole statement.',
      ordered: false,
      hints: [
        '"Before the update" means `deleted`: `IF EXISTS (SELECT 1 FROM deleted WHERE returned_at IS NOT NULL)`.',
        "Inside `BEGIN … END`: `RAISERROR('This loan is closed.', 16, 1);` then `ROLLBACK TRANSACTION;`",
        'Do not look at `inserted`: the UPDATE that returns a book has a `returned_at` there, and must be allowed.',
      ],
      solution: `CREATE OR ALTER TRIGGER exam.trg_loans_closed ON exam.loans AFTER UPDATE
AS
BEGIN
  IF EXISTS (SELECT 1 FROM deleted WHERE returned_at IS NOT NULL)
  BEGIN
    RAISERROR('This loan is closed.', 16, 1);
    ROLLBACK TRANSACTION;
  END
END`,
      then: `UPDATE exam.loans SET fine = 9 WHERE loan_id IN (2, 8);
GO
UPDATE exam.loans SET returned_at = '2026-07-01 10:00' WHERE loan_id = 18;
GO
UPDATE exam.loans SET fine = 1 WHERE loan_id = 18;`,
      writes: ['loans'],
      why: 'Loan 2 is back and loan 8 is out, in one statement: ROLLBACK undoes both. Returning loan 18 is allowed, because before that UPDATE its `returned_at` was NULL. The next change to it is refused. Each refusal ends its batch (Msg 3609), which is why the test separates the three with GO.',
    },
    {
      kind: 'note',
      topic: 'A cursor in a procedure',
      text: 'A report with one line per row is the usual job for a cursor: `DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT …`, `OPEN`, `FETCH` once, `WHILE @@FETCH_STATUS = 0` with a second `FETCH` at the end, `CLOSE`, `DEALLOCATE`. Inside the loop, `SELECT @n = COUNT(*) …` computes what each line needs.',
      trap: 'The SELECT of the cursor and the INTO of both FETCHes must list the same columns in the same order.',
    },
    {
      kind: 'task',
      id: 'ex8-report',
      title: 'One line per author',
      level: 'core',
      question:
        'Write the procedure `exam.authors_report`: walk `exam.authors` by `full_name` with a cursor and PRINT one line each, like `Amara Okafor: 3 book(s), 4 loan(s).` (loans of all their books). An author without books prints `Mei Tanaka: no books yet.`',
      ordered: true,
      hints: [
        '`DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT author_id, full_name FROM exam.authors ORDER BY full_name;`',
        'In the loop: `SELECT @books = COUNT(*) FROM exam.books WHERE author_id = @id;` and count the loans with a join of `exam.loans` and `exam.books`.',
        '`IF @books = 0 PRINT CONCAT(@name, \': no books yet.\') ELSE PRINT CONCAT(…)`, then FETCH again.',
      ],
      solution: `CREATE OR ALTER PROCEDURE exam.authors_report
AS
BEGIN
  DECLARE @id INT, @name NVARCHAR(60), @books INT, @loans INT;
  DECLARE c CURSOR LOCAL FAST_FORWARD FOR
    SELECT author_id, full_name FROM exam.authors ORDER BY full_name;
  OPEN c;
  FETCH NEXT FROM c INTO @id, @name;
  WHILE @@FETCH_STATUS = 0
  BEGIN
    SELECT @books = COUNT(*) FROM exam.books WHERE author_id = @id;
    SELECT @loans = COUNT(*)
    FROM exam.loans l
    JOIN exam.books b ON b.book_id = l.book_id
    WHERE b.author_id = @id;
    IF @books = 0
      PRINT CONCAT(@name, ': no books yet.');
    ELSE
      PRINT CONCAT(@name, ': ', @books, ' book(s), ', @loans, ' loan(s).');
    FETCH NEXT FROM c INTO @id, @name;
  END
  CLOSE c;
  DEALLOCATE c;
END`,
      then: 'EXEC exam.authors_report',
      prints: true,
      why: 'Two counts and an IF per row: that is work a cursor is good at. The same numbers come from one SELECT with two LEFT JOINs and GROUP BY (with COUNT(DISTINCT …), or the joins multiply the books by the loans), which SQL Server runs faster. Use the cursor when the question asks for one, or when each row needs a procedure call.',
    },
    {
      kind: 'note',
      topic: 'Views',
      text: 'A view is a SELECT with a name: `CREATE VIEW v AS SELECT …`. It stores no rows; every query on it runs the SELECT again, so it always shows the data as it is now. `ALTER VIEW v AS …` changes it, `CREATE OR ALTER VIEW` does either, `DROP VIEW v` removes it. CREATE VIEW must be the first statement of its batch, and its SELECT takes no ORDER BY (without TOP).',
      syntax: 'CREATE OR ALTER VIEW exam.v_name AS\nSELECT …\nFROM …;\nGO\nSELECT * FROM exam.v_name;',
      trap: "A view of one table takes INSERT, UPDATE and DELETE (the base table changes). A view over a join does not, unless an INSTEAD OF trigger on the view says where each change goes.",
      tryIt: [
        {
          id: 'try-view-update',
          title: 'A simple view can be updated: the base table changes',
          code: 'CREATE OR ALTER VIEW exam.v_try_novels AS\nSELECT book_id, title, price FROM exam.books WHERE genre = \'Novel\';\nGO\nUPDATE exam.v_try_novels SET price = price + 1 WHERE book_id = 1;\nSELECT CAST(price AS VARCHAR(10)) AS price FROM exam.books WHERE book_id = 1;',
          sees: 'The UPDATE named the view, and the row changed in `exam.books` (18.90 to 19.90): a view of one table stores nothing, it is a window on its table.',
          expect: { rows: [['19.90']] },
        },
        {
          id: 'try-view-instead',
          title: 'INSTEAD OF on a view with a join: you say where the change goes',
          code: 'CREATE OR ALTER VIEW exam.v_try_titles AS\nSELECT b.book_id, b.title, a.full_name AS author\nFROM exam.books b JOIN exam.authors a ON a.author_id = b.author_id;\nGO\nCREATE OR ALTER TRIGGER exam.trg_try_titles ON exam.v_try_titles INSTEAD OF UPDATE\nAS\nBEGIN\n  UPDATE b SET title = i.title\n  FROM exam.books b JOIN inserted i ON i.book_id = b.book_id;\nEND\nGO\nUPDATE exam.v_try_titles SET title = N\'The Salt Road (2nd ed.)\' WHERE book_id = 1;\nSELECT title FROM exam.books WHERE book_id = 1;',
          sees: 'A view over two tables cannot be updated by itself. With the INSTEAD OF trigger, the UPDATE is handed to it in `inserted`, and the trigger writes the new title into `exam.books`.',
          expect: { rows: [['The Salt Road (2nd ed.)']], fired: ['trg_try_titles'] },
        },
      ],
    },
    {
      kind: 'example',
      id: 'ex-view-open-loans',
      title: 'A view of the books that are out',
      code: 'CREATE OR ALTER VIEW exam.v_out AS\nSELECT l.loan_id, b.title, l.due_on\nFROM exam.loans l\nJOIN exam.books b ON b.book_id = l.book_id\nWHERE l.returned_at IS NULL;\nGO\nSELECT title, due_on FROM exam.v_out ORDER BY due_on, title;',
      sees: 'Seven books out, asked from the view as if it were a table. Return one of them and the view has six, without being touched.',
    },
    {
      kind: 'task',
      id: 'ex8-view-authors',
      title: 'A summary per author, as a view',
      level: 'exam',
      trap: 'the joins repeat the books',
      question:
        'Create the view `exam.v_author_summary` with the columns `full_name`, `nr_books`, `nr_loans`: one row per author, also the one without books (0 and 0). Check looks into your view after one more book has been lent.',
      ordered: false,
      hints: [
        'Start from `exam.authors`, then LEFT JOIN `exam.books`, then LEFT JOIN `exam.loans`.',
        'A book with three loans now appears three times: count books with `COUNT(DISTINCT b.book_id)`.',
        '`COUNT(l.loan_id)` counts loans and gives 0 where there is none. GROUP BY `a.author_id, a.full_name`.',
      ],
      solution: `CREATE OR ALTER VIEW exam.v_author_summary AS
SELECT a.full_name,
       COUNT(DISTINCT b.book_id) AS nr_books,
       COUNT(l.loan_id) AS nr_loans
FROM exam.authors a
LEFT JOIN exam.books b ON b.author_id = a.author_id
LEFT JOIN exam.loans l ON l.book_id = b.book_id
GROUP BY a.author_id, a.full_name;`,
      then: "INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on) VALUES (4, 5, '2026-07-01 10:00', '2026-07-15');",
      writes: ['v_author_summary'],
      why: 'The loan added after your CREATE VIEW is counted: a view keeps the query, not the rows. A table made with SELECT … INTO would still show the old numbers. `COUNT(*)` would give the author without books 1 and 1: the LEFT JOIN keeps one row of NULLs for them.',
    },
    {
      kind: 'task',
      id: 'ex8-with',
      title: 'Above the average, with WITH',
      level: 'core',
      question:
        'With `WITH`, name two steps: the number of loans per member (loans without a member left out), then the average of those numbers (as a decimal, `AVG(1.0 * …)`). Show `full_name` and `loans` of the members above that average, most loans first, then by name.',
      ordered: true,
      hints: [
        '`WITH per_member AS (SELECT member_id, COUNT(*) AS loans FROM exam.loans WHERE member_id IS NOT NULL GROUP BY member_id), average AS (SELECT AVG(1.0 * loans) AS a FROM per_member)`',
        'Then one SELECT from `per_member` joined to `exam.members`, with `average` beside it (`CROSS JOIN average`).',
      ],
      solution: `WITH per_member AS (
  SELECT member_id, COUNT(*) AS loans
  FROM exam.loans
  WHERE member_id IS NOT NULL
  GROUP BY member_id
),
average AS (
  SELECT AVG(1.0 * loans) AS value FROM per_member
)
SELECT m.full_name, p.loans
FROM per_member p
JOIN exam.members m ON m.member_id = p.member_id
CROSS JOIN average a
WHERE p.loans > a.value
ORDER BY p.loans DESC, m.full_name;`,
      why: 'A WITH part is a view that lives for one query: no CREATE, nothing to drop, and the second part can read the first. `AVG(loans)` of whole numbers would be cut to a whole number in SQL Server and let more members through.',
    },
    {
      kind: 'task',
      id: 'ex8-view-average',
      title: 'An average from a summary view',
      level: 'exam',
      trap: 'an average of averages is wrong',
      question:
        'A view keeps, per genre and shelf, a total and a count:\n\n```\nCREATE VIEW exam.v_pages AS\nSELECT genre, shelf_id, SUM(pages) AS total_pages, COUNT(*) AS nr_books\nFROM exam.books\nGROUP BY genre, shelf_id;\n```\n\nWhich column gives the average pages per genre, using only the view, in `SELECT genre, ??? FROM exam.v_pages GROUP BY genre`?',
      ordered: false,
      hints: ['An average is the total of all books divided by the number of all books. What does one row of the view stand for?'],
      solution: '',
      choice: [
        { text: 'AVG(total_pages / nr_books)', why: 'The average of the averages: a shelf with one book weighs as much as a shelf with five.' },
        { text: 'SUM(total_pages) / COUNT(nr_books)', why: 'COUNT counts rows of the view (shelves), not books.' },
        { text: 'SUM(total_pages) / SUM(nr_books)', right: true, why: 'All pages of the genre divided by all its books.' },
        { text: 'SUM(total_pages / nr_books)', why: 'That adds the averages of the shelves together.' },
      ],
      why: 'Keep sums and counts in a summary view, not averages: they can be added up again at any level. With whole numbers, SQL Server cuts the result; write `1.0 * SUM(total_pages) / SUM(nr_books)` for decimals.',
    },
    {
      kind: 'task',
      id: 'ex8-view-delete',
      title: 'DELETE on a view of two tables',
      level: 'basic',
      question:
        '`exam.v_catalogue` is `SELECT b.book_id, b.title, a.full_name FROM exam.books b JOIN exam.authors a ON a.author_id = b.author_id`. In SQL Server, what does `DELETE FROM exam.v_catalogue WHERE book_id = 10;` do?',
      ordered: false,
      hints: ['A change through a view has to be a change of one table. Which row, in which table, would this DELETE mean?'],
      solution: '',
      choice: [
        { text: 'Deletes book 10, and keeps its author', why: 'That is what you may want, but SQL Server does not guess it.' },
        { text: 'Deletes book 10 and its author', why: 'A DELETE through a view never reaches into two tables.' },
        { text: 'Fails with Msg 4405: the view is not updatable, the change affects several tables', right: true, why: 'A row of the view comes from two tables, so SQL Server refuses.' },
        { text: 'Removes the row from the view only', why: 'A view has no rows of its own.' },
      ],
      why: 'The way to allow it: an `INSTEAD OF DELETE` trigger on the view that says which table to change, here `DELETE FROM exam.books WHERE book_id IN (SELECT book_id FROM deleted)`. An UPDATE of `title` alone would work without a trigger, since it changes one table. The two tasks after this one make you write both.',
    },
    {
      kind: 'task',
      id: 'ex8-recursive',
      title: 'A trigger that inserts into its own table',
      level: 'basic',
      question:
        "A trigger on `exam.log`, AFTER INSERT, adds another row with `book_id - 1` for every new row whose `book_id` is above 1. RECURSIVE_TRIGGERS is OFF, as it is by default. `INSERT INTO exam.log (event, book_id) VALUES ('x', 4);` runs. Which `book_id` values does the log have?",
      ordered: false,
      hints: ['OFF means: a statement inside a trigger does not fire that same trigger again.'],
      solution: '',
      choice: [
        { text: 'Only 4', why: 'The trigger does run once, for your INSERT.' },
        { text: '4 and 3', right: true, why: "The trigger runs for your INSERT and adds 3; its own INSERT does not fire it." },
        { text: '4, 3, 2 and 1', why: 'That is with `ALTER DATABASE … SET RECURSIVE_TRIGGERS ON`: the trigger fires itself until its WHERE finds no row.' },
        { text: 'An error: a trigger may not change its own table', why: 'It may. What it cannot do by default is fire itself again.' },
      ],
      why: 'With RECURSIVE_TRIGGERS ON the chain goes on until the trigger stops it, at most 32 levels. An AFTER trigger runs even when its statement inserted nothing, so a recursive one starts with `IF @@ROWCOUNT = 0 RETURN;`. The last task of this section turns it on.',
    },
    {
      kind: 'task',
      id: 'ex8-view-update',
      title: 'Change prices through a view',
      level: 'core',
      question:
        'Make the view `exam.v_pocket` with `book_id`, `title` and `price` of the books with fewer than 200 pages. Then raise the price of every pocket book by 1 with one `UPDATE` on the view (not on `exam.books`).',
      ordered: false,
      hints: [
        '`CREATE OR ALTER VIEW exam.v_pocket AS SELECT book_id, title, price FROM exam.books WHERE pages < 200;`',
        'A view over one table with no GROUP BY, DISTINCT or aggregate can be changed: `UPDATE exam.v_pocket SET price = price + 1;` changes `exam.books`, and only the rows the view shows.',
      ],
      solution: `CREATE OR ALTER VIEW exam.v_pocket AS
SELECT book_id, title, price FROM exam.books WHERE pages < 200;
GO
UPDATE exam.v_pocket SET price = price + 1;`,
      writes: ['books'],
      why: 'SQL Server turns the UPDATE into one on `exam.books`, with the view\'s WHERE added: the books with 200 pages or more stay as they are. The same goes for INSERT and DELETE on a view of one table. A view with `COUNT(*)`, `GROUP BY` or `DISTINCT` refuses (Msg 4403), a column made by a formula cannot be set (Msg 4406), and a view over a join cannot be inserted into or deleted from (Msg 4405). Note: a row inserted through `v_pocket` with 500 pages is saved but not in the view; `WITH CHECK OPTION` would refuse it.',
    },
    {
      kind: 'task',
      id: 'ex8-view-instead',
      title: 'Let DELETE work on a view of two tables',
      level: 'core',
      question:
        '`exam.v_catalogue` is `SELECT b.book_id, b.title, a.full_name FROM exam.books b JOIN exam.authors a ON a.author_id = b.author_id`. A DELETE on it fails (Msg 4405). Make the view, and an `INSTEAD OF DELETE` trigger `exam.trg_catalogue_delete` on it that deletes the books (not the authors) behind the rows of `deleted`.',
      ordered: false,
      hints: [
        'The trigger runs in the place of the DELETE; `deleted` holds the rows of the view the statement picked, with their `book_id`.',
        '`DELETE FROM exam.books WHERE book_id IN (SELECT book_id FROM deleted);`',
        'A CREATE TRIGGER has to be the first statement of its batch: put `GO` before it.',
      ],
      solution: `CREATE OR ALTER VIEW exam.v_catalogue AS
SELECT b.book_id, b.title, a.full_name
FROM exam.books b JOIN exam.authors a ON a.author_id = b.author_id;
GO
CREATE OR ALTER TRIGGER exam.trg_catalogue_delete ON exam.v_catalogue INSTEAD OF DELETE
AS
BEGIN
  DELETE FROM exam.books WHERE book_id IN (SELECT book_id FROM deleted);
END`,
      then: 'DELETE FROM exam.v_catalogue WHERE book_id IN (3, 10);',
      writes: ['books', 'authors', 'loans', 'reviews'],
      why: 'An INSTEAD OF trigger on a view takes the place of the statement: nothing changes unless the trigger changes it. That is how a view of several tables is made updatable. An INSTEAD OF trigger works on a view of one table too (and then the plain UPDATE, INSERT or DELETE on it stops being the way in). AFTER triggers cannot be put on a view. The loans and reviews of the deleted books went with them (ON DELETE CASCADE).',
    },
    {
      kind: 'task',
      id: 'ex8-recursive-on',
      title: 'A trigger that fires itself, and stops',
      level: 'exam',
      trap: 'a trigger also runs on 0 rows',
      question:
        "Switch recursive triggers on for this database (`ALTER DATABASE CURRENT SET RECURSIVE_TRIGGERS ON`). Write `exam.trg_log_down` on `exam.log`, AFTER INSERT: for every new row whose `book_id` is above 1 it adds a row `('down', book_id - 1)`. It has to stop by itself.",
      ordered: false,
      hints: [
        'Insert from `inserted`: `INSERT INTO exam.log (event, book_id) SELECT \'down\', book_id - 1 FROM inserted WHERE book_id > 1;` Its own INSERT fires the trigger again now.',
        'The trigger also runs when that INSERT adds nothing, and then adds nothing again, to the 32nd level (Msg 217). `@@ROWCOUNT` is the number of rows of the statement that fired it: `IF @@ROWCOUNT = 0 RETURN;` first.',
      ],
      solution: `ALTER DATABASE CURRENT SET RECURSIVE_TRIGGERS ON;
GO
CREATE OR ALTER TRIGGER exam.trg_log_down ON exam.log AFTER INSERT
AS
BEGIN
  IF @@ROWCOUNT = 0 RETURN;
  INSERT INTO exam.log (event, book_id)
  SELECT 'down', book_id - 1 FROM inserted WHERE book_id > 1;
END`,
      then: "INSERT INTO exam.log (event, book_id) VALUES ('x', 4);",
      writes: ['log'],
      why: 'With the option ON the log gets 4, 3, 2 and 1: each INSERT fires the trigger again, and the last one (book 1) adds no row but still fires it, which is why the guard is there; without it SQL Server stops at 32 levels with Msg 217 and undoes the whole INSERT. With the option OFF (the default) only 4 and 3 come. `TRIGGER_NESTLEVEL()` says how deep a trigger is. Triggers on different tables that call each other (A updates B, B updates A) always nest, whatever the option says.',
    },
    {
      kind: 'task',
      id: 'ex8-identity-instead',
      title: 'No free books, and the ids stay automatic',
      level: 'exam',
      trap: 'leave the IDENTITY column out',
      question:
        'Write `exam.trg_books_price` on `exam.books`, INSTEAD OF INSERT: it inserts the new books, but a price of 0 becomes 9.90. The books keep getting their `book_id` from the IDENTITY. The test adds two books.',
      ordered: false,
      writes: ['books'],
      hints: [
        'The trigger\'s own INSERT must name the columns, and `book_id` is not one of them: the id is made when that INSERT runs, not before.',
        '`INSERT INTO exam.books (title, author_id, shelf_id, genre, published_year, pages, price) SELECT … FROM inserted;`',
        '`IIF(price = 0, 9.90, price)`',
      ],
      solution: `CREATE OR ALTER TRIGGER exam.trg_books_price ON exam.books INSTEAD OF INSERT
AS
BEGIN
  INSERT INTO exam.books (title, author_id, shelf_id, genre, published_year, pages, price)
  SELECT title, author_id, shelf_id, genre, published_year, pages, IIF(price = 0, 9.90, price)
  FROM inserted;
END`,
      then: "INSERT INTO exam.books (title, author_id, pages, price) VALUES (N'Free Verse', 1, 90, 0), (N'Paid Verse', 1, 95, 12.00);",
      why: 'Books 17 and 18 are added, the first with price 9.90. When an INSTEAD OF INSERT trigger runs, the row has not been written, so the IDENTITY has not made its number: the `book_id` of `inserted` is not real. Naming it in the trigger\'s INSERT fails (SQL Server: Msg 544, an explicit value for an IDENTITY column). Leave the column out and the table numbers the rows.',
    },
    {
      kind: 'task',
      id: 'ex8-summary-counts',
      title: 'A summary that follows every change',
      level: 'exam',
      trap: 'INSERT alone is not enough',
      question:
        'Create `exam.book_counts` (`author_id` INT primary key, `books` INT not null) with one row for every author, zero books included. Then write `exam.trg_books_counts` on `exam.books` so the numbers stay right after every INSERT, UPDATE and DELETE of books. The test adds a book of author 8, moves book 4 to author 1 and deletes book 14.',
      ordered: false,
      writes: ['book_counts'],
      hints: [
        'Fill it with `FROM exam.authors a LEFT JOIN exam.books b ON … GROUP BY a.author_id` and `COUNT(b.book_id)`: authors without books get 0.',
        'One trigger for `AFTER INSERT, UPDATE, DELETE`. Which authors changed? Those in `inserted` and those in `deleted`: `SELECT author_id FROM inserted UNION SELECT author_id FROM deleted`.',
        'Recount those authors from `exam.books` instead of adding or subtracting 1.',
      ],
      solution: `CREATE TABLE exam.book_counts (author_id INT NOT NULL PRIMARY KEY, books INT NOT NULL);
INSERT INTO exam.book_counts (author_id, books)
SELECT a.author_id, COUNT(b.book_id)
FROM exam.authors a LEFT JOIN exam.books b ON b.author_id = a.author_id
GROUP BY a.author_id;
GO
CREATE OR ALTER TRIGGER exam.trg_books_counts ON exam.books AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;
  UPDATE bc SET books = (SELECT COUNT(*) FROM exam.books b WHERE b.author_id = bc.author_id)
  FROM exam.book_counts bc
  WHERE bc.author_id IN (SELECT author_id FROM inserted UNION SELECT author_id FROM deleted);
END`,
      then: `INSERT INTO exam.books (title, author_id, pages, price) VALUES (N'Island Notes', 8, 120, 11.00);
UPDATE exam.books SET author_id = 1 WHERE book_id = 4;
DELETE FROM exam.books WHERE book_id = 14;`,
      why: 'Author 8 gains a book (INSERT), author 2 gives one to author 1 (UPDATE: two numbers change) and author 6 loses one (DELETE). A trigger on INSERT alone is right until the first DELETE. Recounting the authors found in `inserted` and in `deleted` is safe whichever event it was; `deleted` is what finds the old author of a book that moved.',
    },
    {
      kind: 'task',
      id: 'ex8-scope-identity',
      title: 'The new id, with a trigger in the way',
      level: 'exam',
      trap: "@@IDENTITY sees the trigger's id",
      question:
        "Write `exam.trg_members_log` on `exam.members`, AFTER INSERT: it adds `('new', member_id)` to `exam.log`, a table with an IDENTITY of its own. Then add the member `Nina Costa`, email 'nina@mail.pt', joined '2026-07-01', and in the next statement her first loan: book 2, loaned '2026-07-01 10:00', due '2026-07-15', with the id the member INSERT made.",
      ordered: false,
      writes: ['members', 'loans', 'log'],
      hints: [
        'Both `SCOPE_IDENTITY()` and `@@IDENTITY` give "the last id made". Which one also counts the id the trigger made in `exam.log`?',
        '`@@IDENTITY` is the last identity of the session, in any scope, so it is the log row\'s number. `SCOPE_IDENTITY()` stays in the scope of your own batch.',
      ],
      solution: `CREATE OR ALTER TRIGGER exam.trg_members_log ON exam.members AFTER INSERT
AS
BEGIN
  INSERT INTO exam.log (event, member_id) SELECT 'new', member_id FROM inserted;
END
GO
INSERT INTO exam.members (full_name, email, joined_on) VALUES (N'Nina Costa', 'nina@mail.pt', '2026-07-01');
INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on) VALUES (2, SCOPE_IDENTITY(), '2026-07-01 10:00', '2026-07-15');`,
      why: 'Nina is member 12 and her loan belongs to 12. With `@@IDENTITY` the loan would go to member 1: the trigger\'s INSERT into `exam.log` made id 1 after yours, and `@@IDENTITY` reports the last one made in the session, whatever scope made it. The same goes for a table with a trigger that writes anywhere else.',
    },
    {
      kind: 'task',
      id: 'ex8-fix-instead',
      title: 'Fix the trigger: new members vanish',
      level: 'core',
      question:
        "Each new member must be stored with the name trimmed (no spaces at either end) and the email in lower case. This `INSTEAD OF INSERT` trigger is meant to do that, but after an INSERT no member is added, and the only sign is a line in Messages. Fix the trigger in the cell. Check inserts two members with one INSERT and compares `exam.members` with the answer's.",
      ordered: false,
      start: FIX_TIDY,
      writes: ['members'],
      hints: [
        'An INSTEAD OF trigger replaces the INSERT. Who stores the rows now?',
        'The trigger must run its own INSERT, from `inserted`, with the tidied values.',
        '`INSERT INTO exam.members (full_name, email, city, joined_on, referred_by) SELECT LTRIM(RTRIM(full_name)), LOWER(email), city, joined_on, referred_by FROM inserted;` Leave `member_id` out: IDENTITY numbers the rows.',
      ],
      solution: `CREATE OR ALTER TRIGGER exam.trg_members_tidy ON exam.members INSTEAD OF INSERT
AS
BEGIN
  INSERT INTO exam.members (full_name, email, city, joined_on, referred_by)
  SELECT LTRIM(RTRIM(full_name)), LOWER(email), city, joined_on, referred_by FROM inserted;
END`,
      then: FIX_TIDY_THEN,
      traps: [{ code: `${FIX_TIDY}\nGO\n${FIX_TIDY_THEN}`, says: 'The trigger never runs the INSERT it replaced: no member is stored.' }],
      why: 'An INSTEAD OF trigger takes the place of the statement. If its body does not insert the rows, nothing is inserted, and no error is raised. The INSERT inside the trigger does not fire the trigger again, so it goes straight in. Leave the IDENTITY column out of it; the table makes the new ids.',
    },
  ],
}
