// Go deeper, section 4: GROUP BY and HAVING (lesson 10).
import type { DeepSection } from './types'

export const DEEP_GROUP_BY: DeepSection = {
  sectionId: 'group-by',
  hard: true,
  minutes: 11,
  steps: [
    {
      id: 'group-by-1-collapse',
      title: 'GROUP BY turns many rows into one row per group',
      hard: true,
      body: [
        'Without GROUP BY an aggregate (`COUNT`, `SUM`, `AVG`, `MIN`, `MAX`) squeezes the whole table into one row. With GROUP BY, SQL first sorts the rows into piles with the same value, then gives one result row per pile.',
        'After that, the SELECT list can hold only two kinds of things: the columns you grouped by, and aggregates. A plain column that is neither has many values in one pile, and SQL Server refuses (Msg 8120).',
      ],
      before: {
        caption: 'books (5 rows, before grouping)',
        columns: ['title', 'genre'],
        rows: [['The Quiet Lake', 'Crime'], ['Cold Ledger', 'Crime'], ['Learning SQL by Hand', 'Tech'], ['Data Without Tears', 'Tech'], ['The Olive Ledger', 'Crime']],
        query: "SELECT title, genre FROM exam.books WHERE genre IN ('Crime', 'Tech') ORDER BY book_id",
      },
      after: {
        caption: 'GROUP BY genre: one row per pile',
        columns: ['genre', 'books'],
        rows: [['Crime', 3], ['Tech', 2]],
        fromExample: true,
      },
      example: {
        id: 'dt-group-by-collapse',
        title: 'Books per genre (two genres)',
        sql: "SELECT genre, COUNT(*) AS books\nFROM exam.books\nWHERE genre IN ('Crime', 'Tech')\nGROUP BY genre\nORDER BY genre;",
        expect: { rows: [['Crime', 3], ['Tech', 2]] },
        sees: 'Five rows went in, two came out: the Crime pile has three books and the Tech pile two.',
      },
      mistakes: [{ text: 'A column in SELECT that is not in GROUP BY and not inside an aggregate: Msg 8120. Add it to GROUP BY or aggregate it.', taskIds: ['ex4-fix-group-by', 'ex4-per-genre'] }],
    },
    {
      id: 'group-by-2-where-having',
      title: 'WHERE filters rows before the groups, HAVING filters the groups',
      hard: true,
      body: [
        'The order SQL works in is: FROM, then WHERE, then GROUP BY, then HAVING, then SELECT, then ORDER BY. WHERE acts on single rows before any pile exists, so it cannot use `COUNT(*)`: no count has been made yet.',
        'HAVING acts on the finished piles, so it can say `HAVING COUNT(*) >= 3`. Put a condition in WHERE when it is about a column of a single row, and in HAVING when it is about an aggregate. Both can appear in one query.',
      ],
      code: 'SELECT member_id, COUNT(*) AS loans\nFROM exam.loans\nWHERE returned_at IS NOT NULL        -- rows first\nGROUP BY member_id\nHAVING COUNT(*) >= 3;                -- piles after',
      example: {
        id: 'dt-group-by-having',
        title: 'Members with three loans or more',
        sql: 'SELECT member_id, COUNT(*) AS loans\nFROM exam.loans\nWHERE member_id IS NOT NULL\nGROUP BY member_id\nHAVING COUNT(*) >= 3\nORDER BY member_id;',
        expect: { rows: [[1, 4], [2, 4], [3, 3]] },
        sees: 'Members 1, 2 and 3 have at least three loans. WHERE removed the loan whose member is NULL; HAVING removed the small piles.',
      },
      mistakes: [
        { text: '`WHERE COUNT(*) > 3` is an error: WHERE runs before any count exists. Use HAVING.', taskIds: ['ex4-fix-having', 'ex4-having'] },
        { text: 'A filter on a plain column placed in HAVING works but is slower and unclear. A row condition belongs in WHERE.', taskIds: ['ex4-where-having'] },
      ],
    },
    {
      id: 'group-by-3-null-groups',
      title: 'NULL makes its own group; aggregates skip NULL',
      hard: true,
      body: [
        'GROUP BY treats all NULLs as one group, even though NULL is "unknown". Book 10 has no genre, and it gets its own row with a NULL genre.',
        'Aggregates ignore NULL values, except `COUNT(*)`, which counts rows. So `COUNT(published_year)` is smaller than `COUNT(*)` when some years are missing, and `AVG(fine)` divides by the number of fines, not the number of loans.',
      ],
      example: {
        id: 'dt-group-by-nulls',
        title: 'COUNT(*) and COUNT(year) for Crime and for no genre',
        sql: "SELECT genre, COUNT(*) AS books, COUNT(published_year) AS with_year\nFROM exam.books\nWHERE genre = 'Crime' OR genre IS NULL\nGROUP BY genre\nORDER BY COUNT(*) DESC;",
        expect: { rows: [['Crime', 3, 2], [null, 1, 1]] },
        sees: 'Crime has 3 books but only 2 have a year (The Olive Ledger has none). The NULL genre is a group of its own, with 1 book.',
      },
      mistakes: [{ text: 'Leaving out the NULL group when you list genres, or counting with `COUNT(*)` when the question is about a column that may be empty.', taskIds: ['ex4-per-genre', 'ex2-count-loans'] }],
    },
    {
      id: 'group-by-4-int-avg',
      title: 'AVG of a whole-number column is a whole number',
      hard: true,
      body: [
        'In SQL Server, `AVG` of an INT column gives an INT: the decimals are cut off, not rounded. The average of 5 and 4 is 4, not 4.5. `stars` is an INT, so this bites any average of ratings.',
        'Make the numbers decimal before averaging: `AVG(stars * 1.0)` or `AVG(CAST(stars AS DECIMAL(4,2)))`. Casting the result afterwards is too late, the decimals are already gone. The same is true of a division: `7 / 2` is 3, and `7 / 2.0` is 3.5.',
      ],
      code: 'SELECT AVG(stars) AS whole, AVG(stars * 1.0) AS exact\nFROM exam.reviews WHERE book_id = 9;',
      example: {
        id: 'dt-group-by-int-avg',
        title: 'The two reviews of Rivers of Lagos, 5 and 4 stars',
        sql: 'SELECT AVG(stars) AS whole, CAST(AVG(stars * 1.0) AS FLOAT) AS exact\nFROM exam.reviews\nWHERE book_id = 9;',
        expect: { rows: [[4, 4.5]] },
        sees: 'The same two reviews: `AVG(stars)` says 4, `AVG(stars * 1.0)` says 4.5.',
      },
      mistakes: [{ text: 'Averaging an INT and expecting decimals. Multiply by 1.0 inside the AVG.', taskIds: ['ex4-avg-int', 'ex4-where-having'] }],
    },
    {
      id: 'group-by-5-max-ties',
      title: '"The most" without TOP: compare each group with ALL the groups',
      body: [
        'To list the busiest members without `TOP`, group first and then keep the groups whose count is at least the count of every group: `HAVING COUNT(*) >= ALL (SELECT COUNT(*) …)`.',
        'The inner query groups the same way and returns one count per group. A tie works by itself: two members with the maximum are both `>= ALL`. Keep NULL out of the inner list, or `ALL` turns UNKNOWN.',
      ],
      code: 'SELECT member_id, COUNT(*) AS loans\nFROM exam.loans WHERE member_id IS NOT NULL\nGROUP BY member_id\nHAVING COUNT(*) >= ALL (SELECT COUNT(*) FROM exam.loans WHERE member_id IS NOT NULL GROUP BY member_id);',
      example: {
        id: 'dt-group-by-max',
        title: 'The busiest borrowers, ties included',
        sql: 'SELECT member_id, COUNT(*) AS loans\nFROM exam.loans\nWHERE member_id IS NOT NULL\nGROUP BY member_id\nHAVING COUNT(*) >= ALL (SELECT COUNT(*) FROM exam.loans WHERE member_id IS NOT NULL GROUP BY member_id)\nORDER BY member_id;',
        expect: { rows: [[1, 4], [2, 4]] },
        sees: 'Both members with 4 loans are shown, because each is at least as big as every group.',
      },
      mistakes: [{ text: 'Taking one row with `TOP (1)` when two groups tie for first.', taskIds: ['ex4-max-tie', 'ex3-ties'] }],
    },
  ],
}
