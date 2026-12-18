// Where the long sections of the exam prep page (`#practice=exam`) are cut into parts (7.1, 7.2 …). Data only: which tasks and which
// "Go deeper" steps each part has. `expandSubsections` (subsections.ts) and the deep theory (../deepTheory) both read it.
//
// Rules: every task of the section is in exactly one part and every step too (tests/subsections.test.ts); a part keeps the order the
// section had. A note or an example (no id of its own) goes with the next task after it. A task stays in its own section: the
// section's total never changes. A "Read why" link works inside a part, so a task with an Exam+ trap is cut with its step.
export interface SubDef {
  /** in the address (`&at=procedures-vars`): keep stable; starts with the section's id */
  id: string
  title: string
  taskIds: string[]
  /** ids of the section's "Go deeper" steps */
  stepIds: string[]
  /** reading and trying the part's steps, in minutes; the parts of a section add up to its block */
  minutes: number
}

export const SUBSECTION_DEFS: Record<string, SubDef[]> = {
  procedures: [
    {
      id: 'procedures-vars',
      title: 'Variables, IF, loops and TRY/CATCH',
      taskIds: ['ex7-floors', 'ex7-break', 'ex7-try', 'ex7-cursor', 'ex7-fix-if-null'],
      stepIds: ['procedures-9-variable-if', 'procedures-10-while', 'procedures-2-try-catch'],
      minutes: 9,
    },
    {
      id: 'procedures-procs',
      title: 'Procedures and functions',
      taskIds: ['ex7-lend', 'ex7-default-param', 'ex7-late-days', 'ex7-which-one', 'ex7-fix-output', 'ex7-fix-return-check', 'ex7-fix-output-null'],
      stepIds: ['procedures-11-procedure', 'procedures-12-output', 'procedures-1-function-procedure'],
      minutes: 9,
    },
    {
      id: 'procedures-trigger-basics',
      title: 'Trigger basics',
      taskIds: ['ex7-log-insert', 'ex7-log-price', 'ex7-once-per-statement', 'ex7-one-row', 'ex7-no-before', 'ex7-read-only', 'ex7-empty-update', 'ex7-fix-one-row', 'ex7-fix-deleted', 'ex7-fix-return-log'],
      stepIds: ['procedures-3-what-trigger', 'procedures-13-order', 'procedures-4-inserted-deleted', 'procedures-5-once-per-statement', 'procedures-6-update-col'],
      minutes: 13,
    },
    {
      id: 'procedures-trigger-rules',
      title: 'Trigger rules: ROLLBACK and constraints',
      taskIds: ['ex7-instead-delete', 'ex7-instead-insert', 'ex7-report-refused', 'ex7-rollback', 'ex7-constraint-or-trigger', 'ex7-disable', 'ex7-nested', 'ex7-fix-no-rollback'],
      stepIds: ['procedures-7-rollback', 'procedures-8-constraint-or-trigger'],
      minutes: 5,
    },
  ],
  'triggers-views': [
    {
      id: 'triggers-views-instead',
      title: 'INSTEAD OF and old against new',
      taskIds: ['ex8-valid-loans', 'ex8-sale-mark', 'ex8-keep-old', 'ex8-cascade-member', 'ex8-lock-returned', 'ex8-identity-instead', 'ex8-scope-identity', 'ex8-fix-instead'],
      stepIds: ['triggers-views-1-instead-of', 'triggers-views-2-old-new'],
      minutes: 8,
    },
    {
      id: 'triggers-views-summary',
      title: 'Summary tables, zero rows, nesting',
      taskIds: ['ex8-recursive', 'ex8-recursive-on', 'ex8-summary-counts'],
      stepIds: ['triggers-views-3-summary', 'triggers-views-4-zero-nested', 'triggers-views-5-not-fired'],
      minutes: 11,
    },
    {
      id: 'triggers-views-cursors',
      title: 'Cursors',
      taskIds: ['ex8-report'],
      stepIds: ['triggers-views-6-cursor'],
      minutes: 4,
    },
    {
      id: 'triggers-views-views',
      title: 'Views and WITH',
      taskIds: ['ex8-view-authors', 'ex8-with', 'ex8-view-average', 'ex8-view-delete', 'ex8-view-update', 'ex8-view-instead'],
      stepIds: ['triggers-views-8-view-basics', 'triggers-views-7-views'],
      minutes: 7,
    },
  ],
}
