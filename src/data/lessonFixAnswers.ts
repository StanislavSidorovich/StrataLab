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
  x3: { from: 'AND', to: 'OR', why: 'AND keeps a row only when both conditions are true, and no product has two categories, so nothing comes back. OR keeps a row when either one is true.' },
  x4: { from: 'order_id', to: 'customer_id', why: 'orders.customer_id is the foreign key to customers. Joining the order number to the customer number runs without an error but pairs each order with the wrong person.' },
}
