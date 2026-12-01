import type { PracticeSection } from '../practiceBook'

export const ALL_ANY: PracticeSection = {
  id: 'all-any',
  n: 13,
  title: 'ALL and ANY',
  blocks: [
    {
      kind: 'note',
      topic: 'ALL and ANY',
      text: 'A comparison with `ALL (subquery)` is true when it holds for every value the subquery returns, and with `ANY (subquery)` when it holds for at least one. So `> ALL` means above the biggest value and `> ANY` above the smallest; `= ANY` is `IN`, and `<> ALL` is `NOT IN`.',
      syntax: "WHERE list_price > ALL (SELECT list_price FROM quaera.dim_product WHERE brand = 'Aqualis')",
      trap: 'A NULL among the values makes `<> ALL` return nothing, as `NOT IN` does, and an empty subquery makes `ALL` true and `ANY` false for every row.',
    },
    {
      kind: 'example',
      id: 'any-above-aqualis',
      title: 'Products dearer than some Aqualis product',
      code: `SELECT product_name, list_price
FROM quaera.dim_product
WHERE list_price > ANY (SELECT list_price FROM quaera.dim_product WHERE brand = 'Aqualis')
ORDER BY list_price DESC, product_name;`,
    },
    {
      kind: 'task',
      id: 'any-customers-tier3',
      title: 'Customers in the smallest regions',
      question: 'Which customers are in a region of tier 3 (dim_region)? Write it with = ANY. Show customer_name and city.',
      ordered: false,
      skills: ['any'],
      hints: ['The subquery returns the region_id of the tier 3 regions.', '= ANY holds when the customer’s region is one of them.', 'WHERE region_id = ANY (SELECT region_id FROM quaera.dim_region WHERE tier = 3).'],
      solution: `SELECT customer_name, city
FROM quaera.dim_customer
WHERE region_id = ANY (SELECT region_id FROM quaera.dim_region WHERE tier = 3);`,
    },
    {
      kind: 'task',
      id: 'any-regions-above-tier1',
      title: 'Bigger than some tier 1 region',
      question: 'Which regions have more people than at least one region of tier 1? Show region_name and population, the biggest first.',
      ordered: true,
      skills: ['any', 'order-by'],
      hints: ['“At least one” is ANY, and the values to beat are the populations of tier 1.', 'Above at least one means above the smallest of them.', 'WHERE population > ANY (SELECT population FROM quaera.dim_region WHERE tier = 1), ORDER BY population DESC.'],
      solution: `SELECT region_name, population
FROM quaera.dim_region
WHERE population > ANY (SELECT population FROM quaera.dim_region WHERE tier = 1)
ORDER BY population DESC;`,
      traps: [
        {
          code: `SELECT region_name, population
FROM quaera.dim_region
WHERE population > ALL (SELECT population FROM quaera.dim_region WHERE tier = 1)
ORDER BY population DESC;`,
          says: 'ALL asks for more than every tier 1 region, so only the biggest region is left. “At least one” is ANY.',
        },
      ],
    },
    {
      kind: 'task',
      id: 'all-regions-above-tier3',
      title: 'Bigger than every tier 3 region',
      question: 'Which regions have more people than every region of tier 3? Show region_name and population, the biggest first.',
      ordered: true,
      skills: ['all', 'order-by'],
      hints: ['“Every” is ALL, and the values to beat are the populations of tier 3.', 'Above every one of them means above the biggest.', 'WHERE population > ALL (SELECT population FROM quaera.dim_region WHERE tier = 3), ORDER BY population DESC.'],
      solution: `SELECT region_name, population
FROM quaera.dim_region
WHERE population > ALL (SELECT population FROM quaera.dim_region WHERE tier = 3)
ORDER BY population DESC;`,
      traps: [
        {
          code: `SELECT region_name, population
FROM quaera.dim_region
WHERE population > ANY (SELECT population FROM quaera.dim_region WHERE tier = 3)
ORDER BY population DESC;`,
          says: 'ANY asks for more than the smallest tier 3 region only, so too many regions come in. “Every” is ALL.',
        },
      ],
    },
    {
      kind: 'task',
      id: 'all-products-not-in-promo-30',
      title: 'Products not on promotion 30',
      question: 'Which products have no sell-out line under promotion 30? Write it with <> ALL. Show product_name.',
      ordered: false,
      skills: ['all'],
      hints: ['The subquery returns the product_id of the lines under promotion 30.', 'A product that is none of them: different from every value.', 'WHERE product_id <> ALL (SELECT product_id FROM quaera.fact_sellout WHERE promo_id = 30).'],
      solution: `SELECT product_name
FROM quaera.dim_product
WHERE product_id <> ALL (SELECT product_id FROM quaera.fact_sellout WHERE promo_id = 30);`,
      traps: [
        {
          code: `SELECT product_name
FROM quaera.dim_product
WHERE product_id <> ANY (SELECT product_id FROM quaera.fact_sellout WHERE promo_id = 30);`,
          says: '<> ANY is true when the product differs from at least one value, and that is true for almost every product. “None of them” is <> ALL.',
        },
      ],
    },
    {
      kind: 'task',
      id: 'all-brands-above-dairy',
      title: 'Brands that out-sold every Dairy brand',
      question: 'Which brands sold more sell-out units in total than every brand of the category Dairy? Show brand and units, the most units first.',
      ordered: true,
      skills: ['all', 'join', 'group-by', 'having', 'sum-avg', 'order-by'],
      hints: ['Two totals by brand: the one that is tested, and the ones of the Dairy brands to beat.', 'The tested total goes in HAVING, and the totals to beat come from a subquery with its own join and GROUP BY.', 'HAVING SUM(s.units) > ALL (SELECT SUM(s2.units) FROM … JOIN … WHERE p2.category = \'Dairy\' GROUP BY p2.brand).'],
      solution: `SELECT p.brand, SUM(s.units) AS units
FROM quaera.fact_sellout AS s
JOIN quaera.dim_product AS p ON p.product_id = s.product_id
GROUP BY p.brand
HAVING SUM(s.units) > ALL (
  SELECT SUM(s2.units)
  FROM quaera.fact_sellout AS s2
  JOIN quaera.dim_product AS p2 ON p2.product_id = s2.product_id
  WHERE p2.category = 'Dairy'
  GROUP BY p2.brand
)
ORDER BY units DESC;`,
    },
  ],
}
