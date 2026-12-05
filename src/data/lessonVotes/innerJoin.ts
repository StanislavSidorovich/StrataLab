// Vote questions for the INNER JOIN section (`#lesson=sql&set=inner-join&mode=vote&q=N`): one per task of
// src/data/sqlPractice/s07-inner-join.ts, in its order. The right query is the task's own solution (a test holds it to
// that); the wrong ones are mistakes people really make: a missing GROUP BY, a join on the wrong key that still runs,
// the wrong grain or filter. A test runs every one on the data: a wrong query fails or answers differently.
import { INNER_JOIN } from '../sqlPractice/s07-inner-join'
import { tasksOf } from '../practiceBook'
import type { VoteQuestion } from '../../core/lesson'

const task = (id: string) => tasksOf(INNER_JOIN).find((t) => t.id === id)!
const right = (id: string) => task(id).solution
const question = (id: string) => task(id).question

export const INNER_JOIN_VOTES: VoteQuestion[] = [
  {
    taskId: 'join-outlet-regions',
    length: 'long',
    section: 'Joins',
    question: question('join-outlet-regions'),
    right: right('join-outlet-regions'),
    wrong: [
      {
        sql: `SELECT c.customer_name, r.region_name
FROM quaera.dim_customer AS c
JOIN quaera.dim_region AS r ON r.region_id = c.customer_id;`,
        why: 'Runs and lies: it matches a region id to a customer id, so only 16 customers get a region, and the wrong one.',
      },
      {
        sql: `SELECT c.customer_name, r.region_name
FROM quaera.dim_customer AS c, quaera.dim_region AS r;`,
        why: 'No join condition: every customer is paired with every region, 2,304 rows instead of 144.',
      },
      {
        sql: `SELECT c.customer_name, r.region_name
FROM quaera.dim_customer AS c
JOIN quaera.dim_region AS r ON r.region_id = c.region_id
WHERE r.tier = 1;`,
        why: 'The join is right, but WHERE r.tier = 1 keeps only the customers in tier 1 regions: 34 rows, not 144.',
      },
    ],
    why: 'Each customer holds the id of its region, so the join matches region_id to region_id. Joining on the wrong pair of ids, or on nothing, pairs rows that have no business together.',
  },
  {
    taskId: 'join-brand-week-lines',
    length: 'long',
    section: 'Joins',
    question: question('join-brand-week-lines'),
    right: right('join-brand-week-lines'),
    wrong: [
      {
        sql: `SELECT p.product_name, s.customer_id, s.units
FROM quaera.fact_sellout AS s
JOIN quaera.dim_product AS p ON p.product_id = s.product_id
WHERE p.brand = 'Aqualis';`,
        why: 'Without the week it lists every Aqualis line of every week: 24,309 rows, not 203.',
      },
      {
        sql: `SELECT p.product_name, s.customer_id, s.units
FROM quaera.fact_sellout AS s
JOIN quaera.dim_product AS p ON p.product_id = s.product_id
WHERE p.brand = 'Aqualis'
   OR s.week_start = '2026-06-22';`,
        why: 'OR keeps a line that meets either condition: every Aqualis line plus every line of that week, 24,996 rows.',
      },
      {
        sql: `SELECT p.product_name, s.customer_id, s.units
FROM quaera.fact_sellout AS s
JOIN quaera.dim_product AS p ON p.product_id = s.customer_id
WHERE p.brand = 'Aqualis'
  AND s.week_start = '2026-06-22';`,
        why: 'The join matches product_id to customer_id, so each sale gets some other product: no row is left, 0 rows.',
      },
    ],
    why: 'Both conditions must hold, so they are joined with AND: the brand lives in dim_product, the week in fact_sellout, and the join is on product_id. OR keeps every line that meets either one.',
  },
  {
    taskId: 'join-revenue-by-channel',
    length: 'long',
    section: 'Joins',
    question: question('join-revenue-by-channel'),
    right: right('join-revenue-by-channel'),
    wrong: [
      {
        sql: `SELECT c.channel, SUM(s.revenue) AS revenue
FROM quaera.fact_sellout AS s
JOIN quaera.dim_customer AS c ON c.customer_id = s.customer_id
ORDER BY revenue DESC;`,
        why: 'Fails with an error: channel is neither summed nor in GROUP BY, so the total has no group.',
        fails: true,
      },
      {
        sql: `SELECT c.channel, SUM(s.revenue) AS revenue
FROM quaera.fact_sellout AS s
JOIN quaera.dim_customer AS c ON c.customer_id = s.product_id
GROUP BY c.channel
ORDER BY revenue DESC;`,
        why: 'Runs and lies: matching customer_id to product_id hangs the sales on the wrong customers, 2 channels instead of 4 and no ecom.',
      },
      {
        sql: `SELECT s.customer_id, SUM(s.revenue) AS revenue
FROM quaera.fact_sellout AS s
JOIN quaera.dim_customer AS c ON c.customer_id = s.customer_id
GROUP BY s.customer_id
ORDER BY revenue DESC;`,
        why: 'Right join, wrong grain: one total per customer (132 rows), not per channel.',
      },
    ],
    why: 'The join brings the channel next to each sale, and GROUP BY channel turns the sales into one total per channel. Without GROUP BY the total has no group; with the wrong key the query runs and lies.',
  },
  {
    taskId: 'join-team-outlets',
    length: 'long',
    section: 'Joins',
    question: question('join-team-outlets'),
    right: right('join-team-outlets'),
    wrong: [
      {
        sql: `SELECT r.team, COUNT(*) AS customers
FROM quaera.dim_customer AS c
JOIN quaera.dim_rep AS r ON r.rep_id = c.rep_id
ORDER BY customers DESC;`,
        why: 'Fails with an error: team is neither counted nor in GROUP BY.',
        fails: true,
      },
      {
        sql: `SELECT r.team, COUNT(*) AS customers
FROM quaera.dim_customer AS c
JOIN quaera.dim_rep AS r ON r.rep_id = c.customer_id
GROUP BY r.team
ORDER BY customers DESC;`,
        why: 'Runs and lies: a rep id matched to a customer id gives counts far too small (7 for FMCG Kanto, not 31).',
      },
      {
        sql: `SELECT r.team, COUNT(DISTINCT r.rep_id) AS customers
FROM quaera.dim_customer AS c
JOIN quaera.dim_rep AS r ON r.rep_id = c.rep_id
GROUP BY r.team
ORDER BY customers DESC;`,
        why: 'Counts reps, not customers: 6 for FMCG Kanto, the reps of the team that have customers.',
      },
    ],
    why: 'One row of the join is one customer with its rep, so COUNT(*) per team counts customers. Counting distinct reps answers another question: how many reps have customers.',
  },
  {
    taskId: 'join-units-division-channel',
    length: 'long',
    section: 'Joins',
    question: question('join-units-division-channel'),
    right: right('join-units-division-channel'),
    wrong: [
      {
        sql: `SELECT p.division, c.channel, SUM(s.units) AS units
FROM quaera.fact_sellout AS s
JOIN quaera.dim_product AS p ON p.product_id = s.product_id
JOIN quaera.dim_customer AS c ON c.customer_id = s.customer_id
GROUP BY p.division
ORDER BY p.division, c.channel;`,
        why: 'Fails with an error: channel is shown but is not in GROUP BY.',
        fails: true,
      },
      {
        sql: `SELECT p.division, c.channel, SUM(s.units) AS units
FROM quaera.fact_sellout AS s
JOIN quaera.dim_product AS p ON p.product_id = s.product_id
JOIN quaera.dim_customer AS c ON c.customer_id = s.product_id
GROUP BY p.division, c.channel
ORDER BY p.division, c.channel;`,
        why: 'Runs and lies: the channel comes from the customer whose id equals the product id, so ecom is gone and the units are wrong.',
      },
      {
        sql: `SELECT p.division, c.channel, COUNT(*) AS units
FROM quaera.fact_sellout AS s
JOIN quaera.dim_product AS p ON p.product_id = s.product_id
JOIN quaera.dim_customer AS c ON c.customer_id = s.customer_id
GROUP BY p.division, c.channel
ORDER BY p.division, c.channel;`,
        why: 'Counts sales lines, not units: 25,283 lines for FMCG ecom instead of 629,601 units.',
      },
    ],
    why: 'Two dimensions, two joins, and every column that is not summed goes into GROUP BY. COUNT(*) counts sales lines, not the units sold on them.',
  },
  {
    taskId: 'join-pharma-by-region-tier',
    length: 'long',
    section: 'Joins',
    question: question('join-pharma-by-region-tier'),
    right: right('join-pharma-by-region-tier'),
    wrong: [
      {
        sql: `SELECT r.tier, SUM(s.units) AS units
FROM quaera.fact_sellout AS s
JOIN quaera.dim_product AS p ON p.product_id = s.product_id
JOIN quaera.dim_customer AS c ON c.customer_id = s.customer_id
JOIN quaera.dim_region AS r ON r.region_id = c.region_id
WHERE p.division = 'Pharma'
ORDER BY r.tier;`,
        why: 'Fails with an error: tier is shown but is not in GROUP BY.',
        fails: true,
      },
      {
        sql: `SELECT r.tier, SUM(s.units) AS units
FROM quaera.fact_sellout AS s
JOIN quaera.dim_product AS p ON p.product_id = s.product_id
JOIN quaera.dim_customer AS c ON c.customer_id = s.customer_id
JOIN quaera.dim_region AS r ON r.region_id = c.region_id
GROUP BY r.tier
ORDER BY r.tier;`,
        why: 'No Pharma filter: the units of every division by tier (310,964 for tier 1, not 29,364).',
      },
      {
        sql: `SELECT r.tier, SUM(s.units) AS units
FROM quaera.fact_sellout AS s
JOIN quaera.dim_product AS p ON p.product_id = s.product_id
JOIN quaera.dim_customer AS c ON c.customer_id = s.customer_id
JOIN quaera.dim_region AS r ON r.region_id = s.customer_id
WHERE p.division = 'Pharma'
GROUP BY r.tier
ORDER BY r.tier;`,
        why: 'Matches a region id to a customer id, so no sale finds its region: 0 rows.',
      },
    ],
    why: 'Sales reach the region through the customer, and the Pharma filter belongs in WHERE before the grouping. Without the filter the query answers for all divisions.',
  },
  {
    taskId: 'join-top-distributors',
    length: 'long',
    section: 'Joins',
    question: question('join-top-distributors'),
    right: right('join-top-distributors'),
    wrong: [
      {
        sql: `SELECT TOP (5) c.customer_name, SUM(i.net_amount) AS net_amount
FROM quaera.fact_sellin AS i
JOIN quaera.dim_customer AS c ON c.customer_id = i.distributor_id
ORDER BY net_amount DESC;`,
        why: 'Fails with an error: customer_name is shown but is not in GROUP BY.',
        fails: true,
      },
      {
        sql: `SELECT TOP (5) c.customer_name, SUM(i.net_amount) AS net_amount
FROM quaera.fact_sellin AS i
JOIN quaera.dim_customer AS c ON c.served_by_distributor_id = i.distributor_id
GROUP BY c.customer_name
ORDER BY net_amount DESC;`,
        why: 'Runs and lies: every outlet served by a distributor takes the whole total of that distributor, so outlets fill the top 5 with 12,961,352.42 each.',
      },
      {
        sql: `SELECT TOP (5) c.customer_name, SUM(i.net_amount) AS net_amount
FROM quaera.fact_sellin AS i
JOIN quaera.dim_customer AS c ON c.customer_id = i.distributor_id
GROUP BY c.customer_name
ORDER BY net_amount ASC;`,
        why: 'ASC puts the smallest first: the 5 distributors with the least, not the most.',
      },
    ],
    why: 'fact_sellin.distributor_id is a dim_customer.customer_id: the key has a different name on each side. The other column, served_by_distributor_id, sits on outlets and repeats each distributor once per outlet.',
  },
]
