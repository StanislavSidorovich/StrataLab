// The `starter` set (ladder step 1, made for a phone): eight questions on one table at a time, no JOIN. Seven are picked, tapped or
// typed in one word; the last one is a single short query to write (SELECT, WHERE, ORDER BY). Four questions come from the first
// version of the test (basics.ts), four are new. Numbers in the explanations are facts of the demo shop (checked in tests/homeSets.test.ts).
import type { ChoiceQuestion, Explained, GapQuestion, HomeSet, WriteQuestion } from './types'
import { DEMO_PANEL } from './tables'
import { Q1, Q3, Q5 } from './basics'
import { kwErr, msg, norm, notInGroup, synErr } from './msgs'

const T1: ChoiceQuestion = { ...Q1, key: 'q1', level: 1 }
const nl = (c: string) => `SELECT customer_id, full_name, channel\nFROM demo.customers\nWHERE NULLIF(channel, 'ads') ${c}\nORDER BY customer_id;`

// The demo shop has no NULL in any column, so the plain NULL question makes NULLs with NULLIF straight in the WHERE (no subquery).
// The right letter stays C, as in the first version of this question, so a test made earlier keeps a consistent key.
const T2: ChoiceQuestion = {
  key: 'q2', level: 1, kind: 'choice', scored: true, topic: 'WHERE with NULL', practiceAt: 'null', tables: ['customers'],
  text: "NULLIF(channel, 'ads') gives NULL for a customer who came from ads, and the channel itself for everybody else. Which condition lists the customers who came from ads?",
  sqls: [nl('IS NOT NULL'), nl('= NULL'), nl('IS NULL'), nl("= ''")],
  errs: [null, null, null, null], right: 2, idea: 'NULL means unknown, so = and <> never match it. Only IS NULL and IS NOT NULL do.',
  whys: [
    'IS NOT NULL keeps the opposite group: everybody whose channel is not ads, 151 of the 200 customers.',
    'Tempting, because = is the test we use everywhere. But NULL is unknown, so nothing equals it. The condition is never true: a valid query with an empty result (0 rows).',
    'Right. NULLIF turned the channel ads into NULL, so IS NULL keeps exactly the 49 customers who came from ads.',
    "'' is an empty text, which is not NULL, and no customer has an empty channel. Nothing matches: a valid query with an empty result (0 rows).",
  ],
}

const T3: GapQuestion = {
  key: 'q3', level: 1, kind: 'tap', scored: true, topic: 'WHERE with AND / OR', practiceAt: 'where', tables: ['customers'],
  text: 'List the customers who live in Lisbon or in Porto. Tap the word that joins the two conditions; tap it again to take it back.',
  groups: [['AND', 'OR', 'NOT', 'IN']],
  tpl: "SELECT customer_id, full_name, city\nFROM demo.customers\nWHERE city = 'Lisbon' {0} city = 'Porto'\nORDER BY customer_id;",
  accept: [['OR']],
  idea: 'AND keeps a row only when both conditions hold; OR keeps it when at least one holds. A customer has one city, so a list of alternatives needs OR.',
  explain(g): Explained {
    const a = g[0]
    if (a === 'OR') return { why: 'A customer passes when the city is Lisbon OR the city is Porto: 57 customers (28 + 29).' }
    if (a === 'AND') return { why: 'AND needs both conditions to be true for the same customer, but a customer has only one city, never two at once. So nothing passes: a valid query with an empty result (0 rows). ' + T3.idea }
    if (a === 'NOT') return { err: kwErr(3, 'NOT'), why: "NOT turns a condition around; it does not join two conditions, so SQL Server cannot read city = 'Lisbon' NOT city = 'Porto'. " + T3.idea }
    return { err: kwErr(3, 'IN'), why: "IN needs a list on its right, as in city IN ('Lisbon', 'Porto'). It does not join two full conditions. " + T3.idea }
  },
}

const top = (head: string, order: string, tail = '') => `SELECT ${head}product_name, price\nFROM demo.products\nORDER BY ${order}${tail};`

const T4: ChoiceQuestion = {
  key: 'q4', level: 1, kind: 'choice', scored: true, topic: 'TOP with ORDER BY', practiceAt: 'select', tables: ['products'],
  text: 'Which query shows the three most expensive products? (SQL Server has no LIMIT: it writes TOP n right after SELECT.)',
  sqls: [top('TOP 3 ', 'price DESC'), top('TOP 3 ', 'price'), top('', 'price DESC', '\nLIMIT 3'), 'SELECT product_name, price\nFROM demo.products\nORDER BY price DESC\nTOP 3;'],
  errs: [null, null, synErr(4, 'LIMIT'), kwErr(4, 'TOP')],
  right: 0, idea: 'ORDER BY decides which rows come first, TOP n keeps the first n of them. Sorted from the highest price, the first rows are the most expensive.',
  whys: [
    'Right: ORDER BY price DESC puts the highest price first, and TOP 3 keeps the first three rows: Hand grinder, Moka pot and French press.',
    'Without DESC the order is ascending, so the first three rows are the three cheapest products (Paper filters, Dark chocolate and Almond biscotti), the opposite of the question.',
    'LIMIT belongs to other databases (PostgreSQL, MySQL). SQL Server does not know it and stops at the word LIMIT.',
    'TOP is a part of SELECT: it comes right after the word SELECT, not at the end of the query.',
  ],
}

const T5: GapQuestion = {
  key: 'q5', level: 2, kind: 'type', scored: true, topic: 'Aggregate functions', practiceAt: 'totals', tables: ['products'],
  text: 'What is the average price of the Coffee products? Type the missing function name.',
  tpl: "SELECT {0}(price) AS value\nFROM demo.products\nWHERE category = 'Coffee';",
  ph: ['function'], accept: [['AVG']],
  idea: 'An aggregate function turns many rows into one number: AVG is the average, SUM the total, COUNT the number of rows, MIN and MAX the smallest and largest.',
  explain(g): Explained {
    const raw = (g[0] ?? '').trim()
    const F = norm(raw)
    const FNS: Record<string, string> = {
      MAX: 'MAX(price) is the highest of the three Coffee prices, 18.50',
      MIN: 'MIN(price) is the lowest of the three Coffee prices, 7.20',
      SUM: 'SUM(price) adds the three Coffee prices up: 35.60',
      COUNT: 'COUNT(price) is the number of Coffee products: 3',
    }
    if (raw.includes('(') || raw.includes(')')) return { err: synErr(1, '('), why: 'The gap takes only the name of the function; the brackets and price are already in the query. ' + T5.idea }
    if (F === 'AVG') return { why: 'AVG adds the three Coffee prices (18.50, 9.90 and 7.20) and divides by 3: 11.87.' }
    if (FNS[F]) return { why: `${FNS[F]}, not the average. ${T5.idea}` }
    return { err: msg(195, 15, 1, `'${raw}' is not a recognized built-in function name.`), why: `SQL Server has no function called ${raw}. The average is AVG. ` + T5.idea }
  },
}

const G = (sel: string, tail: string) => `SELECT ${sel}\nFROM demo.orders${tail};`

const T6: ChoiceQuestion = {
  key: 'q6', level: 2, kind: 'choice', scored: true, topic: 'GROUP BY with COUNT', practiceAt: 'group-by', tables: ['orders'],
  text: 'Which query shows how many orders each status has?',
  sqls: [G('status, COUNT(*) AS orders', ''), G('status, COUNT(*) AS orders', '\nGROUP BY order_id, status'), G('COUNT(status) AS orders', ''), G('status, COUNT(*) AS orders', '\nGROUP BY status')],
  errs: [notInGroup(1, 'demo.orders.status'), null, null, null], right: 3,
  idea: 'GROUP BY puts the rows with the same value into one group, and COUNT(*) then counts the rows of each group. The column you group by is the one you want one line for.',
  whys: [
    'The query mixes a plain column (status) with an aggregate (COUNT(*)) but has no GROUP BY, so SQL Server cannot tell which rows to count together and stops with an error.',
    'order_id is different for every order, so GROUP BY order_id, status makes 1,500 groups of one order each, and every count is 1. The groups must be made by status only.',
    'COUNT(status) counts all the orders in one single number, 1,500. There is no split by status, because there is no GROUP BY.',
    'Right: GROUP BY status makes one group per status, and COUNT(*) counts the orders in each: delivered 871, shipped 220, cancelled 207, returned 202.',
  ],
}

const T7: GapQuestion = { ...Q3, key: 'q7', level: 2 }
const T8: WriteQuestion = {
  key: 'q8', level: 2, kind: 'write', scored: true, topic: 'WHERE with AND / OR', practiceAt: 'where', tables: ['customers'],
  text: 'Write a query on customers that lists the customers from Lisbon who signed up on 1 January 2024 or later (that is 2024 and 2025). Return customer_id, full_name and signup_date, in this order. Oldest signup first (ascending); customers with the same date by customer_id.',
  hint: "Dates compare like text in order: signup_date >= '2024-01-01' keeps 2024 and later.",
  chips: ['>=', "'2024-01-01'", "'Lisbon'", 'ASC'],
  reference: Q5.reference,
  ordered: true,
  idea: Q5.idea,
  whyOk: Q5.whyOk,
  whyWrong: Q5.whyWrong,
  traps: [
    { sql: Q5.reference.replace('AND', 'OR'), why: 'With OR a customer passes when EITHER condition is true, so everybody who signed up in 2024 or later is included, whatever the city. Both conditions must hold for the same customer: join them with AND.' },
    { sql: Q5.reference.replace(">= '2024-01-01'", "BETWEEN '2024-01-01' AND '2024-12-31'"), why: "\"2024 or later\" includes 2025 too. BETWEEN '2024-01-01' AND '2024-12-31' stops at the end of 2024 and misses the later signups. A condition with no upper end is signup_date >= '2024-01-01'." },
    { sql: Q5.reference.replace('ORDER BY signup_date,', 'ORDER BY signup_date DESC,'), why: 'The rows are right, the order is not: oldest signup first is ascending order, which is the default. Write ORDER BY signup_date without DESC.' },
    { sql: Q5.reference.replace("city = 'Lisbon' AND ", ''), why: "The result has customers of every city. Add the condition city = 'Lisbon' and join it to the date condition with AND." },
  ],
}

export const STARTER: HomeSet = {
  id: 'starter',
  title: 'SQL homework: level 1, the basics',
  schema: 'demo',
  ladder: { rank: 1, label: 'Level 1: the basics', blurb: 'Eight questions on one table at a time, no JOIN: SELECT, WHERE with AND / OR and NULL, ORDER BY with TOP, aggregates, GROUP BY with HAVING. Seven are picked, tapped or typed in one word; the last one is a single short query to write. Easy to do on a phone.', device: 'phone' },
  levels: [
    { level: 1, title: 'Filtering and sorting', sub: 'WHERE with NULL and AND / OR, ORDER BY, TOP' },
    { level: 2, title: 'Totals and groups', sub: 'aggregate functions, GROUP BY, HAVING, and one short query to write' },
  ],
  questions: [T1, T2, T3, T4, T5, T6, T7, T8],
  tables: DEMO_PANEL,
}
