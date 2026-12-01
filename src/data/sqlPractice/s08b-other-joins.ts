import type { PracticeSection } from '../practiceBook'

export const OTHER_JOINS: PracticeSection = {
  id: 'other-joins',
  n: 9,
  title: 'RIGHT, CROSS and FULL JOIN',
  blocks: [
    {
      kind: 'note',
      topic: 'RIGHT JOIN',
      text: '`RIGHT JOIN` is `LEFT JOIN` seen from the other side: it keeps every row of the table written after the keyword. Swap the two tables and a `LEFT JOIN` gives the same rows, which is why many people never write `RIGHT`.',
      syntax: 'FROM quaera.dim_rep AS r RIGHT JOIN quaera.dim_region AS g ON g.region_id = r.region_id',
      trap: 'The table that is kept is the one after RIGHT JOIN: here the regions, not the reps.',
    },
    {
      kind: 'example',
      id: 'right-reps-per-region',
      title: 'Reps per region, written from the reps',
      code: `SELECT g.region_name, COUNT(r.rep_id) AS reps
FROM quaera.dim_rep AS r
RIGHT JOIN quaera.dim_region AS g ON g.region_id = r.region_id
GROUP BY g.region_name
ORDER BY reps, g.region_name;`,
    },
    {
      kind: 'task',
      id: 'right-regions-no-rep',
      title: 'Regions with no rep, from the reps',
      question: 'Which regions have no person of dim_rep based there? Start the query from dim_rep and use RIGHT JOIN. Show region_name.',
      ordered: false,
      skills: ['right-join'],
      hints: ['The regions must stay, and dim_rep is written first, so the join keeps the table on the right.', 'RIGHT JOIN dim_region on region_id, then keep the rows where the rep side is NULL.', 'FROM quaera.dim_rep AS r RIGHT JOIN quaera.dim_region AS g ON g.region_id = r.region_id WHERE r.rep_id IS NULL.'],
      solution: `SELECT g.region_name
FROM quaera.dim_rep AS r
RIGHT JOIN quaera.dim_region AS g ON g.region_id = r.region_id
WHERE r.rep_id IS NULL;`,
      traps: [
        {
          code: `SELECT g.region_name
FROM quaera.dim_rep AS r
LEFT JOIN quaera.dim_region AS g ON g.region_id = r.region_id
WHERE r.rep_id IS NULL;`,
          says: 'LEFT JOIN keeps the reps, and every rep has a region, so nothing is NULL on the rep side and no row comes back. To keep the regions from this order, use RIGHT JOIN.',
        },
      ],
    },
    {
      kind: 'task',
      id: 'right-reps-no-outlets',
      title: 'People with no outlet, from the outlets',
      question: 'Who in dim_rep has no outlet assigned? Start the query from dim_customer and use RIGHT JOIN. Show rep_name and role.',
      ordered: false,
      skills: ['right-join'],
      hints: ['The people must stay, and dim_customer is written first.', 'RIGHT JOIN dim_rep on rep_id, then keep the rows where the outlet side is NULL.', 'FROM quaera.dim_customer AS c RIGHT JOIN quaera.dim_rep AS r ON r.rep_id = c.rep_id WHERE c.customer_id IS NULL.'],
      solution: `SELECT r.rep_name, r.role
FROM quaera.dim_customer AS c
RIGHT JOIN quaera.dim_rep AS r ON r.rep_id = c.rep_id
WHERE c.customer_id IS NULL;`,
    },
    {
      kind: 'note',
      topic: 'CROSS JOIN',
      text: '`CROSS JOIN` pairs every row of one table with every row of the other, with no `ON`: 16 regions and 5 managers make 80 rows. Use it for a grid of all combinations, and only on small tables.',
      syntax: 'FROM quaera.dim_region AS g CROSS JOIN quaera.dim_rep AS r',
      trap: 'The rows multiply: 47 products and 144 customers would be 6,768 rows. Count first, or filter one side.',
    },
    {
      kind: 'example',
      id: 'cross-regions-managers',
      title: 'Every region with every manager',
      code: `SELECT g.region_name, r.rep_name
FROM quaera.dim_region AS g
CROSS JOIN quaera.dim_rep AS r
WHERE r.role = 'manager'
ORDER BY g.region_name, r.rep_name;`,
    },
    {
      kind: 'task',
      id: 'cross-region-product-pairs',
      title: 'How big would the grid be',
      question: 'How many pairs of one region and one product are there? Show one column, pairs.',
      ordered: false,
      skills: ['cross-join'],
      hints: ['Every region goes with every product: no condition links them.', 'CROSS JOIN the two tables and count the rows, without listing them.', 'SELECT COUNT(*) AS pairs FROM quaera.dim_region AS g CROSS JOIN quaera.dim_product AS p.'],
      solution: `SELECT COUNT(*) AS pairs
FROM quaera.dim_region AS g
CROSS JOIN quaera.dim_product AS p;`,
    },
    {
      kind: 'task',
      id: 'cross-region-division-grid',
      title: 'Every region with each division',
      question: 'Make a grid of every region with each division of dim_product. Show region_name and division, each pair once, by region_name and then division.',
      ordered: true,
      skills: ['cross-join', 'order-by'],
      hints: ['The divisions are in dim_product, and that table has one row per product.', 'CROSS JOIN gives each pair once per product, so ask for DISTINCT pairs.', 'SELECT DISTINCT g.region_name, p.division FROM quaera.dim_region AS g CROSS JOIN quaera.dim_product AS p ORDER BY g.region_name, p.division.'],
      solution: `SELECT DISTINCT g.region_name, p.division
FROM quaera.dim_region AS g
CROSS JOIN quaera.dim_product AS p
ORDER BY g.region_name, p.division;`,
      traps: [
        {
          code: `SELECT g.region_name, p.division
FROM quaera.dim_region AS g
CROSS JOIN quaera.dim_product AS p
ORDER BY g.region_name, p.division;`,
          says: 'Each pair repeats once per product of the division: 752 rows instead of 32. Use DISTINCT.',
        },
      ],
    },
    {
      kind: 'note',
      topic: 'FULL JOIN',
      text: '`FULL JOIN` keeps the unmatched rows of both sides, each with NULLs where the other side has nothing. Keep the rows with a NULL on either side and you have the leftovers of both tables in one query.',
      syntax: 'FROM quaera.dim_customer AS c FULL JOIN quaera.dim_rep AS r ON r.rep_id = c.rep_id WHERE c.customer_id IS NULL OR r.rep_id IS NULL',
      trap: 'Test a key of each side, not one column: the NULL is in the side that did not match.',
    },
    {
      kind: 'example',
      id: 'full-regions-reps',
      title: 'Regions and reps, whichever side is alone',
      code: `SELECT g.region_name, r.rep_name
FROM quaera.dim_region AS g
FULL JOIN quaera.dim_rep AS r ON r.region_id = g.region_id
WHERE g.region_id IS NULL OR r.rep_id IS NULL;`,
    },
    {
      kind: 'task',
      id: 'full-customers-reps-alone',
      title: 'Outlets without a rep, reps without an outlet',
      question: 'Link dim_customer and dim_rep on rep_id. Show customer_name and rep_name for the customers with no rep and for the people with no customer, and for nobody else.',
      ordered: false,
      skills: ['full-join'],
      hints: ['Both kinds of leftovers must stay, so neither table is the one to keep.', 'FULL JOIN on rep_id, then keep the rows where either key is NULL.', 'WHERE c.customer_id IS NULL OR r.rep_id IS NULL.'],
      solution: `SELECT c.customer_name, r.rep_name
FROM quaera.dim_customer AS c
FULL JOIN quaera.dim_rep AS r ON r.rep_id = c.rep_id
WHERE c.customer_id IS NULL OR r.rep_id IS NULL;`,
      traps: [
        {
          code: `SELECT c.customer_name, r.rep_name
FROM quaera.dim_customer AS c
LEFT JOIN quaera.dim_rep AS r ON r.rep_id = c.rep_id
WHERE c.customer_id IS NULL OR r.rep_id IS NULL;`,
          says: 'LEFT JOIN keeps only the unmatched customers, so the people with no customer are missing. FULL JOIN keeps both sides.',
        },
      ],
    },
    {
      kind: 'task',
      id: 'full-leftovers-count',
      title: 'How many are alone on each side',
      question: 'Count the leftovers of the same join, one row with two numbers: customers_without_rep and reps_without_customer.',
      ordered: false,
      skills: ['full-join', 'count', 'is-null'],
      hints: ['It is the same FULL JOIN and the same two NULL tests, then one count.', 'COUNT(column) skips NULL: a row with no rep has no rep_id to count.', 'COUNT(*) - COUNT(r.rep_id) is the rows with no rep, COUNT(*) - COUNT(c.customer_id) the rows with no customer.'],
      solution: `SELECT COUNT(*) - COUNT(r.rep_id) AS customers_without_rep,
       COUNT(*) - COUNT(c.customer_id) AS reps_without_customer
FROM quaera.dim_customer AS c
FULL JOIN quaera.dim_rep AS r ON r.rep_id = c.rep_id
WHERE c.customer_id IS NULL OR r.rep_id IS NULL;`,
    },
  ],
}
