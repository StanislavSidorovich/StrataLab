// The `joins` set (ladder step 2): joins of TWO tables, nothing deeper. Level 1 is read, tapped and typed (INNER JOIN, the ON condition,
// LEFT JOIN); level 2 is a join with a total, then two queries to write, each with exactly one JOIN. Two questions come from the first
// version of the test (basics.ts), five are new. Numbers in the explanations are facts of the demo shop (checked in tests/homeSets.test.ts).
import type { ChoiceQuestion, Explained, GapQuestion, HomeSet, WriteQuestion } from './types'
import { DEMO_PANEL } from './tables'
import { Q4, Q6 } from './basics'
import { kwErr, notInGroup } from './msgs'

const J1: GapQuestion = { ...Q4, key: 'q1', level: 1 }

const lines = (join: string) => `SELECT i.order_id, i.line_no, p.product_name\nFROM demo.order_items AS i\n${join}\nORDER BY i.order_id, i.line_no;`

const J2: ChoiceQuestion = {
  key: 'q2', level: 1, kind: 'choice', scored: true, topic: 'The ON condition of a join', practiceAt: 'inner-join', tables: ['order_items', 'products'],
  text: 'Which query shows every order line with the name of its product?',
  sqls: [lines('CROSS JOIN demo.products AS p'), lines('INNER JOIN demo.products AS p ON p.product_id = i.order_id'), lines('INNER JOIN demo.products AS p ON p.product_id = i.product_id'), lines('INNER JOIN demo.products AS p')],
  errs: [null, null, null, kwErr(4, 'ORDER')],
  right: 2, idea: 'A join pairs rows of two tables, and the ON condition says which rows belong together: the key of one table equals the key that points to it in the other.',
  whys: [
    'CROSS JOIN pairs every line with every product, with no condition: 3,000 lines times 16 products is 48,000 rows, and each line shows all 16 product names.',
    'The condition compares the product id with the ORDER id. The numbers 1 to 16 exist in both columns, but they mean different things, so a line is paired with a product that has nothing to do with it (and only the lines of orders 1 to 16 find a pair at all).',
    'Right: i.product_id is the column that points to the product, so each of the 3,000 order lines is paired with exactly its own product.',
    'An INNER JOIN needs an ON condition that says how the two tables match. Without it SQL Server reads the next word, ORDER, where it expects ON, and stops.',
  ],
}

const J3: GapQuestion = {
  key: 'q3', level: 1, kind: 'tap', scored: true, topic: 'LEFT JOIN', practiceAt: 'left-join', tables: ['customers', 'orders'],
  text: 'List every customer with their returned orders. A customer with no returned order must stay in the list, with NULL in the order column. Tap the kind of join; tap it again to take it back.',
  groups: [['INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'CROSS JOIN']],
  tpl: "SELECT c.customer_id, c.full_name, o.order_id\nFROM demo.customers AS c\n{0} demo.orders AS o ON o.customer_id = c.customer_id AND o.status = 'returned'\nORDER BY c.customer_id;",
  accept: [['LEFT JOIN']],
  idea: 'LEFT JOIN keeps every row of the left table, matched or not; where nothing matches, the columns of the right table are NULL. INNER JOIN keeps only the matches.',
  explain(g): Explained {
    const a = g[0]
    if (a === 'LEFT JOIN') return { why: 'LEFT JOIN keeps all 200 customers: the 126 who returned something appear once per returned order, the other 74 once, with NULL in order_id. 276 rows in all.' }
    if (a === 'INNER JOIN') return { why: 'INNER JOIN keeps only the pairs that match: 202 rows, one per returned order. The 74 customers without a returned order disappear from the list, which is what the question wants to avoid. ' + J3.idea }
    if (a === 'RIGHT JOIN') return { why: 'RIGHT JOIN keeps every row of the RIGHT table, orders: all 1,500 orders are listed, and the ones that are not returned have NULL for the customer. It is the orders that are kept, not the customers, so the 74 customers without a returned order are still missing. ' + J3.idea }
    return { err: kwErr(3, 'ON'), why: 'CROSS JOIN pairs every row with every row and takes no ON condition, so SQL Server stops at ON. To keep unmatched customers, use LEFT JOIN. ' + J3.idea }
  },
}

const perCity = (sel: string, tail: string) => `SELECT ${sel}\nFROM demo.orders AS o\nJOIN demo.customers AS c ON c.customer_id = o.customer_id${tail}\nORDER BY orders DESC;`

const J4: ChoiceQuestion = {
  key: 'q4', level: 2, kind: 'choice', scored: true, topic: 'JOIN with GROUP BY', practiceAt: 'inner-join', tables: ['customers', 'orders'],
  text: 'The city is in customers and the orders are in orders. Which query shows how many orders each city has?',
  sqls: [perCity('c.city, COUNT(*) AS orders', ''), perCity('c.city, COUNT(*) AS orders', '\nGROUP BY c.city'), perCity('c.city, COUNT(DISTINCT c.customer_id) AS orders', '\nGROUP BY c.city'), perCity('c.customer_id, COUNT(*) AS orders', '\nGROUP BY c.customer_id')],
  errs: [notInGroup(1, 'demo.customers.city'), null, null, null],
  right: 1, idea: 'Join first so that every order knows its city, then group by the city and count the rows of each group: COUNT(*) counts orders.',
  whys: [
    'The query has a plain column (c.city) next to an aggregate (COUNT(*)) but no GROUP BY, so SQL Server cannot tell which orders to count together and stops with an error.',
    'Right: the join gives each order the city of its customer, GROUP BY c.city makes one group per city and COUNT(*) counts the orders in it (Berlin 244, Madrid 232, Porto 224, ...).',
    'COUNT(DISTINCT c.customer_id) counts the different customers of each city, not the orders: Berlin shows 29 (its customers), not 244 (its orders).',
    'GROUP BY c.customer_id makes one group per customer: 200 rows with the orders of each customer, not one row per city.',
  ],
}

const J5: GapQuestion = {
  key: 'q5', level: 2, kind: 'tap', scored: true, topic: 'JOIN with GROUP BY', practiceAt: 'inner-join', tables: ['order_items', 'products'],
  text: 'Add up the units sold in each product category. Tap a word or a column for each gap; tap it again to take it back.',
  groups: [['INNER JOIN', 'LEFT JOIN', 'CROSS JOIN'], ['i.product_id', 'i.order_id', 'i.quantity']],
  tpl: 'SELECT p.category, SUM(i.quantity) AS units\nFROM demo.order_items AS i\n{0} demo.products AS p ON p.product_id = {1}\nGROUP BY p.category\nORDER BY units DESC;',
  accept: [['INNER JOIN', 'LEFT JOIN'], ['i.product_id']],
  idea: 'Each order line points to its product with product_id, so the join condition is p.product_id = i.product_id; then the quantities are added up per category.',
  explain(g): Explained {
    const [a, b] = g
    if (a === 'CROSS JOIN') return { err: kwErr(3, 'ON'), why: 'CROSS JOIN pairs every row with every row and takes no ON condition, so SQL Server stops at ON. To match lines to products, use INNER JOIN. ' + J5.idea }
    if (b === 'i.order_id') return { why: 'It runs, but the condition compares the product id with the ORDER id: a line is paired with a product that has nothing to do with it, so the totals per category are wrong. The column that points to the product is product_id. ' + J5.idea }
    if (b === 'i.quantity') return { why: 'It runs, but the condition compares the product id with the QUANTITY, which is a small number of items: the lines are paired with the wrong products and the totals are wrong. The column that points to the product is product_id. ' + J5.idea }
    return { why: a === 'INNER JOIN' ? 'INNER JOIN pairs each line with its own product (p.product_id = i.product_id), and SUM(i.quantity) adds the units up per category: Equipment comes first with 1,465.' : 'It runs and gives the same rows here, because every order line has a product. INNER JOIN is the one that says exactly "only the matches".' }
  },
}

const J6: WriteQuestion = {
  ...Q6, key: 'q6', level: 2,
  traps: [
    { sql: Q6.reference.replace('SUM(i.quantity)', 'COUNT(*)'), why: 'COUNT(*) counts order lines, but the task asks for units: a line with quantity 3 is 3 units, so the quantities must be added up with SUM(i.quantity).' },
    { sql: Q6.reference.replace('SUM(i.quantity) AS units', 'COUNT(DISTINCT i.order_id) AS units'), why: 'COUNT(DISTINCT i.order_id) counts the different orders, not the units sold. Units are the sum of the quantity column.' },
  ],
}

const J7: WriteQuestion = {
  key: 'q7', level: 2, kind: 'write', scored: true, topic: 'JOIN with a filter', practiceAt: 'inner-join', tables: ['customers', 'orders'],
  text: 'Write a query on customers and orders that lists the customers from Porto who have a returned order. Return customer_id and full_name, each customer once, sorted by customer_id.',
  reference: "SELECT DISTINCT c.customer_id, c.full_name\nFROM demo.customers AS c\nJOIN demo.orders AS o ON o.customer_id = c.customer_id\nWHERE c.city = 'Porto' AND o.status = 'returned'\nORDER BY c.customer_id;",
  ordered: true,
  idea: 'Join the customers to their orders, keep the rows where both conditions hold, and let each customer appear once, whatever the number of returned orders.',
  whyOk: 'Your query returns the same customers as the expected one: one join, both conditions, each customer once.',
  whyWrong: 'The result differs. Check the join on customer_id, that BOTH conditions are there (the city and the status), and that each customer appears once.',
  traps: [
    { sql: "SELECT c.customer_id, c.full_name\nFROM demo.customers AS c\nJOIN demo.orders AS o ON o.customer_id = c.customer_id\nWHERE c.city = 'Porto' AND o.status = 'returned'\nORDER BY c.customer_id;", why: 'Without DISTINCT a customer with two returned orders appears twice, one row per order. Each customer must appear once.' },
    { sql: "SELECT DISTINCT c.customer_id, c.full_name\nFROM demo.customers AS c\nJOIN demo.orders AS o ON o.customer_id = c.customer_id\nWHERE c.city = 'Porto' OR o.status = 'returned'\nORDER BY c.customer_id;", why: 'With OR a customer passes when EITHER condition holds: every customer of Porto and every customer with a returned order. Both must hold for the same customer, so AND.' },
  ],
  hints: [
    { test: /^(?![\s\S]*\b(distinct|group\s+by|exists)\b)/i, why: 'A customer with two returned orders gives two rows, one per order. DISTINCT (or GROUP BY) makes each customer appear once.' },
  ],
}

export const JOINS: HomeSet = {
  id: 'joins',
  title: 'SQL homework: level 2, joins',
  schema: 'demo',
  ladder: { rank: 2, label: 'Level 2: joins', blurb: 'Joins of two tables: INNER JOIN and its ON condition, LEFT JOIN, JOIN with GROUP BY. Five questions are picked, tapped or typed; two queries to write, each with one JOIN. Best on a laptop.', device: 'laptop' },
  levels: [
    { level: 1, title: 'Two tables, one join', sub: 'INNER JOIN, the ON condition, LEFT JOIN' },
    { level: 2, title: 'Joins with totals', sub: 'JOIN with GROUP BY, and two queries to write' },
  ],
  questions: [J1, J2, J3, J4, J5, J6, J7],
  tables: DEMO_PANEL,
}
