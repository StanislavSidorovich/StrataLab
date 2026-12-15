// Go deeper, section 7: variables, loops, TRY/CATCH, procedures, functions and triggers from zero (lessons 11 and 12).
// The steps go from the smallest code to the longest. Code is shown with a note beside each line (src/core/annotated.ts).
import { annotate } from '../../core/annotated'
import type { DeepSection } from './types'

const VAR_IF = annotate([
  ['DECLARE @price DECIMAL(6,2) = 24.50;', 'Make a variable called `@price` and put 24.50 in it.'],
  ['IF @price > 20', 'Test: is the price over 20?'],
  ["  PRINT 'Expensive';", 'Runs when the test is true. One statement, so no `BEGIN` and `END` needed.'],
  ["ELSE PRINT 'Affordable';", 'Runs when the test is false.'],
])

const WHILE = annotate([
  ['DECLARE @i INT = 1;', 'A counter that starts at 1.'],
  ['WHILE @i <= 3', 'Repeat the block below while the counter is 3 or less.'],
  ['BEGIN', 'Two statements inside, so they need `BEGIN` and `END`.'],
  ["  PRINT CONCAT('Book #', @i);", '`CONCAT` joins text and a number without a `CAST`.'],
  ['  SET @i = @i + 1;', 'Raise the counter by 1. Without this line the loop never ends.'],
  ['END', 'Back to the `WHILE` test.'],
])

const TRY = annotate([
  ['BEGIN TRY', 'Start of the protected block.'],
  ['  DELETE FROM exam.authors WHERE author_id = 1;', 'Author 1 has books, so this fails.'],
  ["  PRINT 'Deleted';", 'Skipped: after an error the rest of the block does not run.'],
  ['END TRY', 'End of the protected block.'],
  ['BEGIN CATCH', 'An error in the block jumps here instead of stopping the batch.'],
  ["  PRINT 'Caught error ' + CAST(ERROR_NUMBER() AS VARCHAR(10));", '`ERROR_NUMBER()` is the code of the error. 547 means a key or CHECK refused the change.'],
  ['END CATCH', 'End of the handler.'],
  ["PRINT 'The batch goes on';", 'Runs as usual after the `CATCH`.'],
])

const PROC = annotate([
  ['CREATE OR ALTER PROCEDURE exam.hello_member @id INT', 'Save a procedure with one input, `@id`. `CREATE OR ALTER` also replaces an older version.'],
  ['AS', 'Everything after this is the body.'],
  ['BEGIN', 'Start of the body.'],
  ['  SELECT full_name FROM exam.members WHERE member_id = @id;', 'A procedure may return a result like any query.'],
  ['END', 'End of the body.'],
  ['GO', 'Ends the batch. The procedure exists from here on.'],
  ['EXEC exam.hello_member @id = 1;', '`EXEC` runs it. You call a procedure yourself, a trigger is never called.'],
])

const OUT = annotate([
  ['CREATE OR ALTER PROCEDURE exam.lend_book', 'A procedure that lends a book.'],
  ['  @book_id INT,', 'Input: which book.'],
  ['  @member_id INT,', 'Input: who borrows it.'],
  ['  @loan_id INT OUTPUT', 'Output parameter: the way to hand the new id back. This is the first `OUTPUT`.'],
  ['AS', null],
  ['BEGIN', null],
  ['  IF EXISTS (SELECT 1 FROM exam.loans WHERE book_id = @book_id AND returned_at IS NULL)', 'Is the book already out? A loan without a return date means yes.'],
  ['  BEGIN', null],
  ['    SET @loan_id = NULL;', 'Clear the output, so the caller does not keep an old id.'],
  ['    RETURN 1;', 'Leave at once. `RETURN` gives a status number: 1 means refused.'],
  ['  END', null],
  ['  INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on)', 'The book is free: add the loan.'],
  ["  VALUES (@book_id, @member_id, '2026-07-01 10:00', '2026-07-15');", null],
  ['  SET @loan_id = SCOPE_IDENTITY();', 'The id the table just made, copied into the output.'],
  ['  RETURN 0;', 'Status 0 means done.'],
  ['END', null],
  ['GO', null],
  ['DECLARE @id INT, @rc INT;', 'Two variables of the caller: one for the id, one for the status.'],
  ['EXEC @rc = exam.lend_book @book_id = 3, @member_id = 4, @loan_id = @id OUTPUT;', '`@rc =` takes the `RETURN` value. The second `OUTPUT` is what copies the id into `@id`.'],
  ["PRINT CONCAT('rc=', @rc, ', loan_id=', @id);", 'Show both.'],
  ['EXEC @rc = exam.lend_book @book_id = 3, @member_id = 5, @loan_id = @id OUTPUT;', 'The same book again: it is out now, so it is refused.'],
  ["PRINT CONCAT('rc=', @rc, ', loan_id=', @id);", 'Status 1, and the id was cleared.'],
])

const FUNC = annotate([
  ['CREATE OR ALTER FUNCTION exam.late_days (@due DATE, @back DATETIME)', 'A function with two inputs: the due date and the return time.'],
  ['RETURNS INT AS', 'It gives back one whole number.'],
  ['BEGIN', null],
  ['  RETURN CASE WHEN CAST(@back AS DATE) > @due THEN DATEDIFF(day, @due, @back) ELSE 0 END;', 'Days late, or 0 when it came back on time. A function only works out a value, it never changes a table.'],
  ['END', null],
  ['GO', '`CREATE FUNCTION` must be alone in its batch, so `GO` follows it.'],
  ['SELECT loan_id, exam.late_days(due_on, returned_at) AS days_late', 'Used inside a query, once per row. The name needs the schema in front: `exam.`.'],
  ['FROM exam.loans WHERE loan_id IN (2, 5, 15) ORDER BY loan_id;', null],
])

const ORDER = annotate([
  ['CREATE OR ALTER TRIGGER exam.trg_reviews_say ON exam.reviews AFTER INSERT', 'An `AFTER` trigger on `exam.reviews`.'],
  ['AS', null],
  ['BEGIN', null],
  ["  PRINT 'trigger fired';", 'If you see this line, the trigger ran.'],
  ['END', null],
  ['GO', null],
  ['BEGIN TRY', null],
  ["  INSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on) VALUES (2, 1, 6, '2026-07-01');", 'Six stars break the `CHECK` (1 to 5). The constraint stops the statement first.'],
  ['END TRY', null],
  ['BEGIN CATCH', null],
  ["  PRINT 'Caught error ' + CAST(ERROR_NUMBER() AS VARCHAR(10));", 'Nothing was written, so the trigger never ran.'],
  ['END CATCH', null],
  ["INSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on) VALUES (2, 1, 5, '2026-07-01');", 'Five stars pass the constraint. Now the row is written and the trigger runs.'],
])

const SKELETON = annotate([
  ['CREATE OR ALTER TRIGGER exam.trg_name ON exam.reviews', 'The name, and the table it watches.'],
  ['AFTER DELETE          -- or INSERT, UPDATE, or INSTEAD OF …', 'The kind and the event. `AFTER` runs once the change is made.'],
  ['AS', null],
  ['BEGIN', null],
  ['  -- the action', 'What the trigger does. It can read `inserted` and `deleted`.'],
  ['END', null],
])

const FIRST_TRIGGER = annotate([
  ['CREATE OR ALTER TRIGGER exam.trg_reviews_gone ON exam.reviews AFTER DELETE', 'Runs after every `DELETE` on `exam.reviews`.'],
  ['AS', null],
  ['BEGIN', null],
  ['  INSERT INTO exam.log (event, book_id, member_id)', 'Write into the log table.'],
  ["  SELECT 'gone', book_id, member_id FROM deleted;", '`deleted` holds the rows that were just removed: one log row for each.'],
  ['END', null],
  ['GO', null],
  ['DELETE FROM exam.reviews WHERE member_id = 3;', 'You write only this. The log rows come from the trigger.'],
  ['SELECT event, book_id, member_id FROM exam.log ORDER BY book_id;', 'Look at the log.'],
])

const ID_EVENTS = annotate([
  ['CREATE OR ALTER TRIGGER exam.trg_shelves_events ON exam.shelves AFTER INSERT, UPDATE, DELETE', 'One trigger for all three events.'],
  ['AS', null],
  ['BEGIN', null],
  ['  INSERT INTO exam.log (event, note)', null],
  ["  SELECT CASE WHEN EXISTS (SELECT 1 FROM inserted) AND EXISTS (SELECT 1 FROM deleted) THEN 'update'", 'Both tables have rows: an `UPDATE`.'],
  ["              WHEN EXISTS (SELECT 1 FROM inserted) THEN 'insert'", 'Only `inserted` has rows: an `INSERT`.'],
  ["              ELSE 'delete' END,", 'Only `deleted` has rows: a `DELETE`.'],
  ["         CONCAT('inserted ', (SELECT COUNT(*) FROM inserted), ', deleted ', (SELECT COUNT(*) FROM deleted));", 'Also log how many rows each table held.'],
  ['END', null],
  ['GO', null],
  ["INSERT INTO exam.shelves (shelf_id, label, floor_no) VALUES (6, 'D1', 2);", 'Event 1: an INSERT.'],
  ['UPDATE exam.shelves SET floor_no = 3 WHERE shelf_id = 6;', 'Event 2: an UPDATE.'],
  ['DELETE FROM exam.shelves WHERE shelf_id = 6;', 'Event 3: a DELETE.'],
  ['SELECT event, note FROM exam.log ORDER BY log_id;', null],
])

const ONE_ROW = annotate([
  ['CREATE OR ALTER TRIGGER exam.trg_lend_one ON exam.loans AFTER INSERT', null],
  ['AS', null],
  ['BEGIN', null],
  ['  DECLARE @book INT, @member INT;', 'Two variables. Each holds one value.'],
  ['  SELECT @book = book_id, @member = member_id FROM inserted;', 'With three rows this runs three times and keeps the last. No error, two rows lost.'],
  ["  INSERT INTO exam.log (event, book_id, member_id) VALUES ('lend', @book, @member);", 'So only one log row is written.'],
  ["  PRINT 'trigger fired';", 'Printed once for the whole statement.'],
  ['END', null],
  ['GO', null],
  ['INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on) VALUES', 'One statement with three rows.'],
  ["  (4, 5, '2026-07-01 10:00', '2026-07-15'),", null],
  ["  (6, 7, '2026-07-01 11:00', '2026-07-15'),", null],
  ["  (14, 11, '2026-07-02 09:30', '2026-07-16');", null],
  ['SELECT (SELECT COUNT(*) FROM exam.loans WHERE loan_id > 24) AS loans_added, (SELECT COUNT(*) FROM exam.log) AS log_rows;', 'Three loans in, one log row out.'],
])

const UPD = annotate([
  ['CREATE OR ALTER TRIGGER exam.trg_price_naive ON exam.books AFTER UPDATE', 'The naive one: trusts `UPDATE(price)`.'],
  ['AS', null],
  ['BEGIN', null],
  ['  IF UPDATE(price)', 'True when `price` was named in the `SET` list, even if the value stayed.'],
  ["    INSERT INTO exam.log (event, book_id) SELECT 'naive', book_id FROM inserted;", 'So this logs every row of the statement.'],
  ['END', null],
  ['GO', null],
  ['CREATE OR ALTER TRIGGER exam.trg_price_exact ON exam.books AFTER UPDATE', 'The exact one: compares old and new.'],
  ['AS', null],
  ['BEGIN', null],
  ['  IF UPDATE(price)', 'A quick exit is fine.'],
  ['    INSERT INTO exam.log (event, book_id)', null],
  ["    SELECT 'exact', i.book_id FROM inserted i JOIN deleted d ON d.book_id = i.book_id WHERE d.price <> i.price;", 'Pair old and new rows by the key, keep the ones whose price really differs.'],
  ['END', null],
  ['GO', null],
  ['UPDATE exam.books SET price = price WHERE book_id IN (1, 2);', 'Names `price`, changes nothing.'],
  ['SELECT event, COUNT(*) AS rows_logged FROM exam.log GROUP BY event;', null],
])

const ROLLBACK = annotate([
  ['CREATE OR ALTER TRIGGER exam.trg_no_one_star ON exam.reviews AFTER INSERT', null],
  ['AS', null],
  ['BEGIN', null],
  ['  IF EXISTS (SELECT 1 FROM inserted WHERE stars = 1)', 'Is any new row a one-star review?'],
  ['  BEGIN', null],
  ["    RAISERROR('No one-star reviews.', 16, 1);", 'Show the reason in Messages.'],
  ['    ROLLBACK TRANSACTION;', 'Undo the whole statement, good rows too, and end the batch (Msg 3609).'],
  ['    RETURN;', 'Stop the trigger here.'],
  ['  END', null],
  ['END', null],
  ['GO', null],
  ['INSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on) VALUES', 'Two rows in one statement.'],
  ["  (2, 8, 4, '2026-07-01'), (9, 12, 1, '2026-07-01');", 'The first is fine, the second is one star. Both are undone.'],
  ["PRINT 'after the insert';", 'Never printed: the batch was ended.'],
  ['GO', 'A new batch starts here.'],
  ['SELECT COUNT(*) AS reviews FROM exam.reviews;', 'Still 15: the good row was undone too.'],
])

export const DEEP_PROCEDURES: DeepSection = {
  sectionId: 'procedures',
  hard: true,
  minutes: 36,
  steps: [
    {
      id: 'procedures-9-variable-if',
      title: 'Start small: a variable, IF and PRINT',
      body: [
        'A variable is a named box for one value. `DECLARE @price DECIMAL(6,2) = 24.50;` makes it. The name starts with `@`. The box lives until the end of the batch, and `GO` ends the batch.',
        '`IF` runs a statement when a condition is true. `ELSE` runs when it is false. One statement needs no `BEGIN … END`; two or more do. `PRINT` writes a line to the Messages tab.',
      ],
      example: {
        id: 'dt-procedures-variable-if',
        title: 'A variable and an IF',
        sql: VAR_IF.code,
        notes: VAR_IF.notes,
        expect: { prints: ['Expensive'] },
        sees: 'One line in Messages. Change 24.50 to 12 and run it again: you get the other line.',
      },
    },
    {
      id: 'procedures-10-while',
      title: 'WHILE: repeat while a condition is true',
      body: [
        '`WHILE` repeats a block while its condition is true. Something inside must change the condition, or the loop never stops. Lab stops a loop after 5,000 rounds; SQL Server runs until you press Stop.',
        '`CONTINUE` jumps back to the test at once. `BREAK` leaves the loop. Raise your counter before a `CONTINUE`, or the loop stays on the same number.',
      ],
      example: {
        id: 'dt-procedures-while',
        title: 'Count to three',
        sql: WHILE.code,
        notes: WHILE.notes,
        expect: { prints: ['Book #1', 'Book #2', 'Book #3'] },
        sees: 'Three lines. The loop ran three times, then `@i` was 4 and the test failed.',
      },
      quizzes: [
        {
          kind: 'bug',
          ask: 'This loop should print the id of each Novel. Why does it hang?',
          code: annotate([
            ['DECLARE @id INT = 1;', null],
            ['WHILE @id <= 16', null],
            ['BEGIN', null],
            ["  IF NOT EXISTS (SELECT 1 FROM exam.books WHERE book_id = @id AND genre = 'Novel')", null],
            ['    CONTINUE;', null],
            ['  PRINT @id;', null],
            ['  SET @id = @id + 1;', null],
            ['END', null],
          ]).code,
          answer: [
            'For a book that is not a Novel, `CONTINUE` jumps back to the `WHILE` before `SET @id = @id + 1` runs. `@id` never changes, so the loop stays on that book forever.',
            'Raise the counter first, then test. The fixed loop prints the ids of the Novels: 1, 2, 9, 13 and 16.',
          ],
          fixed: {
            sql: "DECLARE @id INT = 0;\nWHILE @id < 16\nBEGIN\n  SET @id = @id + 1;\n  IF NOT EXISTS (SELECT 1 FROM exam.books WHERE book_id = @id AND genre = 'Novel')\n    CONTINUE;\n  PRINT @id;\nEND",
            expect: { prints: ['1', '2', '9', '13', '16'] },
          },
        },
      ],
      mistakes: [
        { text: 'A loop that never changes the thing it tests, or changes it after a `CONTINUE`.', taskIds: ['ex7-break'] },
        { text: 'Joining text and a number with `+` and no `CAST`: `\'Floor \' + @n` is Msg 245. `CONCAT` converts for you.', taskIds: ['ex7-floors'] },
      ],
    },
    {
      id: 'procedures-2-try-catch',
      title: 'TRY / CATCH: catch an error instead of stopping',
      body: [
        'Put the risky statements in `BEGIN TRY … END TRY`. If one of them fails, SQL Server jumps to `BEGIN CATCH … END CATCH`, skipping the rest of the TRY, and the batch carries on after the CATCH.',
        'Inside CATCH, `ERROR_NUMBER()` and `ERROR_MESSAGE()` tell you what happened. A usual CATCH rolls back an open transaction and reports the error. Lab leaves the constraint names out of `ERROR_MESSAGE()`, so test the number: 547 for CHECK and FOREIGN KEY, 2627 for PRIMARY KEY and UNIQUE.',
      ],
      example: {
        id: 'dt-procedures-try-catch',
        title: 'A refused DELETE, caught',
        sql: TRY.code,
        notes: TRY.notes,
        expect: { prints: ['Caught error 547', 'The batch goes on'] },
        sees: 'Author 1 has books, so the DELETE fails with 547. `Deleted` is never printed, and the last PRINT still runs.',
      },
      quizzes: [
        {
          kind: 'output',
          ask: 'What does Messages show after this runs?',
          code: "BEGIN TRY\n  INSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on)\n  VALUES (2, 1, 6, '2026-07-01');\n  PRINT 'Saved';\nEND TRY\nBEGIN CATCH\n  PRINT CONCAT('Err ', ERROR_NUMBER());\nEND CATCH\nPRINT 'Done';",
          expect: { prints: ['Err 547', 'Done'] },
          answer: ['Two lines: `Err 547` and `Done`.', 'Six stars break the CHECK (1 to 5), so the insert fails with 547. `Saved` is skipped, the CATCH runs, and the batch goes on after `END CATCH`.'],
        },
      ],
      mistakes: [{ text: 'Expecting the statement after the failing one inside TRY to run. It is skipped.', taskIds: ['ex7-try'] }],
    },
    {
      id: 'procedures-11-procedure',
      title: 'A stored procedure: a saved batch you run with EXEC',
      body: [
        'A stored procedure is a saved batch with a name and, if you like, parameters. `CREATE OR ALTER PROCEDURE` saves it. `EXEC name @p = 1` runs it. You call it yourself; the database does not run it by itself.',
        'It can change data, use transactions and return a result like a query. A parameter with a default (`@city NVARCHAR(40) = NULL`) may be left out in the call.',
      ],
      example: {
        id: 'dt-procedures-hello',
        title: 'The smallest procedure',
        sql: PROC.code,
        notes: PROC.notes,
        expect: { rows: [['Rita Alves']] },
        sees: 'The procedure ran a SELECT and its row came back as a result. Change `@id = 1` to another number and run again.',
      },
      quizzes: [
        {
          kind: 'bug',
          ask: 'A procedure should count the members of a city, and all members when no city is given. Called as `EXEC exam.count_members;` it prints 0. Why?',
          code: annotate([
            ['CREATE OR ALTER PROCEDURE exam.count_members @city NVARCHAR(40) = NULL', null],
            ['AS', null],
            ['BEGIN', null],
            ['  DECLARE @n INT;', null],
            ['  SELECT @n = COUNT(*) FROM exam.members WHERE city = @city;', null],
            ["  PRINT CONCAT('Members: ', @n);", null],
            ['END', null],
            ['GO', null],
            ['EXEC exam.count_members;', null],
          ]).code,
          expect: { prints: ['Members: 0'] },
          answer: [
            '`city = NULL` is never true. Comparing with NULL gives UNKNOWN, so no row passes and the count is 0.',
            'Say it with an `OR`: `WHERE @city IS NULL OR city = @city`. When no city is given, every row passes.',
          ],
          fixed: {
            sql: "CREATE OR ALTER PROCEDURE exam.count_members @city NVARCHAR(40) = NULL\nAS\nBEGIN\n  DECLARE @n INT;\n  SELECT @n = COUNT(*) FROM exam.members WHERE @city IS NULL OR city = @city;\n  PRINT CONCAT('Members: ', @n);\nEND\nGO\nEXEC exam.count_members;",
            expect: { prints: ['Members: 11'] },
          },
        },
      ],
      mistakes: [{ text: 'A default parameter of NULL used as `col = @p`. It matches nothing. Use `@p IS NULL OR col = @p`.', taskIds: ['ex7-default-param'] }],
    },
    {
      id: 'procedures-12-output',
      title: 'OUTPUT and RETURN: two ways to hand something back',
      hard: true,
      body: [
        'A procedure can give back two kinds of thing. `RETURN n` exits at once and hands back a whole number, a status: 0 for done, 1 for refused. An `OUTPUT` parameter hands back a value: the new id, a count.',
        'Write `OUTPUT` twice: in the procedure\'s parameter list, and again in the `EXEC`. Leave it out of the `EXEC` and there is no error: the caller\'s variable just stays as it was.',
        'An `OUTPUT` parameter also goes in. If the procedure refuses early and does not set it, the caller keeps its old value, so clear it before you `RETURN`.',
      ],
      example: {
        id: 'dt-procedures-output',
        title: 'Lend a book, and read the status and the new id',
        sql: OUT.code,
        notes: OUT.notes,
        expect: { prints: ['rc=0, loan_id=25', 'rc=1, loan_id='] },
        sees: 'The first call made loan 25 and returned 0. The second asked for the same book, got status 1, and the id came back empty.',
      },
      quizzes: [
        {
          kind: 'output',
          ask: 'The count for member 1 is 4. What does this print?',
          code: annotate([
            ['CREATE OR ALTER PROCEDURE exam.loan_count @m INT, @n INT OUTPUT', null],
            ['AS BEGIN SELECT @n = COUNT(*) FROM exam.loans WHERE member_id = @m; END', null],
            ['GO', null],
            ['DECLARE @cnt INT = 99;', null],
            ['EXEC exam.loan_count @m = 1, @n = @cnt;', null],
            ["PRINT CONCAT('Loans: ', @cnt);", null],
          ]).code,
          expect: { prints: ['Loans: 99'] },
          answer: [
            '`Loans: 99`. The `EXEC` has no second `OUTPUT`, so the 4 stays inside the procedure and `@cnt` is never changed. SQL Server shows no error.',
            'Write `@n = @cnt OUTPUT` in the call.',
          ],
        },
      ],
      mistakes: [
        { text: 'Leaving `OUTPUT` out of the `EXEC`. The caller\'s variable keeps its old value, with no error.', taskIds: ['ex7-lend', 'ex7-fix-output'] },
        { text: 'Returning early without clearing the `OUTPUT` parameter. A reused variable keeps the id of the last call.', taskIds: ['ex7-lend'] },
      ],
    },
    {
      id: 'procedures-1-function-procedure',
      title: 'Function or procedure: what each one may do',
      body: [
        'A function returns a value and is used inside a query, like `COUNT`. A scalar function gives one value per call: `SELECT exam.late_days(due_on, returned_at) FROM exam.loans`. Call it with its schema in front.',
        'A function may not change the tables (no INSERT, UPDATE or DELETE on them). That is the rule to remember: if it must change data, it is a procedure. A procedure cannot sit in a SELECT or a WHERE.',
        'Lab runs a function with one `RETURN` statement inside a SELECT. A longer function body works when it is called on its own; in a SELECT, SQL Server runs it too, but Lab does not yet.',
      ],
      example: {
        id: 'dt-procedures-function',
        title: 'A function used inside a SELECT',
        sql: FUNC.code,
        notes: FUNC.notes,
        expect: { rows: [[2, 4], [5, 12], [15, 7]] },
        sees: 'The function ran once per loan, inside the query.',
      },
      quizzes: [
        {
          kind: 'bug',
          ask: 'Why does the SELECT fail?',
          code: annotate([
            ['CREATE OR ALTER FUNCTION exam.double_pages (@p INT)', null],
            ['RETURNS INT', null],
            ['AS BEGIN RETURN @p * 2; END', null],
            ['GO', null],
            ['SELECT title, double_pages(pages) FROM exam.books;', null],
          ]).code,
          answer: [
            'The call has no schema. A function you wrote must be called as `exam.double_pages(pages)`. Only built-in functions work without it.',
          ],
          fixed: {
            sql: 'CREATE OR ALTER FUNCTION exam.double_pages (@p INT)\nRETURNS INT\nAS BEGIN RETURN @p * 2; END\nGO\nSELECT title, exam.double_pages(pages) AS doubled FROM exam.books WHERE book_id IN (1, 2) ORDER BY book_id;',
            expect: { rows: [['The Salt Road', 640], ['Harbour Lights', 560]] },
          },
        },
        {
          kind: 'output',
          ask: 'Author 8 has no books. What does this return?',
          code: 'SELECT SUM(pages) AS total_pages, 7 / 2 AS int_div\nFROM exam.books\nWHERE author_id = 8;',
          expect: { rows: [[null, 3]] },
          answer: ['One row: `total_pages` is NULL and `int_div` is 3.', '`SUM` over no rows is NULL, not 0: wrap it as `ISNULL(SUM(pages), 0)` when you need a number. Two whole numbers divide as whole numbers, so 7 / 2 is 3. Write `7 / 2.0` to keep the decimals.'],
        },
      ],
      mistakes: [{ text: 'Putting an INSERT or UPDATE on a table inside a function. It is refused: use a procedure.', taskIds: ['ex7-which-one', 'ex7-late-days', 'ex7-lend'] }],
    },
    {
      id: 'procedures-3-what-trigger',
      title: 'A trigger runs by itself when data changes: event, then action',
      hard: true,
      body: [
        'A trigger is a piece of T-SQL attached to a table. You never call it. The database runs it when someone changes the table with INSERT, UPDATE or DELETE. Think of it as "when this happens, do that": the event is the statement, the action is the trigger\'s body.',
        'There are two kinds. An `AFTER` trigger runs after the change has been made: the table already holds the new data, and the trigger may write elsewhere (a log) or undo everything with `ROLLBACK`. An `INSTEAD OF` trigger runs in place of the statement: the statement does not happen, and the trigger decides what to do with the rows.',
        'There is no `BEFORE` trigger in SQL Server. MySQL, PostgreSQL and Oracle have one, so students coming from them write `BEFORE INSERT` and get a syntax error. In SQL Server you check a new value with a constraint or an INSTEAD OF trigger.',
        'The picture: one DELETE on `exam.reviews` makes the trigger run, and the trigger writes two rows into `exam.log` that your statement never wrote.',
      ],
      code: SKELETON.code,
      notes: SKELETON.notes,
      before: {
        caption: 'reviews of member 3, and an empty log',
        columns: ['member_id', 'book_id', 'stars'],
        rows: [[3, 3, 4], [3, 6, 2]],
        query: 'SELECT member_id, book_id, stars FROM exam.reviews WHERE member_id = 3 ORDER BY book_id',
      },
      after: {
        caption: 'exam.log after DELETE FROM exam.reviews WHERE member_id = 3',
        columns: ['event', 'book_id', 'member_id'],
        rows: [['gone', 3, 3], ['gone', 6, 3]],
        fromExample: true,
      },
      example: {
        id: 'dt-procedures-first-trigger',
        title: 'A trigger that notes what was deleted',
        sql: FIRST_TRIGGER.code,
        notes: FIRST_TRIGGER.notes,
        expect: { rows: [['gone', 3, 3], ['gone', 6, 3]] },
        sees: 'Two reviews deleted, two log rows written by the trigger. `deleted` is explained in the next steps.',
      },
      mistakes: [
        { text: 'Writing `BEFORE INSERT`. SQL Server has only AFTER (also written FOR) and INSTEAD OF.', taskIds: ['ex7-no-before'] },
        { text: 'Expecting an AFTER trigger to stop the statement without a ROLLBACK. The change has already happened.', taskIds: ['ex7-rollback'] },
      ],
    },
    {
      id: 'procedures-13-order',
      title: 'In what order things happen when a trigger fires',
      body: [
        'Read the boxes from the top. The point to keep: constraints are checked before an AFTER trigger runs, so a refused row never reaches the trigger. An INSTEAD OF trigger runs even before that.',
        'The trigger runs once for the whole statement, and the statement and the trigger are one unit: if the trigger ends with `ROLLBACK`, the statement is undone too.',
      ],
      flow: {
        caption: 'What happens when you run an INSERT, UPDATE or DELETE',
        steps: [
          { title: 'The statement starts', text: 'On a table, or on a view, or from inside a procedure. A function can never get here: it may not change data.' },
          { title: 'INSTEAD OF trigger, if there is one', text: 'It takes the place of the statement. Nothing below happens unless the trigger writes the rows itself.' },
          { title: 'Constraints are checked', text: 'NOT NULL, CHECK, UNIQUE, PRIMARY KEY, FOREIGN KEY. One failure stops the statement, and no AFTER trigger runs.' },
          { title: 'The rows are written', text: '`inserted` (the new rows) and `deleted` (the old rows) are filled at this moment.' },
          { title: 'AFTER trigger runs, once', text: 'It sees the written rows. It may log, change other tables (which can fire their triggers), or `ROLLBACK`.' },
          { title: 'The statement ends', text: 'Everything is kept: the rows and what the trigger did. Or everything is undone.' },
        ],
      },
      example: {
        id: 'dt-procedures-order',
        title: 'A refused row never reaches the AFTER trigger',
        sql: ORDER.code,
        notes: ORDER.notes,
        expect: { prints: ['Caught error 547', 'trigger fired'] },
        sees: 'The first INSERT broke a CHECK: no `trigger fired`. The second passed the check, so the trigger ran.',
      },
      mistakes: [{ text: 'Expecting an AFTER trigger to see a row the constraints refused. It never runs.', taskIds: [] }],
    },
    {
      id: 'procedures-4-inserted-deleted',
      title: 'inserted and deleted: the new rows and the old rows',
      hard: true,
      body: [
        'Inside a trigger two temporary tables exist, with the same columns as the table. `inserted` holds the new rows. `deleted` holds the old rows. They are read-only: `UPDATE inserted …` is an error.',
        'What is in them depends on the event. INSERT: the new rows are in `inserted`, `deleted` is empty. DELETE: the removed rows are in `deleted`, `inserted` is empty. UPDATE: both are filled. `deleted` has the rows as they were before, `inserted` as they are now, and the two are linked by the primary key.',
        'So the way to tell which event fired a trigger that covers all three is to look at what is filled: both means UPDATE, only `inserted` means INSERT, only `deleted` means DELETE.',
      ],
      before: {
        caption: 'exam.shelves, row 6 before the UPDATE',
        columns: ['shelf_id', 'label', 'floor_no'],
        rows: [[6, 'D1', 2]],
      },
      after: {
        caption: 'exam.shelves, row 6 after UPDATE … SET floor_no = 3',
        columns: ['shelf_id', 'label', 'floor_no'],
        rows: [[6, 'D1', 3]],
      },
      virtual: [
        { caption: 'deleted (old row)', columns: ['shelf_id', 'label', 'floor_no'], rows: [[6, 'D1', 2]] },
        { caption: 'inserted (new row)', columns: ['shelf_id', 'label', 'floor_no'], rows: [[6, 'D1', 3]] },
      ],
      example: {
        id: 'dt-procedures-inserted-deleted',
        title: 'One trigger, three events, told apart by the two tables',
        sql: ID_EVENTS.code,
        notes: ID_EVENTS.notes,
        expect: { rows: [['insert', 'inserted 1, deleted 0'], ['update', 'inserted 1, deleted 1'], ['delete', 'inserted 0, deleted 1']] },
        sees: 'The same trigger ran three times. The UPDATE is the only one where both tables had a row.',
      },
      quizzes: [
        {
          kind: 'output',
          ask: 'What does the log hold after this UPDATE? Two books are in the genre Nature, both at 29.90.',
          code: annotate([
            ['CREATE OR ALTER TRIGGER exam.trg_books_price ON exam.books AFTER UPDATE', null],
            ['AS', null],
            ['BEGIN', null],
            ['  INSERT INTO exam.log (event, book_id, note)', null],
            ["  SELECT 'price', i.book_id, CONCAT(d.price, ' -> ', i.price)", null],
            ['  FROM inserted i JOIN deleted d ON d.book_id = i.book_id', null],
            ['  WHERE d.price <> i.price;', null],
            ['END', null],
            ['GO', null],
            ["UPDATE exam.books SET price = price + 2.00 WHERE genre = 'Nature';", null],
            ['SELECT book_id, note FROM exam.log ORDER BY book_id;', null],
          ]).code,
          expect: { rows: [[5, '29.90 -> 31.90'], [6, '29.90 -> 31.90']] },
          answer: ['Two rows: `29.90 -> 31.90` for book 5 and for book 6.', '`deleted` holds the price before, `inserted` the price after. The join on `book_id` puts the two versions of one book side by side.'],
        },
      ],
      mistakes: [
        { text: 'Trying to change `inserted` or `deleted`. They are read-only; change the real table instead.', taskIds: ['ex7-read-only'] },
        { text: 'Looking in `inserted` for the old value of an UPDATE. The old row is in `deleted`.', taskIds: ['ex8-sale-mark', 'ex8-keep-old', 'ex7-log-price'] },
      ],
    },
    {
      id: 'procedures-5-once-per-statement',
      title: 'A trigger runs once per statement, not once per row',
      hard: true,
      body: [
        'One INSERT can add three rows, and the trigger still runs once. Oracle and PostgreSQL have a "for each row" trigger; SQL Server does not. All three rows are in `inserted` together.',
        'The dangerous habit is `SELECT @book = book_id FROM inserted`. A variable holds one value. With three rows SQL Server does not complain: it assigns row after row and keeps the last one it read. Two rows are silently lost, and the code works in a test that adds one row. `SET @book = (SELECT book_id FROM inserted)` is no better: it fails with Msg 512 when there is more than one row.',
        'Write the trigger as set-based SQL: treat `inserted` as a table, with `INSERT … SELECT … FROM inserted`, or JOIN it to other tables. A cursor over `inserted` is allowed when each row needs a procedure call, but it is rarely needed.',
      ],
      code: '-- wrong: one row\nSELECT @book = book_id FROM inserted;\n-- right: all rows\nINSERT INTO exam.log (event, book_id)\nSELECT \'lend\', book_id FROM inserted;',
      notes: [null, 'Keeps the last row only. No error.', null, null, 'Writes one log row for each row of the statement.'],
      virtual: [{ caption: 'inserted: one INSERT with three loans', columns: ['book_id', 'member_id'], rows: [[4, 5], [6, 7], [14, 11]] }],
      example: {
        id: 'dt-procedures-one-row',
        title: 'Three loans in, one log row out',
        sql: ONE_ROW.code,
        notes: ONE_ROW.notes,
        expect: { rows: [[3, 1]], prints: ['trigger fired'] },
        sees: '`trigger fired` appears once, three loans were added, and the log has one row. Which loan it describes is not defined.',
      },
      mistakes: [
        { text: 'Reading `inserted` into a variable. Only one row is handled, with no error.', taskIds: ['ex7-one-row', 'ex7-log-insert'] },
        { text: 'Counting on one run per row: "the trigger prints three times". It prints once.', taskIds: ['ex7-once-per-statement'] },
        { text: 'Forgetting that the trigger also runs for a statement that changed no row. An aggregate over the empty `inserted` still gives one row: `0 books`.', taskIds: ['ex7-empty-update'] },
      ],
    },
    {
      id: 'procedures-6-update-col',
      title: 'UPDATE(column) asks "was it named?", not "did it change?"',
      hard: true,
      body: [
        '`IF UPDATE(price)` is TRUE when the UPDATE statement had `price` in its SET list. It says nothing about the values. `SET price = price` names the column and changes nothing, and `UPDATE(price)` is still TRUE.',
        'To find the rows that really changed, join `inserted` to `deleted` on the key and compare: `WHERE d.price <> i.price`. Keep the `IF UPDATE(price)` as a quick exit if you like, but never rely on it alone.',
        'Compare carefully when the column can be NULL: `d.genre <> i.genre` is UNKNOWN when either side is NULL, so a change from NULL to \'Novel\' is missed (step 2 of section 8 has the full pattern).',
      ],
      virtual: [
        { caption: 'deleted (UPDATE … SET price = price)', columns: ['book_id', 'price'], rows: [[1, '18.90'], [2, '16.50']] },
        { caption: 'inserted (the same rows, no change)', columns: ['book_id', 'price'], rows: [[1, '18.90'], [2, '16.50']] },
      ],
      example: {
        id: 'dt-procedures-update-col',
        title: 'Naive and exact, side by side',
        sql: UPD.code,
        notes: UPD.notes,
        expect: { rows: [['naive', 2]] },
        sees: 'No price changed, but the naive trigger logged two rows. The exact one logged none, so it has no row in the result.',
      },
      quizzes: [
        {
          kind: 'output',
          ask: 'How many rows land in the log after these three statements? Two books are Tech.',
          code: annotate([
            ['CREATE OR ALTER TRIGGER exam.trg_books_price ON exam.books AFTER UPDATE', null],
            ['AS', null],
            ['BEGIN', null],
            ['  IF UPDATE(price)', null],
            ['    INSERT INTO exam.log (event, book_id)', null],
            ["    SELECT 'price', i.book_id FROM inserted i JOIN deleted d ON d.book_id = i.book_id WHERE d.price <> i.price;", null],
            ['END', null],
            ['GO', null],
            ["UPDATE exam.books SET price = price * 1.10 WHERE genre = 'Tech';", null],
            ["UPDATE exam.books SET genre = 'Novel' WHERE book_id = 10;", null],
            ['UPDATE exam.books SET price = price WHERE book_id = 1;', null],
            ['SELECT COUNT(*) AS log_rows FROM exam.log;', null],
          ]).code,
          expect: { rows: [[2]] },
          answer: ['2 rows, both from the first UPDATE: the two Tech books.', 'The second UPDATE does not name `price`, so `IF UPDATE(price)` skips it. The third names `price` but keeps the value, so `d.price <> i.price` finds nothing.'],
        },
      ],
      mistakes: [{ text: 'Treating `UPDATE(col)` as "the value changed". Compare `inserted` with `deleted`.', taskIds: ['ex7-log-price'] }],
    },
    {
      id: 'procedures-7-rollback',
      title: 'ROLLBACK in a trigger refuses the whole statement',
      hard: true,
      body: [
        'An AFTER trigger can check the new rows and refuse them: show the reason with `RAISERROR(\'message\', 16, 1)`, then `ROLLBACK TRANSACTION`. The rollback undoes the whole statement that fired the trigger: all of its rows, not just the bad one.',
        'It does more than that. The trigger runs inside the transaction of the statement. ROLLBACK ends that transaction, and SQL Server then stops the batch with Msg 3609 "The transaction ended in the trigger". Any later statement in the same batch does not run. The next batch, after `GO`, does.',
        'The statements after the ROLLBACK, inside the trigger, still run until it ends. Put `RETURN` after the ROLLBACK if there is more code. To refuse only some rows and keep the others, use an INSTEAD OF trigger (section 8). Also write `SET NOCOUNT ON` at the top of a trigger that writes elsewhere, so its "n rows affected" does not leak to the caller.',
      ],
      example: {
        id: 'dt-procedures-rollback',
        title: 'One bad row sends back both rows, and stops the batch',
        sql: ROLLBACK.code,
        notes: ROLLBACK.notes,
        expect: { rows: [[15]], prints: ['No one-star reviews.', 'The transaction ended in the trigger. The batch has been aborted.'], error: 'Msg 3609' },
        sees: 'The four-star row is undone with the one-star row (15 reviews, as before). Messages shows the reason, then Msg 3609, and `after the insert` is never printed.',
      },
      mistakes: [
        { text: 'Expecting the batch to go on after a ROLLBACK in a trigger. Msg 3609 ends it.', taskIds: ['ex7-rollback', 'ex8-lock-returned'] },
        { text: 'Forgetting `RETURN` after the ROLLBACK, so the rest of the trigger still runs; or leaving out `SET NOCOUNT ON`.', taskIds: [] },
      ],
    },
    {
      id: 'procedures-8-constraint-or-trigger',
      title: 'Constraint first, trigger when a constraint cannot say it',
      body: [
        'A constraint is declared once, cannot be forgotten and is checked by the engine itself. A trigger is code: it can be disabled, dropped, or written wrongly. So if a CHECK, UNIQUE or FOREIGN KEY can state the rule, use it.',
        'A CHECK sees only the row being written. A rule that needs other rows ("a member may have at most 3 books out") or another table cannot be a CHECK: that is trigger territory. So are side effects: logging, keeping a summary up to date, cleaning up children.',
      ],
      virtual: [
        {
          caption: 'Which tool for which rule',
          columns: ['the rule', 'use'],
          rows: [
            ['stars between 1 and 5', 'CHECK'],
            ['no two members with the same email', 'UNIQUE'],
            ['a loan needs a book that exists', 'FOREIGN KEY'],
            ['at most 3 books out per member', 'trigger'],
            ['write a log row when a price changes', 'trigger'],
          ],
        },
      ],
      mistakes: [{ text: 'Writing a trigger for a rule one column of one row can state. Use a CHECK.', taskIds: ['ex7-constraint-or-trigger'] }],
    },
  ],
}
