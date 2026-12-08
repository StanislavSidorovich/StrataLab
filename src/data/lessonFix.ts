// "Fix the query" steps of a live lesson on the demo shop (plan items x1, x2; `#lesson=sql&plan=x1,x2`). Each is a broken query that
// one word repairs, and the rows the repaired query gives. This file is what a PHONE gets: never the right query (lessonFixAnswers.ts,
// projector only). tests/lessonFix.test.ts holds the two together and runs every query on the demo rows.
import type { FixQuestion } from '../core/lessonFix'

export const FIX_QUESTIONS: FixQuestion[] = [
  {
    id: 'x1',
    topic: 'LEFT JOIN keeps the rows with no match',
    question: 'First 6 customers and how many orders each returned, 0 included. Change one word.',
    start:
      "SELECT c.full_name, COUNT(o.order_id) AS returned\nFROM demo.customers AS c\nINNER JOIN demo.orders AS o\n  ON o.customer_id = c.customer_id\n  AND o.status = 'returned'\nWHERE c.customer_id <= 6\nGROUP BY c.customer_id, c.full_name\nORDER BY c.customer_id;",
    hint: 'Which customers are missing from your result? Look at the kind of join.',
    ordered: true,
    expected: {
      header: ['full_name', 'returned'],
      rows: [
        ['Ivan Ferreira', 1],
        ['Maria Rodrigues', 2],
        ['Tiago Sousa', 0],
        ['Inês Santos', 3],
        ['Marta Oliveira', 0],
        ['Olga Martins', 0],
      ],
    },
  },
  {
    id: 'x2',
    topic: 'WHERE filters rows, HAVING filters groups',
    question: 'Customers with more than 13 orders, and how many each has. Change one word.',
    start: 'SELECT customer_id, COUNT(*) AS orders\nFROM demo.orders\nGROUP BY customer_id\nWHERE COUNT(*) > 13\nORDER BY customer_id;',
    hint: 'The condition is about the count of a group, not about single rows.',
    ordered: true,
    expected: {
      header: ['customer_id', 'orders'],
      rows: [
        [22, 16],
        [23, 15],
        [29, 15],
        [74, 14],
        [186, 14],
      ],
    },
  },
]
