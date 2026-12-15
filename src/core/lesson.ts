// Lesson mode for a teacher (`#lesson=sql&set=inner-join&task=3`, `#lesson=sql&set=inner-join&mode=vote&q=1`,
// `#lesson=sql&set=warmup&q=5`, `#lesson=sql&plan=w3,w7,v2,t:inner-join:4`): the address, the tables a task names, how a
// vote's four queries are shuffled, the warm-up options, hand counts and the lesson plan. Pure. Hidden: no menu or page links to it.
//
// Plan link: `#lesson=sql&plan=<item>,<item>,…&i=<position>`. Items, in the order they are shown:
//   w<n>               warm-up question n          (w3)
//   v<n>               vote on code, question n of the INNER JOIN set (v2); `v:<set>:<n>` for another set
//   t:<section>:<n>    write-code task n of a practice section (t:inner-join:4)
//   d<n>               vote on the demo shop (schema `demo`: customers, products, orders, order_items), question n (d3); for a class
//                      that knows no business terms. Same four-option shape as a warm-up. f<n> fill the gaps of a query on the demo shop (f1). Prefixes in use: w v t s r d f
//   x<n>               fix a broken query on the demo shop (x1): the phone has an editor; a right Check is sent as the vote A (lessonFix.ts)
//   s                  the schema slide: the tables the plan's items use, their keys and links
//   r                  the results slide: every vote of the plan with its votes and the share who were right
//   p:<pack>:<n>       question n of the question pack open on this device (src/core/lessonPack.ts); without that pack it is skipped
// A plan value that is a name in PLAN_PRESETS (`plan=intro`) stands for that list of items.
// `i` is the 1-based position being shown (absent = 1). Duplicates are dropped, at most PLAN_MAX (20) items are used, an item
// that does not exist is skipped and named on the page. `set=…&mode=vote&q=N` links keep working on their own.
import type { PracticeSection, PracticeTables, PracticeTaskCell } from '../data/practiceBook'
import { tasksOf } from '../data/practiceBook'

export type LessonKind = 'sql' | 'python'
export interface LessonRoute {
  kind: LessonKind
  /** section id as written (lower case); null when not given */
  set: string | null
  mode: 'task' | 'vote'
  /** 1-based, as written: not yet clamped (a number, NaN when not a number, null when absent) */
  n: number | null
}

/** The set id of the warm-up questions: a set numbered by `q`, like a vote. */
export const WARMUP_SET = 'warmup'

/** The question keys of the demo shop plan (`d3`, `f1`, and its schema slide `s:shop`): what tells a phone to list the demo tables, not Kaiyo's. */
/** A step of a question pack (`p:my-quiz:3`): the phone has no answer key for it and shows its own letter and "see the board". */
export const isPackKey = (key: string | null | undefined): boolean => !!key && /^p:[a-z0-9-]{1,32}:\d{1,4}$/.test(key)

export const isShopKey = (key: string | null | undefined): boolean => !!key && /^(?:d\d{1,4}|f\d{1,4}|x\d{1,4}|s:shop)$/.test(key)

const param = (hash: string, name: string) => new RegExp(`(?:^#|&)${name}=([^&]*)`, 'i').exec(hash)?.[1]

/** The lesson asked for in the address; null when the address is not a lesson (other Lab links are parsed as before). */
export function lessonFromHash(hash: string): LessonRoute | null {
  const kind = param(hash, 'lesson')?.toLowerCase()
  if (kind !== 'sql' && kind !== 'python') return null
  const set = param(hash, 'set')?.toLowerCase() || null
  const mode = param(hash, 'mode')?.toLowerCase() === 'vote' || set === WARMUP_SET ? 'vote' : 'task'
  const rawN = param(hash, mode === 'vote' ? 'q' : 'task')
  return { kind, set, mode, n: rawN === undefined ? null : Number(rawN.trim() === '' ? NaN : rawN) }
}

/** A 1-based position held to 1..count: a missing, non-numeric or too small number is 1, a too large one the last. */
export function clampIndex(n: number | null, count: number): number {
  if (count <= 0) return 1
  if (n === null || !Number.isFinite(n)) return 1
  return Math.min(count, Math.max(1, Math.trunc(n)))
}

const LESSON_KEYS = /^(lesson|set|task|mode|q|plan|i|pack)=/i

export function hashWithoutLesson(hash: string): string {
  const rest = hash.replace(/^#/, '').split('&').filter((p) => p && !LESSON_KEYS.test(p))
  return rest.length ? '#' + rest.join('&') : ''
}

/** The address of a lesson page; other parts of the hash stay after it. */
export function lessonHash(hash: string, r: { kind: LessonKind; set?: string | null; mode?: 'task' | 'vote'; n?: number | null }): string {
  const rest = hashWithoutLesson(hash).replace(/^#/, '')
  const parts = [`lesson=${r.kind}`]
  if (r.set) parts.push(`set=${r.set}`)
  if (r.mode === 'vote') parts.push('mode=vote')
  if (r.n != null) parts.push(`${r.mode === 'vote' ? 'q' : 'task'}=${r.n}`)
  return '#' + parts.join('&') + (rest ? `&${rest}` : '')
}

/** Tables a query names after FROM or JOIN, in order, once each, kept to those that exist. */
export function tablesNamed(sql: string, known: readonly string[]): string[] {
  const code = sql.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ')
  const out: string[] = []
  for (const m of code.matchAll(/\b(?:from|join)\s+(?:(?:quaera|demo)\.)?"?([a-z_]\w*)"?/gi)) {
    const name = m[1].toLowerCase()
    if (known.includes(name) && !out.includes(name)) out.push(name)
  }
  return out
}

export type LessonTable = PracticeTables['tables'][number]

/** What a task's tables show on the slide: name, what a row is, columns, and the key (the first column of the table). */
export function lessonTables(task: PracticeTaskCell, all: readonly LessonTable[]): (LessonTable & { key: string })[] {
  return tablesNamed(task.solution, all.map((t) => t.name))
    .map((n) => all.find((t) => t.name === n)!)
    .map((t) => ({ ...t, key: t.columns[0] }))
}

/** The sections that have tasks, for the list shown when a set is unknown. */
export const lessonSections = (sections: readonly PracticeSection[]) => sections.filter((s) => tasksOf(s).length > 0)

export const LETTERS = ['A', 'B', 'C', 'D'] as const
export type Letter = (typeof LETTERS)[number]

/** A wrong query of a vote question and why it is wrong, as its result shows on the projector (a test runs each one). */
export interface VoteWrong {
  sql: string
  /** one sentence under the option after Reveal: what the query gives, or that it fails */
  why: string
  /** the query stops with an error instead of answering; a test holds this to the engine */
  fails?: true
}

export interface VoteQuestion {
  /** the task of the section it is built on */
  taskId: string
  question: string
  /** the right query first, then the three wrong ones; shuffled for the slide by `arrange` */
  right: string
  wrong: [VoteWrong, VoteWrong, VoteWrong]
  /** one or two sentences after Reveal */
  why: string
  /** 'tsql': the options run with SQL Server's integer arithmetic (5 / 2 = 2, AVG of an integer column an integer), as the T-SQL tab does; without it they keep DuckDB's (2.5) */
  dialect?: 'tsql'
  /** see WarmQuestion.length: four whole queries to read are long */
  length?: QuestionLength
  /** see WarmQuestion.section */
  section?: string
}

/** The four queries in a fixed order that differs from question to question: the right one lands on A, B, C or D by `index`, never random. */
export function arrange(q: VoteQuestion, index: number): { letter: Letter; sql: string; why?: string; right: boolean }[] {
  const place = (index * 3 + 1) % 4 // index 0 → B, 1 → A, 2 → D, 3 → C, ...
  const all: { sql: string; why?: string }[] = [...q.wrong]
  all.splice(place, 0, { sql: q.right })
  return all.map((o, i) => ({ letter: LETTERS[i], sql: o.sql, ...(o.why ? { why: o.why } : {}), right: i === place }))
}

const shown = (v: unknown): string => (v == null ? 'NULL' : typeof v === 'number' ? (Number.isInteger(v) ? v.toLocaleString('en-US') : v.toLocaleString('en-US', { maximumFractionDigits: 2 })) : String(v))

/** One line on what a query gave, from its result: the number of rows and the first rows' values ("4 rows: ecom · 61,799,300; …"). */
export function describeRun(r: { header: string[]; rows: (string | number | null)[][] }, firstRows = 3, more = false): string {
  const n = r.rows.length
  if (n === 0) return '0 rows.' // an empty result may come without its columns
  const head = r.rows.slice(0, firstRows).map((row) => row.slice(0, 3).map(shown).join(' · '))
  return `${n.toLocaleString('en-US')}${more ? '+' : ''} row${n === 1 ? '' : 's'}: ${head.join('; ')}${n > firstRows ? '; …' : ''}`
}

/** The first line of an error, without the engine's JSON wrapper (see readableError). */
export const errorLine = (message: string): string => message.split('\n')[0].trim()

// ------------------------------------------------------------------ warm-up questions and clickable options

export type Level = 'easy' | 'medium' | 'tricky'
/** Quick (≈20 s: one word or number), medium (≈45 s: what does it return), long (≈90 s: read whole queries). */
export type QuestionLength = 'short' | 'medium' | 'long'
export const LEVELS: readonly Level[] = ['easy', 'medium', 'tricky']

export interface WarmOption {
  /** what the slide shows; may hold `code` in backticks */
  text: string
  /** the query that shows this choice: clicking the option runs it. None when the option is not a query. */
  sql?: string
  /** after Reveal: why it is tempting and what is wrong, or why it is right */
  why: string
  /** what SQL Server says when this option's query fails (short, only when known for sure); shown after DuckDB's own error */
  mssql?: string
  /** the query RUNS in DuckDB (which is more lenient, e.g. a SELECT alias in WHERE) and only SQL Server refuses it: `mssql` is then the truth, and a run here is not what a student would see */
  mssqlOnly?: boolean
}

export interface WarmQuestion {
  id: string
  topic: string
  level: Level
  question: string
  /** four options, A to D in this order */
  options: WarmOption[]
  /** index of the right option */
  right: number
  why: string
  /** the right option's query is meant to give no rows (NOT IN with a NULL) */
  empty?: boolean
  /** 'tsql': the options run with SQL Server's integer arithmetic, see VoteQuestion.dialect */
  dialect?: 'tsql'
  /** how long the room needs to read and answer it (src/core/quizBuild.ts); absent counts as medium */
  length?: QuestionLength
  /** where the plan builder lists it ("Joins", "Aggregation"); at most 40 characters */
  section?: string
}

/** What one option looks like on the slide, for the warm-up and for the vote on code alike. */
export interface QuizOption {
  letter: Letter
  text: string
  /** the text is code (a vote option) and is shown as such */
  code: boolean
  sql?: string
  why?: string
  mssql?: string
  mssqlOnly?: boolean
  right: boolean
  /** run with SQL Server's integer arithmetic (the question's `dialect`) */
  dialect?: 'tsql'
  /** a lesson pack's schema: the query's plain table names are looked up there first */
  schema?: string
  /**
   * The question has a blank (`____`) and this option fills it with words (`HAVING`) that carry a query: the question slide shows only
   * the words, and the answer page the words with the query, which a click runs.
   */
  words?: boolean
}

/** A blank in a question's text: three or more underscores (`____`). */
export const BLANK_RE = /_{3,}/

/** The words that fill a blank are short; longer text is a description and is refused in a pack (src/core/lessonPack.ts). */
export const WORDS_MAX = 120

/** A question with a blank whose options carry queries: each such option shows its words before Reveal, its query after. */
const fillsBlank = (question: string, o: { text: string; sql?: string }): boolean => BLANK_RE.test(question) && !!o.sql?.trim() && o.sql.trim() !== o.text.trim()

/** An option that is a bit of SQL (`WHERE`, `COUNT(*)`, `s.id IS NULL`, `TOP (5) alone`) is set in the code font; a sentence is not. */
export const looksLikeCode = (text: string): boolean =>
  /^[A-Z][A-Z ]*( \(.*\))?$/.test(text) || /^(COUNT|SUM|SELECT|TOP \(|NOT (IN|EXISTS)|<> ANY|FULL |LEFT |RIGHT |INNER |CROSS )/.test(text) || /^[a-z_][\w.]*\s*(=|==|<>|IS)\s/.test(text)

export const warmOptions = (q: WarmQuestion): QuizOption[] => q.options.map((o, i) => ({ letter: LETTERS[i], text: o.text, code: looksLikeCode(o.text), sql: o.sql, why: o.why, mssql: o.mssql, mssqlOnly: o.mssqlOnly, right: i === q.right, ...(q.dialect ? { dialect: q.dialect } : {}), ...(fillsBlank(q.question, o) ? { words: true } : {}) }))

export const voteOptions = (q: VoteQuestion, index: number): QuizOption[] => arrange(q, index).map((o) => ({ letter: o.letter, text: o.sql, code: true, sql: o.sql, why: o.why, right: o.right, ...(q.dialect ? { dialect: q.dialect } : {}) }))

/** A line of a question's text that reads as SQL (T-SQL too: WHILE, PRINT, cursors): it starts with an upper-case keyword or a `--` comment, or it is indented under such a line or starts with a blank (`____ COUNT(*) > 1`) right after one. */
const CODE_LINE_RE = /^\s*(?:SELECT|FROM|WHERE|GROUP BY|HAVING|ORDER BY|(?:(?:LEFT|RIGHT|FULL|INNER|CROSS)(?: OUTER)? )?JOIN|ON|AND|OR|INSERT|UPDATE|DELETE|SET|VALUES|WITH|UNION|EXCEPT|INTERSECT|CASE|WHEN|ELSE|END|TOP|INTO|BEGIN|COMMIT|ROLLBACK|CREATE|ALTER|DROP|DECLARE|EXEC|IF|GO|WHILE|PRINT|BREAK|CONTINUE|RETURN|RETURNS|FETCH|OPEN|CLOSE|DEALLOCATE|RAISERROR|THROW|TRUNCATE|MERGE|OUTPUT|FOR|AS)\b|^\s*(?:\)|--)/

/** A question's text with Windows line ends made plain and the spaces at line ends dropped (a pack written in Notepad). */
export const plainLines = (text: string): string =>
  text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .trim()

/**
 * A question's text as the slide sets it: its line breaks kept, and the lines that read as SQL as one code block, so a short query in
 * the question stays the shape it was written in. Text with no line break is one piece, as before.
 */
export function stemParts(text: string): { kind: 'text' | 'code'; text: string }[] {
  const plain = plainLines(text)
  if (!plain.includes('\n')) return [{ kind: 'text', text: plain }]
  const out: { kind: 'text' | 'code'; text: string }[] = []
  let inCode = false
  for (const line of plain.split('\n')) {
    const code: boolean = CODE_LINE_RE.test(line) || (inCode && /^(?:\s+\S|_{3,})/.test(line))
    const kind = code ? 'code' : 'text'
    inCode = code
    const last = out[out.length - 1]
    if (last && last.kind === kind) last.text += `\n${line}`
    else out.push({ kind, text: line })
  }
  return out.map((p) => ({ ...p, text: p.kind === 'text' ? p.text.trim() : p.text.replace(/^\n+|\n+$/g, '') })).filter((p) => p.text.trim())
}

/**
 * An option shows a piece of a query (`GROUP BY status`), but a class needs to see the whole query around it (does it have COUNT(*)? where does it start?).
 * Finds the piece inside the full query: the text before it, the piece, the text after it. Null when the piece is not in the query
 * as written (a description such as `TOP (5) alone`), or when it is the whole query: nothing to add then.
 */
export function sqlAround(sql: string | undefined, piece: string): { before: string; hit: string; after: string } | null {
  if (!sql || !piece.trim()) return null
  const at = sql.indexOf(piece)
  if (at < 0) return null
  const before = sql.slice(0, at)
  const after = sql.slice(at + piece.length)
  if (!before.trim() && !after.replace(/;\s*$/, '').trim()) return null
  return { before, hit: piece, after }
}

/** The rows of a clicked option's result that the slide shows: few enough that the answer, its rows and the other options fit one projector screen. */
export const PICK_ROWS = 6

/**
 * One screen after Reveal (the answer page): the steps it takes down while its end runs past the window. Text scale and how many of
 * the result's rows show; the rest is one "+N more rows" line. Never under 0.78 of the board size, so it still reads from the back.
 */
export const ANSWER_FIT_STEPS: readonly { scale: number; rows: number }[] = [
  // larger text first (v0.110.0, after the class of 2026-12-09), while every row still shows
  { scale: 1.25, rows: 5 },
  { scale: 1.15, rows: 5 },
  { scale: 1.08, rows: 5 },
  { scale: 1, rows: 5 },
  { scale: 1, rows: 4 },
  { scale: 0.92, rows: 3 },
  { scale: 0.85, rows: 3 },
  { scale: 0.85, rows: 2 },
  { scale: 0.78, rows: 2 },
]

/**
 * A wrong option that is a whole query, as a line on the answer page: only its lines that differ from the right query ("+" its own,
 * "−" the right query's lines it lacks), since the rest is on screen in the right option's card. Lines compare trimmed, with spaces
 * collapsed and a final `;` dropped. Null when the whole query should show instead: a right query under 3 lines, no line differs
 * (only spacing or order), or more than 4 lines differ.
 */
export function queryDiff(right: string, wrong: string): { added: string[]; removed: string[] } | null {
  const lines = (s: string) =>
    s
      .split('\n')
      .map((l) => l.replace(/\s+/g, ' ').trim().replace(/\s*;$/, ''))
      .filter(Boolean)
  const r = lines(right)
  const w = lines(wrong)
  if (r.length < 3) return null
  const added = w.filter((l) => !r.includes(l))
  const removed = r.filter((l) => !w.includes(l))
  if (!added.length && !removed.length) return null
  if (added.length + removed.length > 4) return null
  return { added, removed }
}

/** The line under a cut result: "+9 more rows", "+1 more row", "+94+ more rows" when the run stopped counting; null when all show. */
export function moreRowsText(total: number, shown: number, more = false): string | null {
  const rest = Math.max(0, total - Math.max(0, shown))
  if (rest === 0 && !more) return null
  if (rest === 0) return 'more rows not counted'
  return `+${rest.toLocaleString('en-US')}${more ? '+' : ''} more row${rest === 1 && !more ? '' : 's'}`
}

// ------------------------------------------------------------------ hand counts

export interface HandShare {
  letter: Letter
  count: number
  /** whole percent of all counted votes */
  pct: number
}

/** A typed count: a whole number from 0 up; empty, negative, decimal or text counts as 0, and a huge number is held to a million. */
export function parseCount(raw: string | undefined): number {
  const t = (raw ?? '').trim()
  return /^\d{1,9}$/.test(t) ? Math.min(1_000_000, Number(t)) : 0
}

/** The four typed counts as shares of the total, or null when no vote was counted (nothing to draw, no division by 0). */
export function handShares(raw: readonly (string | undefined)[]): HandShare[] | null {
  const counts = LETTERS.map((_, i) => parseCount(raw[i]))
  const total = counts.reduce((a, b) => a + b, 0)
  if (total === 0) return null
  return LETTERS.map((letter, i) => ({ letter, count: counts[i], pct: Math.round((counts[i] / total) * 100) }))
}

// ------------------------------------------------------------------ the lesson plan

export const PLAN_MAX = 20
export const VOTE_DEFAULT_SET = 'inner-join'

export type PlanItem = { kind: 'w'; n: number } | { kind: 'p'; pack: string; n: number } | { kind: 'd'; n: number } | { kind: 'f'; n: number } | { kind: 'x'; n: number } | { kind: 'v'; set: string; n: number } | { kind: 't'; set: string; n: number } | { kind: 's' } | { kind: 'r' }

/**
 * Named plans: `#lesson=sql&plan=intro`. `intro` is the first lesson for a class that has not seen the Kaiyo tables: the schema, six
 * votes from easy to medium on at most one fact table (w1 WHERE vs HAVING; w6 INNER JOIN; v1 join on the right key; w5 LEFT JOIN;
 * w9 ON vs WHERE in a LEFT JOIN; v2 two conditions across a join), the results, and one plain write-code task (where: Yellow tag promotions).
 */
export const PLAN_PRESETS: Record<string, string> = {
  intro: 's,w1,w6,v1,w5,w9,v2,r,t:where:1',
  // `shop`: the same flow on the small demo shop (customers, orders, products), for a class that knows no business terms.
  shop: 's,d1,d2,d3,d4,d5,d6,f1,f2,r',
  // `basics`: the first SQL Server lesson for a class that is learning SELECT, WHERE, ORDER BY, TOP and GROUP BY; `basics-join` adds the join.
  basics: 's,d7,d8,d9,f4,d10,f3,d11,f1,r',
  'basics-join': 's,d7,d8,d9,f4,d10,f3,d11,f1,d2,f2,r',
}

/** The same text the teacher's header shows: "Step 3 of 8". */
export const stepLabel = (at: number, count: number): string => `Step ${at} of ${count}`

/** The questions a plan can be voted on: warm-ups and votes on code (the items that have four options). */
export const isVoteItem = (it: PlanItem): it is Extract<PlanItem, { kind: 'w' | 'v' | 'd' | 'p' }> => it.kind === 'w' || it.kind === 'v' || it.kind === 'd' || it.kind === 'p'

/** The items the room can ask the phones: votes (a letter), fill questions (words) and "fix the query" (an editor). */
export const isRoomItem = (it: PlanItem): it is Extract<PlanItem, { kind: 'w' | 'v' | 'd' | 'p' | 'f' | 'x' }> => isVoteItem(it) || it.kind === 'f' || it.kind === 'x'

/** The item as written in a plan link. */
export function planKey(it: PlanItem): string {
  if (it.kind === 's' || it.kind === 'r') return it.kind
  if (it.kind === 'w') return `w${it.n}`
  if (it.kind === 'd') return `d${it.n}`
  if (it.kind === 'f') return `f${it.n}`
  if (it.kind === 'x') return `x${it.n}`
  if (it.kind === 'p') return `p:${it.pack}:${it.n}`
  if (it.kind === 'v') return it.set === VOTE_DEFAULT_SET ? `v${it.n}` : `v:${it.set}:${it.n}`
  return `t:${it.set}:${it.n}`
}

function parseItem(raw: string): PlanItem | null {
  if (raw === 's' || raw === 'r') return { kind: raw }
  let m = /^w(\d{1,4})$/.exec(raw)
  if (m) return { kind: 'w', n: Number(m[1]) }
  m = /^d(\d{1,4})$/.exec(raw)
  if (m) return { kind: 'd', n: Number(m[1]) }
  m = /^f(\d{1,4})$/.exec(raw)
  if (m) return { kind: 'f', n: Number(m[1]) }
  m = /^x(\d{1,4})$/.exec(raw)
  if (m) return { kind: 'x', n: Number(m[1]) }
  m = /^v(\d{1,4})$/.exec(raw)
  if (m) return { kind: 'v', set: VOTE_DEFAULT_SET, n: Number(m[1]) }
  m = /^p:([a-z0-9-]{1,32}):(\d{1,4})$/.exec(raw)
  if (m) return { kind: 'p', pack: m[1], n: Number(m[2]) }
  m = /^([vt]):([a-z0-9-]{1,40}):(\d{1,4})$/.exec(raw)
  if (m) return { kind: m[1] as 'v' | 't', set: m[2], n: Number(m[3]) }
  return null
}

/** The items of a plan value, in order, without repeats; what could not be read comes back as `bad`. */
export function parsePlan(raw: string | null | undefined): { items: PlanItem[]; bad: string[] } {
  const items: PlanItem[] = []
  const bad: string[] = []
  const seen = new Set<string>()
  const name = (raw ?? '').trim().toLowerCase()
  for (const part of (Object.hasOwn(PLAN_PRESETS, name) ? PLAN_PRESETS[name] : (raw ?? '')).split(',')) {
    const t = part.trim().toLowerCase()
    if (!t) continue
    const it = parseItem(t)
    if (!it || ('n' in it && it.n < 1)) {
      if (!bad.includes(t)) bad.push(t)
      continue
    }
    const k = planKey(it)
    if (!seen.has(k)) {
      seen.add(k)
      items.push(it)
    }
  }
  return { items, bad }
}

/** What exists: the number of warm-up questions and, by section id, of vote questions and of tasks. */
export interface PlanCatalog {
  warm: number
  /** demo shop votes (d1, d2, ...) */
  shop?: number
  /** fill-the-gaps questions (f1, ...) */
  fill?: number
  /** fix-the-query steps (x1, ...) */
  fix?: number
  votes: Record<string, number>
  tasks: Record<string, number>
  /** the question pack open on this device: its id and number of questions */
  pack?: { id: string; count: number }
}

export interface PlanRead {
  items: PlanItem[]
  /** items that could not be read or do not exist, as written */
  skipped: string[]
  /** more than PLAN_MAX items were given: the rest are not used */
  capped: boolean
  /** 1-based position asked for, held to the items */
  at: number
  /** pack items left out because their pack is not open here (a different one, or none): "open the pack file first" */
  needPack: string[]
}

/** The plan in an address: null when there is no `plan=`. */
export function planFromHash(hash: string, cat: PlanCatalog): PlanRead | null {
  const raw = param(hash, 'plan')
  if (raw === undefined) return null
  const { items, bad } = parsePlan(raw)
  const skipped = [...bad]
  const needPack: string[] = []
  const known = items.filter((it) => {
    if (it.kind === 's' || it.kind === 'r') return true
    if (it.kind === 'p') {
      if (cat.pack?.id !== it.pack) {
        needPack.push(planKey(it))
        return false
      }
      if (it.n <= cat.pack.count) return true
      skipped.push(planKey(it))
      return false
    }
    const have = it.kind === 'w' ? cat.warm : it.kind === 'd' ? (cat.shop ?? 0) : it.kind === 'f' ? (cat.fill ?? 0) : it.kind === 'x' ? (cat.fix ?? 0) : ((it.kind === 'v' ? cat.votes : cat.tasks)[it.set] ?? 0)
    if (it.n <= have) return true
    skipped.push(planKey(it))
    return false
  })
  const rawAt = param(hash, 'i')
  const used = known.slice(0, PLAN_MAX)
  return { items: used, skipped, needPack, capped: known.length > PLAN_MAX, at: clampIndex(rawAt === undefined || rawAt.trim() === '' ? null : Number(rawAt), used.length) }
}

/** The address of a plan, at a position; other parts of the hash stay after it. */
export function planHash(hash: string, items: readonly PlanItem[], at?: number | null): string {
  const rest = hashWithoutLesson(hash).replace(/^#/, '')
  const written = items.map(planKey).join(',')
  const preset = Object.keys(PLAN_PRESETS).find((k) => PLAN_PRESETS[k] === written)
  const parts = ['lesson=sql', `plan=${preset ?? written}`]
  if (at != null && at > 1) parts.push(`i=${at}`)
  return '#' + parts.join('&') + (rest ? `&${rest}` : '')
}

/** The task a lesson reopens at: the last one shown in this browser, if it was in the same set and still exists. */
export function lastTask(raw: string | null, set: string, count: number): number | null {
  try {
    const p = raw ? JSON.parse(raw) : null
    return p && p.set === set && Number.isInteger(p.task) && p.task >= 1 && p.task <= count ? p.task : null
  } catch {
    return null
  }
}
