// Go deeper, section 3: subqueries (lesson 10).
import type { DeepSection } from './types'

export const DEEP_SUBQUERIES: DeepSection = {
  sectionId: 'subqueries',
  hard: false,
  minutes: 9,
  steps: [
    {
      id: 'subqueries-1-scalar',
      title: 'A subquery is a query used as a value or as a list',
      body: [
        'A subquery is a SELECT inside another statement, in brackets. SQL runs the inner one first and uses its answer.',
        'If the inner query gives one value (one row, one column) you can compare with it: `price > (SELECT AVG(price) FROM exam.books)`. If it gives a column of values, use `IN`. If it gives more than one row where a single value is expected, the statement fails (Msg 512).',
      ],
      code: 'SELECT title, price FROM exam.books\nWHERE price > (SELECT AVG(price) FROM exam.books);',
      example: {
        id: 'dt-subqueries-scalar',
        title: 'How many books are dearer than the average',
        sql: 'SELECT COUNT(*) AS dearer_than_average\nFROM exam.books\nWHERE price > (SELECT AVG(price) FROM exam.books);',
        expect: { rows: [[6]] },
        sees: 'The inner query finds one number, about 20.51, and the outer query compares each price with it.',
      },
      mistakes: [{ text: 'A subquery after `=` that returns several rows fails. Use `IN`, or make the inner query return one row.', taskIds: ['ex3-above-avg'] }],
    },
    {
      id: 'subqueries-2-exists',
      title: 'EXISTS asks "is there a matching row?" for each outer row',
      body: [
        'A correlated subquery mentions a column of the outer query. SQL runs it once for every outer row, with that row\'s value filled in. `EXISTS` is TRUE when the inner query returns at least one row, whatever the columns are, so people write `SELECT 1`.',
        '`NOT EXISTS` is TRUE when it returns none. This is the safe way to say "who never did X", because it is not upset by NULL (see the NOT IN step in section 1).',
      ],
      code: 'SELECT full_name FROM exam.members m\nWHERE NOT EXISTS (SELECT 1 FROM exam.reviews r WHERE r.member_id = m.member_id);',
      example: {
        id: 'dt-subqueries-exists',
        title: 'Members who never reviewed a book',
        sql: 'SELECT full_name\nFROM exam.members m\nWHERE NOT EXISTS (SELECT 1 FROM exam.reviews r WHERE r.member_id = m.member_id)\nORDER BY m.member_id;',
        expect: { rows: [['Irene Lopes'], ['João Faria'], ['Kátia Reis']] },
        sees: 'For Irene the inner query finds no review, so NOT EXISTS is TRUE and she stays.',
      },
      mistakes: [{ text: 'Forgetting the link `r.member_id = m.member_id` inside: EXISTS is then TRUE or FALSE for everybody at once.', taskIds: ['ex3-no-review', 'ex3-japan', 'ex3-correlated'] }],
    },
    {
      id: 'subqueries-3-all-any',
      title: 'ALL and ANY compare with a whole list',
      body: [
        '`x > ALL (list)` means x is bigger than every value in the list. `x > ANY (list)` means bigger than at least one. `= ANY` is the same as `IN`.',
        'The longest book is the one whose pages are `>= ALL` the pages of the books. Handy when you must not use `MAX` or `TOP`. A NULL in the list makes `ALL` UNKNOWN, as with NOT IN.',
      ],
      code: 'SELECT title FROM exam.books\nWHERE pages >= ALL (SELECT pages FROM exam.books);',
      example: {
        id: 'dt-subqueries-all',
        title: 'The longest book, with ALL',
        sql: 'SELECT title\nFROM exam.books\nWHERE pages >= ALL (SELECT pages FROM exam.books);',
        expect: { rows: [['The Quiet Lake']] },
        sees: 'Only one book has 410 pages, so only it is at least as long as every book.',
      },
      mistakes: [{ text: 'Mixing up ALL and ANY: "longer than all novels" and "longer than some novel" are different questions.', taskIds: ['ex3-all', 'ex3-any'] }],
    },
    {
      id: 'subqueries-4-every',
      title: '"Every" is "there is no one who is not": two NOT EXISTS',
      body: [
        'SQL has no "for all". Turn "every book of the author was lent" into "there is no book of the author that was never lent". That is a NOT EXISTS inside a NOT EXISTS.',
        'Read it from the outside in: authors for whom there does not exist a book, for which there does not exist a loan. An author with no books at all passes too, because nothing can break the rule. If you do not want that, add an `EXISTS` for at least one book.',
      ],
      code: 'WHERE NOT EXISTS (\n  SELECT 1 FROM exam.books b WHERE b.author_id = a.author_id\n  AND NOT EXISTS (SELECT 1 FROM exam.loans l WHERE l.book_id = b.book_id))',
      example: {
        id: 'dt-subqueries-every',
        title: 'Authors whose every book was lent',
        sql: 'SELECT a.full_name\nFROM exam.authors a\nWHERE NOT EXISTS (\n  SELECT 1 FROM exam.books b\n  WHERE b.author_id = a.author_id\n  AND NOT EXISTS (SELECT 1 FROM exam.loans l WHERE l.book_id = b.book_id))\nORDER BY a.author_id;',
        expect: { rows: [['Clara Mendes'], ['Hanna Berg'], ['Oskar Lind'], ['Amara Okafor'], ['Daniel Kraus'], ['Mei Tanaka']] },
        sees: 'Mei Tanaka is in the list although she has no book at all: no book of hers was never lent. Add `AND EXISTS (…books of the author…)` to drop her.',
      },
      mistakes: [{ text: 'One `EXISTS` answers "at least one", not "every". For "every", negate twice.', taskIds: ['ex3-every'] }],
    },
    {
      id: 'subqueries-5-from-select',
      title: 'Subqueries in FROM and in SELECT; TOP WITH TIES',
      body: [
        'A subquery in `FROM` is a temporary table with a name (an alias is required). Use it to count first and then count the counts: how many members have 1 loan, how many have 2. A subquery in `SELECT` must return one value per row, like a correlated count.',
        '`TOP (1)` returns one row even when two rows share the first place. `TOP (1) WITH TIES` also returns every row that ties with the last one, and needs an `ORDER BY`.',
      ],
      code: 'SELECT TOP (1) WITH TIES member_id, COUNT(*) AS loans\nFROM exam.loans GROUP BY member_id\nORDER BY COUNT(*) DESC;',
      example: {
        id: 'dt-subqueries-ties',
        title: 'The busiest borrowers, ties included',
        sql: 'SELECT member_id, loans FROM (\n  SELECT TOP (1) WITH TIES member_id, COUNT(*) AS loans\n  FROM exam.loans\n  WHERE member_id IS NOT NULL\n  GROUP BY member_id\n  ORDER BY COUNT(*) DESC\n) busiest\nORDER BY member_id;',
        expect: { rows: [[1, 4], [2, 4]] },
        sees: 'Members 1 and 2 both have 4 loans. A plain `TOP (1)` would show only one of them.',
      },
      mistakes: [{ text: '`TOP (1)` hides a tie. When the question says "the" most, check whether two can share it.', taskIds: ['ex3-ties', 'ex3-in-from', 'ex3-in-select'] }],
    },
  ],
}
