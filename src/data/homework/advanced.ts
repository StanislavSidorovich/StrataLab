// The `advanced` set (ladder step 3): the second half of the first version of the test (basics.ts) as a set of its own. Level 1: anti-join
// with LEFT JOIN, NOT IN and its NULL trap, EXISTS, a subquery in WHERE. Level 2: the two self-checks, queries over three and four
// tables, which do not count in the score (as before).
import type { HomeSet } from './types'
import { DEMO_PANEL } from './tables'
import type { ChoiceQuestion, WriteQuestion } from './types'
import { Q2, Q7, Q8, Q9, Q10, Q11, Q12 } from './basics'

// The NULLIF question of the first version, moved here from `starter` (a subquery is too much for level 1).
const A1: ChoiceQuestion = { ...Q2, key: 'q1', level: 1, topic: 'NULLIF and the NULL trap' }
const A6: WriteQuestion = {
  ...Q11, key: 'q6', level: 2,
  traps: [{ sql: "SELECT c.customer_id, c.full_name\nFROM demo.customers AS c\nLEFT JOIN demo.orders AS o ON o.customer_id = c.customer_id\nWHERE o.status <> 'delivered'\nORDER BY c.customer_id;", why: "A test like status <> 'delivered' keeps every customer who has at least one order that is not delivered, even if they also have delivered ones. 'No delivered order at all' is an anti-join: the status test goes into ON, then keep the rows where the order is NULL." }],
}
const A7: WriteQuestion = {
  ...Q12, key: 'q7', level: 2,
  traps: [{ sql: Q12.reference.replace('DISTINCT ', ''), why: 'The joins may be right, but every matching order line makes another row. DISTINCT (or EXISTS) makes each customer appear once.' }],
}

export const ADVANCED: HomeSet = {
  id: 'advanced',
  title: 'SQL homework: level 3, subqueries and joins',
  schema: 'demo',
  ladder: { rank: 3, label: 'Level 3: subqueries and joins', blurb: 'NULLIF and the NULL trap, LEFT JOIN as an anti-join, NOT IN and the NULL trap, EXISTS, a subquery in WHERE, then two self-checks that write a query over three and four tables. For students who write queries on a laptop.', device: 'laptop' },
  levels: [
    { level: 1, title: 'Anti-joins and subqueries', sub: 'NULLIF with NULL, LEFT JOIN anti-join, NOT IN with NULL, EXISTS, a subquery in WHERE' },
    { level: 2, title: 'Self-check: write the query', sub: 'joins across three and four tables (not scored)' },
  ],
  questions: [A1, { ...Q7, key: 'q2', level: 1 }, { ...Q8, key: 'q3', level: 1 }, { ...Q9, key: 'q4', level: 1 }, { ...Q10, key: 'q5', level: 1 }, A6, A7],
  tables: DEMO_PANEL,
}
