// Go deeper, section 7: procedures, functions, TRY/CATCH and triggers from zero (lesson 12).
import type { DeepSection } from './types'

export const DEEP_PROCEDURES: DeepSection = {
  sectionId: 'procedures',
  hard: true,
  minutes: 22,
  steps: [
    {
      id: 'procedures-1-function-procedure',
      title: 'Function or procedure: what each one may do',
      body: [
        'A stored procedure is a saved batch of statements with a name and parameters. `EXEC name @p = 1` runs it. It may change data, use transactions, return values through `OUTPUT` parameters and hand back a status with `RETURN n`.',
        'A function returns a value and is used inside a query, like `COUNT`. A scalar function gives one value per call: `SELECT exam.late_days(due_on, returned_at) FROM exam.loans`. A function may not change the tables (no INSERT, UPDATE or DELETE on them). That is the rule to remember: if it must change data, it is a procedure.',
      ],
      code: 'CREATE OR ALTER FUNCTION exam.late_days (@due DATE, @back DATETIME)\nRETURNS INT AS\nBEGIN\n  RETURN CASE WHEN CAST(@back AS DATE) > @due THEN DATEDIFF(day, @due, @back) ELSE 0 END;\nEND',
      example: {
        id: 'dt-procedures-function',
        title: 'A function used inside a SELECT',
        sql: "CREATE OR ALTER FUNCTION exam.late_days (@due DATE, @back DATETIME)\nRETURNS INT AS\nBEGIN\n  RETURN CASE WHEN CAST(@back AS DATE) > @due THEN DATEDIFF(day, @due, @back) ELSE 0 END;\nEND\nGO\nSELECT loan_id, exam.late_days(due_on, returned_at) AS days_late\nFROM exam.loans WHERE loan_id IN (2, 5, 15) ORDER BY loan_id;",
        expect: { rows: [[2, 4], [5, 12], [15, 7]] },
        sees: 'The function ran once per loan, inside the query. CREATE FUNCTION must be alone in its batch, which is why `GO` follows it.',
      },
      mistakes: [{ text: 'Putting an INSERT or UPDATE on a table inside a function. It is refused: use a procedure.', taskIds: ['ex7-which-one', 'ex7-late-days', 'ex7-lend'] }],
    },
    {
      id: 'procedures-2-try-catch',
      title: 'TRY / CATCH: catch an error instead of stopping',
      body: [
        'Put the risky statements in `BEGIN TRY … END TRY`. If one of them fails, SQL Server jumps to `BEGIN CATCH … END CATCH`, skipping the rest of the TRY, and the batch carries on after the CATCH.',
        'Inside CATCH, `ERROR_NUMBER()` and `ERROR_MESSAGE()` tell you what happened. A usual CATCH rolls back an open transaction and reports the error.',
      ],
      example: {
        id: 'dt-procedures-try-catch',
        title: 'A refused DELETE, caught',
        sql: "BEGIN TRY\n  DELETE FROM exam.authors WHERE author_id = 1;\n  PRINT 'Deleted';\nEND TRY\nBEGIN CATCH\n  PRINT 'Caught error ' + CAST(ERROR_NUMBER() AS VARCHAR(10));\nEND CATCH\nPRINT 'The batch goes on';",
        expect: { prints: ['Caught error 547', 'The batch goes on'] },
        sees: 'Author 1 has books, so the DELETE fails with 547. `Deleted` is never printed, and the last PRINT still runs.',
      },
      mistakes: [{ text: 'Expecting the statement after the failing one inside TRY to run. It is skipped.', taskIds: ['ex7-try'] }],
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
      code: 'CREATE OR ALTER TRIGGER exam.trg_name ON exam.reviews\nAFTER DELETE          -- or INSERT, UPDATE, or INSTEAD OF …\nAS\nBEGIN\n  -- the action\nEND',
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
        sql: "CREATE OR ALTER TRIGGER exam.trg_reviews_gone ON exam.reviews AFTER DELETE\nAS\nBEGIN\n  INSERT INTO exam.log (event, book_id, member_id)\n  SELECT 'gone', book_id, member_id FROM deleted;\nEND\nGO\nDELETE FROM exam.reviews WHERE member_id = 3;\nSELECT event, book_id, member_id FROM exam.log ORDER BY book_id;",
        expect: { rows: [['gone', 3, 3], ['gone', 6, 3]] },
        sees: 'Two reviews deleted, two log rows written by the trigger. `deleted` is explained in the next step.',
      },
      mistakes: [
        { text: 'Writing `BEFORE INSERT`. SQL Server has only AFTER (also written FOR) and INSTEAD OF.', taskIds: ['ex7-no-before'] },
        { text: 'Expecting an AFTER trigger to stop the statement without a ROLLBACK. The change has already happened.', taskIds: ['ex7-rollback'] },
      ],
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
        sql: "CREATE OR ALTER TRIGGER exam.trg_shelves_events ON exam.shelves AFTER INSERT, UPDATE, DELETE\nAS\nBEGIN\n  INSERT INTO exam.log (event, note)\n  SELECT CASE WHEN EXISTS (SELECT 1 FROM inserted) AND EXISTS (SELECT 1 FROM deleted) THEN 'update'\n              WHEN EXISTS (SELECT 1 FROM inserted) THEN 'insert'\n              ELSE 'delete' END,\n         CONCAT('inserted ', (SELECT COUNT(*) FROM inserted), ', deleted ', (SELECT COUNT(*) FROM deleted));\nEND\nGO\nINSERT INTO exam.shelves (shelf_id, label, floor_no) VALUES (6, 'D1', 2);\nUPDATE exam.shelves SET floor_no = 3 WHERE shelf_id = 6;\nDELETE FROM exam.shelves WHERE shelf_id = 6;\nSELECT event, note FROM exam.log ORDER BY log_id;",
        expect: { rows: [['insert', 'inserted 1, deleted 0'], ['update', 'inserted 1, deleted 1'], ['delete', 'inserted 0, deleted 1']] },
        sees: 'The same trigger ran three times. The UPDATE is the only one where both tables had a row.',
      },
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
      virtual: [{ caption: 'inserted: one INSERT with three loans', columns: ['book_id', 'member_id'], rows: [[4, 5], [6, 7], [14, 11]] }],
      example: {
        id: 'dt-procedures-one-row',
        title: 'Three loans in, one log row out',
        sql: "CREATE OR ALTER TRIGGER exam.trg_lend_one ON exam.loans AFTER INSERT\nAS\nBEGIN\n  DECLARE @book INT, @member INT;\n  SELECT @book = book_id, @member = member_id FROM inserted;\n  INSERT INTO exam.log (event, book_id, member_id) VALUES ('lend', @book, @member);\n  PRINT 'trigger fired';\nEND\nGO\nINSERT INTO exam.loans (book_id, member_id, loaned_at, due_on) VALUES\n  (4, 5, '2026-07-01 10:00', '2026-07-15'),\n  (6, 7, '2026-07-01 11:00', '2026-07-15'),\n  (14, 11, '2026-07-02 09:30', '2026-07-16');\nSELECT (SELECT COUNT(*) FROM exam.loans WHERE loan_id > 24) AS loans_added, (SELECT COUNT(*) FROM exam.log) AS log_rows;",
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
        sql: "CREATE OR ALTER TRIGGER exam.trg_price_naive ON exam.books AFTER UPDATE\nAS\nBEGIN\n  IF UPDATE(price)\n    INSERT INTO exam.log (event, book_id) SELECT 'naive', book_id FROM inserted;\nEND\nGO\nCREATE OR ALTER TRIGGER exam.trg_price_exact ON exam.books AFTER UPDATE\nAS\nBEGIN\n  IF UPDATE(price)\n    INSERT INTO exam.log (event, book_id)\n    SELECT 'exact', i.book_id FROM inserted i JOIN deleted d ON d.book_id = i.book_id WHERE d.price <> i.price;\nEND\nGO\nUPDATE exam.books SET price = price WHERE book_id IN (1, 2);\nSELECT event, COUNT(*) AS rows_logged FROM exam.log GROUP BY event;",
        expect: { rows: [['naive', 2]] },
        sees: 'No price changed, but the naive trigger logged two rows. The exact one logged none, so it has no row in the result.',
      },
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
      code: 'IF EXISTS (SELECT 1 FROM inserted WHERE stars = 1)\nBEGIN\n  RAISERROR(\'No one-star reviews.\', 16, 1);\n  ROLLBACK TRANSACTION;\n  RETURN;\nEND',
      example: {
        id: 'dt-procedures-rollback',
        title: 'One bad row sends back both rows, and stops the batch',
        sql: "CREATE OR ALTER TRIGGER exam.trg_no_one_star ON exam.reviews AFTER INSERT\nAS\nBEGIN\n  IF EXISTS (SELECT 1 FROM inserted WHERE stars = 1)\n  BEGIN\n    RAISERROR('No one-star reviews.', 16, 1);\n    ROLLBACK TRANSACTION;\n    RETURN;\n  END\nEND\nGO\nINSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on) VALUES\n  (2, 8, 4, '2026-07-01'), (9, 12, 1, '2026-07-01');\nPRINT 'after the insert';\nGO\nSELECT COUNT(*) AS reviews FROM exam.reviews;",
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
