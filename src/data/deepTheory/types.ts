// "Go deeper" theory for the exam prep page (`#practice=exam`, Database Development (T-SQL)): data only, the UI comes later.
//
// Where it goes: one DeepSection per section of the page (the ids of src/data/examPrep), shown as an expandable block
// in the topic card on the left. Hard sections are flagged so the UI can open them on the first visit.
//
// Markup is the one the practice cards use: plain text, `code` in backticks, no other formatting. One string = one
// paragraph. Rules for the content: one idea per step, short sentences, every term explained where it first appears,
// no dashes as punctuation (use a comma or a full stop). Everything runs on the library (schema `exam`) and behaves the
// same in SQL Server; where Lab differs (docs/exam-coverage-2026-12-11.md, "Still different") no example stands on the
// difference, and the text says so.
//
// tests/deepTheory.test.ts runs every example and every `query` table through the page's own T-SQL path, checks that
// every `taskIds` entry is a real task, and keeps the step counts and the rules above.

/** A cell of a small table: text, a number, or NULL. */
export type DeepCell = string | number | null

/**
 * A small table in a picture: the "before" and "after" of a statement, or what `inserted` / `deleted` hold.
 * Keep it to a few rows and the columns that matter.
 */
export interface DeepTable {
  /** the line over it: "books before", "deleted", "log after" */
  caption: string
  columns: string[]
  rows: DeepCell[][]
  /** a SELECT on the fresh library that gives exactly these rows (checked by the tests); use it for every "before" that is a real table. Cast DECIMAL columns to VARCHAR */
  query?: string
  /** the rows are what the step's example shows: the tests compare them to the example's result */
  fromExample?: true
}

/** A mini example the student can run: the page's T-SQL path, on a fresh library. Its last result (or its Messages) is what `expect` states. */
export interface DeepExample {
  /** unique over all sections; `dt-<section>-<what>` */
  id: string
  title: string
  /** ready to run, in the schema `exam` */
  sql: string
  expect: {
    /** the rows of the last SELECT; DECIMAL values are not used (cast them to text or to an integer) */
    rows?: DeepCell[][]
    /** the PRINT lines, in order ([] = nothing printed) */
    prints?: string[]
    /** the error shown, as the source of a regular expression ("Msg 547") */
    error?: string
  }
  /** one line on what to look at in the result, shown under it */
  sees: string
}

/** A trap and the Exam+ (or other) tasks that test it. */
export interface DeepMistake {
  /** the wrong belief or habit and what really happens, one or two sentences */
  text: string
  /** ids of existing tasks (src/data/examPrep) that test it; [] when no task does yet */
  taskIds: string[]
}

export interface DeepStep {
  /** unique over all sections; `<section>-<n>-<word>`; the link target of "see step" in a task's notes */
  id: string
  /** one idea, as a short phrase */
  title: string
  /** short paragraphs */
  body: string[]
  /** a code snippet to read, not to run (syntax, a pattern) */
  code?: string
  /** the "was → now" picture: the table before the statement and after it */
  before?: DeepTable
  after?: DeepTable
  /** more tables to show next to the picture, e.g. `inserted` and `deleted` inside a trigger */
  virtual?: DeepTable[]
  example?: DeepExample
  mistakes?: DeepMistake[]
  /** this step is one of the hard ones of its section (the UI may open it first) */
  hard?: true
}

export interface DeepSection {
  /** as in src/data/examPrep: 'select-null', 'joins', … */
  sectionId: string
  /** the topic is hard for most students: the UI opens the block on the first visit and flags it */
  hard: boolean
  /** reading and trying the whole block, in minutes */
  minutes: number
  /** 3 to 6 steps; the trigger sections 7 and 8 have 6 to 8 */
  steps: DeepStep[]
}
