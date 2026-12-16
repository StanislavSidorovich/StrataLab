// The end-of-section test of the exam prep page (`#practice=exam`): which DBMS bank topics a section's test draws from, and where in
// the section each topic is taught. Data only: a section gets a test by an entry here (tests/sectionTest.test.ts checks every id).
// The questions come from `src/data/examBanks/dbms*.bank.json`; nothing is copied.
export interface SectionTestTopic {
  /** a topic id of the DBMS banks */
  topic: string
  /** where it is taught: the id of a part (`procedures-trigger-basics`) or, for a section that is not cut, the section's id; "What to review" links to it */
  part: string
  /** the "Go deeper" step that explains it (a step id of the section) */
  step?: string
}

export interface SectionTestDef {
  /** how many questions the test has (fewer when the banks have fewer: the page says so) */
  count: number
  /** in this order; the questions are shared between the topics one after the other, so every topic is asked before one is asked twice */
  topics: SectionTestTopic[]
}

export const SECTION_TESTS: Record<string, SectionTestDef> = {
  'select-null': {
    count: 7,
    topics: [
      { topic: 'sql-three-valued-logic', part: 'select-null', step: 'select-null-1-unknown' },
      { topic: 'sql-select-where', part: 'select-null', step: 'select-null-2-is-null' },
      { topic: 'sql-not-in-null-trap', part: 'select-null', step: 'select-null-3-not-in' },
      { topic: 'sql-and-or-precedence', part: 'select-null', step: 'select-null-5-brackets' },
      { topic: 'sql-set-operations', part: 'select-null', step: 'select-null-6-sets' },
    ],
  },
  joins: {
    count: 7,
    topics: [
      { topic: 'sql-inner-cross-joins', part: 'joins', step: 'joins-1-inner-left' },
      { topic: 'sql-outer-joins', part: 'joins', step: 'joins-2-never' },
      { topic: 'sql-outer-join-pitfalls', part: 'joins', step: 'joins-4-on-where' },
      { topic: 'sql-comma-self-joins', part: 'joins', step: 'joins-5-self' },
    ],
  },
  subqueries: {
    count: 7,
    topics: [
      { topic: 'sql-subqueries-forms', part: 'subqueries', step: 'subqueries-1-scalar' },
      { topic: 'sql-not-in-null-trap', part: 'subqueries', step: 'subqueries-2-exists' },
      { topic: 'sql-group-max-ties', part: 'subqueries', step: 'subqueries-3-all-any' },
    ],
  },
  'group-by': {
    count: 7,
    topics: [
      { topic: 'sql-aggregations-having', part: 'group-by', step: 'group-by-2-where-having' },
      { topic: 'sql-expressions-cast', part: 'group-by', step: 'group-by-4-int-avg' },
      { topic: 'sql-group-max-ties', part: 'group-by', step: 'group-by-5-max-ties' },
    ],
  },
  change: {
    count: 7,
    topics: [
      { topic: 'sql-insert-identity', part: 'change', step: 'change-1-insert' },
      { topic: 'sql-update-set', part: 'change', step: 'change-2-update' },
      { topic: 'sql-delete-truncate-drop', part: 'change', step: 'change-3-delete-fk' },
      { topic: 'sql-dml-atomicity-fk', part: 'change', step: 'change-4-transaction' },
      { topic: 'sql-fk-delete-order', part: 'change', step: 'change-3-delete-fk' },
    ],
  },
  constraints: {
    count: 7,
    topics: [
      { topic: 'sql-constraints-udt', part: 'constraints', step: 'constraints-1-kinds' },
      { topic: 'sql-referential-integrity', part: 'constraints', step: 'constraints-4-on-delete' },
      { topic: 'mod-ddl-pk-unique-fk', part: 'constraints', step: 'constraints-6-write' },
      { topic: 'sql-delete-truncate-drop', part: 'constraints', step: 'constraints-5-truncate' },
    ],
  },
  procedures: {
    count: 7,
    topics: [
      { topic: 'tsql-variables-control-flow', part: 'procedures-vars', step: 'procedures-9-variable-if' },
      { topic: 'tsql-procedures-functions', part: 'procedures-procs', step: 'procedures-1-function-procedure' },
      { topic: 'trg-inserted-deleted-sets', part: 'procedures-trigger-basics', step: 'procedures-4-inserted-deleted' },
      { topic: 'trg-after-vs-instead-of', part: 'procedures-trigger-basics', step: 'procedures-3-what-trigger' },
      { topic: 'trg-reject-nest-vs-constraint', part: 'procedures-trigger-rules', step: 'procedures-8-constraint-or-trigger' },
    ],
  },
  'triggers-views': {
    count: 7,
    topics: [
      { topic: 'trg-after-vs-instead-of', part: 'triggers-views-instead', step: 'triggers-views-1-instead-of' },
      { topic: 'trg-recursive-triggers', part: 'triggers-views-summary', step: 'triggers-views-4-zero-nested' },
      { topic: 'tsql-cursors', part: 'triggers-views-cursors', step: 'triggers-views-6-cursor' },
      { topic: 'sql-views-cte', part: 'triggers-views-views', step: 'triggers-views-8-view-basics' },
      { topic: 'sql-updatable-views-triggers', part: 'triggers-views-views', step: 'triggers-views-7-views' },
      { topic: 'sql-view-aggregation-rewrite', part: 'triggers-views-views', step: 'triggers-views-7-views' },
    ],
  },
}
