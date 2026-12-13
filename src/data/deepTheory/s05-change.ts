// Go deeper, section 5: INSERT, UPDATE and DELETE (lesson 11).
import type { DeepSection } from './types'

export const DEEP_CHANGE: DeepSection = {
  sectionId: 'change',
  hard: true,
  minutes: 14,
  steps: [
    {
      id: 'change-1-insert',
      title: 'INSERT: list the columns, leave IDENTITY out, read the new id',
      body: [
        'Name the columns after the table: `INSERT INTO exam.members (full_name, email, joined_on) VALUES (…)`. A column you leave out gets its DEFAULT, or NULL if there is none, or an error if it is NOT NULL and has no default. Mind the UNIQUE columns: `email` is UNIQUE, and a second NULL there is refused (member 3 has none already), so give every new member an email. Several rows go in one statement: `VALUES (…), (…)`.',
        'An IDENTITY column (`member_id`) numbers the rows for you. Do not put it in the list: SQL Server refuses a value of your own unless `SET IDENTITY_INSERT … ON` is active.',
        'To use the new id in the next statement, read `SCOPE_IDENTITY()`. It returns the last identity made in your own batch, procedure or trigger. `@@IDENTITY` returns the last one made anywhere in your session, including inside a trigger that wrote to another table, so it can give the wrong table\'s number. Prefer `SCOPE_IDENTITY()`.',
      ],
      code: "INSERT INTO exam.members (full_name, email, joined_on) VALUES (N'Test One', 'one@mail.pt', '2026-07-01');\nSELECT SCOPE_IDENTITY() AS new_id;",
      example: {
        id: 'dt-change-insert',
        title: 'The id of the member just added',
        sql: "INSERT INTO exam.members (full_name, email, joined_on) VALUES (N'Nina Costa', 'nina@mail.pt', '2026-07-01');\nSELECT SCOPE_IDENTITY() AS new_id, full_name FROM exam.members WHERE member_id = SCOPE_IDENTITY();",
        expect: { rows: [[12, 'Nina Costa']] },
        sees: 'We never wrote 12: the IDENTITY did, and `SCOPE_IDENTITY()` handed it back.',
      },
      mistakes: [
        { text: 'Giving your own value to an IDENTITY column: the INSERT fails.', taskIds: ['ex5-identity-insert'] },
        { text: 'Typing the new id by hand into the next INSERT. Read it with `SCOPE_IDENTITY()`.', taskIds: ['ex5-scope-identity', 'ex5-subquery-values'] },
        { text: 'Reading `@@IDENTITY` on a table that has a trigger writing elsewhere. It returns the trigger\'s id, not yours.', taskIds: ['ex8-scope-identity'] },
      ],
    },
    {
      id: 'change-2-update',
      title: 'UPDATE: no WHERE changes every row',
      body: [
        '`UPDATE table SET column = value WHERE …` rewrites the matching rows. Without a WHERE it rewrites all of them, with no question asked. Run the same WHERE as a SELECT first when you are not sure.',
        'On the right of `=` you can use the old values: `SET price = price + 1`. Everything in one SET is computed from the old row, so `SET a = b, b = a` swaps two columns. `CASE` lets one UPDATE give different rows different values, but a CASE with no ELSE gives NULL for the rest, and fails on a NOT NULL column.',
      ],
      before: {
        caption: 'Nature books, before',
        columns: ['title', 'price'],
        rows: [['Northern Gardens', '29.90'], ['Winter Birds', '29.90']],
        query: "SELECT title, CAST(price AS VARCHAR(10)) AS price FROM exam.books WHERE genre = 'Nature' ORDER BY book_id",
      },
      after: {
        caption: 'after SET price = price + 1',
        columns: ['title', 'price'],
        rows: [['Northern Gardens', '30.90'], ['Winter Birds', '30.90']],
        fromExample: true,
      },
      example: {
        id: 'dt-change-update',
        title: 'One euro more for the Nature books',
        sql: "UPDATE exam.books SET price = price + 1 WHERE genre = 'Nature';\nSELECT title, CAST(price AS VARCHAR(10)) AS price FROM exam.books WHERE genre = 'Nature' ORDER BY book_id;",
        expect: { rows: [['Northern Gardens', '30.90'], ['Winter Birds', '30.90']] },
        sees: 'Only the two Nature books changed, because of the WHERE.',
      },
      mistakes: [
        { text: 'Forgetting the WHERE of an UPDATE or a DELETE. Every row is changed.', taskIds: ['ex5-update-join'] },
        { text: '`CASE` with no `ELSE` gives NULL to the rows it does not name, and a NOT NULL column refuses it.', taskIds: ['ex5-case'] },
      ],
    },
    {
      id: 'change-3-delete-fk',
      title: 'DELETE and foreign keys: children first, or let the key act',
      body: [
        'A foreign key says "this value must exist in the parent table". So you cannot delete a parent row while a child row still points at it (Msg 547): the database refuses, to avoid orphans.',
        'Two ways out. Delete the children first, then the parent. Or give the key an action when it was created: `ON DELETE CASCADE` deletes the children too, `ON DELETE SET NULL` keeps them and empties the link. In the library, `loans.member_id` is SET NULL, `reviews.member_id` has no action.',
        'Picture: member 3 has three loans and two reviews. The reviews block the delete, so they go first. Then the member is deleted, and the three loans stay with `member_id` NULL.',
      ],
      before: {
        caption: 'loans of member 3, before',
        columns: ['loan_id', 'member_id'],
        rows: [[3, 3], [10, 3], [19, 3]],
        query: 'SELECT loan_id, member_id FROM exam.loans WHERE loan_id IN (3, 10, 19) ORDER BY loan_id',
      },
      after: {
        caption: 'the same loans after the member is gone',
        columns: ['loan_id', 'member_id'],
        rows: [[3, null], [10, null], [19, null]],
        fromExample: true,
      },
      example: {
        id: 'dt-change-delete',
        title: 'A member leaves: reviews first, then the member',
        sql: 'DELETE FROM exam.reviews WHERE member_id = 3;\nDELETE FROM exam.members WHERE member_id = 3;\nSELECT loan_id, member_id FROM exam.loans WHERE loan_id IN (3, 10, 19) ORDER BY loan_id;',
        expect: { rows: [[3, null], [10, null], [19, null]] },
        sees: 'The member is gone, the loans stay. Swap the first two lines and the member delete fails with Msg 547.',
      },
      mistakes: [{ text: 'Deleting the parent first. Msg 547: the reviews still point at the member.', taskIds: ['ex5-delete-member', 'ex5-delete-join'] }],
    },
    {
      id: 'change-4-transaction',
      title: 'A transaction groups statements into one all-or-nothing unit',
      hard: true,
      body: [
        'A single statement is already all or nothing: if one row of an UPDATE breaks a rule, no row changes. A transaction extends that to several statements. `BEGIN TRANSACTION` opens it, `COMMIT` makes everything permanent, `ROLLBACK` undoes everything since the BEGIN.',
        'Inside the transaction you see your own changes, but nobody else does until COMMIT. After ROLLBACK it is as if the statements never ran. Typical use: a transfer that must both take from one account and give to another, or neither.',
        'Careful with errors: in SQL Server a failed statement does not by itself end the transaction. The transaction stays open unless you handle the error, with `TRY / CATCH` and a ROLLBACK, or switch on `SET XACT_ABORT ON`. Never leave a transaction open: it keeps other users waiting.',
      ],
      code: 'BEGIN TRANSACTION;\n  UPDATE … ;\n  UPDATE … ;\nCOMMIT;   -- or ROLLBACK;',
      example: {
        id: 'dt-change-transaction',
        title: 'Delete, look, undo',
        sql: "BEGIN TRANSACTION;\nDELETE FROM exam.reviews WHERE stars < 3;\nDECLARE @inside INT = (SELECT COUNT(*) FROM exam.reviews);\nROLLBACK TRANSACTION;\nDECLARE @after INT = (SELECT COUNT(*) FROM exam.reviews);\nPRINT 'inside the transaction: ' + CAST(@inside AS VARCHAR(5));\nPRINT 'after ROLLBACK: ' + CAST(@after AS VARCHAR(5));",
        expect: { prints: ['inside the transaction: 14', 'after ROLLBACK: 15'] },
        sees: 'One review had fewer than 3 stars. Inside the transaction 14 reviews are left, after ROLLBACK the 15th is back.',
      },
      mistakes: [
        { text: 'Starting a transaction and forgetting COMMIT or ROLLBACK: the changes are not permanent and the locks stay.', taskIds: ['ex5-transaction'] },
        { text: 'Thinking a statement that failed rolled the whole transaction back. It only undid itself.', taskIds: ['ex6-all-or-nothing'] },
      ],
    },
    {
      id: 'change-5-copy',
      title: 'Copy rows with INSERT … SELECT and SELECT … INTO',
      body: [
        '`INSERT INTO t (cols) SELECT … FROM …` adds the rows a query returns to a table that already exists. `SELECT … INTO new_table FROM …` creates a new table from a query, with the same column names and types and none of the keys.',
        'A typical use is an archive: copy the old rows with SELECT INTO, check them, then DELETE the same rows from the live table with the same WHERE. Use exactly the same condition in both, or you lose rows.',
      ],
      code: "SELECT * INTO exam.loans_old FROM exam.loans WHERE loaned_at < '2026-04-01';\nDELETE FROM exam.loans WHERE loaned_at < '2026-04-01';",
      example: {
        id: 'dt-change-copy',
        title: 'Archive the loans before April',
        sql: "SELECT * INTO exam.loans_old FROM exam.loans WHERE loaned_at < '2026-04-01';\nSELECT COUNT(*) AS archived FROM exam.loans_old;",
        expect: { rows: [[12]] },
        sees: 'The new table `exam.loans_old` has 12 rows. It does not copy the keys, the CHECKs or the IDENTITY.',
      },
      mistakes: [{ text: 'Deleting with a different WHERE than the copy used, so rows are lost or left behind.', taskIds: ['ex5-archive'] }],
    },
  ],
}
