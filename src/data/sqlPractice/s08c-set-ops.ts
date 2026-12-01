import type { PracticeSection } from '../practiceBook'

export const SET_OPS: PracticeSection = {
  id: 'set-ops',
  n: 10,
  title: 'UNION, INTERSECT and EXCEPT',
  blocks: [
    {
      kind: 'note',
      topic: 'UNION',
      text: '`UNION` puts the rows of two queries into one list and drops repeated rows; `UNION ALL` keeps every row. The queries need the same number of columns of matching types, and the names come from the first one.',
      syntax: 'SELECT rep_name FROM quaera.dim_rep UNION SELECT customer_name FROM quaera.dim_customer',
      trap: '`UNION` also drops real repeats: two people with the same name become one row. Use `UNION ALL` when every row counts.',
    },
    {
      kind: 'example',
      id: 'union-all-counts',
      title: 'Three counts as three rows',
      code: `SELECT 'products' AS what, COUNT(*) AS n FROM quaera.dim_product
UNION ALL
SELECT 'customers', COUNT(*) FROM quaera.dim_customer
UNION ALL
SELECT 'reps', COUNT(*) FROM quaera.dim_rep;`,
    },
    {
      kind: 'task',
      id: 'set-names-union',
      title: 'One list of different names',
      question: 'Make one list of the different names of the people in dim_rep and of the distributors (customers with channel distributor). Show one column, name.',
      ordered: false,
      skills: ['union'],
      hints: ['Two queries, each with one text column, one list.', 'A name that appears twice should come once.', "SELECT rep_name AS name FROM quaera.dim_rep UNION SELECT customer_name FROM quaera.dim_customer WHERE channel = 'distributor'."],
      solution: `SELECT rep_name AS name FROM quaera.dim_rep
UNION
SELECT customer_name FROM quaera.dim_customer WHERE channel = 'distributor';`,
      traps: [
        {
          code: `SELECT rep_name AS name FROM quaera.dim_rep
UNION ALL
SELECT customer_name FROM quaera.dim_customer WHERE channel = 'distributor';`,
          says: 'UNION ALL keeps every row, so a name that two people share is listed twice. The list asked for has each name once: UNION.',
        },
      ],
    },
    {
      kind: 'task',
      id: 'set-people-union-all',
      title: 'Every person and distributor, one row each',
      question: "List every person of dim_rep and every distributor, one row each, even when two share a name. Show kind ('rep' or 'distributor') and name.",
      ordered: false,
      skills: ['union-all'],
      hints: ['Each query names its own kind as a fixed text in the first column.', 'Two people with the same name are still two rows.', "SELECT 'rep' AS kind, rep_name AS name FROM quaera.dim_rep UNION ALL SELECT 'distributor', customer_name FROM quaera.dim_customer WHERE channel = 'distributor'."],
      solution: `SELECT 'rep' AS kind, rep_name AS name FROM quaera.dim_rep
UNION ALL
SELECT 'distributor', customer_name FROM quaera.dim_customer WHERE channel = 'distributor';`,
      traps: [
        {
          code: `SELECT 'rep' AS kind, rep_name AS name FROM quaera.dim_rep
UNION
SELECT 'distributor', customer_name FROM quaera.dim_customer WHERE channel = 'distributor';`,
          says: 'UNION merges the two rows of a shared name into one, so two people are missing. Use UNION ALL when every row counts.',
        },
      ],
    },
    {
      kind: 'task',
      id: 'set-flows-union-all',
      title: 'Sell-in and sell-out units of June 2026',
      question: "Show the units of sell-in (orders from 2026-06-01) and of sell-out (weeks starting from 2026-06-01) as two rows. Show flow ('sell-in' or 'sell-out') and units, by flow.",
      ordered: true,
      skills: ['union-all', 'sum-avg', 'order-by'],
      hints: ['One query per table, each with its own total and its own label.', 'The dates are order_date in fact_sellin and week_start in fact_sellout.', "SELECT 'sell-in' AS flow, SUM(units) AS units FROM quaera.fact_sellin WHERE order_date >= '2026-06-01', UNION ALL, then the same for fact_sellout, and ORDER BY flow at the very end."],
      solution: `SELECT 'sell-in' AS flow, SUM(units) AS units FROM quaera.fact_sellin WHERE order_date >= '2026-06-01'
UNION ALL
SELECT 'sell-out', SUM(units) FROM quaera.fact_sellout WHERE week_start >= '2026-06-01'
ORDER BY flow;`,
    },
    {
      kind: 'note',
      topic: 'INTERSECT and EXCEPT',
      text: '`INTERSECT` keeps the rows that both queries return, and `EXCEPT` keeps the rows of the first query that the second does not return, so the order of the two matters. Both drop repeated rows, and two NULLs count as the same value, which `=` and a join never do.',
      syntax: 'SELECT customer_id FROM quaera.fact_sellout WHERE promo_id = 29 INTERSECT SELECT customer_id FROM quaera.fact_sellout WHERE promo_id = 30',
      trap: '`INTERSECT` is read before `UNION` and `EXCEPT`: put brackets around the part you mean first.',
    },
    {
      kind: 'example',
      id: 'intersect-null-chain',
      title: 'NULL meets NULL',
      code: `SELECT chain_name FROM quaera.dim_customer WHERE channel = 'pharmacy'
INTERSECT
SELECT chain_name FROM quaera.dim_customer WHERE channel = 'traditional_trade';`,
      sees: 'One row, NULL: independent pharmacies and traditional outlets both have no chain. A join on chain_name would match nothing.',
    },
    {
      kind: 'note',
      text: 'One row holds one value, so “sold under promotion 29 and under promotion 30” cannot be a `WHERE` with `AND`: no row has two promotion ids. Ask each promotion alone and `INTERSECT` the customers.',
      trap: '`promo_id = 29 AND promo_id = 30` is empty, and `promo_id IN (29, 30)` means “or”.',
    },
    {
      kind: 'task',
      id: 'set-customers-both-promos',
      title: 'Customers in both promotions',
      question: 'Which customers sold under promotion 29 and also under promotion 30 (promo_id in fact_sellout)? Show customer_id.',
      ordered: false,
      skills: ['intersect'],
      hints: ['One row of fact_sellout has one promo_id, so one query cannot test both.', 'Write one query per promotion, each returning customer_id.', 'SELECT customer_id FROM quaera.fact_sellout WHERE promo_id = 29, INTERSECT, the same with 30.'],
      solution: `SELECT customer_id FROM quaera.fact_sellout WHERE promo_id = 29
INTERSECT
SELECT customer_id FROM quaera.fact_sellout WHERE promo_id = 30;`,
      traps: [
        {
          code: `SELECT customer_id FROM quaera.fact_sellout
WHERE promo_id = 29 AND promo_id = 30;`,
          says: 'No row has two promotion ids, so AND finds nothing. Ask each promotion alone and INTERSECT.',
        },
        {
          code: `SELECT DISTINCT customer_id FROM quaera.fact_sellout
WHERE promo_id IN (29, 30);`,
          says: 'IN means one promotion or the other: every customer of either, not only those in both.',
        },
      ],
    },
    {
      kind: 'task',
      id: 'set-customers-new-in-week',
      title: 'Sold in the last week, not the week before',
      question: 'Which customers sold in the week starting 2026-06-29 but not in the week starting 2026-06-22? Show customer_id.',
      ordered: false,
      skills: ['except'],
      hints: ['The first query is the week that must have the customer, the second the week that must not.', 'The order of the two queries decides what is left.', "SELECT customer_id FROM quaera.fact_sellout WHERE week_start = '2026-06-29', EXCEPT, the same with '2026-06-22'."],
      solution: `SELECT customer_id FROM quaera.fact_sellout WHERE week_start = '2026-06-29'
EXCEPT
SELECT customer_id FROM quaera.fact_sellout WHERE week_start = '2026-06-22';`,
      traps: [
        {
          code: `SELECT customer_id FROM quaera.fact_sellout WHERE week_start = '2026-06-22'
EXCEPT
SELECT customer_id FROM quaera.fact_sellout WHERE week_start = '2026-06-29';`,
          says: 'The queries are the wrong way round: this is the customers of the earlier week who did not sell in the later one. EXCEPT is not symmetric.',
        },
      ],
    },
    {
      kind: 'task',
      id: 'set-pharmacy-only-chains',
      title: 'Chains only pharmacies have',
      question: 'Which chain_name values do pharmacies have that no modern_trade outlet has? Independent pharmacies have no chain and show as one row of NULL. Show chain_name.',
      ordered: false,
      skills: ['except'],
      hints: ['Pharmacy chains first, modern trade chains second.', 'EXCEPT treats NULL as a value, so the pharmacies with no chain stay.', "SELECT chain_name FROM quaera.dim_customer WHERE channel = 'pharmacy', EXCEPT, the same with 'modern_trade'."],
      solution: `SELECT chain_name FROM quaera.dim_customer WHERE channel = 'pharmacy'
EXCEPT
SELECT chain_name FROM quaera.dim_customer WHERE channel = 'modern_trade';`,
      traps: [
        {
          code: `SELECT DISTINCT chain_name FROM quaera.dim_customer
WHERE channel = 'pharmacy'
  AND chain_name NOT IN (SELECT chain_name FROM quaera.dim_customer WHERE channel = 'modern_trade');`,
          says: 'NOT IN is not true for a NULL chain, so the independent pharmacies are dropped. EXCEPT keeps a NULL that the second query does not return.',
        },
      ],
    },
    {
      kind: 'task',
      id: 'set-regions-pharmacy-ecom-no-distributor',
      title: 'Regions with two channels but no distributor',
      question: 'Which regions have a pharmacy and an ecom outlet (channel in dim_customer) but no distributor? Show region_id, by region_id.',
      ordered: true,
      skills: ['intersect', 'except', 'order-by'],
      hints: ['Three queries on the region_id of dim_customer, one per channel.', 'INTERSECT is read first, so “pharmacy and ecom” is done before the EXCEPT.', "SELECT region_id … WHERE channel = 'pharmacy' INTERSECT … 'ecom' EXCEPT … 'distributor', and ORDER BY region_id at the end."],
      solution: `SELECT region_id FROM quaera.dim_customer WHERE channel = 'pharmacy'
INTERSECT
SELECT region_id FROM quaera.dim_customer WHERE channel = 'ecom'
EXCEPT
SELECT region_id FROM quaera.dim_customer WHERE channel = 'distributor'
ORDER BY region_id;`,
    },
  ],
}
