// The `advanced` set (ladder step 3): the second half of the first version of the test (basics.ts) as a set of its own. Level 1: anti-join
// with LEFT JOIN, NOT IN and its NULL trap, EXISTS, a subquery in WHERE. Level 2: the two self-checks, queries over three and four
// tables, which do not count in the score (as before).
import type { HomeSet } from './types'
import { DEMO_PANEL } from './tables'
import { Q7, Q8, Q9, Q10, Q11, Q12 } from './basics'

export const ADVANCED: HomeSet = {
  id: 'advanced',
  title: 'SQL homework: level 3, subqueries and joins',
  schema: 'demo',
  ladder: { rank: 3, label: 'Level 3: subqueries and joins', blurb: 'LEFT JOIN as an anti-join, NOT IN and the NULL trap, EXISTS, a subquery in WHERE, then two self-checks that write a query over three and four tables. For students who write queries on a laptop.', device: 'laptop' },
  levels: [
    { level: 1, title: 'Anti-joins and subqueries', sub: 'LEFT JOIN anti-join, NOT IN with NULL, EXISTS, a subquery in WHERE' },
    { level: 2, title: 'Self-check: write the query', sub: 'joins across three and four tables (not scored)' },
  ],
  questions: [{ ...Q7, key: 'q1', level: 1 }, { ...Q8, key: 'q2', level: 1 }, { ...Q9, key: 'q3', level: 1 }, { ...Q10, key: 'q4', level: 1 }, { ...Q11, key: 'q5', level: 2 }, { ...Q12, key: 'q6', level: 2 }],
  tables: DEMO_PANEL,
}
