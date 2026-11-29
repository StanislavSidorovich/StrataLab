// The `basics` homework set: two levels of six questions on the demo shop (schema demo), for the DBMS course (SQL Server flavour).
// Questions, options, gaps and queries are the approved mock-up v2 (homework-test-mockup.html). Questions 11 and 12 are self-checks
// (a write-the-query practice that does not count in the score). Numbers in the explanations (126 customers, 629 orders) are facts
// of the demo shop, which has fixed rows.
import type { ChoiceQuestion, Explained, GapQuestion, HomeSet, WriteQuestion } from './types'
import { DEMO_PANEL } from './tables'

const msg = (no: number, lvl: number, line: number, text: string) => `Msg ${no}, Level ${lvl}, State 1, Line ${line}\n${text}`
const kwErr = (line: number, kw: string) => msg(156, 15, line, `Incorrect syntax near the keyword '${kw}'.`)
const synErr = (line: number, tok: string) => msg(102, 15, line, `Incorrect syntax near '${tok}'.`)
const norm = (s: string) => s.trim().toUpperCase().replace(/\s+/g, ' ')
const MSG512 = msg(512, 16, 1, 'Subquery returned more than 1 value. This is not permitted when the subquery follows =, !=, <, <= , >, >= or when the subquery is used as an expression.')

const q1sql = (o: string) => `SELECT product_name, price\nFROM demo.products\nWHERE category = 'Tea'\nORDER BY ${o};`
const q2sql = (c: string) => `SELECT order_id, exception\nFROM (\n  SELECT order_id, NULLIF(status, 'delivered') AS exception\n  FROM demo.orders\n) AS x\nWHERE exception ${c}\nORDER BY order_id;`

export const Q1: ChoiceQuestion = {
  key: 'q1', level: 1, kind: 'choice', scored: true, topic: 'SELECT, WHERE and ORDER BY', practiceAt: 'where', tables: ['products'],
  text: 'Which query lists the products of the Tea category from the cheapest to the most expensive?',
  sqls: [q1sql('price DESC'), q1sql('price'), `SELECT product_name, price\nFROM demo.products\nORDER BY price\nWHERE category = 'Tea';`, `SELECT product_name, price\nFROM demo.products\nWHERE category = Tea\nORDER BY price;`],
  errs: [null, null, msg(156, 15, 4, "Incorrect syntax near the keyword 'WHERE'."), msg(207, 16, 3, "Invalid column name 'Tea'.")],
  right: 1, idea: 'The clauses come in a fixed order (WHERE before ORDER BY), text values need quotes, and ascending is the default order.',
  whys: [
    'DESC sorts from the most expensive to the cheapest, the opposite of what is asked. Ascending is the default, so plain ORDER BY price is enough.',
    'Right: WHERE keeps the three Tea products and ORDER BY price sorts them, ascending by default.',
    'The clauses have a fixed order: WHERE comes before ORDER BY. SQL Server reads ORDER BY price and then does not expect WHERE.',
    'Text values need quotes. Without them SQL Server reads Tea as the name of a column and cannot find it.',
  ],
}

export const Q2: ChoiceQuestion = {
  key: 'q2', level: 1, kind: 'choice', scored: true, topic: 'WHERE with NULL', practiceAt: 'null', tables: ['orders'],
  text: "The query below hides the status of ordinary deliveries: NULLIF(status, 'delivered') gives NULL for a delivered order and the status itself for any other order. Which condition keeps only the orders that are NOT delivered?",
  sqls: [q2sql('IS NULL'), q2sql('= NULL'), q2sql('IS NOT NULL'), q2sql('<> NULL')],
  errs: [null, null, null, null], right: 2, idea: 'NULL means unknown, so = and <> never match it. Only IS NULL and IS NOT NULL do.',
  whys: [
    'IS NULL keeps the NULLs, and the NULLs are exactly the delivered orders: 871 rows, the opposite of what the question asks.',
    'Tempting, because = is the test we use everywhere. But NULL is unknown, so nothing equals it. The condition is never true: a valid query with an empty result.',
    'Right. Delivered orders became NULL, the others kept their status, so IS NOT NULL keeps the 629 orders that are not delivered.',
    'The same trap as = NULL: any comparison with NULL is unknown, never true, so no row passes.',
  ],
}

export const Q3: GapQuestion = {
  key: 'q3', level: 1, kind: 'tap', scored: true, topic: 'GROUP BY with HAVING', practiceAt: 'group-by', tables: ['orders'],
  text: 'Count the delivered orders of each customer and keep only the customers with more than 5. Tap a keyword for each gap; tap it again to take it back.',
  groups: [['WHERE', 'HAVING', 'ORDER BY', 'DISTINCT'], ['WHERE', 'HAVING', 'ORDER BY', 'DISTINCT']],
  tpl: "SELECT customer_id, COUNT(*) AS orders\nFROM demo.orders\n{0} status = 'delivered'\nGROUP BY customer_id\n{1} COUNT(*) > 5;",
  accept: [['WHERE'], ['HAVING']],
  idea: 'WHERE filters single orders before they are grouped. HAVING filters the groups after the counting, so only HAVING can use COUNT(*).',
  explain(g): Explained {
    const [a, b] = g
    if (a === 'WHERE' && b === 'HAVING') return { why: 'WHERE kept the delivered orders, GROUP BY made one group per customer, and HAVING kept the groups with a count above 5. ' + Q3.idea }
    if (a === 'HAVING') return { err: kwErr(4, 'GROUP'), why: 'HAVING must come after GROUP BY, because it filters groups. SQL Server reads HAVING, then meets GROUP BY where it does not expect it.' }
    if (a === 'ORDER BY') return { err: synErr(3, '='), why: "ORDER BY only sorts; it cannot hold a condition such as status = 'delivered'. Single rows are filtered with WHERE, before they are grouped." }
    if (a === 'DISTINCT') return { err: kwErr(3, 'DISTINCT'), why: 'DISTINCT belongs right after SELECT. Single rows are filtered with WHERE, before they are grouped.' }
    if (b === 'WHERE') return { err: kwErr(5, 'WHERE'), why: 'WHERE works on single rows and goes before GROUP BY. After GROUP BY, a condition on the count is written with HAVING.' }
    if (b === 'ORDER BY') return { err: synErr(5, '>'), why: 'ORDER BY only sorts; it cannot hold a condition. A condition on a count after GROUP BY is written with HAVING.' }
    return { err: kwErr(5, 'DISTINCT'), why: 'DISTINCT belongs right after SELECT. A condition on a count after GROUP BY is written with HAVING.' }
  },
}

export const Q4: GapQuestion = {
  key: 'q4', level: 1, kind: 'type', scored: true, topic: 'INNER JOIN', practiceAt: 'inner-join', tables: ['customers', 'orders'],
  text: 'List every order with the name of the customer who placed it. Type the two missing words: the kind of join, and the keyword that introduces the matching condition.',
  tpl: 'SELECT o.order_id, c.full_name, o.status\nFROM demo.customers AS c\n{0} JOIN demo.orders AS o {1} o.customer_id = c.customer_id\nORDER BY o.order_id;',
  ph: ['join type', 'keyword'], accept: [['INNER', 'LEFT', 'RIGHT', 'FULL'], ['ON']],
  idea: 'A join pairs rows of two tables; INNER JOIN keeps only the pairs that match on the condition after ON.',
  explain(g): Explained {
    const J = norm(g[0] ?? ''), O = norm(g[1] ?? '')
    if (J === 'JOIN' || J.endsWith(' JOIN')) return { err: kwErr(3, 'JOIN'), why: 'The word JOIN is already in the query; the gap takes only the kind of join (INNER, LEFT, ...). ' + Q4.idea }
    if (J === 'CROSS') return { err: kwErr(3, 'ON'), why: 'CROSS JOIN pairs every row with every row and takes no ON condition. To match rows on a key, use INNER JOIN.' }
    if (!['INNER', 'LEFT', 'RIGHT', 'FULL'].includes(J)) return { err: synErr(3, (g[0] ?? '').trim().split(' ')[0]), why: `"${(g[0] ?? '').trim()}" is not a kind of join. The usual ones are INNER, LEFT, RIGHT and FULL. ${Q4.idea}` }
    if (O === 'WHERE') return { err: kwErr(3, 'WHERE'), why: 'After JOIN table the condition is introduced by ON. WHERE comes later and filters rows; it cannot say how the two tables match.' }
    if (O !== 'ON') return { err: synErr(3, (g[1] ?? '').trim().split(' ')[0]), why: `"${(g[1] ?? '').trim()}" is not what introduces a join condition in SQL Server. The word is ON.` }
    return { why: J === 'INNER' ? 'INNER JOIN keeps the pairs (customer, order) that match on customer_id, so each of the 1,500 orders gets the name of its customer.' : 'It runs and gives the same 1,500 rows here, because every order has a customer and every customer has orders. INNER JOIN is the one that says exactly "only the matches".' }
  },
}

export const Q5: WriteQuestion = {
  key: 'q5', level: 1, kind: 'write', scored: true, topic: 'WHERE with AND / OR', practiceAt: 'where', tables: ['customers'],
  text: 'Write a query on customers that lists the customers from Lisbon who signed up in 2024 or later. Return customer_id, full_name and signup_date, oldest signup first.',
  reference: "SELECT customer_id, full_name, signup_date\nFROM demo.customers\nWHERE city = 'Lisbon' AND signup_date >= '2024-01-01'\nORDER BY signup_date, customer_id;",
  ordered: true,
  idea: 'Both conditions must hold for the same customer, so they are joined with AND; OR lets a row pass when only one holds.',
  whyOk: 'Your query returns the same customers as the expected one: the city and the date must both hold, so AND.',
  whyWrong: 'With OR a customer passes when EITHER condition is true, so everybody who signed up in 2024 or later is included, whatever the city. Check that both conditions hold for the same customer.',
}

export const Q6: WriteQuestion = {
  key: 'q6', level: 1, kind: 'write', scored: true, topic: 'JOIN with GROUP BY', practiceAt: 'inner-join', tables: ['order_items', 'products'],
  text: 'Write a query on order_items and products that shows the units sold per product category. Return category and units (the sum of quantity), most units first.',
  reference: 'SELECT p.category, SUM(i.quantity) AS units\nFROM demo.order_items AS i\nJOIN demo.products AS p ON p.product_id = i.product_id\nGROUP BY p.category\nORDER BY units DESC;',
  ordered: true,
  idea: 'Join the lines to their products, group by category, and add up the quantity: units are a sum, not a count of lines.',
  whyOk: 'Your query returns the same categories and totals as the expected one: join, group by category, sum of quantity.',
  whyWrong: 'The numbers differ. COUNT(*) counts order lines, but the task asks for units: a line with quantity 3 is 3 units, so the quantities must be added up.',
}

const anti = (w: string) => `SELECT c.customer_id, c.full_name\nFROM demo.customers AS c\nLEFT JOIN demo.orders AS o ON o.customer_id = c.customer_id AND o.status = 'returned'\nWHERE ${w}\nORDER BY c.customer_id;`

export const Q7: ChoiceQuestion = {
  key: 'q7', level: 2, kind: 'choice', scored: true, topic: 'LEFT JOIN as an anti-join', practiceAt: 'left-join', tables: ['customers', 'orders'],
  text: 'A LEFT JOIN pairs every customer with their returned orders. A customer with no returned order gets one row where the order columns are NULL. Which condition keeps only the customers who never returned an order?',
  sqls: ['o.order_id = NULL', 'o.order_id IS NULL', 'o.order_id IS NOT NULL', "o.status <> 'returned'"].map(anti),
  errs: [null, null, null, null], right: 1, idea: 'NULL means unknown, so ordinary comparisons with it are never true. The only test that finds it is IS NULL.',
  whys: [
    'Tempting, because = is the test we use everywhere. But NULL is unknown, so nothing equals it, not even NULL itself. The condition is never true: the query is valid and returns an empty result.',
    'IS NULL is the one test that finds NULL. Where the join found no returned order, the order columns are NULL, so these 74 customers are exactly the ones who never returned anything.',
    'This keeps the opposite rows: the ones where a returned order was found. There are 202 rows because a customer with several returned orders appears once per order.',
    "Where nothing matched, o.status is NULL, and NULL <> 'returned' is unknown, not true. Where something matched, the status is 'returned', so the test is false. No row passes.",
  ],
}

const notIn = (op: string, ex: string) => `SELECT c.customer_id, c.full_name\nFROM demo.customers AS c\nWHERE c.customer_id ${op} (\n  SELECT o.customer_id\n  FROM demo.customers AS x\n  LEFT JOIN demo.orders AS o ON o.customer_id = x.customer_id AND o.status = 'returned'${ex}\n)\nORDER BY c.customer_id;`

export const Q8: ChoiceQuestion = {
  key: 'q8', level: 2, kind: 'choice', scored: true, topic: 'NOT IN and the NULL trap', practiceAt: 'null', tables: ['customers', 'orders'],
  text: 'The subquery below comes from a LEFT JOIN, so the list it returns contains NULL (one for each customer without a returned order). Which query returns the customers who never returned an order?',
  sqls: [notIn('IN', ''), notIn('NOT IN', ''), notIn('<>', ''), notIn('NOT IN', '\n  WHERE o.customer_id IS NOT NULL')],
  errs: [null, null, MSG512, null], right: 3, idea: 'One NULL in the list makes NOT IN unknown for every row. Remove the NULLs from the list (or use NOT EXISTS) before using NOT IN.',
  whys: [
    'IN instead of NOT IN keeps the opposite group: the 126 customers who did return an order.',
    'If the list contains even one NULL, "id NOT IN (..., NULL)" can never be true, because the comparison with NULL is unknown. So no row passes. There is no error: an empty result that looks like a real answer.',
    'With <> the subquery must return one value, but it returns many. SQL Server stops with an error.',
    'Right: the NULLs are removed from the list, so NOT IN compares only with real customer ids and keeps the 74 customers who are not in it.',
  ],
}

export const Q9: GapQuestion = {
  key: 'q9', level: 2, kind: 'tap', scored: true, topic: 'EXISTS', practiceAt: 'left-join', tables: ['customers', 'orders'],
  text: 'Find the customers who have at least one returned order. Tap a keyword or operator for each gap; tap it again to take it back.',
  groups: [['EXISTS', 'NOT EXISTS', 'IN', 'ANY'], ['=', '<>', '>']],
  tpl: "SELECT c.customer_id, c.full_name\nFROM demo.customers AS c\nWHERE {0} (\n  SELECT 1 FROM demo.orders AS o\n  WHERE o.customer_id {1} c.customer_id\n    AND o.status = 'returned'\n)\nORDER BY c.customer_id;",
  accept: [['EXISTS'], ['=']],
  idea: 'EXISTS asks, for each customer, whether the subquery finds at least one row; the subquery must be tied to that customer with =.',
  explain(g): Explained {
    const [a, b] = g
    if (a === 'IN') return { err: kwErr(3, 'IN'), why: 'IN needs a value on its left (c.customer_id IN (...)). Here nothing stands before it, so SQL Server cannot read the query. ' + Q9.idea }
    if (a === 'ANY') return { err: kwErr(3, 'ANY'), why: 'ANY is used after a comparison (price > ANY (...)), not on its own after WHERE. ' + Q9.idea }
    if (a === 'EXISTS' && b === '=') return { why: 'For each customer, the subquery looks for a returned order of that same customer (o.customer_id = c.customer_id). EXISTS keeps the 126 customers where it finds one.' }
    const w: Record<string, string> = {
      'NOT EXISTS|=': 'NOT EXISTS keeps the customers for whom the subquery finds no returned order: 74 customers, the opposite of the task.',
      'EXISTS|<>': 'With <> the subquery looks for a returned order of ANOTHER customer. Almost every customer has such an order, so 200 of 200 pass.',
      'EXISTS|>': 'With > the subquery compares ids instead of matching the customer: it finds some returned order of a customer with a smaller id for almost everybody, so 198 pass.',
      'NOT EXISTS|<>': 'NOT EXISTS with <> asks for customers for whom no other customer has a returned order. Every customer has one, so the result is empty: valid, just not what we want.',
      'NOT EXISTS|>': 'NOT EXISTS with > keeps only the customers with no returned order from a customer with a smaller id: 2 rows. The link between the two tables must be =.',
    }
    return { why: (w[`${a}|${b}`] ?? 'This is not the pair that ties the subquery to the customer.') + ' ' + Q9.idea }
  },
}

export const Q10: GapQuestion = {
  key: 'q10', level: 2, kind: 'type', scored: true, topic: 'Subquery in WHERE', practiceAt: 'cte', tables: ['products'],
  text: 'List the products priced above the average price. Type the two missing words: the comparison operator and the aggregate function.',
  tpl: 'SELECT product_name, price\nFROM demo.products\nWHERE price {0} (SELECT {1}(price) FROM demo.products)\nORDER BY price;',
  ph: ['operator', 'function'], accept: [['>', '>='], ['AVG']],
  idea: 'The subquery returns one number; the outer WHERE compares each price with it. To be above the average, compare with AVG using >.',
  explain(g): Explained {
    const O = norm(g[0] ?? ''), F = norm(g[1] ?? '')
    const OPS = ['>', '<', '>=', '=', '<>'], FNS = ['AVG', 'MAX', 'MIN', 'SUM', 'COUNT']
    if (!OPS.includes(O)) return { err: synErr(3, (g[0] ?? '').trim().split(' ')[0]), why: `"${(g[0] ?? '').trim()}" is not a comparison operator. Use one of > < >= = <>.` }
    if (!FNS.includes(F)) return { err: msg(195, 15, 3, `'${(g[1] ?? '').trim()}' is not a recognized built-in function name.`), why: `SQL Server has no function called ${(g[1] ?? '').trim()}. The average is AVG.` }
    if (F === 'AVG' && (O === '>' || O === '>=')) return { why: 'The subquery returns one number, the average price (14.19). The outer query keeps the products priced above it: 6 of 16.' + (O === '>=' ? ' >= gives the same rows here, because no price equals the average exactly.' : '') }
    const f = { MAX: 'MAX(price) is the highest price', MIN: 'MIN(price) is the lowest price', SUM: 'SUM(price) adds up all the prices, far more than any single price', COUNT: 'COUNT(price) is the number of products (16), not a price', AVG: 'AVG(price) is the average price (14.19), the right number' }[F]!
    return { why: `${f}, so "price ${O} ${F}(price)" is not the products above the average. ` + (F === 'AVG' ? `The comparison is the wrong way round: ${O} does not mean "above".` : 'Compare with AVG using > to get the products above the average.') }
  },
}

export const Q11: WriteQuestion = {
  key: 'q11', level: 2, kind: 'write', scored: false, topic: 'Self-check: anti-join', practiceAt: 'left-join', tables: ['customers', 'orders'],
  text: 'Write a query on customers and orders that lists the customers who have no delivered order at all. Return customer_id and full_name, sorted by customer_id.',
  reference: "SELECT c.customer_id, c.full_name\nFROM demo.customers AS c\nLEFT JOIN demo.orders AS o ON o.customer_id = c.customer_id AND o.status = 'delivered'\nWHERE o.order_id IS NULL\nORDER BY c.customer_id;",
  ordered: true,
  idea: '"No delivered order at all" is an anti-join: put the status test in ON, then keep the rows where the order is NULL.',
  whyOk: 'Your query returns the same customers as the expected one: the status test sits in the join, and IS NULL keeps the customers for whom nothing matched.',
  whyWrong: "A test like status <> 'delivered' keeps every customer who has at least one order that is not delivered, even if they also have delivered ones.",
  hints: [{ test: /=\s*null/i, why: '= NULL is never true, so nothing passes. The query is valid and returns an empty result. To find NULL, write IS NULL.' }],
}

export const Q12: WriteQuestion = {
  key: 'q12', level: 2, kind: 'write', scored: false, topic: 'Self-check: joins across four tables', practiceAt: 'inner-join', tables: ['customers', 'orders', 'order_items', 'products'],
  text: "Write a query on customers, orders, order_items and products that lists the customers who ordered a 'Moka pot' at least once. Return customer_id and full_name, each customer once, sorted by customer_id.",
  reference: "SELECT DISTINCT c.customer_id, c.full_name\nFROM demo.customers AS c\nJOIN demo.orders AS o ON o.customer_id = c.customer_id\nJOIN demo.order_items AS i ON i.order_id = o.order_id\nJOIN demo.products AS p ON p.product_id = i.product_id\nWHERE p.product_name = 'Moka pot'\nORDER BY c.customer_id;",
  ordered: true,
  idea: 'Follow the keys from customer to order, to order line, to product. A customer with several such orders must still appear once: DISTINCT, or EXISTS.',
  whyOk: 'Your query returns the same customers as the expected one, each once.',
  whyWrong: 'The joins may be right, but every matching order line makes another row. DISTINCT (or EXISTS) makes each customer appear once.',
}

export const BASICS: HomeSet = {
  id: 'basics',
  title: 'SQL homework: the basics',
  schema: 'demo',
  ladder: { rank: 9, label: 'Original 12 questions', blurb: 'The first version of the test: six questions of the basics and six on joins and subqueries, two self-checks at the end. Kept so tests made with it still open.', device: 'laptop', legacy: true },
  levels: [
    { level: 1, title: 'The basics', sub: 'SELECT, WHERE with NULL, ORDER BY, GROUP BY / HAVING, a simple INNER JOIN' },
    { level: 2, title: 'Joins and subqueries', sub: 'LEFT JOIN anti-join, NOT IN with NULL, EXISTS, a subquery in WHERE, a self-check' },
  ],
  questions: [Q1, Q2, Q3, Q4, Q5, Q6, Q7, Q8, Q9, Q10, Q11, Q12],
  tables: DEMO_PANEL,
}
