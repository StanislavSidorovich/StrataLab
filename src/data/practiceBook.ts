// One long page of practice on Kaiyo Trading (src/ui/PracticeBook.tsx), in SQL or Python. Rules for
// writing each: RULES.md in src/data/sqlPractice and src/data/pyPractice.
import type { ResultData } from '../core/check'
import type { ChoiceOption } from '../core/examPrep'
import type { WhyIntro } from './practiceWhy'

export interface PracticeTrap {
  /** a wrong query or cell people really write; its result must differ from the answer's */
  code: string
  /** what is wrong, said when the learner's result is the same as this query's */
  says: string
}

export interface PracticeNote {
  kind: 'note'
  /** a topic the learner has not met yet: the note is headed "New: <topic>" instead of "Reminder", and the example after it is the walk-through */
  topic?: string
  /** a sentence or two; `code` in backticks */
  text: string
  /** one line of syntax, shown as code */
  syntax?: string
  /** one note per line of `syntax` (null = none) */
  syntaxNotes?: (string | null)[]
  /** the mistake to watch for, in a line */
  trap?: string
  /** Exam prep page only: ready queries under the note, each with its own Run ("Try it"); see PracticeTry */
  tryIt?: PracticeTry[]
}

/**
 * A "Try it" under a note: a short, ready script on the page's tables with a Run button; the result (and the trigger
 * trace, where a trigger fires) shows right under it. It runs on a fresh copy of the tables and puts them back, so it
 * can be run again and again. `expect` is what tests/tryIt.test.ts holds the run to.
 */
export interface PracticeTry {
  /** unique over the page, `try-<what>` */
  id: string
  /** the one idea, as a short phrase */
  title: string
  /** ready to run, in the schema `exam` */
  code: string
  /** one line on what to look at, shown under the result */
  sees: string
  expect: {
    /** the rows of the last SELECT (DECIMAL values are not used) */
    rows?: (string | number | null)[][]
    /** the PRINT lines, in order, trigger PRINTs included */
    prints?: string[]
    /** the error shown, as the source of a regular expression */
    error?: string
    /** triggers that fire during the run, by name, in order (the trace under the result) */
    fired?: string[]
  }
}

export interface PracticeTable {
  name: string
  /** the variable that holds it on the Python page */
  alias?: string
  /** what one row is */
  row: string
  /** the columns to know; all must exist */
  columns: string[]
}

export interface PracticeTables {
  kind: 'tables'
  tables: PracticeTable[]
  /** keys whose name differs from the one they point to ("fact_sellin.distributor_id → dim_customer.customer_id"): nothing in the table names says so */
  keys?: string[]
}

export interface PracticeExampleCell {
  kind: 'example'
  id: string
  title: string
  /** Data Mining Code tab only: the id of the bank topic this belongs to (src/data/examBanks/dm.bank.json), one per cell; tests/dmCodeTopics.test.ts holds it to the bank */
  topic?: string
  /** ready to run */
  code: string
  /** one note per line of `code` (null = none), shown beside the lines (src/core/annotated.ts); Run and Copy still get the plain code */
  notes?: (string | null)[]
  /** one line on what the result shows, said under it once the cell has run ("What you see:") */
  sees?: string
}

/** How hard a task is: basic = one idea, close to the example; core = ideas or tables together; exam = the obvious answer is wrong. */
export type PracticeLevel = 'basic' | 'core' | 'exam'

export const LEVEL_NAMES: Record<PracticeLevel, string> = { basic: 'Basic', core: 'Core', exam: 'Exam+' }

/** "Core", or "Exam+: watch for NULL". */
export const levelLabel = (t: { level: PracticeLevel; trap?: string }) => (t.trap ? `${LEVEL_NAMES[t.level]}: ${t.trap}` : LEVEL_NAMES[t.level])

export interface PracticeTaskCell {
  kind: 'task'
  id: string
  title: string
  /** Data Mining Code tab only: the id of the bank topic this belongs to (src/data/examBanks/dm.bank.json), one per cell; tests/dmCodeTopics.test.ts holds it to the bank */
  topic?: string
  /** Exam prep page only (docs/exam-levels-2026-12-11.md): shown by the task and under its number in the switcher */
  level?: PracticeLevel
  /** with `level: 'exam'`: what to watch for, in at most 40 characters */
  trap?: string
  /** the business question, naming the columns and the order wanted */
  question: string
  /** the answer's rows come in this order, and the question says so */
  ordered: boolean
  /** the moves the solution makes, from the page's skills.ts; tests/practiceLadder.test.ts holds the page to them */
  skills?: string[]
  hints: string[]
  solution: string
  /** Python page only: the same answer in its other form, shown under Solution next to the first. A chain written as one line gets the steps with named intermediates, and a task solved in steps gets the one-line chain. Left out where both forms would be the same length. Same result; the last line is the answer. */
  solutionAlt?: string
  /** SQL page only: the solution written in PostgreSQL, only where the PostgreSQL form really differs; shown under the task after Solution */
  pg?: string
  traps?: PracticeTrap[]
  /** Exam prep page only: "Fix the query". The cell opens with this broken query until the learner changes it; `expected` is shown beside it. A learner's own text is never replaced, except by Reset to start */
  start?: string
  /** with `start`: the rows the right query gives on the fresh library, shown before any Run; tests/examPrep.test.ts holds them to the solution */
  expected?: ResultData
  /** Exam prep page only: a few sentences shown under the task once it is solved (or its solution shown) */
  why?: string
  /** Exam prep page only: the task changes data. Check runs the solution and then the learner's script, each on a fresh copy of the library, and compares these tables (schema `exam`) */
  writes?: string[]
  /** Exam prep page only: answered by picking one option instead of writing code; `solution` is then left empty */
  choice?: ChoiceOption[]
  /** Exam prep page only, with `choice`: a query run after an option's code, to show what it did (then the tables are restored) */
  look?: string
  /** Exam prep page only: the task's own test, which Check runs after the learner's script (and after the solution) in a batch of its own; the question shows it. A trigger task fires its trigger here, so any correct body passes */
  then?: string
  /** Exam prep page only: Check also compares the Messages (PRINT lines and errors, not "(n rows affected)") with the answer's; 'any-order' when the order of the lines is free */
  prints?: true | 'any-order'
}

export interface PracticeSkill {
  id: string
  /** the section that teaches it */
  section: string
  /** finds it in a solution whose strings are emptied; left out when code cannot show it */
  uses?: RegExp
}

export type PracticeBlock =PracticeNote | PracticeTables | PracticeExampleCell | PracticeTaskCell

export interface PracticeSection {
  /** in the address (`&at=joins`): keep stable */
  id: string
  /** its number on the page; a task is 7.2 by this and its place */
  n: number
  title: string
  /** a heading over this section and those after it, on the page and in its list */
  part?: string
  /** terms the section teaches where its notes and examples do not show them (derived otherwise: src/core/practiceIndex.ts) */
  introduces?: string[]
  /** Exam prep page only: how much of the course's topics here has a task, and what is left (docs/exam-coverage-2026-12-11.md) */
  coverage?: { percent: number; note: string }
  /**
   * Set on a subsection: a part of a long section shown as a topic of its own (7.1, 7.2 …). `id` and `title` are the part's own,
   * `n` stays the section's number, `parent` is the section's id and `sub` the part's number in it. Made by `expandSubsections`
   * (src/data/examPrep/subsections.ts); a section without parts has none of the three.
   */
  parent?: string
  parentTitle?: string
  sub?: number
  /** the "Why this topic" card above the first task (src/ui/WhyCard.tsx); a part of a long section carries its section's */
  why?: WhyIntro
  /** Extra material outside the course: labelled B, last on the page, not counted in the page's progress and never where Continue goes. */
  bonus?: boolean
  /** one line under the section's title, in both views */
  lead?: string
  blocks: PracticeBlock[]
}

/** The number a section or subsection goes by on the page: "7", or "7.2" for the second part of section 7. */
export const sectionLabel = (s: Pick<PracticeSection, 'n' | 'sub' | 'bonus'>) => (s.bonus ? 'B' : s.sub ? `${s.n}.${s.sub}` : String(s.n))

export const tasksOf = (s: PracticeSection) => s.blocks.filter((b): b is PracticeTaskCell => b.kind === 'task')
export const examplesOf = (s: PracticeSection) => s.blocks.filter((b): b is PracticeExampleCell => b.kind === 'example')

export const sectionTasks = (sections: PracticeSection[]) => sections.map((s) => ({ id: s.id, taskIds: tasksOf(s).map((t) => t.id) }))

/** A task's number on the page: 7.2 is the second task of section 7. */
export function taskNumber(s: PracticeSection, t: PracticeTaskCell): string {
  return `${sectionLabel(s)}.${tasksOf(s).indexOf(t) + 1}`
}
