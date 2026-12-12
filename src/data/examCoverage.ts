// How much of each DBMS lesson the exam practice (`#practice=exam`) covers, for the "Course coverage" panel on All topics.
// One place for the numbers: change them here, the page follows. The explanation and the per-topic list are in
// docs/exam-coverage-2026-12-11.md; the per-section numbers (the left list) are `coverage` on each section in src/data/examPrep/.

export interface LessonCoverage {
  lesson: number
  topics: string
  /** 0 to 100 */
  percent: number
}

export const COURSE_COVERAGE: readonly LessonCoverage[] = [
  { lesson: 9, topics: 'SELECT, joins, set operations, NULL', percent: 100 },
  { lesson: 10, topics: 'kinds of JOIN, subqueries, GROUP BY', percent: 100 },
  { lesson: 11, topics: 'changing data', percent: 100 },
  { lesson: 12, topics: 'constraints, procedures, triggers', percent: 96 },
  { lesson: 13, topics: 'triggers, cursors, recursion, views', percent: 65 },
]

export const COVERAGE_RULE = '100% = every topic of the lesson has at least one task.'

export const COVERAGE_DOC_URL = 'https://github.com/StanislavSidorovich/StrataLab/blob/main/docs/exam-coverage-2026-12-11.md'
