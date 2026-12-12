// Go deeper, section 6: constraints (lesson 12).
import type { DeepSection } from './types'

export const DEEP_CONSTRAINTS: DeepSection = {
  sectionId: 'constraints',
  hard: false,
  minutes: 11,
  steps: [
    {
      id: 'constraints-1-kinds',
      title: 'A constraint is a rule the database checks for you',
      body: [
        '`NOT NULL`: the column must have a value. `PRIMARY KEY`: unique and not NULL, one per table, the row\'s identity. `UNIQUE`: no two rows with the same value. `CHECK (condition)`: the condition must not be false. `FOREIGN KEY … REFERENCES`: the value must exist in another table. `DEFAULT`: the value used when the INSERT gives none.',
        'A statement that breaks a rule fails as a whole and changes nothing. PRIMARY KEY and UNIQUE break with Msg 2627, CHECK and FOREIGN KEY with Msg 547. The rule lives in the table, so it holds for every program that writes to it.',
      ],
      example: {
        id: 'dt-constraints-check',
        title: 'A CHECK says no',
        sql: "INSERT INTO exam.books (title, author_id, pages, price) VALUES (N'Empty Book', 1, 0, 5.00);\nSELECT COUNT(*) AS books FROM exam.books;",
        expect: { rows: [[16]], error: 'Msg 547' },
        sees: 'A book of 0 pages breaks `CHECK (pages > 0)`. The error is Msg 547 and the table still has 16 books.',
      },
      mistakes: [{ text: 'Expecting half of a multi-row INSERT to get in. One bad row stops the whole statement.', taskIds: ['ex6-all-or-nothing', 'ex6-which-insert'] }],
    },
    {
      id: 'constraints-2-check-null',
      title: 'CHECK lets NULL through',
      body: [
        'A CHECK refuses a row only when its condition is FALSE. When the condition is UNKNOWN, which is what a comparison with NULL gives, the row is accepted.',
        '`CHECK (fine >= 0)` is UNKNOWN for a NULL fine, so a loan with no fine is allowed. If NULL must be forbidden, add `NOT NULL` to the column. The check and the NOT NULL do different jobs.',
      ],
      example: {
        id: 'dt-constraints-check-null',
        title: 'A NULL fine passes the CHECK',
        sql: "INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on, fine) VALUES (1, 1, '2026-07-01', '2026-07-15', NULL);\nSELECT COUNT(*) AS loans_without_fine FROM exam.loans WHERE fine IS NULL;",
        expect: { rows: [[20]] },
        sees: 'No error. 19 loans had no fine, now there are 20.',
      },
      mistakes: [{ text: 'Thinking `CHECK (x >= 0)` also stops a NULL. It does not.', taskIds: ['ex6-check-unknown'] }],
    },
    {
      id: 'constraints-3-unique-null',
      title: 'UNIQUE allows one NULL in SQL Server',
      body: [
        'For UNIQUE, SQL Server counts two NULLs as the same value. So a UNIQUE column accepts one row with a NULL and refuses the second (Msg 2627). Other databases (PostgreSQL, Oracle) allow many.',
        'In the library, `members.email` is UNIQUE and Carla Nunes already has no email. In SQL Server a second member with no email fails. If you need "unique when present", use a filtered unique index: `CREATE UNIQUE INDEX … WHERE email IS NOT NULL`.',
        'Careful: Lab accepts a second NULL under UNIQUE, which SQL Server refuses. That is why this step has no example to run. Remember the SQL Server rule for the exam.',
      ],
      mistakes: [{ text: 'Thinking NULLs never clash in a UNIQUE column. In SQL Server the second NULL is a duplicate.', taskIds: ['ex6-unique-null'] }],
    },
    {
      id: 'constraints-4-on-delete',
      title: 'ON DELETE: what happens to the children',
      body: [
        'The default is `NO ACTION`: the parent delete is refused while a child exists. `CASCADE` deletes the children too. `SET NULL` keeps them and empties the link. `SET DEFAULT` puts the column default there.',
        'In the library: deleting a book cascades to its loans and reviews; deleting a member sets `loans.member_id` to NULL but is refused when the member has reviews; deleting an author is refused while books exist.',
      ],
      before: {
        caption: 'book 7: its loans and reviews',
        columns: ['loans', 'reviews'],
        rows: [[3, 3]],
        query: 'SELECT (SELECT COUNT(*) FROM exam.loans WHERE book_id = 7) AS loans, (SELECT COUNT(*) FROM exam.reviews WHERE book_id = 7) AS reviews',
      },
      after: {
        caption: 'after DELETE FROM exam.books WHERE book_id = 7',
        columns: ['loans', 'reviews'],
        rows: [[0, 0]],
        fromExample: true,
      },
      example: {
        id: 'dt-constraints-cascade',
        title: 'Delete a book, its loans and reviews follow',
        sql: 'DELETE FROM exam.books WHERE book_id = 7;\nSELECT (SELECT COUNT(*) FROM exam.loans WHERE book_id = 7) AS loans, (SELECT COUNT(*) FROM exam.reviews WHERE book_id = 7) AS reviews;',
        expect: { rows: [[0, 0]] },
        sees: 'One DELETE, six rows gone: CASCADE did the rest.',
      },
      mistakes: [{ text: 'Reading a delete as safe because there is a CASCADE somewhere. Check each key: another table may still say NO ACTION.', taskIds: ['ex6-cascade', 'ex6-which-delete'] }],
    },
    {
      id: 'constraints-5-truncate',
      title: 'DELETE or TRUNCATE',
      body: [
        '`DELETE` removes the rows you pick with WHERE, one by one, and is written to the log row by row. It fires DELETE triggers. The IDENTITY counter goes on from where it was, even if you delete every row.',
        '`TRUNCATE TABLE` empties the whole table at once, with no WHERE. It is faster, it restarts the IDENTITY at its first value, it does not fire DELETE triggers, and it is refused when another table\'s foreign key points at the table.',
        'Careful: Lab\'s TRUNCATE leaves the IDENTITY where it was and SQL Server restarts it, so the example below shows only the DELETE half. Remember the SQL Server rule for the exam.',
      ],
      example: {
        id: 'dt-constraints-truncate',
        title: 'DELETE does not restart the numbering',
        sql: "INSERT INTO exam.log (event) VALUES ('a'), ('b');\nDELETE FROM exam.log;\nINSERT INTO exam.log (event) VALUES ('c');\nSELECT log_id FROM exam.log;",
        expect: { rows: [[3]] },
        sees: 'The log was empty before the last INSERT, yet the new row got 3: DELETE kept counting. After TRUNCATE, SQL Server would give 1.',
      },
      mistakes: [{ text: 'Expecting a DELETE trigger to see a TRUNCATE. It never fires. See section 8.', taskIds: ['ex6-truncate'] }],
    },
    {
      id: 'constraints-6-write',
      title: 'Write constraints with names, in CREATE TABLE or ALTER TABLE',
      body: [
        'Give each constraint a name: `CONSTRAINT CK_holds_copies CHECK (…)`. Then the error message says which rule broke, and you can drop it later with `ALTER TABLE … DROP CONSTRAINT name`. Without a name SQL Server invents an ugly one.',
        'Inline, a constraint sits after one column. A rule over two columns, or a key of two columns, goes at the end of the table, as a table constraint. `ALTER TABLE … ADD CONSTRAINT` adds one to a table that exists; it checks the old rows too.',
        'Careful: Lab does not enforce a CHECK or FOREIGN KEY added by ALTER TABLE, SQL Server does. Practise `ALTER TABLE` in SQL Server.',
      ],
      code: 'CREATE TABLE exam.holds (\n  hold_id INT IDENTITY(1,1) PRIMARY KEY,\n  book_id INT NOT NULL REFERENCES exam.books (book_id),\n  copies  INT NOT NULL DEFAULT 1 CONSTRAINT CK_holds_copies CHECK (copies BETWEEN 1 AND 3)\n);',
      example: {
        id: 'dt-constraints-create',
        title: 'A table with defaults',
        sql: "CREATE TABLE exam.holds (\n  hold_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_holds PRIMARY KEY,\n  book_id INT NOT NULL CONSTRAINT FK_holds_books REFERENCES exam.books (book_id),\n  held_on DATE NOT NULL CONSTRAINT DF_holds_date DEFAULT '2026-07-01',\n  copies INT NOT NULL CONSTRAINT DF_holds_copies DEFAULT 1 CONSTRAINT CK_holds_copies CHECK (copies BETWEEN 1 AND 3)\n);\nINSERT INTO exam.holds (book_id) VALUES (1);\nSELECT hold_id, book_id, held_on, copies FROM exam.holds;",
        expect: { rows: [[1, 1, '2026-07-01', 1]] },
        sees: 'The INSERT gave only `book_id`. The id came from IDENTITY, the date and the number of copies from their DEFAULTs.',
      },
      mistakes: [{ text: 'Adding a rule with ALTER TABLE and not checking the old rows: they are checked, and the ALTER fails if one breaks it.', taskIds: ['ex6-alter', 'ex6-create-table', 'ex6-type'] }],
    },
  ],
}
