// The shape of a trigger project (`#project=kayaks`): one T-SQL file built step by step. Two layers, kept apart on purpose:
// the pack (kayaks.ts: tables, rules, cases, reference solutions, typical wrong answers; compared with SQL Server 2025) and the
// lessons (lessons/<step id>.ts: the texts a student reads). A step without a lesson shows as "coming soon", while its cases and
// solutions are already tested. How to write a lesson: docs/trigger-project-format.md.
import type { LineNotes } from '../../core/annotated'

export interface ProjectCase {
  id: string
  /** what the case tries, in a few words */
  what: string
  /** the statement(s) Check runs, after the triggers are made */
  do: string
  /** the query that shows what came of it */
  look: string
  /** the names of the columns of `look`, for the table on the page */
  columns: string[]
  /** the rows `look` must give: values joined by `|`, rows by `;`, NULL as NULL; '' is no rows */
  expect: string
  /** true: the statement must be refused with an error, and `look` still gives `expect` (a constraint) */
  fails?: boolean
}

export interface WrongAnswer {
  id: string
  why: string
  /** the triggers of a typical wrong answer: every one of them must fail at least one case of its step */
  sql: string[]
}

export interface ProjectStep {
  id: string
  title: string
  rule: string
  /** the tables the rule reads or writes */
  tables: string[]
  /** the trigger this step writes (steps 1-4 grow the same one) */
  trigger: string
  /** the table the trigger is on; left out: the first of `tables` */
  on?: string
  /** true: the step's code is a plain script (a table with its constraints), not a trigger; `trigger` names its file section */
  script?: boolean
  /** what is new here (for authors, not shown) */
  teaches?: string
  /** the reference file after this step: every trigger so far, the step's own one last */
  solution: string[]
  cases: ProjectCase[]
  wrong: WrongAnswer[]
  /** a step without code: something to read, then questions. The reader gives it an empty trigger, solution, cases and wrong */
  read?: ReadStep
}

export interface Question {
  question: string
  options: { text: string; right: boolean; why: string }[]
}

/** The page of a step without code. Done when every question has an answer. */
export interface ReadStep {
  /** the stage of the map this step is about, 1 to 7 (src/core/projectStages.ts); left out: 1 */
  stage?: number
  blocks: ReadBlock[]
  quiz: Question[]
}

/** A box of a diagram: `order` is its badge ("filled 1st, 2nd…"). */
export interface DiagramBox {
  id: string
  title: string
  order?: number
  rows?: string[]
  about?: string
}

/** An arrow goes from the box that refers to the one it refers to. */
export interface Diagram {
  boxes: DiagramBox[]
  arrows: { from: string; to: string; label?: string }[]
}

/** A card of a read step: a title, then what it has of these, in this order. */
export interface ReadBlock {
  title: string
  text?: string[]
  /** tables as boxes: a column with its key (`PK`, `FK`) and what it points at or means */
  schema?: { name: string; about?: string; columns: { name: string; key?: string; note?: string }[] }[]
  /** rows to look at; a null cell is NULL */
  table?: { columns: string[]; rows: (string | null)[][] }
  /** boxes with arrows, src/core/diagram.ts */
  diagram?: Diagram
  code?: string
  notes?: LineNotes
  /** paragraphs after the picture, table or code */
  after?: string[]
}

/** A blank in the step's own solution (levels Tiles and Type): `text` stands in line `line` (from 1) exactly once. */
export interface ProjectGap {
  line: number
  text: string
  /** `tiles`: a blank on Tiles and on Type; `type`: only on Type */
  level: 'tiles' | 'type'
  /** what belongs here, in words: the first hint */
  means: string
  /** extra tiles that do not belong anywhere */
  decoys?: string[]
}

/** A part of the step's own solution: lines `from` to `to` (from 1), the question they answer and why the part is needed. */
export interface CodeBlock {
  from: number
  to: number
  question: string
  why: string
}

export interface TriggerProject {
  id: string
  title: string
  /** the database the downloaded file makes */
  database: string
  /** the database Export SQL names in its USE; left out: `database` (which the study file makes from scratch) */
  exportDatabase?: string
  intro: string
  /** T-SQL that makes the tables and fills them */
  setup: string
  /** the tables, for the page's schema card; in the order they can be dropped (a table before the ones it points at) */
  tables: { name: string; columns: string; about: string }[]
  steps: ProjectStep[]
}

export interface DefenceQuestion {
  question: string
  answer: string
  /** 2-3 plain sentences to say aloud; with it the full answer is under "More" */
  short?: string
}

export interface StepLesson {
  /** a tiny trigger on ANOTHER table, a note at each line; it must not solve the step */
  example: {
    title: string
    /** tables and rows it needs, run before `code`; shown under "The table" */
    setup: string
    code: string
    notes: LineNotes
    /** run after the trigger is made; ends with a SELECT whose rows are shown */
    then: string
    /** what the last SELECT gives, as in ProjectCase.expect */
    expect: string
    sees: string
  }
  guess: {
    /** one sentence: the situation and what to tick ("Tick the rows that end up in rentals.") */
    prompt: string
    /** run on the project's tables with this step's solution in place */
    statement: string
    /** the rows to tick; `why` is shown after the answer */
    rows: { label: string; yes: boolean; why: string; /** how `look` shows this row, when `yes` */ key?: string }[]
    /** gives exactly the `key` of the rows with `yes`, in their order (the test runs it) */
    look: string
    /** said once after the answer */
    after: string
    /** what stands before `why` for a row with `yes` and one without; left out: "Saved." and "Left out." */
    words?: [string, string]
  }
  /** the editor's first text when the student has no trigger of that name yet; `____` marks a blank */
  start: string
  /** three, one at a time: the idea, the skeleton, the line */
  hints: [string, string, string]
  /** 2-3 sentences: why it matters */
  why: string
  /** a frequent mistake: the id of one of the step's wrong answers, and what goes wrong with it */
  mistake: { wrong: string; text: string }
  // ---- optional parts of the page ----
  /** the rule in simple words */
  simple?: string
  /** short theory, one paragraph per entry */
  theory?: string[]
  /** multiple choice questions, a reason for every option */
  quiz?: Question[]
  /** one note per line of the step's own solution */
  solutionNotes?: LineNotes
  /** lines of the solution that go on with the command of the line above (a list of columns): on Lines one field and one note */
  continues?: number[]
  /** where this pattern turns up again */
  where?: string
  /** blanks for the levels Tiles and Type (src/core/projectLevels.ts); with them Blank starts from an empty editor */
  gaps?: ProjectGap[]
  /** the parts of the solution, in order: shown above their lines, and on Blank as a plan to open */
  blocks?: CodeBlock[]
  /** questions of an oral defence with a sample answer, for after the step is passed; never graded */
  defence?: DefenceQuestion[]
}
