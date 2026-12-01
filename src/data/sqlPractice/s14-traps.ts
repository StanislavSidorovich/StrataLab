import type { PracticeSection } from '../practiceBook'

export const TRAPS: PracticeSection = {
  id: 'traps',
  n: 16,
  title: 'Queries that look right',
  blocks: [
    {
      kind: 'note',
      text: 'These queries run, return rows and look right, and they are wrong. Each task below has one, shown after you solve it. In SQL Server and Fabric two whole numbers divide to a whole number, so `7 / 2` is 3, while Lab’s own engine gives 3.5: write `1.0 * 7 / 2` and the answer is the same everywhere.',
      trap: 'A result that looks plausible is not a result that is right. Count the rows you expected before you trust it.',
    },
    {
      kind: 'example',
      id: 'traps-null-count',
      title: 'COUNT of a column skips NULL',
      code: `SELECT COUNT(*) AS people, COUNT(manager_id) AS with_manager
FROM quaera.dim_rep;`,
      sees: 'The managers have no manager, so 31 people give 26 with one. A test on manager_id sees only those 26.',
    },
    {
      kind: 'task',
      id: 'traps-not-reporting-to-one',
      title: 'Not reporting to Daiki Inoue',
      question: 'Who in dim_rep does not report to the person with rep_id 1? The managers, who report to nobody, count. Show rep_name and role.',
      ordered: false,
      skills: ['is-null'],
      hints: ['A person with no manager does not report to rep 1 either.', 'manager_id <> 1 is not true for a NULL, so those rows are dropped.', 'WHERE manager_id <> 1 OR manager_id IS NULL.'],
      solution: `SELECT rep_name, role
FROM quaera.dim_rep
WHERE manager_id <> 1 OR manager_id IS NULL;`,
      traps: [
        {
          code: `SELECT rep_name, role
FROM quaera.dim_rep
WHERE manager_id <> 1;`,
          says: 'For a manager, manager_id is NULL and the test is unknown, not true, so the five managers are dropped. The same happens with > and <. Add OR manager_id IS NULL.',
        },
      ],
    },
    {
      kind: 'task',
      id: 'traps-manage-nobody',
      title: 'People who manage nobody',
      question: 'Who in dim_rep is nobody’s manager? Write it with NOT IN. Show rep_name and role.',
      ordered: false,
      skills: ['subquery', 'is-null'],
      hints: ['The subquery lists the manager_id values that are used.', 'The managers’ own manager_id is NULL, and one NULL in the list makes NOT IN return nothing.', 'WHERE rep_id NOT IN (SELECT manager_id FROM quaera.dim_rep WHERE manager_id IS NOT NULL).'],
      solution: `SELECT rep_name, role
FROM quaera.dim_rep
WHERE rep_id NOT IN (SELECT manager_id FROM quaera.dim_rep WHERE manager_id IS NOT NULL);`,
      traps: [
        {
          code: `SELECT rep_name, role
FROM quaera.dim_rep
WHERE rep_id NOT IN (SELECT manager_id FROM quaera.dim_rep);`,
          says: 'The list holds a NULL, so for every person the test is unknown and no row comes back. Leave the NULLs out of the subquery.',
        },
      ],
    },
    {
      kind: 'task',
      id: 'traps-two-brands-two-mechanics',
      title: 'Two brands, two mechanics',
      question: "Which promotions are of the brand Krosti or Nettora, and are of the mechanic '2+1' or 'Yellow tag'? Show promo_name and discount_pct.",
      ordered: false,
      skills: ['where-and-or'],
      hints: ['There are two conditions, and each is an OR of two values.', 'AND is read before OR, so without brackets the conditions mix.', "WHERE (brand = 'Krosti' OR brand = 'Nettora') AND (mechanic = '2+1' OR mechanic = 'Yellow tag')."],
      solution: `SELECT promo_name, discount_pct
FROM quaera.dim_promo
WHERE (brand = 'Krosti' OR brand = 'Nettora')
  AND (mechanic = '2+1' OR mechanic = 'Yellow tag');`,
      traps: [
        {
          code: `SELECT promo_name, discount_pct
FROM quaera.dim_promo
WHERE brand = 'Krosti' OR brand = 'Nettora'
  AND mechanic = '2+1' OR mechanic = 'Yellow tag';`,
          says: "Without brackets this is Krosti, or (Nettora and 2+1), or Yellow tag of any brand. Each OR needs its own brackets.",
        },
      ],
    },
    {
      kind: 'task',
      id: 'traps-most-reps-ties',
      title: 'The regions with the most reps',
      question: 'Which regions have the most people of dim_rep based there? Show region_name and reps. If regions tie, show all of them, by region_name.',
      ordered: true,
      skills: ['cte', 'two-ctes', 'dense-rank', 'join', 'group-by', 'order-by'],
      hints: ['Count the people per region first, then rank the counts.', 'TOP (1) would keep one region, even when several have the same count.', 'DENSE_RANK() OVER (ORDER BY reps DESC) in a second CTE, and keep the rows where the rank is 1.'],
      solution: `WITH per_region AS (
  SELECT g.region_name, COUNT(*) AS reps
  FROM quaera.dim_rep AS r
  JOIN quaera.dim_region AS g ON g.region_id = r.region_id
  GROUP BY g.region_name
), ranked AS (
  SELECT region_name, reps, DENSE_RANK() OVER (ORDER BY reps DESC) AS place
  FROM per_region
)
SELECT region_name, reps
FROM ranked
WHERE place = 1
ORDER BY region_name;`,
      traps: [
        {
          code: `SELECT TOP (1) g.region_name, COUNT(*) AS reps
FROM quaera.dim_rep AS r
JOIN quaera.dim_region AS g ON g.region_id = r.region_id
GROUP BY g.region_name
ORDER BY reps DESC, g.region_name;`,
          says: 'TOP (1) returns one row, and four regions have the same top count: the other three are hidden without a sign. Rank the counts and keep rank 1.',
        },
      ],
    },
  ],
}
