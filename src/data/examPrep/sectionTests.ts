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
}
