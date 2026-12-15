// Go deeper, section 2: JOINs (lesson 10).
import { annotate } from '../../core/annotated'
import type { DeepSection } from './types'

const LEFT_JOIN = annotate([
  ['SELECT m.full_name, l.loan_id', 'Two columns: the member, and the loan if there is one.'],
  ['FROM exam.members m', 'The left table: every row of it stays in the result.'],
  ['LEFT JOIN exam.loans l ON l.member_id = m.member_id', 'Match loans to members. A member with no loan still appears, with NULL in the loan columns.'],
  ['WHERE m.member_id >= 9', 'Keep the result short: members 9 and up.'],
  ['ORDER BY m.member_id, l.loan_id;', null],
])

const COUNT_STAR = annotate([
  ['SELECT m.full_name, COUNT(*) AS star, COUNT(l.loan_id) AS real_loans', '`COUNT(*)` counts rows. `COUNT(l.loan_id)` counts only rows where a loan exists, because it skips NULL.'],
  ['FROM exam.members m', null],
  ['LEFT JOIN exam.loans l ON l.member_id = m.member_id', 'A member with no loans still gets one row, with NULL in the loan columns.'],
  ['WHERE m.member_id IN (9, 10)', null],
  ['GROUP BY m.full_name', null],
  ['ORDER BY m.full_name;', 'The member with no loans shows 1 in `star` and 0 in `real_loans`.'],
])

export const DEEP_JOINS: DeepSection = {
  sectionId: 'joins',
  hard: true,
  minutes: 14,
  steps: [
    {
      id: 'joins-1-inner-left',
      title: 'INNER JOIN keeps matches, LEFT JOIN keeps the whole left table',
      hard: true,
      body: [
        'A join pairs each row of one table with the rows of another where the `ON` condition is true. `INNER JOIN` gives only the pairs that exist: a member with no loan has no pair, so the member disappears from the answer.',
        '`LEFT JOIN` keeps every row of the left table. When a row has no partner, it still appears once, and the columns of the right table are filled with NULL. The picture shows three members, one of whom has loans.',
        'Which table is "left"? The one written before the word JOIN.',
      ],
      before: {
        caption: 'INNER JOIN: members 9, 10 and 11 with their loans',
        columns: ['full_name', 'loan_id'],
        rows: [['Irene Lopes', 13], ['Irene Lopes', 22]],
        query: 'SELECT m.full_name, l.loan_id FROM exam.members m JOIN exam.loans l ON l.member_id = m.member_id WHERE m.member_id >= 9 ORDER BY m.member_id, l.loan_id',
      },
      after: {
        caption: 'LEFT JOIN: the same, and nobody is lost',
        columns: ['full_name', 'loan_id'],
        rows: [['Irene Lopes', 13], ['Irene Lopes', 22], ['João Faria', null], ['Kátia Reis', null]],
        fromExample: true,
      },
      example: {
        id: 'dt-joins-left',
        title: 'LEFT JOIN: the members with no loans stay',
        sql: LEFT_JOIN.code,
        notes: LEFT_JOIN.notes,
        expect: { rows: [['Irene Lopes', 13], ['Irene Lopes', 22], ['João Faria', null], ['Kátia Reis', null]] },
        sees: 'João and Kátia have a NULL where the loan should be. Change LEFT JOIN to JOIN and they vanish.',
      },
      mistakes: [{ text: 'An inner join "loses" the rows with no match: the member with no loans is not in a report of loans per member. Ask: do I need the zeros? Then LEFT JOIN.', taskIds: ['ex2-fix-left-join'] }],
    },
    {
      id: 'joins-2-never',
      title: '"Never": LEFT JOIN, then keep the rows where the right side is NULL',
      hard: true,
      body: [
        'To find rows with no partner (books never lent, members with no review), join with LEFT JOIN and keep only the rows where the partner\'s key is NULL.',
        'Test a column that can never be NULL in a real row, such as the key of the right table (`l.loan_id IS NULL`). Do not test a column that may be NULL even in a match, or you will mix the two cases.',
        '`NOT EXISTS` gives the same rows and often reads more clearly. Know both: the exam asks for either.',
      ],
      code: 'SELECT b.title\nFROM exam.books b\nLEFT JOIN exam.loans l ON l.book_id = b.book_id\nWHERE l.loan_id IS NULL;',
      example: {
        id: 'dt-joins-never',
        title: 'Books nobody borrowed',
        sql: 'SELECT b.title\nFROM exam.books b\nLEFT JOIN exam.loans l ON l.book_id = b.book_id\nWHERE l.loan_id IS NULL\nORDER BY b.title;',
        expect: { rows: [['Cork and Stone'], ['The Olive Ledger']] },
        sees: 'Two books have no loan: the LEFT JOIN made a NULL `loan_id` for them, and WHERE kept just those rows.',
      },
      mistakes: [{ text: 'Testing `IS NULL` on the wrong column, or using `= NULL`. Test the key of the right table.', taskIds: ['ex2-never-lent'] }],
    },
    {
      id: 'joins-3-count',
      title: 'COUNT(*) counts the NULL row, COUNT(column) does not',
      hard: true,
      body: [
        'After a LEFT JOIN, a member with no loans has exactly one row, full of NULLs on the loan side. `COUNT(*)` counts rows, so it says 1. `COUNT(l.loan_id)` counts only the rows where the loan id is not NULL, so it says 0, which is the truth.',
        'Rule: when you count after an outer join, count a column of the table that might have no rows, not `*`.',
      ],
      example: {
        id: 'dt-joins-count',
        title: 'Loans per member, zeros included',
        sql: COUNT_STAR.code,
        notes: COUNT_STAR.notes,
        expect: { rows: [['Irene Lopes', 2, 2], ['João Faria', 1, 0]] },
        sees: 'João has no loans: `COUNT(*)` says 1, `COUNT(l.loan_id)` says 0.',
      },
      mistakes: [{ text: '`COUNT(*)` after a LEFT JOIN gives 1 for a member with no loans. Count a column of the right table.', taskIds: ['ex2-count-loans'] }],
    },
    {
      id: 'joins-4-on-where',
      title: 'A filter on the right table: in ON it keeps the zeros, in WHERE it removes them',
      hard: true,
      body: [
        'The join first builds the pairs, with NULLs for the lonely left rows. Then WHERE throws rows away. A WHERE on a right-side column, such as `l.loaned_at >= \'2026-06-01\'`, is UNKNOWN for the NULL rows, so they are thrown away too. Your LEFT JOIN quietly became an INNER JOIN.',
        'To keep every member and only filter the loans, put the condition in the `ON`: `LEFT JOIN exam.loans l ON l.member_id = m.member_id AND l.loaned_at >= \'2026-06-01\'`. Now the filter decides which loans match, not which members are shown.',
      ],
      example: {
        id: 'dt-joins-on-where',
        title: 'How many members are left in the result',
        sql: "SELECT\n  (SELECT COUNT(DISTINCT m.member_id) FROM exam.members m LEFT JOIN exam.loans l ON l.member_id = m.member_id AND l.loaned_at >= '2026-06-01' AND l.loaned_at < '2026-07-01') AS filter_in_on,\n  (SELECT COUNT(DISTINCT m.member_id) FROM exam.members m LEFT JOIN exam.loans l ON l.member_id = m.member_id WHERE l.loaned_at >= '2026-06-01' AND l.loaned_at < '2026-07-01') AS filter_in_where;",
        expect: { rows: [[11, 5]] },
        sees: 'With the filter in ON all 11 members stay. With it in WHERE only the 5 who borrowed in June remain.',
      },
      mistakes: [{ text: 'A WHERE on the right table of a LEFT JOIN turns it into an inner join. Move the condition into ON.', taskIds: ['ex2-on-where'] }],
    },
    {
      id: 'joins-5-self',
      title: 'Self join: one table, two roles',
      body: [
        'Sometimes a row points at another row of the same table. `members.referred_by` holds the id of the member who brought this one. To show both names, use the table twice with two aliases: `m` is the member, `r` is the referrer.',
        'Join them on `r.member_id = m.referred_by`. An alias is just a second name for a table in this query, and it is required here, because otherwise `full_name` could mean either copy.',
        'The same trick answers "borrowed both book 1 and book 7": join `loans` to itself, one copy for each book.',
      ],
      code: 'SELECT m.full_name AS member, r.full_name AS brought_by\nFROM exam.members m\nJOIN exam.members r ON r.member_id = m.referred_by;',
      example: {
        id: 'dt-joins-self',
        title: 'Who brought whom',
        sql: 'SELECT m.full_name AS member, r.full_name AS brought_by\nFROM exam.members m\nJOIN exam.members r ON r.member_id = m.referred_by\nWHERE m.member_id IN (2, 3)\nORDER BY m.member_id;',
        expect: { rows: [['Bruno Dias', 'Rita Alves'], ['Carla Nunes', 'Rita Alves']] },
        sees: 'Both rows come from the one `members` table, read once as the member and once as the referrer.',
      },
      mistakes: [{ text: '`book_id = 1 AND book_id = 7` on one loan row never matches: a row has only one book. Use two copies of the table, or INTERSECT.', taskIds: ['ex2-both', 'ex2-referrer'] }],
    },
    {
      id: 'joins-6-other',
      title: 'RIGHT, FULL OUTER and CROSS JOIN',
      body: [
        '`RIGHT JOIN` is a LEFT JOIN seen from the other side: it keeps every row of the table written after JOIN. Most people just swap the tables and use LEFT.',
        '`FULL OUTER JOIN` keeps everything from both sides: matched pairs, left rows with no partner and right rows with no partner, with NULLs where one side is missing. Use it to find what does not meet in either direction.',
        '`CROSS JOIN` has no ON. It pairs every row of one table with every row of the other: 5 shelves and 6 genres make 30 rows. It is the tool for "every combination", and a surprise when you forget the ON of an ordinary join.',
      ],
      example: {
        id: 'dt-joins-full',
        title: 'Shelves and books that do not meet',
        sql: 'SELECT s.label, b.title\nFROM exam.shelves s\nFULL OUTER JOIN exam.books b ON b.shelf_id = s.shelf_id\nWHERE s.shelf_id IS NULL OR b.book_id IS NULL\nORDER BY COALESCE(b.book_id, 0);',
        expect: { rows: [['C1', null], [null, 'Data Without Tears'], [null, 'The Olive Ledger']] },
        sees: 'Shelf C1 holds no book, and two books stand on no shelf: each is half of a row.',
      },
      mistakes: [{ text: 'Forgetting the ON of a join, or writing a comma join without WHERE: every row meets every row.', taskIds: ['ex2-comma', 'ex2-cross', 'ex2-right', 'ex2-full'] }],
    },
  ],
}
