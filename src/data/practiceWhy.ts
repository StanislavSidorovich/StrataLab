// The "Why this topic" card at the top of a practice section: a short advance organizer (the problem, where it shows up at
// work, what you will be able to do, what is inside, the exam trap). Data only; one component renders it (src/ui/WhyCard.tsx).
// Every strip is checked against the real engine by tests/whyIntro.test.ts, so a shown result cannot drift from the data.

export type WhyCell = string | number | null

export interface WhyTable {
  /** the small label over the table, e.g. `books` */
  caption: string
  columns: string[]
  rows: WhyCell[][]
  /** [row, column] of cells to highlight (the changed cell of an UPDATE) */
  mark?: [number, number][]
}

export type WhyOutput =
  /** the rows the shown query returns (or, with `after`, the rows of the input query read again after it ran) */
  | { kind: 'rows'; table: WhyTable }
  | { kind: 'after'; table: WhyTable }
  /** the engine refuses: `code` is the SQL Server message number, `text` a sentence of its message */
  | { kind: 'refused'; code: number; text: string }

export interface WhyStrip {
  /** mini tables of real rows: `sql` makes the table from the section's data, `table` is what it shows */
  inputs: { sql: string; table: WhyTable }[]
  /** one query, shown and run */
  query: string
  /** run before the query (a procedure or a trigger that "was made earlier"), not shown */
  setup?: string
  /** said in words under the query when `setup` is used, or to explain a cut (e.g. "two books, to keep it short") */
  note?: string
  output: WhyOutput
}

export interface WhyIntro {
  /** the title line of the card, e.g. `Why: filter rows` */
  title: string
  /** one short line: what the section builds on ("Start here" for the first) */
  buildsOn: string
  problem: string
  atWork: string
  strip: WhyStrip
  inside: string[]
  trap: string
}
