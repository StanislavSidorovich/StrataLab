// Go deeper, section 1: selection and NULL (lesson 9).
import { annotate } from '../../core/annotated'
import type { DeepSection } from './types'

const UNKNOWN = annotate([
  ['SELECT', null],
  ["  (SELECT COUNT(*) FROM exam.members WHERE city = 'Lisbon') AS lisbon,", 'Members whose city is Lisbon.'],
  ["  (SELECT COUNT(*) FROM exam.members WHERE city <> 'Lisbon') AS not_lisbon,", 'Members whose city is anything else. A member with no city is not counted: NULL <> \'Lisbon\' is UNKNOWN.'],
  ['  (SELECT COUNT(*) FROM exam.members WHERE city IS NULL) AS no_city,', 'The members the line above lost.'],
  ['  (SELECT COUNT(*) FROM exam.members) AS everyone;', 'All members. The first three do not add up to this, and `no_city` is why.'],
])

export const DEEP_SELECT_NULL: DeepSection = {
  sectionId: 'select-null',
  hard: true,
  minutes: 12,
  steps: [
    {
      id: 'select-null-1-unknown',
      title: 'NULL means "unknown", so a test can answer "unknown"',
      hard: true,
      body: [
        'NULL is not zero and not an empty text. It means "we do not know this value". Two members with no city may live in the same town or in different ones: nobody knows.',
        'Because of that, a test on a NULL cannot say yes or no. SQL has three answers: TRUE, FALSE and UNKNOWN. `city = \'Lisbon\'` is UNKNOWN for a member with no city. `city <> \'Lisbon\'` is UNKNOWN too.',
        'WHERE keeps a row only when its test is TRUE. UNKNOWN is thrown away, just like FALSE. So the rows with a NULL city are in neither list: not among the Lisbon members and not among the others.',
      ],
      before: {
        caption: 'members (4 of the 11)',
        columns: ['full_name', 'city'],
        rows: [['Rita Alves', 'Lisbon'], ['Bruno Dias', 'Porto'], ['David Silva', null], ['Irene Lopes', null]],
        query: "SELECT full_name, city FROM exam.members WHERE member_id IN (1, 2, 4, 9) ORDER BY member_id",
      },
      after: {
        caption: 'WHERE city <> \'Lisbon\' keeps',
        columns: ['full_name', 'city'],
        rows: [['Bruno Dias', 'Porto']],
        query: "SELECT full_name, city FROM exam.members WHERE member_id IN (1, 2, 4, 9) AND city <> 'Lisbon' ORDER BY member_id",
      },
      example: {
        id: 'dt-select-null-unknown',
        title: 'Lisbon, not Lisbon, no city',
        sql: UNKNOWN.code,
        notes: UNKNOWN.notes,
        expect: { rows: [[4, 5, 2, 11]] },
        sees: '4 + 5 is 9, not 11: the two members with no city are in neither of the first two counts.',
      },
      mistakes: [
        { text: '`city <> \'Lisbon\'` means "everyone outside Lisbon". It does not: the members with no city are dropped. Add `OR city IS NULL` when they belong in the answer.', taskIds: ['ex1-not-lisbon'] },
      ],
    },
    {
      id: 'select-null-2-is-null',
      title: 'Ask for NULL with IS NULL, never with = NULL',
      hard: true,
      body: [
        '`city = NULL` asks "is the city equal to an unknown value?". The answer is always UNKNOWN, even for a row whose city is NULL. The query runs without an error and returns no rows, which is the worst kind of mistake: it looks fine.',
        '`IS NULL` and `IS NOT NULL` are the only tests that answer TRUE or FALSE for a NULL.',
        'Functions that deal with NULL: `COALESCE(city, \'no city\')` gives the first value that is not NULL, so a report shows words instead of blanks. `COUNT(city)` counts only the rows where city is not NULL, while `COUNT(*)` counts every row.',
      ],
      code: "SELECT full_name FROM exam.members WHERE city IS NULL;\nSELECT full_name, COALESCE(city, 'no city') AS city FROM exam.members;",
      example: {
        id: 'dt-select-null-is-null',
        title: '= NULL against IS NULL',
        sql: 'SELECT\n  (SELECT COUNT(*) FROM exam.members WHERE city = NULL) AS with_equals,\n  (SELECT COUNT(*) FROM exam.members WHERE city IS NULL) AS with_is_null;',
        expect: { rows: [[0, 2]] },
        sees: 'Same question, two answers: `= NULL` finds nobody, `IS NULL` finds the two members with no city.',
      },
      mistakes: [{ text: '`WHERE city = NULL` returns nothing and shows no error. Write `IS NULL`.', taskIds: ['ex1-no-city'] }],
    },
    {
      id: 'select-null-3-not-in',
      title: 'NOT IN and a NULL in the list',
      hard: true,
      body: [
        '`x NOT IN (1, 2, NULL)` is the same as `x <> 1 AND x <> 2 AND x <> NULL`. The last part is UNKNOWN for every x, so the whole test can never be TRUE. One NULL in the list and `NOT IN` returns no rows at all.',
        'In the library this happens for real: `loans.member_id` has one NULL (a member left and the loan stayed). So "members who never borrowed" with `NOT IN (SELECT member_id FROM exam.loans)` finds nobody.',
        'Two safe ways: `NOT EXISTS`, which only asks "is there a matching row?", or a `WHERE member_id IS NOT NULL` inside the list. `IN` has no such problem: a NULL in the list simply never matches.',
      ],
      code: 'SELECT full_name FROM exam.members m\nWHERE NOT EXISTS (SELECT 1 FROM exam.loans l WHERE l.member_id = m.member_id);',
      example: {
        id: 'dt-select-null-not-in',
        title: 'Members who never borrowed, two ways',
        sql: '-- the first column is NOT IN, the second is NOT EXISTS\nSELECT\n  (SELECT COUNT(*) FROM exam.members WHERE member_id NOT IN (SELECT member_id FROM exam.loans)) AS not_in,\n  (SELECT COUNT(*) FROM exam.members m WHERE NOT EXISTS (SELECT 1 FROM exam.loans l WHERE l.member_id = m.member_id)) AS not_exists;',
        expect: { rows: [[0, 2]] },
        sees: 'Two members (João Faria and Kátia Reis) never borrowed, but `NOT IN` says nobody, because of the one NULL in `loans.member_id`.',
      },
      mistakes: [
        { text: '`NOT IN (subquery)` returns no rows when the subquery can return a NULL. Use `NOT EXISTS`.', taskIds: ['ex1-not-in-null', 'ex5-not-in-delete'] },
      ],
    },
    {
      id: 'select-null-4-time',
      title: 'A date column with a time: the last day is not whole',
      body: [
        '`loaned_at` is a DATETIME: a date and a time. A bare date like `\'2026-03-31\'` means midnight, the very start of that day.',
        '`BETWEEN \'2026-03-01\' AND \'2026-03-31\'` therefore stops at midnight of 31 March and misses a loan made at 18:20 that evening.',
        'The safe pattern is "from the start of the first day, up to but not including the start of the next day": `>= \'2026-03-01\' AND < \'2026-04-01\'`. It works for a month, a year or any other period, and it does not care about the time.',
      ],
      code: "WHERE loaned_at >= '2026-03-01' AND loaned_at < '2026-04-01'",
      example: {
        id: 'dt-select-null-time',
        title: 'March loans, BETWEEN against a half-open range',
        sql: "SELECT\n  (SELECT COUNT(*) FROM exam.loans WHERE loaned_at BETWEEN '2026-03-01' AND '2026-03-31') AS between_count,\n  (SELECT COUNT(*) FROM exam.loans WHERE loaned_at >= '2026-03-01' AND loaned_at < '2026-04-01') AS range_count;",
        expect: { rows: [[3, 4]] },
        sees: 'Loan 10 was made on 31 March at 18:20. `BETWEEN` loses it, the range keeps it.',
      },
      mistakes: [{ text: '`BETWEEN` with a last day that has a time loses that day\'s evening. Use `< first day of the next period`.', taskIds: ['ex1-march'] }],
    },
    {
      id: 'select-null-5-brackets',
      title: 'AND is read before OR: use brackets',
      body: [
        'In a WHERE, `AND` binds tighter than `OR`, like multiplication before addition. `a OR b AND c` means `a OR (b AND c)`.',
        'So `genre = \'Crime\' OR genre = \'History\' AND price < 15` returns every Crime book at any price, plus the cheap History books. That is rarely what the question meant. Brackets say what you mean: `(genre = \'Crime\' OR genre = \'History\') AND price < 15`.',
      ],
      code: "WHERE (genre = 'Crime' OR genre = 'History') AND price < 15",
      example: {
        id: 'dt-select-null-brackets',
        title: 'The same words, with and without brackets',
        sql: "SELECT\n  (SELECT COUNT(*) FROM exam.books WHERE genre = 'Crime' OR genre = 'History' AND price < 15) AS without_brackets,\n  (SELECT COUNT(*) FROM exam.books WHERE (genre = 'Crime' OR genre = 'History') AND price < 15) AS with_brackets;",
        expect: { rows: [[4, 3]] },
        sees: 'Without brackets `Cold Ledger` (Crime, 15.50) gets in at any price, with them it is too dear.',
      },
      mistakes: [{ text: 'Mixing AND and OR without brackets. When in doubt, add them.', taskIds: ['ex1-and-or'] }],
    },
    {
      id: 'select-null-6-sets',
      title: 'UNION, INTERSECT, EXCEPT: sets of rows',
      body: [
        'These glue two SELECTs together. Both must give the same number of columns, of compatible types, and the names come from the first.',
        '`UNION` is "in either list" and removes duplicate rows. `UNION ALL` keeps the duplicates and is faster. `INTERSECT` is "in both lists". `EXCEPT` is "in the first but not the second". Unlike `NOT IN`, these treat two NULLs as the same, so a NULL does not break them.',
        'Use `INTERSECT` for "both X and Y" when a row has to be in two lists, for example books lent in April and also in June.',
      ],
      code: 'SELECT book_id FROM exam.loans WHERE … April\nINTERSECT\nSELECT book_id FROM exam.loans WHERE … June;',
      example: {
        id: 'dt-select-null-sets',
        title: 'Books lent in April and also in June',
        sql: "SELECT book_id FROM exam.loans WHERE loaned_at >= '2026-04-01' AND loaned_at < '2026-05-01'\nINTERSECT\nSELECT book_id FROM exam.loans WHERE loaned_at >= '2026-06-01' AND loaned_at < '2026-07-01';",
        expect: { rows: [[13]] },
        sees: 'Only book 13, Madrid at Night, was lent in both months. Change INTERSECT to EXCEPT to get the April books that were not lent in June.',
      },
      mistakes: [{ text: 'Using `UNION` when duplicates matter, or `UNION ALL` when they must go. `UNION` sorts out duplicates; `UNION ALL` does not.', taskIds: ['ex1-union', 'ex1-except'] }],
    },
  ],
}
