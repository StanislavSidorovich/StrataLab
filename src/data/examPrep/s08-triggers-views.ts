// Section 8 of the exam prep page: the course's trigger patterns (keep the good rows, change another table, compare
// before and after, cascade, refuse with ROLLBACK), a cursor and views. Run by Lab's T-SQL interpreter like section 7,
// and checked the same way: the tables a task names and/or its Messages, each on a fresh library. A view task names the
// view as its "table", so Check compares what the view shows. No answer depends on today's date.
// Each answer was compared with SQL Server 2025 (scripts/mssql-compare.ps1).
import type { PracticeSection } from '../practiceBook'

export const TRIGGERS_VIEWS: PracticeSection = {
  id: 'triggers-views',
  n: 8,
  title: 'Triggers, cursors and views',
  coverage: { percent: 65, note: 'Lesson 13: the trigger patterns, cursors, views and WITH. Not yet in Lab: triggers on a view, changing data through a view, and recursive triggers (one pick-one question each for the last two).' },
  blocks: [
    {
      kind: 'note',
      topic: 'Which trigger for which rule',
      text: 'Five jobs come up again and again. Keep only the good rows: `INSTEAD OF INSERT`, then insert what passes. Change another table: `AFTER`, and read `inserted`. Compare old and new: join `inserted` with `deleted` on the key. Delete what points at a row first: `INSTEAD OF DELETE`. Refuse the whole statement: `AFTER`, then `ROLLBACK TRANSACTION`.',
      syntax: 'CREATE OR ALTER TRIGGER exam.trg ON exam.books AFTER UPDATE\nAS\nBEGIN\n  -- before: deleted, after: inserted\n  SELECT d.book_id, d.price AS old_price, i.price AS new_price\n  FROM inserted i\n  JOIN deleted d ON d.book_id = i.book_id;\nEND',
      trap: 'One statement can touch many rows, or none, and the trigger runs once either way. Write it with `inserted` and `deleted` as tables, and print a message only when there is something to say.',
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
      level: 'exam',
      trap: 'count the bad rows before inserting',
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
      level: 'exam',
      trap: 'compare inserted with deleted',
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
      level: 'exam',
      trap: 'several rows, old prices in deleted',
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
      level: 'exam',
      trap: 'INSTEAD OF: delete in the right order',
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
      trap: 'ROLLBACK undoes every row',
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
      level: 'exam',
      trap: 'a cursor, two counts and an IF',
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
      trap: "Lab runs queries on a view, but not INSERT, UPDATE or DELETE on it, and no trigger on a view: practise those two in SQL Server.",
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
      level: 'exam',
      trap: 'AVG of whole numbers is cut',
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
      level: 'core',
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
      why: 'The way to allow it: an `INSTEAD OF DELETE` trigger on the view that says which table to change, here `DELETE FROM exam.books WHERE book_id IN (SELECT book_id FROM deleted)`. An UPDATE of `title` alone would work without a trigger, since it changes one table. Lab runs neither yet: try them in SQL Server.',
    },
    {
      kind: 'task',
      id: 'ex8-recursive',
      title: 'A trigger that inserts into its own table',
      level: 'exam',
      trap: 'does a trigger fire itself?',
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
      why: 'With RECURSIVE_TRIGGERS ON the chain goes on until the trigger stops it, at most 32 levels. An AFTER trigger runs even when its statement inserted nothing, so a recursive one starts with `IF @@ROWCOUNT = 0 RETURN;`. Lab has no RECURSIVE_TRIGGERS ON: try that part in SQL Server.',
    },
  ],
}
