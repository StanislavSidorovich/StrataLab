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
// Notes on code (src/core/annotated.ts): `notes` next to `code` (a step), `sql` (an example) or `code` (a quiz) is one entry per
// line of that code, a string or null. Build both with `annotate([[line, note], …])`. Run and Copy give the plain code.
//
// tests/deepTheory.test.ts runs every example and every `query` table through the page's own T-SQL path, checks that
// every `taskIds` entry is a real task, and keeps the step counts and the rules above.

import type { LineNotes } from '../../core/annotated'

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
  /** one note per line of `sql` (null = none) */
  notes?: LineNotes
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

/** A picture of an order of events: a short list of boxes read from the top. */
export interface DeepFlow {
  /** the line over it: "What happens when you run an INSERT" */
  caption: string
  steps: { /** the box's title, a few words */ title: string; /** one or two short sentences */ text: string }[]
}

/**
 * A mini task with its answer hidden behind "Show answer".
 * `bug`: the code does something wrong; `expect` (optional) is what it really does, `fixed` the repaired code and what that gives.
 * `output`: "what will it print or return"; `expect` is required and the tests run the code to compare.
 */
export interface DeepQuiz {
  kind: 'bug' | 'output'
  /** the question, one or two sentences */
  ask: string
  code: string
  notes?: LineNotes
  /** the answer, short paragraphs, shown after "Show answer" */
  answer: string[]
  /** what the code gives when run on a fresh library (same shape as an example's); required for `output`, and for `bug` when the code runs */
  expect?: DeepExample['expect']
  fixed?: { sql: string; expect: DeepExample['expect'] }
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
  /** one note per line of `code` (null = none); the snippet is then shown with its notes beside it */
  notes?: LineNotes
  /** "what happens in order": numbered boxes, for the order of events when a statement fires a trigger */
  flow?: DeepFlow
  /** the "was → now" picture: the table before the statement and after it */
  before?: DeepTable
  after?: DeepTable
  /** more tables to show next to the picture, e.g. `inserted` and `deleted` inside a trigger */
  virtual?: DeepTable[]
  example?: DeepExample
  /** "Find the bug" and "What will it output" mini tasks, each with a Show answer */
  quizzes?: DeepQuiz[]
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
  /** 3 to 6 steps; the sections 7 and 8, which go from the smallest code up, have 6 to 14 */
  steps: DeepStep[]
}
