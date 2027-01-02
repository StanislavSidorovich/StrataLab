// Mock exams (`#mock=<course>`): the `quaera-exam-bank` v1 format, its checker, the seeded draw of a paper and the scoring.
// Pure TypeScript: no React, no DuckDB. The format is `research/exam-bank/SPEC-exam-bank-v1.md` (hub); the page is
// src/ui/MockExam.tsx, the checker's command line is scripts/bank-check.mjs. tests/examBank.test.ts holds every rule here.

/** `multi`: "select all that apply", 5 options of which 2 or 3 are right, with partial credit (`multiShare`) */
export type QuestionKind = 'mcq' | 'multi' | 'tf' | 'essay'
export type QuestionLevel = 'basic' | 'core' | 'exam'

export interface BankTopic {
  id: string
  title: string
  lesson?: number
  /** the group the exam list puts it in (DBMS: `modeling`, `sql`) */
  part?: string
  /** a link back to Lab practice, for "Practise this topic" */
  practice?: string
  /** share of the exam's points (Data Mining), used by `byWeight` */
  weight?: number
  /** the most questions of this topic one paper may hold; left out: no limit */
  maxPerPaper?: number
}

export interface BankOption {
  text: string
  right?: boolean
  why: string
  /** shown in monospace (a statement); an addition to the spec, the same flag as the practice page's choices */
  code?: boolean
}

export interface BankTable {
  caption?: string
  columns: string[]
  rows: (string | number | boolean | null)[][]
}

/** A picture the question depends on (SVG or PNG under `public/`), shown above the options. */
export interface BankFigure {
  /** a path under public/, e.g. `figures/dm/sup-knn-01.svg` */
  src: string
  /** what the picture shows, enough to answer without seeing it; also the fallback when the file does not load */
  alt: string
  caption?: string
}

export const FIGURE_MAX_BYTES = 150 * 1024
export const FIGURE_SRC = /^figures\/[a-z0-9][a-z0-9/_-]*\.(svg|png)$/

export interface BankQuestion {
  id: string
  topic: string
  /** the second topic of a question that joins two: "What to review" offers both. Draws and topic counts use `topic` only */
  topics2?: string
  lesson?: number
  kind: QuestionKind
  level: QuestionLevel
  calc?: boolean
  stem: string
  code?: string
  /** an open question with its own schema or facts: one line each, shown instead of the bank's reference text. `[]`: it needs none (a text to model) */
  tables?: string[]
  /** an open question in parts: shown as a), b) under the tables */
  parts?: string[]
  table?: BankTable
  figure?: BankFigure
  options?: BankOption[]
  /** the id of the bank's case this question is asked about (`ExamBank.cases`): the case stays on screen with it */
  case?: string
  answer?: boolean
  why?: string
  modelAnswer?: string
  /** an open question that asks for a statement: the model answer's code, shown under it */
  modelCode?: string
  rubric?: string[]
  /** DBMS only: every option's text is a query the checker runs on Lab's exam library */
  sql?: { dataset: string; options?: boolean }
  /** BI open questions: the section of the exam the question belongs to (src/core/biExamFormat.ts) */
  part?: 'lecture' | 'practice'
  /** false: outside what the exam asks. The topic still shows it, a mock paper never draws it (`inMock`) */
  mock?: false
  source: string
  sourceRef: string
  tryIn?: string
}

export interface DrawGroup {
  kind: QuestionKind
  count: number
  points: number
  topics?: string[]
  lessons?: number[]
  parts?: string[]
  byWeight?: boolean
  /** with `byWeight`: the turns left after the rounded-down shares go by the seed, so a small topic comes in some papers instead of never */
  rotate?: boolean
  /** true: only questions with a figure; false: only those without; left out: both */
  figure?: boolean
  /** only questions of these levels (`["basic","core"]`); left out: every level */
  levels?: QuestionLevel[]
}

export interface BankExam {
  id: string
  title: string
  /** no timer when left out or 0 (a quiz) */
  minutes?: number
  draw: DrawGroup[]
  /** question ids in order (a real past sitting); `draw` is then ignored */
  fixed?: string[]
  /** with `fixed`: points of a question by kind, 1 each when left out */
  points?: Partial<Record<QuestionKind, number>>
  /** with `fixed`: points by question id, before `points` by kind (a paper whose parts weigh differently, src/core/dgExam.ts) */
  pointsById?: Record<string, number>
  /** share of a question's points taken for a wrong mcq / tf answer */
  penalty?: number
  /** adds "I don't want to answer" (0 points) */
  skip?: boolean
  /** shuffle the drawn questions of all groups together (a paper that mixes the groups, not group after group) */
  mix?: boolean
  /** fixed variants: "Variant A, B …" */
  seeds?: number[]
  /** the group on the exam list; found from the questions when left out */
  part?: string
}

/** A case: a text and perhaps a small table, with several questions about it. */
export interface BankCase {
  id: string
  title: string
  text: string[]
  table?: BankTable
}

export interface ExamBank {
  format: 'quaera-exam-bank'
  version: 1
  course: string
  title: string
  /** reference text shown beside the questions (DBMS: the tables of the exam library); an addition to the spec */
  reference?: { title: string; text: string }
  topics: BankTopic[]
  questions: BankQuestion[]
  exams: BankExam[]
  cases?: BankCase[]
}

// ------------------------------------------------------------------ checker

export interface BankReport {
  errors: string[]
  warnings: string[]
}

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
export const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length
/** A part's letter: a), b) … */
export const partLabel = (i: number) => `${'abcdefgh'[i]})`
const LEVELS = ['basic', 'core', 'exam']
const KINDS = ['mcq', 'multi', 'tf', 'essay']

/**
 * Every rule of spec section 6 that needs no engine. `isPublic`: the file goes into the repo, so only our own questions
 * (`source: "own"`) are allowed. The `sql.options` run is the script's (it needs the library).
 */
export function checkBank(raw: unknown, isPublic: boolean, siblings: ExamBank[] = []): BankReport {
  const errors: string[] = []
  const warnings: string[] = []
  const err = (m: string) => errors.push(m)
  const warn = (m: string) => warnings.push(m)
  if (!isObj(raw)) return { errors: ['The file is not a JSON object.'], warnings }
  if (raw.format !== 'quaera-exam-bank') err('`format` must be "quaera-exam-bank".')
  if (raw.version !== 1) err('`version` must be 1.')
  if (!str(raw.course)) err('`course` is missing.')
  if (!str(raw.title)) err('`title` is missing.')
  if (!Array.isArray(raw.topics)) err('`topics` must be a list.')
  if (!Array.isArray(raw.questions)) err('`questions` must be a list.')
  if (!Array.isArray(raw.exams)) err('`exams` must be a list.')
  if (errors.length) return { errors, warnings }

  const topics = new Set<string>()
  for (const [i, t] of (raw.topics as unknown[]).entries()) {
    const where = `topics[${i}]`
    if (!isObj(t) || !str(t.id)) {
      err(`${where}: no id.`)
      continue
    }
    if (!KEBAB.test(t.id)) err(`${where}: id "${t.id}" is not kebab-case.`)
    if (topics.has(t.id)) err(`${where}: duplicate topic id "${t.id}".`)
    topics.add(t.id)
    if (!str(t.title)) err(`${where}: "${t.id}" has no title.`)
    if (t.weight !== undefined && !(typeof t.weight === 'number' && t.weight >= 0 && Number.isFinite(t.weight))) err(`${where}: weight of "${t.id}" must be a number, 0 or more (0 = never drawn by weight).`)
    if (t.maxPerPaper !== undefined && !(Number.isInteger(t.maxPerPaper) && (t.maxPerPaper as number) > 0)) err(`${where}: maxPerPaper of "${t.id}" must be a whole number, 1 or more.`)
  }

  const cases = new Set<string>()
  if (raw.cases !== undefined && !Array.isArray(raw.cases)) err('`cases` must be a list.')
  for (const [i, c] of (Array.isArray(raw.cases) ? (raw.cases as unknown[]) : []).entries()) {
    if (!isObj(c) || !str(c.id)) {
      err(`cases[${i}]: no id.`)
      continue
    }
    if (cases.has(c.id)) err(`cases[${i}]: duplicate case id "${c.id}".`)
    cases.add(c.id)
    if (!str(c.title)) err(`case ${c.id}: no title.`)
    if (!Array.isArray(c.text) || !c.text.length || !c.text.every(str)) err(`case ${c.id}: text must be a list of paragraphs.`)
    const t = c.table
    if (t !== undefined && !(isObj(t) && Array.isArray(t.columns) && t.columns.length > 0 && Array.isArray(t.rows) && t.rows.every((r) => Array.isArray(r) && r.length === (t.columns as unknown[]).length)))
      err(`case ${c.id}: the table needs columns, and rows of the same width.`)
  }

  const ids = new Set<string>()
  const qs: BankQuestion[] = []
  let longestRight = 0
  let mcqs = 0
  for (const [i, q] of (raw.questions as unknown[]).entries()) {
    if (!isObj(q) || !str(q.id)) {
      err(`questions[${i}]: no id.`)
      continue
    }
    const id = q.id
    const e = (m: string) => err(`${id}: ${m}`)
    if (ids.has(id)) e('duplicate question id.')
    ids.add(id)
    if (!str(q.topic) || !topics.has(q.topic)) e(`unknown topic "${String(q.topic)}".`)
    if (q.topics2 !== undefined && (!topics.has(String(q.topics2)) || q.topics2 === q.topic)) e(`topics2 must be another known topic (got "${String(q.topics2)}").`)
    if (!KINDS.includes(String(q.kind))) {
      e(`kind must be mcq, multi, tf or essay (got "${String(q.kind)}").`)
      continue
    }
    if (!LEVELS.includes(String(q.level))) e('level must be basic, core or exam.')
    if (!str(q.stem)) e('no stem.')
    // a task to build something may tell a story; a pick-one stem stays short
    else if (wordCount(q.stem) > (q.kind === 'essay' ? 200 : 60)) warn(`${id}: the stem has ${wordCount(q.stem)} words (more than ${q.kind === 'essay' ? 200 : 60}).`)
    if (!str(q.sourceRef)) e('no sourceRef: a question with no source in the course material is not written.')
    if (!str(q.source)) e('no source ("own").')
    else if (q.source !== 'own' && !/^past:.+/.test(q.source)) e(`source "${q.source}" must be "own" or "past:<sitting>".`)
    else if (isPublic && q.source !== 'own') e(`source "${q.source}" is allowed only in a private bank.`)
    if (q.kind === 'mcq') {
      mcqs++
      const o = q.options
      if (!Array.isArray(o) || o.length !== 4) e('an mcq needs exactly 4 options.')
      else {
        const right = o.filter((x) => isObj(x) && x.right === true)
        if (right.length !== 1) e(`an mcq needs exactly one right option (has ${right.length}).`)
        for (const [k, x] of o.entries()) {
          if (!isObj(x) || !str(x.text)) e(`option ${'ABCD'[k]} has no text.`)
          else if (!str(x.why)) e(`option ${'ABCD'[k]} has no why.`)
          else if (/\b(all|none) of the above\b/i.test(x.text)) warn(`${id}: option ${'ABCD'[k]} says "${/none/i.test(x.text) ? 'none' : 'all'} of the above".`)
        }
        const lens = o.map((x) => (isObj(x) && typeof x.text === 'string' ? x.text.length : 0))
        const r = o.findIndex((x) => isObj(x) && x.right === true)
        if (r >= 0 && lens[r] === Math.max(...lens) && lens.filter((l) => l === lens[r]).length === 1) longestRight++
        if (Math.max(...lens) > 3 * Math.max(1, Math.min(...lens)) && Math.max(...lens) > 80) warn(`${id}: the options differ a lot in length.`)
      }
      if (!str(q.why)) e('no why (the idea the question tests).')
    } else if (q.kind === 'multi') {
      const o = q.options
      if (!Array.isArray(o) || o.length !== 5) e('a multi needs exactly 5 options.')
      else {
        const right = o.filter((x) => isObj(x) && x.right === true).length
        if (right < 2 || right > 3) e(`a multi needs two or three right options (has ${right}).`)
        for (const [k, x] of o.entries()) {
          if (!isObj(x) || !str(x.text)) e(`option ${'ABCDE'[k]} has no text.`)
          else if (!str(x.why)) e(`option ${'ABCDE'[k]} has no why.`)
        }
      }
      if (!str(q.why)) e('no why (the idea the question tests).')
    } else if (q.kind === 'tf') {
      if (typeof q.answer !== 'boolean') e('a tf needs "answer": true or false.')
      if (q.options !== undefined) e('a tf has no options.')
      if (!str(q.why)) e('no why.')
    } else {
      if (!str(q.modelAnswer)) e('an essay needs a modelAnswer.')
      else {
        const w = wordCount(q.modelAnswer)
        // a model written out line by line (a data model) is a list, not prose
        if (w < 80 || (w > 150 && !q.modelAnswer.includes('\n'))) warn(`${id}: the modelAnswer has ${w} words (80 to 150 wanted).`)
      }
      if (!Array.isArray(q.rubric) || q.rubric.length < 3 || q.rubric.length > 6 || !q.rubric.every(str)) e('an essay needs a rubric of 3 to 6 points.')
      if (q.part !== undefined && q.part !== 'lecture' && q.part !== 'practice') e('part must be lecture or practice.')
      if (q.tables !== undefined && !(Array.isArray(q.tables) && q.tables.every(str))) e('tables must be a list of lines.')
      if (q.parts !== undefined && !(Array.isArray(q.parts) && q.parts.length >= 2 && q.parts.length <= 8 && q.parts.every(str))) e('parts must be a list of 2 or more texts.')
    }
    if (q.case !== undefined && !cases.has(String(q.case))) e(`unknown case "${String(q.case)}".`)
    if (q.figure !== undefined) {
      const f = q.figure
      if (!isObj(f)) e('figure must be an object { src, alt }.')
      else {
        if (!str(f.src) || !FIGURE_SRC.test(f.src)) e(`figure.src "${String(f.src)}" must be a path like figures/dm/<name>.svg.`)
        if (!str(f.alt)) e('figure.alt is empty: say what the picture shows.')
        else if (wordCount(f.alt) < 8) warn(`${id}: figure.alt is very short.`)
        if (f.caption !== undefined && !str(f.caption)) e('figure.caption is empty.')
      }
    }
    if (q.mock !== undefined && q.mock !== false) e('mock is only written as false.')
    if (q.sql !== undefined) {
      if (!isObj(q.sql) || !str(q.sql.dataset)) e('sql needs a dataset.')
      else if (q.sql.options && q.kind !== 'mcq') e('sql.options is for an mcq.')
    }
    qs.push(q as unknown as BankQuestion)
  }
  if (mcqs >= 8 && longestRight / mcqs > 0.5) warn(`The right option is the longest in ${longestRight} of ${mcqs} mcqs: it should not be by habit.`)

  // the position of the right option, A to D
  const spread = rightPositions(qs)
  const total = spread.reduce((a, b) => a + b, 0)
  if (total >= 8 && Math.max(...spread) / total > 0.4) warn(`The right answer sits in one position too often: A ${spread[0]}, B ${spread[1]}, C ${spread[2]}, D ${spread[3]}.`)

  const examIds = new Set<string>()
  // the draws are tried on the file together with its sibling files of the course (an exam may draw from several files)
  const own = { ...(raw as object), questions: qs } as unknown as ExamBank
  const merged = siblings.length ? mergeBanks([own, ...siblings]) : null
  const bank = merged ? merged.bank : own
  for (const [i, x] of (raw.exams as unknown[]).entries()) {
    if (!isObj(x) || !str(x.id)) {
      err(`exams[${i}]: no id.`)
      continue
    }
    const id = x.id
    const e = (m: string) => err(`exam ${id}: ${m}`)
    if (examIds.has(id)) e('duplicate exam id.')
    examIds.add(id)
    if (!str(x.title)) e('no title.')
    if (x.minutes !== undefined && !(typeof x.minutes === 'number' && x.minutes >= 0)) e('minutes must be a number.')
    if (x.penalty !== undefined && !(typeof x.penalty === 'number' && x.penalty >= 0 && x.penalty <= 1)) e('penalty must be a share between 0 and 1.')
    if (x.seeds !== undefined && !(Array.isArray(x.seeds) && x.seeds.every((s) => Number.isInteger(s)))) e('seeds must be whole numbers.')
    if (x.fixed !== undefined) {
      if (!Array.isArray(x.fixed) || !x.fixed.length) e('fixed must be a list of question ids.')
      else for (const f of x.fixed) if (!ids.has(String(f))) e(`fixed names an unknown question "${String(f)}".`)
      continue
    }
    if (!Array.isArray(x.draw) || !x.draw.length) {
      e('no draw.')
      continue
    }
    let bad = false
    for (const [k, g] of (x.draw as unknown[]).entries()) {
      const ge = (m: string) => (bad = true, e(`draw[${k}]: ${m}`))
      if (!isObj(g) || !KINDS.includes(String(g.kind))) {
        ge('kind must be mcq, multi, tf or essay.')
        continue
      }
      if (!(Number.isInteger(g.count) && (g.count as number) > 0)) ge('count must be a whole number above 0.')
      if (!(typeof g.points === 'number' && g.points > 0)) ge('points must be a number above 0.')
      for (const t of Array.isArray(g.topics) ? g.topics : []) if (!topics.has(String(t))) ge(`unknown topic "${String(t)}".`)
      if (g.figure !== undefined && typeof g.figure !== 'boolean') ge('figure must be true or false.')
      if (g.levels !== undefined && !(Array.isArray(g.levels) && g.levels.length > 0 && g.levels.every((l) => LEVELS.includes(String(l))) && new Set(g.levels).size === g.levels.length)) ge('levels must be a list of basic, core and exam, each at most once.')
      if (g.byWeight && !(raw.topics as BankTopic[]).some((t) => typeof t.weight === 'number')) warn(`exam ${id}: byWeight, but no topic has a weight: they count equal.`)
    }
    if (bad) continue
    // a group asks for more than the bank holds of its kind, figure and levels: say which group and what it lacks
    const partOf = new Map(bank.topics.map((t) => [t.id, t.part] as const))
    for (const [k, g] of (x.draw as unknown as DrawGroup[]).entries()) {
      const have = bank.questions.filter(
        (q) =>
          inMock(q) &&
          q.kind === g.kind &&
          (!g.topics?.length || g.topics.includes(q.topic)) &&
          (!g.lessons?.length || (q.lesson !== undefined && g.lessons.includes(q.lesson))) &&
          (!g.parts?.length || g.parts.includes(partOf.get(q.topic) ?? '')) &&
          (g.figure === undefined || !!q.figure === g.figure) &&
          (!g.levels?.length || g.levels.includes(q.level)),
      ).length
      if (have < g.count) e(`draw[${k}] asks for ${g.count} ${g.kind} question${g.count === 1 ? '' : 's'}${g.levels?.length ? ` of level ${g.levels.join(' or ')}` : ''}${g.figure === undefined ? '' : g.figure ? ' with a figure' : ' without a figure'}, but the bank has only ${have}.`)
    }
    const paper = drawPaper(bank, x as unknown as BankExam, ((x.seeds as number[] | undefined) ?? [1])[0] ?? 1)
    if (paper.short > 0) e(`the draw asks for ${paper.short} more question${paper.short === 1 ? '' : 's'} than the filters leave (${paper.items.length} drawn).`)
  }
  return { errors, warnings }
}

/**
 * One course can have several bank files (`dbms.bank.json`, `dbms-slides.bank.json` …); the page shows them as one bank.
 * Topics are the union (the same id must mean the same topic: the same title), question ids and exam ids are unique
 * across the files, and the exams of all files are kept. The first file gives the title, the reference text and the course.
 * Where the files clash the first one wins and the clash is listed in `errors` (the checker fails on it).
 */
export function mergeBanks(banks: ExamBank[]): { bank: ExamBank; errors: string[] } {
  const errors: string[] = []
  const first = banks[0]
  const topics = new Map<string, BankTopic>()
  const qids = new Set<string>()
  const eids = new Set<string>()
  const out: ExamBank = { ...first, topics: [], questions: [], exams: [] }
  const cases = banks.flatMap((b) => b.cases ?? [])
  if (cases.length) {
    out.cases = cases.filter((c, i) => cases.findIndex((x) => x.id === c.id) === i)
    if (out.cases.length < cases.length) errors.push('a case id is in two files.')
  }
  for (const b of banks) {
    if (b.course !== first.course) errors.push(`course "${b.course}" of "${b.title}" differs from "${first.course}".`)
    if (!out.reference && b.reference) out.reference = b.reference
    for (const t of b.topics) {
      const have = topics.get(t.id)
      if (!have) {
        topics.set(t.id, t)
        out.topics.push(t)
      } else if (have.title !== t.title) errors.push(`topic "${t.id}" is "${have.title}" in one file and "${t.title}" in another.`)
    }
    for (const q of b.questions) {
      if (qids.has(q.id)) errors.push(`question id "${q.id}" is in two files.`)
      else {
        qids.add(q.id)
        out.questions.push(q)
      }
    }
    for (const e of b.exams) {
      if (eids.has(e.id)) errors.push(`exam id "${e.id}" is in two files.`)
      else {
        eids.add(e.id)
        out.exams.push(e)
      }
    }
  }
  return { bank: out, errors }
}

/** How often the right option stands first, second, third and fourth (A to D) in the file's own order. */
export function rightPositions(questions: readonly BankQuestion[]): [number, number, number, number] {
  const n: [number, number, number, number] = [0, 0, 0, 0]
  for (const q of questions) {
    if (q.kind !== 'mcq' || !Array.isArray(q.options)) continue
    const r = q.options.findIndex((o) => o.right === true)
    if (r >= 0 && r < 4) n[r]++
  }
  return n
}

/** A file the page opens as a private bank, or why it cannot. Nothing is replaced on an error. */
export function readPrivateBank(text: string): { bank: ExamBank } | { error: string } {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { error: 'This file is not JSON, so it is not an exam bank.' }
  }
  if (!isObj(raw) || raw.format !== 'quaera-exam-bank') return { error: 'This file is not a Quaera exam bank (its "format" is not "quaera-exam-bank").' }
  const { errors } = checkBank(raw, false)
  if (errors.length) return { error: `This exam bank has problems: ${errors.slice(0, 3).join(' ')}${errors.length > 3 ? ` (and ${errors.length - 3} more)` : ''}` }
  return { bank: raw as unknown as ExamBank }
}

// ------------------------------------------------------------------ the draw

/** A small seeded generator: the same seed gives the same sequence everywhere. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

function shuffled<T>(list: readonly T[], rnd: () => number): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export interface PaperItem {
  id: string
  points: number
  /** mcq: the original index of the option shown at each place (the options are shuffled by the seed) */
  order: number[]
}

export interface Paper {
  examId: string
  seed: number
  items: PaperItem[]
  /** how many questions the draw could not find (0 when it is whole) */
  short: number
}

const byId = (bank: ExamBank) => new Map(bank.questions.map((q) => [q.id, q] as const))

/**
 * Quotas of `count` over weighted topics, never above what each has: the rounded-down share, the rest by largest fraction.
 * With `rnd` the rest goes by systematic sampling over the fractions instead: a topic gets one more with the probability of
 * its fraction, so over many seeds every topic averages its exact share.
 */
export function weightedQuotas(count: number, topics: { id: string; weight: number; available: number }[], rnd?: () => number): Map<string, number> {
  const quota = new Map<string, number>(topics.map((t) => [t.id, 0]))
  const sum = topics.reduce((a, t) => a + t.weight, 0)
  if (!sum || !count) return quota
  const raw = topics.map((t) => ({ t, exact: (count * t.weight) / sum }))
  for (const r of raw) quota.set(r.t.id, Math.min(r.t.available, Math.floor(r.exact)))
  let left = count - [...quota.values()].reduce((a, b) => a + b, 0)
  if (rnd) {
    let next = rnd()
    let seen = 0
    for (const r of shuffled(raw, rnd)) {
      seen += r.exact - Math.floor(r.exact)
      if (seen <= next) continue
      next += 1
      if (left > 0 && quota.get(r.t.id)! < r.t.available) {
        quota.set(r.t.id, quota.get(r.t.id)! + 1)
        left--
      }
    }
  }
  // largest fractions first; a topic that has run out of questions gives its turn to the next one
  const order = [...raw].sort((a, b) => b.exact - Math.floor(b.exact) - (a.exact - Math.floor(a.exact)) || b.t.weight - a.t.weight)
  while (left > 0) {
    let moved = false
    for (const r of order) {
      // a topic of weight 0 never takes a turn: it was never examined
      if (left > 0 && r.t.weight > 0 && quota.get(r.t.id)! < r.t.available) {
        quota.set(r.t.id, quota.get(r.t.id)! + 1)
        left--
        moved = true
      }
    }
    if (!moved) break
  }
  return quota
}

/** The order the options are shown in, by the seed and the question: it does not depend on the rest of the paper. */
export function optionOrder(q: BankQuestion, seed: number): number[] {
  const n = (q.kind === 'mcq' || q.kind === 'multi') && q.options ? q.options.length : 0
  return shuffled(Array.from({ length: n }, (_, i) => i), mulberry32(hashString(`${seed}|${q.id}`)))
}

/** A question a mock paper may draw. */
export const inMock = (q: BankQuestion) => q.mock !== false

/** The paper of an exam for a seed. The same seed gives the same paper; a question never comes twice. */
export function drawPaper(bank: ExamBank, exam: BankExam, seed: number): Paper {
  const qs = byId(bank)
  const item = (q: BankQuestion, points: number): PaperItem => ({ id: q.id, points, order: optionOrder(q, seed) })
  if (exam.fixed?.length) {
    const items: PaperItem[] = []
    const seen = new Set<string>()
    for (const id of exam.fixed) {
      const q = qs.get(id)
      if (q && !seen.has(id)) {
        seen.add(id)
        items.push(item(q, exam.pointsById?.[q.id] ?? exam.points?.[q.kind] ?? 1))
      }
    }
    return { examId: exam.id, seed, items, short: exam.fixed.length - items.length }
  }
  const rnd = mulberry32(hashString(`${exam.id}|${seed}`))
  const part = new Map(bank.topics.map((t) => [t.id, t.part] as const))
  const used = new Set<string>()
  const items: PaperItem[] = []
  const cap = new Map(bank.topics.map((t) => [t.id, t.maxPerPaper ?? Infinity] as const))
  const taken = new Map<string, number>()
  const room = (topic: string) => (cap.get(topic) ?? Infinity) - (taken.get(topic) ?? 0)
  let short = 0
  for (const g of exam.draw ?? []) {
    const pool = bank.questions.filter(
      (q) =>
        inMock(q) &&
        q.kind === g.kind &&
        !used.has(q.id) &&
        room(q.topic) > 0 &&
        (!g.topics?.length || g.topics.includes(q.topic)) &&
        (!g.lessons?.length || (q.lesson !== undefined && g.lessons.includes(q.lesson))) &&
        (!g.parts?.length || g.parts.includes(part.get(q.topic) ?? '')) &&
        (g.figure === undefined || !!q.figure === g.figure) &&
        (!g.levels?.length || g.levels.includes(q.level)),
    )
    let picked: BankQuestion[]
    if (g.byWeight) {
      const groups = new Map<string, BankQuestion[]>()
      for (const q of pool) groups.set(q.topic, [...(groups.get(q.topic) ?? []), q])
      const weight = new Map(bank.topics.map((t) => [t.id, t.weight] as const))
      const anyWeight = bank.topics.some((t) => typeof t.weight === 'number')
      const quotas = weightedQuotas(g.count, [...groups].map(([id, list]) => ({ id, weight: anyWeight ? (weight.get(id) ?? 0) : 1, available: Math.min(list.length, room(id)) })), g.rotate ? rnd : undefined)
      picked = []
      for (const [id, list] of groups) picked.push(...shuffled(list, rnd).slice(0, quotas.get(id) ?? 0))
      // topics without a weight give way, but the group is still filled when the weighted ones have run out;
      // a topic of weight 0 is never picked this way: it was never examined, only a quiz of its part asks it
      if (picked.length < g.count) {
        const have = new Set(picked.map((q) => q.id))
        const open = (q: BankQuestion) => !have.has(q.id) && !(anyWeight && weight.get(q.topic) === 0)
        const more = new Map<string, number>()
        for (const q of picked) more.set(q.topic, (more.get(q.topic) ?? 0) + 1)
        for (const q of shuffled(pool.filter(open), rnd)) {
          if (picked.length >= g.count) break
          if ((more.get(q.topic) ?? 0) >= room(q.topic)) continue
          more.set(q.topic, (more.get(q.topic) ?? 0) + 1)
          picked.push(q)
        }
      }
      picked = shuffled(picked, rnd)
    } else {
      const here = new Map<string, number>()
      picked = []
      for (const q of shuffled(pool, rnd)) {
        if (picked.length >= g.count) break
        if ((here.get(q.topic) ?? 0) >= room(q.topic)) continue
        here.set(q.topic, (here.get(q.topic) ?? 0) + 1)
        picked.push(q)
      }
    }
    short += g.count - picked.length
    for (const q of picked) {
      used.add(q.id)
      taken.set(q.topic, (taken.get(q.topic) ?? 0) + 1)
      items.push(item(q, g.points))
    }
  }
  return { examId: exam.id, seed, items: exam.mix ? shuffled(items, rnd) : items, short }
}

/** A paper of chosen questions (Retry wrong only): the same options order as in the attempt they come from. */
export function paperOf(bank: ExamBank, examId: string, seed: number, picks: { id: string; points: number }[]): Paper {
  const qs = byId(bank)
  const items = picks.filter((p) => qs.has(p.id)).map((p) => ({ id: p.id, points: p.points, order: optionOrder(qs.get(p.id)!, seed) }))
  return { examId, seed, items, short: picks.length - items.length }
}

/** An exam can be taken when its draw finds at least one question (a draw that finds none is hidden, see the page). */
export const examPlayable = (bank: ExamBank, exam: BankExam) => drawPaper(bank, exam, exam.seeds?.[0] ?? 1).items.length > 0

/** Where the exam list puts an exam: its own `part`, else the one part its questions come from, else "full". */
export function examPart(bank: ExamBank, exam: BankExam): string {
  if (exam.part) return exam.part
  const parts = new Set<string>()
  const topicPart = new Map(bank.topics.map((t) => [t.id, t.part ?? ''] as const))
  const qs = byId(bank)
  for (const it of drawPaper(bank, exam, exam.seeds?.[0] ?? 1).items) parts.add(topicPart.get(qs.get(it.id)!.topic) ?? '')
  return parts.size === 1 && [...parts][0] ? [...parts][0] : 'full'
}

// ------------------------------------------------------------------ scoring

/** mcq: the position shown (0 to 3); multi: the positions ticked (0 to 4); tf: true or false; 'skip': "I don't want to answer"; undefined: not answered. */
export type Answer = number | number[] | boolean | 'skip' | undefined

export interface ItemResult {
  id: string
  topic: string
  topics2?: string
  points: number
  earned: number
  /** `partial`: a multi that earned part of its points */
  state: 'right' | 'partial' | 'wrong' | 'skipped' | 'blank' | 'graded'
}

export interface TopicResult {
  topic: string
  earned: number
  max: number
  /** earned / max, 0 to 1 */
  share: number
}

export interface PaperResult {
  total: number
  max: number
  items: ItemResult[]
  /** worst first */
  topics: TopicResult[]
}

/**
 * The share of a "select all that apply" question that was earned: (right chosen - wrong chosen) / number of right, never
 * below 0. A position ticked twice counts once, a position the question does not have not at all.
 */
export function multiShare(q: BankQuestion, item: PaperItem, a: Answer): number {
  if (!Array.isArray(a)) return 0
  const right = q.options?.filter((o) => o.right).length ?? 0
  if (!right) return 0
  let got = 0
  for (const pos of new Set(a)) {
    const o = q.options?.[item.order[pos]]
    if (o) got += o.right ? 1 : -1
  }
  return Math.max(0, got / right)
}

/** Is the answer right (a multi: every right option and no other)? An mcq's answer is the position shown: the paper's `order` says which option that was. */
export function isRight(q: BankQuestion, item: PaperItem, a: Answer): boolean {
  if (q.kind === 'tf') return typeof a === 'boolean' && a === q.answer
  if (q.kind === 'multi') return Array.isArray(a) && multiShare(q, item, a) === 1
  if (q.kind === 'mcq' && typeof a === 'number') return q.options?.[item.order[a]]?.right === true
  return false
}

/**
 * Points of a paper. A wrong mcq / tf answer costs `penalty` of its points, "skip" and blank cost nothing; an essay counts
 * the rubric points the learner ticked (`ticks[id]` = indexes). The total can go below 0 with a penalty and is shown as is.
 */
export function scorePaper(bank: ExamBank, paper: Paper, answers: Record<string, Answer>, ticks: Record<string, number[]>, penalty = 0): PaperResult {
  const qs = byId(bank)
  const items: ItemResult[] = []
  for (const it of paper.items) {
    const q = qs.get(it.id)
    if (!q) continue
    const a = answers[it.id]
    let earned = 0
    let state: ItemResult['state']
    if (q.kind === 'essay') {
      const n = q.rubric?.length ?? 0
      const ticked = new Set((ticks[it.id] ?? []).filter((i) => i >= 0 && i < n)).size
      earned = n ? (it.points * ticked) / n : 0
      state = 'graded'
    } else if (a === undefined || (Array.isArray(a) && !a.length)) state = 'blank'
    else if (a === 'skip') state = 'skipped'
    else if (isRight(q, it, a)) {
      earned = it.points
      state = 'right'
    } else if (q.kind === 'multi') {
      // its own deduction is inside the share; the exam's penalty is for pick-one answers
      const share = multiShare(q, it, a)
      earned = it.points * share
      state = share > 0 ? 'partial' : 'wrong'
    } else {
      earned = -penalty * it.points
      state = 'wrong'
    }
    items.push({ id: it.id, topic: q.topic, topics2: q.topics2, points: it.points, earned, state })
  }
  const by = new Map<string, { earned: number; max: number }>()
  for (const r of items) {
    const t = by.get(r.topic) ?? { earned: 0, max: 0 }
    t.earned += r.earned
    t.max += r.points
    by.set(r.topic, t)
  }
  const topics = [...by].map(([topic, t]) => ({ topic, earned: t.earned, max: t.max, share: t.max ? t.earned / t.max : 0 })).sort((a, b) => a.share - b.share || a.topic.localeCompare(b.topic))
  return { total: round2(items.reduce((a, r) => a + r.earned, 0)), max: round2(items.reduce((a, r) => a + r.points, 0)), items, topics }
}

export const round2 = (n: number) => Math.round(n * 1000) / 1000

/** What the list keeps as the best score: never below 0, even when penalties took the total under it. */
export const bestScore = (total: number) => Math.max(0, total)

/** "12.5" or "12": a score to two decimals, without trailing zeros. */
export const showPoints = (n: number) => String(Math.round(n * 100) / 100)
