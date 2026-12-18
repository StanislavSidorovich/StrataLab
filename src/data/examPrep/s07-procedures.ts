// Section 7 of the exam prep page: variables, IF and WHILE, procedures, functions, TRY/CATCH and triggers, run by Lab's
// T-SQL interpreter (src/core/tsqlRun.ts). Checked by the tables a task names and/or by Messages (PRINT lines and
// errors). A trigger task's `then` fires the trigger with the page's own statements, so any correct body passes.
// Each answer was compared with SQL Server 2025 (scripts/mssql-compare.ps1; ROADMAP has the results).
import type { PracticeSection } from '../practiceBook'

// "Fix the trigger / procedure" tasks (the broken code is the cell's starting text; `traps` are what it does before the fix).
const FIX_ONE_ROW = `CREATE OR ALTER TRIGGER dbo.trg_reviews_log ON dbo.reviews AFTER INSERT
AS
BEGIN
  DECLARE @book INT, @member INT;
  SELECT @book = book_id, @member = member_id FROM inserted;
  INSERT INTO log (event, book_id, member_id) VALUES ('review', @book, @member);
END`
const FIX_ONE_ROW_THEN = `INSERT INTO reviews (member_id, book_id, stars, reviewed_on) VALUES
  (2, 1, 4, '2026-07-01'), (2, 2, 3, '2026-07-01'), (2, 3, 5, '2026-07-01');`
const FIX_DELETED = `CREATE OR ALTER TRIGGER dbo.trg_loans_lend ON dbo.loans AFTER INSERT
AS
BEGIN
  INSERT INTO log (event, book_id, member_id)
  SELECT 'lend', book_id, member_id FROM deleted;
END`
const FIX_DELETED_THEN = `INSERT INTO loans (book_id, member_id, loaned_at, due_on) VALUES
  (4, 5, '2026-07-01 10:00', '2026-07-15'),
  (6, 7, '2026-07-01 11:00', '2026-07-15'),
  (14, 11, '2026-07-02 09:30', '2026-07-16');`

const FIX_IF_NULL = `DECLARE @fine DECIMAL(5,2);
SELECT @fine = fine FROM loans WHERE loan_id = 1;
IF @fine = NULL
  PRINT 'No fine'
ELSE
  PRINT CONCAT('Fine: ', @fine);`
const FIX_RETURN_CHECK = `CREATE OR ALTER PROCEDURE dbo.return_loan @loan_id INT
AS
BEGIN
  UPDATE loans SET returned_at = '2026-07-01 10:00' WHERE loan_id = @loan_id;
  PRINT CONCAT('Loan ', @loan_id, ' returned.');
END
GO
EXEC dbo.return_loan @loan_id = 99;
EXEC dbo.return_loan @loan_id = 1;
EXEC dbo.return_loan @loan_id = 8;`
const FIX_RETURN_LOG = `CREATE OR ALTER TRIGGER dbo.trg_loans_return ON dbo.loans AFTER UPDATE
AS
BEGIN
  INSERT INTO log (event, book_id, member_id)
  SELECT 'return', book_id, member_id FROM inserted WHERE returned_at IS NOT NULL;
END`
const FIX_RETURN_LOG_THEN = `UPDATE loans SET returned_at = '2026-07-01 10:00' WHERE loan_id IN (8, 13);
UPDATE loans SET fine = 1.00 WHERE loan_id = 1;`
const FIX_NO_ROLLBACK = `CREATE OR ALTER TRIGGER dbo.trg_loans_limit ON dbo.loans AFTER INSERT
AS
BEGIN
  IF EXISTS (SELECT 1 FROM loans l JOIN inserted i ON i.member_id = l.member_id
             WHERE l.returned_at IS NULL
             GROUP BY l.member_id HAVING COUNT(*) > 3)
    RAISERROR('A member may have at most 3 open loans.', 16, 1);
END`
const FIX_NO_ROLLBACK_THEN = `INSERT INTO loans (book_id, member_id, loaned_at, due_on) VALUES (4, 3, '2026-07-01 10:00', '2026-07-15');
INSERT INTO loans (book_id, member_id, loaned_at, due_on) VALUES (6, 2, '2026-07-01 10:00', '2026-07-15');
PRINT 'after the insert';`
const FIX_OUTPUT_NULL = `CREATE OR ALTER PROCEDURE dbo.pages_lent @member INT, @pages INT OUTPUT
AS
BEGIN
  SELECT @pages = SUM(b.pages) FROM loans l JOIN books b ON b.book_id = l.book_id WHERE l.member_id = @member;
END
GO
DECLARE @p INT;
EXEC dbo.pages_lent @member = 1, @pages = @p OUTPUT;
PRINT CONCAT('Member 1 lent ', @p, ' pages.');
EXEC dbo.pages_lent @member = 10, @pages = @p OUTPUT;
PRINT CONCAT('Member 10 lent ', @p, ' pages.');`

export const PROCEDURES: PracticeSection = {
  id: 'procedures',
  n: 7,
  title: 'Procedures and triggers',
  coverage: { percent: 95, note: 'All lesson 12 procedure and trigger topics except trigger firing order, sp_settriggerorder (Lab can\'t run it yet).' },
  why: {
    title: 'Why this topic: save SQL in the database',
    buildsOn: 'Builds on 1 to 6: queries and changes; now SQL saved in the database.',
    problem: 'The librarian asks for the same report every day: "What has member 3 borrowed?" A stored procedure is a named piece of SQL saved in the database: you call it with `EXEC` and a value, instead of pasting the query again. A trigger is a procedure that the database runs by itself when rows are inserted, updated or deleted.',
    atWork: 'Procedures are the saved reports and actions that an application calls ("lend this book"). Triggers do the rest quietly: a change log of who edited what, blocking bad data, keeping a total up to date.',
    strip: {
      inputs: [
        { sql: 'SELECT loan_id, book_id, member_id FROM loans WHERE member_id = 3 ORDER BY loan_id', table: { caption: 'loans of member 3 (3 of 24 rows)', columns: ['loan_id', 'book_id', 'member_id'], rows: [[3, 3, 3], [10, 6, 3], [19, 11, 3]] } },
      ],
      setup: `CREATE OR ALTER PROCEDURE dbo.loans_of @member_id INT
AS
BEGIN
  SELECT b.title, CAST(l.loaned_at AS DATE) AS loaned_on,
         CASE WHEN l.returned_at IS NULL THEN 'out' ELSE 'back' END AS status
  FROM loans l JOIN books b ON b.book_id = l.book_id
  WHERE l.member_id = @member_id
  ORDER BY l.loaned_at;
END;`,
      query: 'EXEC dbo.loans_of @member_id = 3;',
      note: 'The procedure `loans_of` was saved once: it joins loans to books for one member and says if each book is out or back.',
      output: { kind: 'rows', table: { caption: 'result', columns: ['title', 'loaned_on', 'status'], rows: [['A Short History of Tiles', '2026-01-12', 'back'], ['Winter Birds', '2026-03-31', 'back'], ['Learning SQL by Hand', '2026-06-18', 'out']] } },
    },
    inside: ['Variables, IF, loops and TRY/CATCH', 'Procedures and functions', 'Trigger basics: inserted and deleted', 'Trigger rules: ROLLBACK and constraints'],
    trap: 'A trigger runs once per statement, not once per row. `inserted` can hold many rows, so write the trigger for a set of rows, not for one row.',
  },
  blocks: [
    {
      kind: 'note',
      topic: 'Variables, IF and WHILE',
      text: '`DECLARE @name type = value` makes a variable for the rest of the batch; `SET @x = …` or `SELECT @x = … FROM …` changes it. `IF … ELSE …` and `WHILE … BEGIN … END` run statements; `PRINT` writes a line to Messages. A batch ends at `GO`, and its variables with it.',
      syntax: "DECLARE @n INT = 0;\nWHILE @n < 3\nBEGIN\n  PRINT 'Round ' + CAST(@n AS VARCHAR(5));\n  SET @n = @n + 1;\nEND",
      trap: 'Forget `SET @n = @n + 1` and the loop never ends. Lab stops it after 5,000 rounds; SQL Server runs until you press Stop.',
    },
    {
      kind: 'example',
      id: 'ex-proc-if',
      title: 'A variable and an IF',
      code: 'DECLARE @books INT = (SELECT COUNT(*) FROM books);\nIF @books > 10\n  PRINT \'Many books: \' + CAST(@books AS VARCHAR(5));\nELSE\n  PRINT \'Few books\';',
      sees: 'One line in Messages: the count is kept in `@books` and the IF chooses what to print.',
    },
    {
      kind: 'task',
      id: 'ex7-floors',
      title: 'Shelves per floor',
      level: 'core',
      question:
        "With a `WHILE` over the floors 0, 1 and 2, count the shelves of each floor in `shelves` and PRINT one line per floor: `Floor 0: 2 shelves`, and `Floor 2: 1 shelf` when there is only one (use `IF`). Checked by Messages.",
      ordered: true,
      hints: ['`DECLARE @floor INT = 0, @n INT;` then `WHILE @floor <= 2`.', 'Inside the loop: `SELECT @n = COUNT(*) FROM shelves WHERE floor_no = @floor;`, then `IF @n = 1 PRINT … ELSE PRINT …`, then `SET @floor = @floor + 1;`.', 'PRINT takes text: `CAST(@n AS VARCHAR(5))` turns the number into text for `+`.'],
      solution: `DECLARE @floor INT = 0, @n INT;
WHILE @floor <= 2
BEGIN
  SELECT @n = COUNT(*) FROM shelves WHERE floor_no = @floor;
  IF @n = 1
    PRINT 'Floor ' + CAST(@floor AS VARCHAR(5)) + ': 1 shelf';
  ELSE
    PRINT 'Floor ' + CAST(@floor AS VARCHAR(5)) + ': ' + CAST(@n AS VARCHAR(5)) + ' shelves';
  SET @floor = @floor + 1;
END`,
      prints: true,
      why: "`'Floor ' + @n` without CAST fails in SQL Server: it tries to turn 'Floor ' into a number (Msg 245). CONCAT('Floor ', @n) converts by itself. A WHILE needs BEGIN … END around more than one statement: without it only the first statement repeats.",
    },
    {
      kind: 'task',
      id: 'ex7-break',
      title: 'The first three novels',
      level: 'core',
      question: "With a `WHILE` over `book_id` from 1 to 16, PRINT the titles of the first three books whose genre is Novel. Skip the other books with `CONTINUE` and leave the loop with `BREAK` after the third. Checked by Messages.",
      ordered: true,
      prints: true,
      hints: ['Raise `@id` before any CONTINUE, or the loop stays on the same book.', 'Read the title only when the genre fits: `IF NOT EXISTS (SELECT 1 FROM books WHERE book_id = @id AND genre = \'Novel\') CONTINUE;`', 'Count what you printed: `IF @found = 3 BREAK;`'],
      solution: `DECLARE @id INT = 0, @found INT = 0, @title NVARCHAR(100);
WHILE @id < 16
BEGIN
  SET @id = @id + 1;
  IF NOT EXISTS (SELECT 1 FROM books WHERE book_id = @id AND genre = 'Novel')
    CONTINUE;
  SELECT @title = title FROM books WHERE book_id = @id;
  PRINT @title;
  SET @found = @found + 1;
  IF @found = 3
    BREAK;
END`,
      why: '`CONTINUE` jumps back to the WHILE test, `BREAK` leaves the loop. `genre = \'Novel\'` is not TRUE for the book with no genre, so NOT EXISTS skips it.',
    },
    {
      kind: 'note',
      topic: 'Stored procedures',
      text: '`CREATE PROCEDURE name @p type, @out type OUTPUT AS BEGIN … END` keeps a batch under a name; `EXEC name @p = 1, @out = @v OUTPUT` runs it. `OUTPUT` hands a value back through a variable of the caller; `RETURN n` ends the procedure with a whole number, read with `EXEC @rc = name …`. CREATE PROCEDURE must be the only statement in its batch: put `GO` before what follows.',
      syntax: 'CREATE OR ALTER PROCEDURE dbo.p @id INT, @name NVARCHAR(60) OUTPUT AS\nBEGIN\n  SELECT @name = full_name FROM members WHERE member_id = @id;\n  IF @name IS NULL RETURN 1;\n  RETURN 0;\nEND',
      trap: 'Run CREATE PROCEDURE twice and the second time says Msg 2714 "There is already an object named …". `CREATE OR ALTER` replaces it instead; Check starts from a fresh copy, without your procedure.',
      tryIt: [
        {
          id: 'try-proc-output',
          title: 'OUTPUT hands a value back, but only if the call says OUTPUT too',
          code: 'CREATE OR ALTER PROCEDURE dbo.try_count_loans @member INT, @n INT OUTPUT\nAS\nBEGIN\n  SELECT @n = COUNT(*) FROM loans WHERE member_id = @member;\nEND\nGO\nDECLARE @a INT, @b INT;\nEXEC try_count_loans @member = 1, @n = @a OUTPUT;\nEXEC try_count_loans @member = 1, @n = @b;\nPRINT CONCAT(\'with OUTPUT: \', @a);\nPRINT CONCAT(\'without OUTPUT: \', ISNULL(CAST(@b AS VARCHAR(10)), \'NULL\'));',
          sees: 'Both calls ran the same procedure with the same member. Only the first call carries the answer back; the second forgot the word OUTPUT, so `@b` stays NULL, and no error says so.',
          expect: { prints: ['with OUTPUT: 4', 'without OUTPUT: NULL'] },
        },
      ],
    },
    {
      kind: 'example',
      id: 'ex-proc-procedure',
      title: 'A procedure with an OUTPUT value',
      code: 'CREATE OR ALTER PROCEDURE dbo.count_loans @member_id INT, @n INT OUTPUT\nAS\nBEGIN\n  SELECT @n = COUNT(*) FROM loans WHERE member_id = @member_id;\nEND\nGO\nDECLARE @loans INT;\nEXEC count_loans @member_id = 1, @n = @loans OUTPUT;\nPRINT CONCAT(\'Loans: \', @loans);',
      sees: 'Messages says `Loans: 4`: the value came back through the OUTPUT variable.',
    },
    {
      kind: 'task',
      id: 'ex7-lend',
      title: 'A procedure that lends a book',
      level: 'core',
      question:
        "Write `lend_book @book_id INT, @member_id INT, @loan_id INT OUTPUT`. If the book is out (it has a loan with `returned_at` NULL), set `@loan_id` to NULL and `RETURN 1`. Otherwise add a loan with `loaned_at` '2026-07-01 10:00' and `due_on` '2026-07-15', put its new id in `@loan_id` (`SCOPE_IDENTITY()`) and `RETURN 0`.",
      ordered: false,
      hints: [
        '`IF EXISTS (SELECT 1 FROM loans WHERE book_id = @book_id AND returned_at IS NULL)` finds a book that is out.',
        'In that branch: `BEGIN SET @loan_id = NULL; RETURN 1; END`.',
        'After the INSERT: `SET @loan_id = SCOPE_IDENTITY(); RETURN 0;`',
      ],
      solution: `CREATE OR ALTER PROCEDURE dbo.lend_book @book_id INT, @member_id INT, @loan_id INT OUTPUT
AS
BEGIN
  IF EXISTS (SELECT 1 FROM loans WHERE book_id = @book_id AND returned_at IS NULL)
  BEGIN
    SET @loan_id = NULL;
    RETURN 1;
  END
  INSERT INTO loans (book_id, member_id, loaned_at, due_on)
  VALUES (@book_id, @member_id, '2026-07-01 10:00', '2026-07-15');
  SET @loan_id = SCOPE_IDENTITY();
  RETURN 0;
END`,
      then: `DECLARE @id INT, @rc INT;
EXEC @rc = dbo.lend_book @book_id = 3, @member_id = 4, @loan_id = @id OUTPUT;
PRINT CONCAT('book 3: ', @rc, ', loan ', @id);
EXEC @rc = dbo.lend_book @book_id = 8, @member_id = 4, @loan_id = @id OUTPUT;
PRINT CONCAT('book 8: ', @rc, ', loan ', @id);`,
      writes: ['loans'],
      prints: true,
      why: "An OUTPUT parameter goes both ways: it starts with the caller's value. Had the procedure not set `@loan_id = NULL` before `RETURN 1`, the second call would print loan 25 again, the id of the first call. RETURN carries only a whole number (a status); data goes back through OUTPUT or a result set.",
    },
    {
      kind: 'task',
      id: 'ex7-default-param',
      title: 'A parameter with a default',
      level: 'exam',
      trap: 'city = NULL counts nobody',
      question: "Write `count_members @city NVARCHAR(40) = NULL`: it PRINTs `Members: ` and the number of members in that city, or of all members when no city is given.",
      ordered: true,
      prints: true,
      hints: ['`= NULL` after the type makes the parameter optional.', 'One WHERE for both cases: `WHERE @city IS NULL OR city = @city`.', "Count into a variable, then `PRINT CONCAT('Members: ', @n);`"],
      solution: `CREATE OR ALTER PROCEDURE dbo.count_members @city NVARCHAR(40) = NULL
AS
BEGIN
  DECLARE @n INT;
  SELECT @n = COUNT(*) FROM members WHERE @city IS NULL OR city = @city;
  PRINT CONCAT('Members: ', @n);
END`,
      then: "EXEC dbo.count_members;\nEXEC count_members @city = N'Porto';",
      why: 'A parameter with a default may be left out of EXEC. Here the default is NULL, tested with `IS NULL`: `city = @city` alone would count nobody when `@city` is NULL.',
    },
    {
      kind: 'note',
      topic: 'Scalar functions',
      text: '`CREATE FUNCTION name (@p type) RETURNS type AS BEGIN … RETURN value; END` gives back one value and is used inside a query like a built-in function, once per row. A function cannot change tables. Call it with its schema: `dbo.f(x)`.',
      syntax: 'CREATE OR ALTER FUNCTION dbo.f (@x INT) RETURNS INT\nAS\nBEGIN\n  RETURN @x * 2;\nEND',
    },
    {
      kind: 'example',
      id: 'ex-proc-function',
      title: 'A function used in a query',
      code: 'CREATE OR ALTER FUNCTION dbo.price_with_tax (@price DECIMAL(6,2))\nRETURNS DECIMAL(8,2)\nAS\nBEGIN\n  RETURN @price * 1.06;\nEND\nGO\nSELECT title, price, dbo.price_with_tax(price) AS with_tax\nFROM books\nWHERE genre = \'Tech\'\nORDER BY title;',
      sees: 'Two Tech books, each with the value the function computed for its row.',
    },
    {
      kind: 'task',
      id: 'ex7-late-days',
      title: 'Days late, as a function',
      level: 'core',
      question:
        "Write `dbo.late_days (@due_on DATE, @returned_at DATETIME) RETURNS INT`: how many days after `due_on` the book came back, 0 when it came back on time or early, NULL while it is out.",
      ordered: true,
      hints: ['`DATEDIFF(day, @due_on, @returned_at)` counts the days; it is NULL when `@returned_at` is NULL.', 'A CASE gives 0 for a negative difference: `CASE WHEN … < 0 THEN 0 ELSE … END`.'],
      solution: `CREATE OR ALTER FUNCTION dbo.late_days (@due_on DATE, @returned_at DATETIME)
RETURNS INT
AS
BEGIN
  RETURN CASE WHEN DATEDIFF(day, @due_on, @returned_at) < 0 THEN 0
              ELSE DATEDIFF(day, @due_on, @returned_at) END;
END`,
      then: 'SELECT loan_id, dbo.late_days(due_on, returned_at) AS late_days FROM loans WHERE fine IS NOT NULL ORDER BY loan_id;',
      why: 'Loan 22 has `returned_at` before `due_on` (a wart of the data): DATEDIFF gives -14, the function 0. A NULL in, a NULL out: `NULL < 0` is UNKNOWN, so the CASE goes to ELSE, and DATEDIFF of a NULL is NULL. SQL Server needs the schema in the call (`late_days`, `dbo.f`), a built-in function never has one.',
    },
    {
      kind: 'task',
      id: 'ex7-which-one',
      title: 'Function or procedure?',
      level: 'basic',
      question: 'Which job needs a stored procedure, because a function cannot do it?',
      ordered: false,
      hints: ['What is a function not allowed to do to a table?'],
      solution: '',
      choice: [
        { text: 'Add a loan to loans and give back its new id', right: true, why: 'A function cannot change tables. A procedure inserts and returns the id through OUTPUT.' },
        { text: 'Show the days late next to every loan in a SELECT', why: 'This is what a scalar function is for: it is called inside the query, once per row.' },
        { text: 'Keep only the members with 3 loans or more, in a WHERE', why: 'A scalar function can be used in WHERE; a procedure cannot.' },
        { text: "Compute a price with tax from a price", why: 'One value from one value: a scalar function.' },
      ],
      why: 'A function returns a value and is used inside a query; it changes nothing. A procedure is run with EXEC and may change data, return several values through OUTPUT and use TRY/CATCH.',
    },
    {
      kind: 'note',
      topic: 'TRY and CATCH',
      text: 'An error inside `BEGIN TRY … END TRY` jumps to `BEGIN CATCH … END CATCH` instead of reaching Messages; there `ERROR_NUMBER()`, `ERROR_MESSAGE()` and `ERROR_LINE()` say what happened. The statement that failed changed nothing; the ones before it in the TRY stay done unless a transaction is rolled back.',
      syntax: "BEGIN TRY\n  …\nEND TRY\nBEGIN CATCH\n  PRINT 'Failed: ' + ERROR_MESSAGE();\nEND CATCH",
    },
    {
      kind: 'example',
      id: 'ex-proc-try',
      title: 'An error caught',
      code: 'BEGIN TRY\n  INSERT INTO shelves (shelf_id, label, floor_no) VALUES (1, \'Z9\', 0);\n  PRINT \'Saved\';\nEND TRY\nBEGIN CATCH\n  PRINT CONCAT(\'Failed with error \', ERROR_NUMBER());\nEND CATCH',
      sees: 'Shelf 1 exists already, so the INSERT jumps to CATCH: error 2627, and `Saved` is never printed.',
    },
    {
      kind: 'task',
      id: 'ex7-try',
      title: 'Catch a broken rule',
      level: 'basic',
      question:
        "In a TRY, add a review: member 2, book 1, 6 stars, reviewed '2026-07-01'. In the CATCH, PRINT `Not saved, error ` followed by `ERROR_NUMBER()`. After END CATCH, PRINT `Done`. Checked by Messages and by `reviews` (unchanged).",
      ordered: false,
      hints: ['`stars` has `CHECK (stars BETWEEN 1 AND 5)`: the INSERT fails with error 547.', "In the CATCH: `PRINT CONCAT('Not saved, error ', ERROR_NUMBER());`"],
      solution: `BEGIN TRY
  INSERT INTO reviews (member_id, book_id, stars, reviewed_on)
  VALUES (2, 1, 6, '2026-07-01');
END TRY
BEGIN CATCH
  PRINT CONCAT('Not saved, error ', ERROR_NUMBER());
END CATCH
PRINT 'Done';`,
      writes: ['reviews'],
      prints: true,
      why: 'Without TRY the INSERT would put Msg 547 in Messages and the script would go on anyway (an error ends only its statement). TRY/CATCH lets the script decide what to do. `ERROR_MESSAGE()` gives the text of the error; in SQL Server it names the constraint, the database and the column, which Lab cannot (DuckDB does not say them), so this task prints the number.',
    },
    {
      kind: 'note',
      topic: 'Triggers',
      text: 'A trigger runs by itself after (`AFTER INSERT`, `AFTER UPDATE`, `AFTER DELETE`) or instead of (`INSTEAD OF …`) a statement on its table, once per statement, however many rows it touched (even none). Inside it, `inserted` holds the new rows and `deleted` the old ones (an UPDATE has both). Write it for many rows: join or select from `inserted`, never read one value of it into a variable.',
      syntax: 'CREATE OR ALTER TRIGGER dbo.trg ON dbo.loans AFTER INSERT\nAS\nBEGIN\n  INSERT INTO log (event, book_id, member_id)\n  SELECT \'lend\', book_id, member_id FROM inserted;\nEND',
      trap: 'A trigger stays after your script: it fires on every later statement, in any task. Restore tables drops the triggers, procedures and functions made on this page.',
      tryIt: [
        {
          id: 'try-trg-insert',
          title: 'INSERT: inserted has the new row, deleted is empty',
          code: 'CREATE OR ALTER TRIGGER dbo.trg_try_counts ON dbo.reviews AFTER INSERT, UPDATE, DELETE\nAS\nBEGIN\n  DECLARE @i INT = (SELECT COUNT(*) FROM inserted), @d INT = (SELECT COUNT(*) FROM deleted);\n  PRINT CONCAT(\'inserted: \', @i, \', deleted: \', @d);\nEND\nGO\nINSERT INTO reviews (member_id, book_id, stars, reviewed_on) VALUES (2, 1, 4, \'2026-07-01\');\nSELECT member_id, book_id, stars FROM reviews WHERE member_id = 2 AND book_id = 1;',
          sees: 'Messages says `inserted: 1, deleted: 0`, and the trace under it shows the new row in `inserted` and nothing in `deleted`.',
          expect: { rows: [[2, 1, 4]], prints: ['inserted: 1, deleted: 0'], fired: ['trg_try_counts'] },
        },
        {
          id: 'try-trg-update',
          title: 'UPDATE: deleted has the old row, inserted the new one',
          code: 'CREATE OR ALTER TRIGGER dbo.trg_try_change ON dbo.reviews AFTER UPDATE\nAS\nBEGIN\n  DECLARE @old INT = (SELECT stars FROM deleted), @new INT = (SELECT stars FROM inserted);\n  PRINT CONCAT(\'stars: \', @old, \' -> \', @new);\nEND\nGO\nUPDATE reviews SET stars = 5 WHERE member_id = 3 AND book_id = 6;',
          sees: 'An UPDATE has both tables: the row as it was (2 stars) in `deleted` and as it is now (5 stars) in `inserted`. Messages says `stars: 2 -> 5`.',
          expect: { prints: ['stars: 2 -> 5'], fired: ['trg_try_change'] },
        },
        {
          id: 'try-trg-delete',
          title: 'DELETE: only deleted holds the row',
          code: 'CREATE OR ALTER TRIGGER dbo.trg_try_counts ON dbo.reviews AFTER INSERT, UPDATE, DELETE\nAS\nBEGIN\n  DECLARE @i INT = (SELECT COUNT(*) FROM inserted), @d INT = (SELECT COUNT(*) FROM deleted);\n  PRINT CONCAT(\'inserted: \', @i, \', deleted: \', @d);\nEND\nGO\nDELETE FROM reviews WHERE member_id = 1 AND book_id = 1;\nSELECT COUNT(*) AS reviews FROM reviews;',
          sees: 'The review is gone from the table, but its last values are in `deleted`: `inserted` is empty. Messages says `inserted: 0, deleted: 1`.',
          expect: { rows: [[14]], prints: ['inserted: 0, deleted: 1'], fired: ['trg_try_counts'] },
        },
        {
          id: 'try-trg-once',
          title: 'Once per statement, not once per row',
          code: 'CREATE OR ALTER TRIGGER dbo.trg_try_counts ON dbo.reviews AFTER INSERT, UPDATE, DELETE\nAS\nBEGIN\n  DECLARE @i INT = (SELECT COUNT(*) FROM inserted), @d INT = (SELECT COUNT(*) FROM deleted);\n  PRINT CONCAT(\'inserted: \', @i, \', deleted: \', @d);\nEND\nGO\nINSERT INTO reviews (member_id, book_id, stars, reviewed_on) VALUES\n  (2, 1, 4, \'2026-07-01\'), (2, 2, 3, \'2026-07-01\'), (2, 3, 5, \'2026-07-01\');\nUPDATE reviews SET stars = 1 WHERE stars = 99;\nSELECT * FROM reviews WHERE stars = 99;',
          sees: 'Three new rows, but one line `inserted: 3, deleted: 0`: the trigger ran once. The UPDATE found no row and the trigger still ran once, with both tables empty (`inserted: 0, deleted: 0`). The last query has no rows: 0 rows.',
          expect: { rows: [], prints: ['inserted: 3, deleted: 0', 'inserted: 0, deleted: 0'], fired: ['trg_try_counts', 'trg_try_counts'] },
        },
      ],
    },
    {
      kind: 'example',
      id: 'ex-proc-trigger',
      title: 'A trigger that writes to the log',
      code: 'CREATE OR ALTER TRIGGER dbo.trg_reviews_note ON dbo.reviews AFTER INSERT\nAS\nBEGIN\n  INSERT INTO log (event, book_id, member_id)\n  SELECT \'review\', book_id, member_id FROM inserted;\nEND\nGO\nINSERT INTO reviews (member_id, book_id, stars, reviewed_on)\nVALUES (10, 4, 5, \'2026-07-01\');\n\nSELECT event, book_id, member_id FROM log;',
      sees: 'One row in the log that no statement of yours wrote there: the trigger did. It is dropped after the run.',
    },
    {
      kind: 'task',
      id: 'ex7-log-insert',
      title: 'Log every new loan',
      level: 'core',
      question:
        "Write the trigger `trg_loans_lend` on `loans`, AFTER INSERT: one row in `log` per new loan, with `event` 'lend' and the loan's `book_id` and `member_id`.",
      ordered: false,
      hints: ['`CREATE OR ALTER TRIGGER dbo.trg_loans_lend ON dbo.loans AFTER INSERT AS BEGIN … END`', "Set-based: `INSERT INTO log (event, book_id, member_id) SELECT 'lend', book_id, member_id FROM inserted;`"],
      solution: `CREATE OR ALTER TRIGGER dbo.trg_loans_lend ON dbo.loans AFTER INSERT
AS
BEGIN
  INSERT INTO log (event, book_id, member_id)
  SELECT 'lend', book_id, member_id FROM inserted;
END`,
      then: `INSERT INTO loans (book_id, member_id, loaned_at, due_on) VALUES
  (4, 5, '2026-07-01 10:00', '2026-07-15'),
  (6, 7, '2026-07-01 11:00', '2026-07-15'),
  (14, 11, '2026-07-02 09:30', '2026-07-16');`,
      writes: ['log', 'loans'],
      why: 'The trigger runs once for the three rows, and `inserted` holds all three: one INSERT … SELECT writes three log rows. A trigger that read `inserted` into a variable would log one of them (task 7.15 shows it).',
    },
    {
      kind: 'task',
      id: 'ex7-log-price',
      title: 'Log price changes, old and new',
      level: 'exam',
      trap: 'UPDATE(price) is not "it changed"',
      question:
        "Write `trg_books_price` on `books`, AFTER UPDATE: when the statement set `price` (`UPDATE(price)`), log each book whose price really changed, with `event` 'price', its `book_id`, and `note` like `35.00 -> 38.50` (old price, then new).",
      ordered: false,
      hints: [
        '`IF UPDATE(price)` is true when the SET names `price`, even if no value changed: the third UPDATE.',
        'Old and new side by side: `FROM inserted i JOIN deleted d ON d.book_id = i.book_id WHERE d.price <> i.price`.',
        "The note: `CAST(d.price AS VARCHAR(10)) + ' -> ' + CAST(i.price AS VARCHAR(10))`.",
      ],
      solution: `CREATE OR ALTER TRIGGER dbo.trg_books_price ON dbo.books AFTER UPDATE
AS
BEGIN
  IF UPDATE(price)
    INSERT INTO log (event, book_id, note)
    SELECT 'price', i.book_id, CAST(d.price AS VARCHAR(10)) + ' -> ' + CAST(i.price AS VARCHAR(10))
    FROM inserted i
    JOIN deleted d ON d.book_id = i.book_id
    WHERE d.price <> i.price;
END`,
      then: `UPDATE books SET price = price * 1.10 WHERE genre = 'Tech';
UPDATE books SET genre = 'Novel' WHERE book_id = 10;
UPDATE books SET price = price WHERE book_id = 1;`,
      writes: ['log', 'books'],
      why: '`UPDATE(price)` answers "did the SET name the column?", not "did a value change?": the third UPDATE names it and changes nothing, so only the join of `deleted` (before) with `inserted` (after) on the key finds the rows that really changed. The second UPDATE does not name price, so the trigger fires and logs nothing.',
    },
    {
      kind: 'note',
      topic: 'Trigger rules',
      text: 'An `INSTEAD OF` trigger runs in place of the statement, so it must make the change itself. Constraints are checked before `AFTER` triggers: a row that breaks one never reaches the trigger. `ROLLBACK TRANSACTION` inside a trigger undoes the whole statement, and the batch ends with Msg 3609. If a constraint can state the rule, use it; a trigger is for rules that need other rows or tables. `DISABLE TRIGGER name ON table` keeps a trigger but stops it firing, `ENABLE TRIGGER` switches it back, `DROP TRIGGER name` removes it. A trigger can fire another trigger, up to 32 levels deep; `TRIGGER_NESTLEVEL()` says how deep you are.',
      syntax: 'CREATE OR ALTER TRIGGER dbo.trg ON dbo.reviews INSTEAD OF INSERT\nAS\nBEGIN\n  INSERT INTO reviews (member_id, book_id, stars, reviewed_on)\n  SELECT member_id, book_id, stars, reviewed_on FROM inserted\n  WHERE stars >= 2;\nEND\nGO\nDISABLE TRIGGER trg ON dbo.reviews;\nENABLE TRIGGER trg ON dbo.reviews;\nDROP TRIGGER trg;',
    },
    {
      kind: 'task',
      id: 'ex7-instead-delete',
      title: 'Delete an author and their books',
      level: 'core',
      question:
        "`books.author_id` has no ON DELETE action, so deleting an author with books fails (Msg 547). Write `trg_authors_delete` on `authors`, INSTEAD OF DELETE: first delete the authors' books, then the authors themselves. (Loans and reviews of those books go by their own ON DELETE CASCADE.)",
      ordered: false,
      hints: ['INSTEAD OF DELETE runs your trigger and not the DELETE: the trigger must delete the authors itself.', '`deleted` holds the authors the DELETE would have removed: `WHERE author_id IN (SELECT author_id FROM deleted)`.', 'Children first: books, then authors.'],
      solution: `CREATE OR ALTER TRIGGER dbo.trg_authors_delete ON dbo.authors INSTEAD OF DELETE
AS
BEGIN
  DELETE FROM books WHERE author_id IN (SELECT author_id FROM deleted);
  DELETE FROM authors WHERE author_id IN (SELECT author_id FROM deleted);
END`,
      then: 'DELETE FROM authors WHERE author_id = 4;',
      writes: ['authors', 'books', 'loans', 'reviews'],
      why: 'Author 4 wrote books 7 and 8; their 4 loans and 3 reviews go by cascade, then the author. The DELETE inside an INSTEAD OF trigger on its own table does not fire the trigger again: it deletes for real. Forget that second DELETE and nothing happens to the author, without any error.',
    },
    {
      kind: 'task',
      id: 'ex7-instead-insert',
      title: 'Keep the good reviews',
      level: 'core',
      question:
        "Only a member who borrowed a book may review it. Write `trg_reviews_check` on `reviews`, INSTEAD OF INSERT: insert the rows whose member has a loan of that book, and when some were refused, PRINT `Refused: ` and how many (`Refused: 1`).",
      ordered: false,
      hints: [
        "The rows to keep: `INSERT INTO reviews (…) SELECT … FROM inserted i WHERE EXISTS (SELECT 1 FROM loans l WHERE l.member_id = i.member_id AND l.book_id = i.book_id);`",
        'Count the others with NOT EXISTS into a variable; `IF @n > 0 PRINT …`.',
        'The second INSERT adds no row: the trigger still fires, with an empty `inserted`, and must print nothing.',
      ],
      solution: `CREATE OR ALTER TRIGGER dbo.trg_reviews_check ON dbo.reviews INSTEAD OF INSERT
AS
BEGIN
  INSERT INTO reviews (member_id, book_id, stars, reviewed_on)
  SELECT i.member_id, i.book_id, i.stars, i.reviewed_on
  FROM inserted i
  WHERE EXISTS (SELECT 1 FROM loans l WHERE l.member_id = i.member_id AND l.book_id = i.book_id);

  DECLARE @n INT = (SELECT COUNT(*) FROM inserted i
                    WHERE NOT EXISTS (SELECT 1 FROM loans l WHERE l.member_id = i.member_id AND l.book_id = i.book_id));
  IF @n > 0 PRINT CONCAT('Refused: ', @n);
END`,
      then: `INSERT INTO reviews (member_id, book_id, stars, reviewed_on) VALUES
  (2, 8, 4, '2026-07-01'), (3, 1, 5, '2026-07-01'), (9, 12, 3, '2026-07-01');
INSERT INTO reviews (member_id, book_id, stars, reviewed_on)
SELECT member_id, book_id, stars, reviewed_on FROM reviews WHERE stars > 5;`,
      writes: ['reviews'],
      prints: true,
      why: 'Member 3 never borrowed book 1: that row is refused, the other two are kept. An AFTER trigger could only undo the whole statement (ROLLBACK); INSTEAD OF decides row by row. The second INSERT shows a trigger fires once per statement even for zero rows: a trigger that printed `Refused: 0` there would be wrong.',
    },
    {
      kind: 'task',
      id: 'ex7-report-refused',
      title: 'Say which rows were refused',
      level: 'exam',
      trap: 'report before you insert',
      question:
        "A book that is out cannot be lent again. Write `trg_loans_out` on `loans`, INSTEAD OF INSERT: insert the rows whose book is not out (no loan of it with `returned_at` NULL), and PRINT one line for each refused row: `Book 8 is out`. Use a cursor over the refused rows, in `book_id` order.",
      ordered: false,
      hints: [
        'A book is out when `EXISTS (SELECT 1 FROM loans l WHERE l.book_id = i.book_id AND l.returned_at IS NULL)`.',
        'Declare the cursor and print the refused rows before you insert the good ones, or the new loans count as "out" too.',
        'The good rows: `INSERT INTO loans (book_id, member_id, loaned_at, due_on) SELECT … FROM inserted i WHERE NOT EXISTS (…);`',
      ],
      solution: `CREATE OR ALTER TRIGGER dbo.trg_loans_out ON dbo.loans INSTEAD OF INSERT
AS
BEGIN
  DECLARE @book INT;
  DECLARE c CURSOR LOCAL FOR
    SELECT i.book_id FROM inserted i
    WHERE EXISTS (SELECT 1 FROM loans l WHERE l.book_id = i.book_id AND l.returned_at IS NULL)
    ORDER BY i.book_id;
  OPEN c;
  FETCH NEXT FROM c INTO @book;
  WHILE @@FETCH_STATUS = 0
  BEGIN
    PRINT CONCAT('Book ', @book, ' is out');
    FETCH NEXT FROM c INTO @book;
  END
  CLOSE c;
  DEALLOCATE c;

  INSERT INTO loans (book_id, member_id, loaned_at, due_on)
  SELECT i.book_id, i.member_id, i.loaned_at, i.due_on
  FROM inserted i
  WHERE NOT EXISTS (SELECT 1 FROM loans l WHERE l.book_id = i.book_id AND l.returned_at IS NULL);
END`,
      then: `INSERT INTO loans (book_id, member_id, loaned_at, due_on) VALUES
  (4, 5, '2026-07-01 10:00', '2026-07-15'),
  (8, 7, '2026-07-01 11:00', '2026-07-15'),
  (12, 11, '2026-07-02 09:30', '2026-07-16');`,
      writes: ['loans'],
      prints: true,
      why: 'Books 8 and 12 are out, so only book 4 is lent. A PRINT of just the number (`Refused: 2`) would not say which rows to fix; one line per row does.',
    },
    {
      kind: 'note',
      topic: 'Cursors',
      text: 'A cursor walks a result one row at a time: `DECLARE c CURSOR FOR SELECT …; OPEN c; FETCH NEXT FROM c INTO @a, @b; WHILE @@FETCH_STATUS = 0 BEGIN … FETCH NEXT FROM c INTO @a, @b; END; CLOSE c; DEALLOCATE c;`. Use one when each row needs a procedure call; for everything else a set-based statement is shorter and faster.',
      trap: 'The FETCH comes twice: once before the loop, once at its end. Forget the second and the loop never ends.',
    },
    {
      kind: 'example',
      id: 'ex-proc-cursor',
      title: 'Walk the shelves one by one',
      code: 'DECLARE @label VARCHAR(10);\nDECLARE c CURSOR FOR SELECT label FROM shelves WHERE floor_no = 0 ORDER BY label;\nOPEN c;\nFETCH NEXT FROM c INTO @label;\nWHILE @@FETCH_STATUS = 0\nBEGIN\n  PRINT \'Shelf \' + @label;\n  FETCH NEXT FROM c INTO @label;\nEND;\nCLOSE c;\nDEALLOCATE c;',
      sees: 'Two lines, one per shelf of floor 0: the loop ran once for each row.',
    },
    {
      kind: 'task',
      id: 'ex7-cursor',
      title: 'Fine late returns, one loan at a time',
      level: 'core',
      question:
        "Write the procedure `charge_fine @loan_id INT`: set that loan's `fine` to 0.50 per day late (`DATEDIFF(day, due_on, returned_at)`), then PRINT `Fine for loan 19: 4.00`. Then the trigger `trg_loans_return` on `loans`, AFTER UPDATE: when `returned_at` was set, walk the returned loans that came back after `due_on` with a cursor, in `loan_id` order, and EXEC the procedure for each.",
      ordered: false,
      hints: [
        "Procedure: `UPDATE loans SET fine = 0.50 * DATEDIFF(day, due_on, returned_at) WHERE loan_id = @loan_id;` then read the fine into a DECIMAL(5,2) variable for the PRINT.",
        "Trigger: `IF UPDATE(returned_at)`, then `DECLARE c CURSOR FOR SELECT loan_id FROM inserted WHERE CAST(returned_at AS DATE) > due_on ORDER BY loan_id;`",
        'Inside the loop: `EXEC dbo.charge_fine @loan_id = @id;` and the second FETCH. CLOSE and DEALLOCATE after it.',
      ],
      solution: `CREATE OR ALTER PROCEDURE dbo.charge_fine @loan_id INT
AS
BEGIN
  DECLARE @fine DECIMAL(5,2);
  UPDATE loans SET fine = 0.50 * DATEDIFF(day, due_on, returned_at) WHERE loan_id = @loan_id;
  SELECT @fine = fine FROM loans WHERE loan_id = @loan_id;
  PRINT CONCAT('Fine for loan ', @loan_id, ': ', @fine);
END
GO
CREATE OR ALTER TRIGGER dbo.trg_loans_return ON dbo.loans AFTER UPDATE
AS
BEGIN
  IF UPDATE(returned_at)
  BEGIN
    DECLARE @id INT;
    DECLARE c CURSOR LOCAL FOR
      SELECT loan_id FROM inserted WHERE CAST(returned_at AS DATE) > due_on ORDER BY loan_id;
    OPEN c;
    FETCH NEXT FROM c INTO @id;
    WHILE @@FETCH_STATUS = 0
    BEGIN
      EXEC dbo.charge_fine @loan_id = @id;
      FETCH NEXT FROM c INTO @id;
    END
    CLOSE c;
    DEALLOCATE c;
  END
END`,
      then: "UPDATE loans SET returned_at = '2026-07-10 12:00' WHERE loan_id IN (19, 20, 21);",
      writes: ['loans'],
      prints: true,
      why: 'Loan 19 was due on 2 July: 8 days, 4.00; loan 20 one day, 0.50; loan 21 was due on 13 July and gets no fine. The procedure\'s own UPDATE of `loans` does not fire the trigger again: SQL Server\'s RECURSIVE_TRIGGERS is OFF by default, and it does not set `returned_at` anyway. `CURSOR LOCAL` keeps the name to this trigger, so a second firing does not meet a cursor `c` that is still open.',
    },
    {
      kind: 'task',
      id: 'ex7-once-per-statement',
      title: 'How often does it fire?',
      level: 'exam',
      trap: 'once per statement, not per row',
      question:
        "A trigger on `loans` is `AFTER INSERT AS PRINT 'loan added';`. One INSERT adds three loans with one VALUES list. How many times does Messages say `loan added`?",
      ordered: false,
      hints: ['Is a trigger tied to rows or to statements?'],
      solution: '',
      choice: [
        { text: 'Three times, once per row', why: 'That is a row-level trigger (FOR EACH ROW) of Oracle or PostgreSQL. SQL Server has no such trigger.' },
        { text: 'Once', right: true, why: 'A SQL Server trigger fires once per statement; `inserted` holds the three rows.' },
        { text: 'Never: PRINT is not allowed in a trigger', why: 'PRINT works in a trigger, though a trigger that talks is unusual outside practice.' },
        { text: 'Once per row, but only if the trigger has a cursor', why: 'A cursor walks rows inside the one firing; it does not make the trigger fire more often.' },
      ],
      why: 'Once per statement, even for a statement that touched no row: an UPDATE whose WHERE matches nothing still fires its AFTER UPDATE trigger, with empty `inserted` and `deleted`.',
    },
    {
      kind: 'task',
      id: 'ex7-one-row',
      title: 'A trigger that assumes one row',
      level: 'exam',
      trap: 'a variable keeps only one row',
      question:
        "This trigger logs new loans:\n\n```\nCREATE TRIGGER trg_lend_one ON dbo.loans AFTER INSERT AS\nBEGIN\n  DECLARE @book INT, @member INT;\n  SELECT @book = book_id, @member = member_id FROM inserted;\n  INSERT INTO log (event, book_id, member_id) VALUES ('lend', @book, @member);\nEND\n```\n\nOne INSERT adds three loans. What is in `log` afterwards?",
      ordered: false,
      hints: ['What does `SELECT @x = col FROM t` do when t has three rows?'],
      solution: '',
      choice: [
        { text: 'Three rows, one per loan', why: 'The INSERT … VALUES in the trigger runs once and adds one row.' },
        { text: 'One row, for one of the three loans, and no error', right: true, why: '`SELECT @x = col` over several rows assigns once per row and keeps the last one read; which one is last is not defined.' },
        { text: 'Nothing: Msg 512, "Subquery returned more than 1 value"', why: 'That is what `SET @book = (SELECT book_id FROM inserted)` would do, and the error would undo the INSERT of the three loans too.' },
        { text: 'One row with NULLs: variables cannot be read from a table of several rows', why: 'They can: the assignment happens, row after row.' },
      ],
      why: 'Silent and wrong: two loans are never logged, and a test with one row would pass. Read `inserted` as a table: `INSERT INTO log … SELECT … FROM inserted`.',
    },
    {
      kind: 'task',
      id: 'ex7-rollback',
      title: 'ROLLBACK inside a trigger',
      level: 'exam',
      trap: 'ROLLBACK also stops the batch',
      question:
        "A trigger on `reviews`, AFTER INSERT, does `IF EXISTS (SELECT 1 FROM inserted WHERE stars = 1) BEGIN RAISERROR('No one-star reviews.', 16, 1); ROLLBACK TRANSACTION; END`. This batch runs:\n\n```\nINSERT INTO reviews (member_id, book_id, stars, reviewed_on) VALUES\n  (2, 8, 4, '2026-07-01'), (9, 12, 1, '2026-07-01');\nPRINT 'after the insert';\n```\n\nWhat happens?",
      ordered: false,
      hints: ['ROLLBACK in a trigger undoes the whole transaction the statement ran in, and SQL Server then ends the batch.'],
      solution: '',
      choice: [
        { text: "Both rows are undone, the batch stops (Msg 3609) and 'after the insert' is not printed", right: true, why: 'ROLLBACK undoes the INSERT, both rows; SQL Server then aborts the batch: "The transaction ended in the trigger."' },
        { text: "The four-star row is kept, the one-star row is undone, then 'after the insert'", why: 'A trigger cannot undo part of its statement: ROLLBACK takes all of it.' },
        { text: "Both rows are undone, then 'after the insert' is printed", why: 'After a ROLLBACK in a trigger, the rest of the batch does not run (Msg 3609).' },
        { text: 'Both rows are kept: RAISERROR in a trigger only writes a message', why: 'RAISERROR alone would keep them; here ROLLBACK follows it.' },
      ],
      why: 'Messages shows the RAISERROR (Msg 50000), then Msg 3609 "The transaction ended in the trigger. The batch has been aborted." The next batch, after GO, runs as usual. To refuse only some rows, use INSTEAD OF (task 7.11).',
    },
    {
      kind: 'task',
      id: 'ex7-constraint-or-trigger',
      title: 'Constraint or trigger?',
      level: 'basic',
      question: 'Which rule needs a trigger, because no constraint can state it?',
      ordered: false,
      hints: ['What can a CHECK look at?'],
      solution: '',
      choice: [
        { text: 'A review has 1 to 5 stars', why: 'One column of one row: `CHECK (stars BETWEEN 1 AND 5)`.' },
        { text: 'A member may have at most 3 books out at the same time', right: true, why: 'It depends on other rows of loans; a CHECK sees only the row being written.' },
        { text: 'No two members have the same email', why: 'UNIQUE.' },
        { text: 'A loan must belong to a book that exists', why: 'FOREIGN KEY.' },
      ],
      why: 'Use a constraint whenever one can say it: it is shorter and cannot be forgotten. A trigger is for rules across rows or tables, and for doing something when data changes (logging).',
    },
    {
      kind: 'task',
      id: 'ex7-disable',
      title: 'Off, on, gone',
      level: 'core',
      question:
        "Write the trigger `trg_reviews_log` on `reviews`, AFTER INSERT, that logs `'review'`, `book_id` and `member_id` in `log`. Then, all dated '2026-07-01' with 5 stars by member 10: disable it and review book 1; enable it and review book 2; drop it and review book 3.",
      ordered: false,
      writes: ['reviews', 'log'],
      hints: ['`CREATE TRIGGER` must be alone in its batch: put GO after it.', '`DISABLE TRIGGER dbo.trg_reviews_log ON dbo.reviews;`', '`DROP TRIGGER dbo.trg_reviews_log;`'],
      solution: `CREATE OR ALTER TRIGGER dbo.trg_reviews_log ON dbo.reviews AFTER INSERT
AS
BEGIN
  INSERT INTO log (event, book_id, member_id)
  SELECT 'review', book_id, member_id FROM inserted;
END
GO
DISABLE TRIGGER dbo.trg_reviews_log ON dbo.reviews;
INSERT INTO reviews (member_id, book_id, stars, reviewed_on) VALUES (10, 1, 5, '2026-07-01');
ENABLE TRIGGER dbo.trg_reviews_log ON dbo.reviews;
INSERT INTO reviews (member_id, book_id, stars, reviewed_on) VALUES (10, 2, 5, '2026-07-01');
DROP TRIGGER dbo.trg_reviews_log;
INSERT INTO reviews (member_id, book_id, stars, reviewed_on) VALUES (10, 3, 5, '2026-07-01');`,
      why: 'Three reviews are added and the log has one row, for book 2: the only INSERT made while the trigger was on.',
    },
    {
      kind: 'task',
      id: 'ex7-nested',
      title: 'A trigger fires a trigger',
      level: 'core',
      question:
        "`reviews` has an AFTER INSERT trigger that inserts a row into `log`. `log` has its own AFTER INSERT trigger, `PRINT 'logged';`. The server settings are the default ones. What happens on one INSERT into `reviews`?",
      ordered: false,
      hints: ['The first trigger runs an INSERT, like any other statement.'],
      solution: '',
      choice: [
        { text: 'Both triggers fire: `logged` is printed', right: true, why: 'The INSERT inside the first trigger fires the trigger of the log: nested triggers are on by default, up to 32 levels.' },
        { text: 'Only the first fires: triggers never fire from inside a trigger', why: 'They do. What is off by default is recursion: a trigger firing itself.' },
        { text: 'An error: a table with a trigger cannot be changed by a trigger', why: 'It is allowed.' },
        { text: 'Only the trigger of the log fires', why: 'The statement is an INSERT into reviews, so its trigger fires first.' },
      ],
      why: 'This is a nested trigger. When one table has several AFTER triggers, their order is not guaranteed; SQL Server can fix the first and the last with `sp_settriggerorder`.',
    },
    {
      kind: 'task',
      id: 'ex7-no-before',
      title: 'BEFORE INSERT in SQL Server',
      level: 'exam',
      trap: 'SQL Server has no BEFORE trigger',
      question:
        'A MySQL course would write `CREATE TRIGGER dbo.t ON dbo.loans BEFORE INSERT AS …` to decide which rows of an INSERT get in. What does SQL Server do with that line, and what do you write instead?',
      ordered: false,
      hints: ['SQL Server knows two kinds of DML trigger. One runs after the change, the other in place of it.'],
      solution: '',
      choice: [
        { text: 'It works as in MySQL: the trigger runs before the row is written', why: 'There is no BEFORE keyword in SQL Server.' },
        { text: 'An error. Only AFTER (also written FOR) and INSTEAD OF exist; write INSTEAD OF INSERT and insert the rows that pass', right: true, why: 'INSTEAD OF runs in place of the INSERT, so the rows you leave out are never written.' },
        { text: 'An error. Write AFTER INSERT, which runs before the row is written', why: 'AFTER runs when the row is already in the table. To refuse it you must undo it (ROLLBACK, or a DELETE).' },
        { text: 'It is accepted but never fires until you run ENABLE TRIGGER', why: 'The statement is refused as a whole; no trigger is made.' },
      ],
      why: 'SQL Server answers Msg 195: \'BEFORE\' is not a recognized trigger, and no trigger is made. AFTER (or FOR, the same) runs once the change has been made; INSTEAD OF replaces it, and nothing is written unless the trigger writes it. That is the closest SQL Server comes to a BEFORE trigger.',
    },
    {
      kind: 'task',
      id: 'ex7-read-only',
      title: 'Changing inserted',
      level: 'exam',
      trap: 'inserted and deleted are read-only',
      question:
        'An AFTER INSERT trigger on `books` should lift every new price under 10 to 10. A student writes `UPDATE inserted SET price = 10 WHERE price < 10;` in it. What happens in SQL Server?',
      ordered: false,
      hints: ['Is `inserted` a table you can write to, or a picture of the rows the statement wrote?'],
      solution: '',
      choice: [
        { text: 'The new books get price 10 in `books`', why: '`inserted` is not the table; changing it, if it were allowed, would not reach the table.' },
        { text: 'Only the copy in `inserted` changes; `books` keeps the old price and nothing is said', why: 'SQL Server does not let you try: you get an error, not a silent no-op.' },
        { text: 'An error: `inserted` and `deleted` cannot be updated. Update `books`, joined to `inserted` on `book_id`', right: true, why: 'They are read-only. The change goes to the real table: `UPDATE b SET price = 10 FROM books b JOIN inserted i ON i.book_id = b.book_id WHERE i.price < 10`.' },
        { text: 'It works, but only in an INSTEAD OF trigger', why: 'Read-only in both kinds. In an INSTEAD OF trigger you decide what is written by your own INSERT, not by changing `inserted`.' },
      ],
      why: 'Msg 286 in SQL Server, already when the trigger is created: the logical tables INSERTED and DELETED cannot be updated. Lab refuses it too, in its own words. To change the rows a statement wrote, join the real table to `inserted` on the key.',
    },
    {
      kind: 'task',
      id: 'ex7-empty-update',
      title: 'One line per UPDATE, none for nothing',
      level: 'exam',
      trap: 'it also runs when no row changed',
      question:
        "Write `trg_books_batch` on `books`, AFTER UPDATE: for each UPDATE statement add one row to `log` with event `batch` and the note `N books` (`2 books`), N being the number of books it changed. An UPDATE that changes no book must leave no row. The test runs three UPDATEs, the second with a WHERE that matches nothing.",
      ordered: false,
      writes: ['log'],
      hints: [
        'A trigger fires for every statement, also one that touched no row. Then `inserted` is empty, and `SELECT COUNT(*) FROM inserted` still gives one row: 0.',
        'Open the trigger with a guard: `IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;`',
        '`INSERT INTO log (event, note) SELECT \'batch\', CONCAT(COUNT(*), \' books\') FROM inserted;`',
      ],
      solution: `CREATE OR ALTER TRIGGER dbo.trg_books_batch ON dbo.books AFTER UPDATE
AS
BEGIN
  IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;
  INSERT INTO log (event, note)
  SELECT 'batch', CONCAT(COUNT(*), ' books') FROM inserted;
END`,
      then: `UPDATE books SET price = price + 1 WHERE genre = 'Nature';
UPDATE books SET price = price + 1 WHERE book_id = 999;
UPDATE books SET price = price + 1 WHERE genre = 'Crime';`,
      why: 'Two rows: `2 books` (Nature) and `3 books` (Crime). The middle UPDATE fired the trigger with an empty `inserted`; without the guard the aggregate COUNT(*) would still return one row and log `0 books`. `IF @@ROWCOUNT = 0 RETURN;` as the very first statement does the same: it holds the number of rows of the statement that fired the trigger.',
    },
    {
      kind: 'task',
      id: 'ex7-fix-one-row',
      title: 'Fix the trigger: three reviews, one log row',
      level: 'core',
      question:
        "This trigger should write one row in `log` for every new review (`event` 'review', with its `book_id` and `member_id`). One INSERT adds three reviews, and the log gets only one row. Fix the trigger in the cell so that every review is logged. Check adds three reviews with one INSERT and compares `log` and `reviews` with the answer's.",
      ordered: false,
      start: FIX_ONE_ROW,
      writes: ['log', 'reviews'],
      hints: [
        'What does `SELECT @book = book_id FROM inserted` do when `inserted` has three rows?',
        'A variable holds one value. Read `inserted` as a table instead, in an `INSERT … SELECT`.',
        "`INSERT INTO log (event, book_id, member_id) SELECT 'review', book_id, member_id FROM inserted;`",
      ],
      solution: `CREATE OR ALTER TRIGGER dbo.trg_reviews_log ON dbo.reviews AFTER INSERT
AS
BEGIN
  INSERT INTO log (event, book_id, member_id)
  SELECT 'review', book_id, member_id FROM inserted;
END`,
      then: FIX_ONE_ROW_THEN,
      traps: [{ code: `${FIX_ONE_ROW}\nGO\n${FIX_ONE_ROW_THEN}`, says: 'The trigger still reads one row of `inserted` into variables: two of the three reviews are not logged.' }],
      why: '`SELECT @x = col FROM inserted` over three rows assigns three times and keeps the last value it read: one log row, no error. A test with a single review would have passed. A trigger runs once per statement, so write it for many rows: `INSERT … SELECT … FROM inserted`.',
    },
    {
      kind: 'task',
      id: 'ex7-fix-deleted',
      title: 'Fix the trigger: it logs nothing',
      level: 'core',
      question:
        "This trigger should log every new loan in `log` (`event` 'lend', with the loan's `book_id` and `member_id`). After an INSERT the log stays empty and no error is shown. Fix the trigger in the cell. Check adds three loans with one INSERT and compares `log` and `loans` with the answer's.",
      ordered: false,
      start: FIX_DELETED,
      writes: ['log', 'loans'],
      hints: ['Which of the two tables, `inserted` or `deleted`, holds the rows of an INSERT?', 'Only the table name after FROM is wrong.'],
      solution: `CREATE OR ALTER TRIGGER dbo.trg_loans_lend ON dbo.loans AFTER INSERT
AS
BEGIN
  INSERT INTO log (event, book_id, member_id)
  SELECT 'lend', book_id, member_id FROM inserted;
END`,
      then: FIX_DELETED_THEN,
      traps: [{ code: `${FIX_DELETED}\nGO\n${FIX_DELETED_THEN}`, says: 'The trigger reads `deleted`, which is empty on an INSERT: nothing is logged.' }],
      why: 'INSERT fills only `inserted`, DELETE only `deleted`, UPDATE both (the old row in `deleted`, the new one in `inserted`). Reading the empty one gives zero rows, so the INSERT … SELECT inside the trigger runs and does nothing, and SQL Server says nothing.',
    },
    {
      kind: 'task',
      id: 'ex7-fix-output',
      title: 'Fix the call: the answer does not come back',
      level: 'core',
      question:
        "The procedure `loan_count` counts the loans of one member and hands the number back through `@n OUTPUT`. The script calls it and prints the answer, but Messages says `Member 1 has  loans.` with the number missing. Fix the script in the cell so that Messages says `Member 1 has 4 loans.` Checked by Messages.",
      ordered: true,
      start: `CREATE OR ALTER PROCEDURE dbo.loan_count @member INT, @n INT OUTPUT
AS
BEGIN
  SELECT @n = COUNT(*) FROM loans WHERE member_id = @member;
END
GO
DECLARE @loans INT;
EXEC dbo.loan_count @member = 1, @n = @loans;
PRINT CONCAT('Member 1 has ', @loans, ' loans.');`,
      prints: true,
      hints: ['The procedure is right. Look at the line that calls it.', 'What word marks a parameter as one that hands a value back?', '`EXEC dbo.loan_count @member = 1, @n = @loans OUTPUT;`'],
      solution: `CREATE OR ALTER PROCEDURE dbo.loan_count @member INT, @n INT OUTPUT
AS
BEGIN
  SELECT @n = COUNT(*) FROM loans WHERE member_id = @member;
END
GO
DECLARE @loans INT;
EXEC dbo.loan_count @member = 1, @n = @loans OUTPUT;
PRINT CONCAT('Member 1 has ', @loans, ' loans.');`,
      why: 'OUTPUT is written twice: in the procedure\'s parameter list and again in the call. Without it at the call, `@loans` is only passed in (as NULL) and nothing is copied back. No error is raised, and CONCAT turns the NULL into an empty string, so the line looks merely odd. `PRINT \'Member 1 has \' + CAST(@loans AS VARCHAR(5))` would print nothing at all, because a NULL makes the whole text NULL.',
    },
    {
      kind: 'task',
      id: 'ex7-fix-if-null',
      title: 'Fix the script: the IF that never says "no fine"',
      level: 'exam',
      trap: '= NULL in an IF',
      question: 'Loan 1 has no fine. The script below should print `No fine`, but Messages says `Fine:` with no number, and there is no error. Fix the script so that Messages says `No fine`. Checked by Messages.',
      ordered: true,
      start: FIX_IF_NULL,
      prints: true,
      hints: ['Run it: which branch of the IF runs? What value does `@fine` hold?', 'NULL is not equal to anything, not even to NULL: the same rule as in a WHERE.', 'IF @fine IS NULL'],
      solution: FIX_IF_NULL.replace('@fine = NULL', '@fine IS NULL'),
      why: '`@fine = NULL` is UNKNOWN, and an IF treats UNKNOWN as false, so the ELSE branch runs; `CONCAT` turns the NULL into an empty text, which is why it prints `Fine: ` instead of failing. A variable follows the same three-valued logic as a column: test it with `IS NULL`.',
    },
    {
      kind: 'task',
      id: 'ex7-fix-return-check',
      title: 'Fix the procedure: return a loan that is not open',
      level: 'core',
      question: "`return_loan` should set `returned_at` of a loan to 2026-07-01 10:00 and PRINT `Loan n returned.`, but only when that loan exists and is still out. Otherwise it changes nothing and PRINTs `Loan n is not open.` (n is the loan number). The calls at the bottom try loans 99, 1 and 8; now all three say `returned`, and loan 1's return date is overwritten. Fix the procedure. Checked by Messages and the `loans` table.",
      ordered: true,
      start: FIX_RETURN_CHECK,
      writes: ['loans'],
      prints: true,
      hints: ['Which two of the three calls should have been refused? Loan 99 does not exist, loan 1 was returned in January.', 'Look before you change: is there a loan with this number and no `returned_at`? If not, PRINT and leave the procedure with RETURN.', 'IF NOT EXISTS (SELECT 1 FROM loans WHERE loan_id = @loan_id AND returned_at IS NULL) BEGIN PRINT …; RETURN; END'],
      solution: FIX_RETURN_CHECK.replace('BEGIN\n  UPDATE', "BEGIN\n  IF NOT EXISTS (SELECT 1 FROM loans WHERE loan_id = @loan_id AND returned_at IS NULL)\n  BEGIN\n    PRINT CONCAT('Loan ', @loan_id, ' is not open.');\n    RETURN;\n  END\n  UPDATE"),
      traps: [{ code: FIX_RETURN_CHECK, says: 'No check: loan 1 gets a new return date.' }],
      why: 'An UPDATE that matches no row is not an error, so loan 99 "returned" without a word, and loan 1 was overwritten because nothing asked whether it was still out. A procedure that changes data checks its input first and says what it did: the check, then `RETURN` before the change. `IF @@ROWCOUNT = 0` after the UPDATE would catch loan 99 but not loan 1.',
    },
    {
      kind: 'task',
      id: 'ex7-fix-return-log',
      title: 'Fix the trigger: only a return is a return',
      level: 'exam',
      trap: 'an UPDATE is not always a return',
      question:
        "This trigger should write a row in `log` (`event` 'return', with the loan's `book_id` and `member_id`) when a loan is returned: `returned_at` goes from NULL to a time. It also logs a loan that was returned long ago and only got another change. Fix the trigger in the cell. Check returns loans 8 and 13, then sets a fine on loan 1, and compares `log` and `loans` with the answer's.",
      ordered: false,
      start: FIX_RETURN_LOG,
      writes: ['log', 'loans'],
      hints: ['After the test the log should have two rows, for loans 8 and 13. How many does it have?', 'The trigger sees only the new values. The old `returned_at` is in `deleted`: a return is a row that was NULL before and is not now.', 'FROM inserted i JOIN deleted d ON d.loan_id = i.loan_id WHERE d.returned_at IS NULL AND i.returned_at IS NOT NULL'],
      solution: `CREATE OR ALTER TRIGGER dbo.trg_loans_return ON dbo.loans AFTER UPDATE
AS
BEGIN
  INSERT INTO log (event, book_id, member_id)
  SELECT 'return', i.book_id, i.member_id
  FROM inserted i
  JOIN deleted d ON d.loan_id = i.loan_id
  WHERE d.returned_at IS NULL AND i.returned_at IS NOT NULL;
END`,
      then: FIX_RETURN_LOG_THEN,
      traps: [{ code: `${FIX_RETURN_LOG}\nGO\n${FIX_RETURN_LOG_THEN}`, says: 'The fine on loan 1 is logged as a return too: the trigger never looks at the old value.' }],
      why: '"Is returned" and "has just been returned" are different questions. `inserted` alone answers the first: it holds the row after the change, whatever column the UPDATE touched. To see the change, join `inserted` to `deleted` on the key and compare old with new. The same pattern fixes any "only when the value changed" rule.',
    },
    {
      kind: 'task',
      id: 'ex7-fix-no-rollback',
      title: 'Fix the trigger: the fourth loan stays',
      level: 'exam',
      trap: 'RAISERROR does not undo',
      question:
        "A member may have at most 3 loans that are still out. The trigger below prints an error for a fourth one, but the loan is kept. Fix the trigger in the cell so that the loan is refused. Check adds a loan for member 3 (allowed), then one for member 2 who has 3 loans out, then prints a line, and compares `loans` and Messages with the answer's.",
      ordered: false,
      start: FIX_NO_ROLLBACK,
      writes: ['loans'],
      prints: true,
      hints: ['Run the test and look at `loans`: is the loan of member 2 there?', 'RAISERROR only writes a message. What undoes the INSERT that fired the trigger?', 'ROLLBACK TRANSACTION before the RAISERROR'],
      solution: FIX_NO_ROLLBACK.replace('    RAISERROR', '  BEGIN\n    ROLLBACK TRANSACTION;\n    RAISERROR').replace(" 3 open loans.', 16, 1);", " 3 open loans.', 16, 1);\n  END"),
      then: FIX_NO_ROLLBACK_THEN,
      traps: [{ code: `${FIX_NO_ROLLBACK}\nGO\n${FIX_NO_ROLLBACK_THEN}`, says: 'RAISERROR is only a message: the fourth loan is in the table.' }],
      why: 'RAISERROR reports a problem but undoes nothing, and the trigger runs after the row is in. `ROLLBACK TRANSACTION` takes the INSERT back, and SQL Server then ends the batch (Msg 3609), so the line printed after the insert does not appear. A CHECK constraint cannot count other rows, which is why this rule needs a trigger. The trigger sees the table after the INSERT, so "more than 3" means a fourth.',
    },
    {
      kind: 'task',
      id: 'ex7-fix-output-null',
      title: 'Fix the procedure: a member with no loans',
      level: 'exam',
      trap: 'SUM of no rows is NULL',
      question: "`pages_lent` hands back the total pages of the books a member borrowed, through `@pages OUTPUT`. For member 10, who has no loans, Messages says `Member 10 lent  pages.` with the number missing. Fix the procedure so that it says `Member 10 lent 0 pages.` Member 1 still says 1120. Checked by Messages.",
      ordered: true,
      start: FIX_OUTPUT_NULL,
      prints: true,
      hints: ['The call is right, with OUTPUT. What does `SUM` return when no row matches?', 'SUM of no rows is NULL, not 0, and the NULL travels out through the parameter.', 'SELECT @pages = COALESCE(SUM(b.pages), 0) …'],
      solution: FIX_OUTPUT_NULL.replace('SELECT @pages = SUM(b.pages)', 'SELECT @pages = COALESCE(SUM(b.pages), 0)'),
      why: 'A query with an aggregate and no GROUP BY always returns one row, and for no matching loans that row holds NULL. The procedure stores it into `@pages`, and `CONCAT` shows a NULL as nothing. Decide the value for "no loans" inside the procedure, so every caller gets a number.',
    },
  ],
}
