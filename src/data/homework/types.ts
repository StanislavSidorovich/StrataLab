// Definitions of a homework test set (src/data/homework/<set>.ts). A set is plain data plus the small `explain` functions that
// say WHY an answer is right or wrong; whether it is right is decided by the server (supabase/0004_homework.sql) from the
// answer key that buildAnswerKey (src/core/homeKey.ts) makes from `accept`, `right` and `reference`.
// A later set can be built from a lecturer's own XML into the same shape.

export type HomeKind = 'choice' | 'tap' | 'type' | 'write'

/** What explain() says about a gap answer: an SQL Server style error the query would give, and the reason. */
export interface Explained {
  err?: string
  why: string
}

interface Base {
  /** the key sent to the server and kept in the answers table: `q1`, `q2`, … */
  key: string
  level: 1 | 2
  /** shown as a tag, and listed under "Practice these topics" */
  topic: string
  /** the section of `#practice=sql` that trains the topic */
  practiceAt: string
  /** the demo tables shown next to the question */
  tables: readonly string[]
  text: string
  /** one sentence of the idea behind the question, added to a wrong answer's explanation */
  idea: string
  /** counts towards the score (false: a self-check) */
  scored: boolean
}

export interface ChoiceQuestion extends Base {
  kind: 'choice'
  sqls: readonly string[]
  /** the SQL Server error of an option that does not run, else null (the option is then run to show its output) */
  errs: readonly (string | null)[]
  whys: readonly string[]
  /** index of the right option (only used to build the answer key; never needed to judge) */
  right: number
}

export interface GapQuestion extends Base {
  kind: 'tap' | 'type'
  /** query with `{0}`, `{1}` where the gaps are */
  tpl: string
  /** tap: the words to choose from, per gap */
  groups?: readonly (readonly string[])[]
  /** type: the placeholder of each gap */
  ph?: readonly string[]
  /** accepted spellings of each gap (the server compares trimmed, case-insensitive) */
  accept: readonly (readonly string[])[]
  explain(gaps: readonly string[]): Explained
}

export interface WriteQuestion extends Base {
  kind: 'write'
  /** the reference query: the teacher's browser runs it when the test is created and stores the hash of its result */
  reference: string
  /** the order of the rows matters (the question says "sorted by") */
  ordered: boolean
  whyOk: string
  whyWrong: string
  /** more specific reasons, tried in order before whyWrong */
  hints?: readonly { test: RegExp; why: string }[]
  /**
   * Typical wrong queries with the reason for each. The student's browser runs them and compares the fingerprint of their result with
   * the fingerprint of every trap (no server involved); the first that matches replaces the general reason. Each must differ from the
   * reference and from the other traps (tests/homeSets.test.ts).
   */
  traps?: readonly { sql: string; why: string }[]
  /** a short line under the question text, for a question students misread */
  hint?: string
  /** more buttons over the query box for this question (the chips every question has stay) */
  chips?: readonly string[]
}

export type HomeQuestion = ChoiceQuestion | GapQuestion | WriteQuestion

export interface HomeLevel {
  level: 1 | 2
  title: string
  sub: string
}

export interface HomeTable {
  name: string
  rows: number
  cols: readonly { name: string; type: string; pk?: boolean; fk?: string }[]
  sample: readonly (string | number)[][]
}

/** Where a set stands on the ladder the lecturer picks from when making a test. */
export interface HomeLadder {
  /** 1 = the easiest; `legacy` sets are listed last */
  rank: number
  /** the name in the list */
  label: string
  /** one or two sentences about the level */
  blurb: string
  /** phone: no JOIN to write, at most one query to type; laptop: the student writes queries */
  device: 'phone' | 'laptop'
  /** a set that is kept so tests made with it still open */
  legacy?: boolean
}

export interface HomeSet {
  id: string
  /** the default title of a new test */
  title: string
  schema: 'demo'
  ladder: HomeLadder
  levels: readonly HomeLevel[]
  questions: readonly HomeQuestion[]
  tables: Record<string, HomeTable>
}
