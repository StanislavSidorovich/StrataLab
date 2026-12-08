// The answers of the "Fix the query" steps (src/data/lessonFix.ts): the one word that changes and why. Projector only: the phone bundle
// never imports this.

export interface FixAnswer {
  /** the word of the broken query, and what replaces it */
  from: string
  to: string
  why: string
}

export const FIX_ANSWERS: Record<string, FixAnswer> = {
  x1: { from: 'INNER', to: 'LEFT', why: 'INNER JOIN keeps only customers with a matching order, so those with no returns disappear. LEFT JOIN keeps every customer, and COUNT(o.order_id) gives them 0.' },
  x2: { from: 'WHERE', to: 'HAVING', why: 'WHERE works on single rows before they are grouped, so it cannot see COUNT(*). HAVING filters the groups after GROUP BY.' },
}
