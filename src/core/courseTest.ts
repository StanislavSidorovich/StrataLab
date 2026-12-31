// The short tests of the courses that share the theory page (BPM and Data Governance): a test after each chapter, a test per
// topic, "Repeat my mistakes" and "My mistakes" (`#course=dg&test=ch2`, `&test=<topic id>`, `&tests=1`, `&mistakes=1`).
// What belongs where comes from the bank: a topic's `part` is its chapter. Questions about a case are only asked by the mock
// exam (and come back in "My mistakes", with their case). Pure TypeScript; tests/courseTest.test.ts.
import { hashString, isRight, mulberry32, multiShare, optionOrder, type Answer, type BankQuestion, type ExamBank, type PaperItem } from './examBank'
import { spreadDraw } from './dmTest'
import { isRight as solved, type DmProgress } from './dmProgress'

export const TEST_SIZE = 10

export type TheoryCourse = 'bpm' | 'dg' | 'bi'

export const isTheoryCourse = (course: string): course is TheoryCourse => course === 'bpm' || course === 'dg' || course === 'bi'

/**
 * One small table per course: the pages of "Theory in short" that are a part of a bank chapter. A page that is not listed is
 * the chapter of the same id (and a page with no chapter in the bank, the DG "Exam sprint", has no test).
 */
export const THEORY_PART: Record<TheoryCourse, Record<string, string>> = {
  bpm: { ch3a: 'ch3', ch3b: 'ch3', ch6a: 'ch6', ch6b: 'ch6' },
  dg: {},
  bi: {},
}

export const partOfPage = (course: TheoryCourse, page: string) => THEORY_PART[course][page] ?? page

export interface TestChapter {
  /** the bank part: `ch3` */
  id: string
  /** "3" */
  num: string
  title: string
  /** the theory page the chapter starts on */
  page: string
  topics: { id: string; title: string; ids: string[] }[]
}

/** A question a chapter or topic test can ask: marked by itself and not about a case. */
export const testable = (q: BankQuestion) => !q.case && (q.kind === 'mcq' || q.kind === 'multi' || q.kind === 'tf')

/** The course's chapters in the order of its theory pages, with the bank's topics in each. A chapter the bank lacks is left out. */
export function testChapters(course: TheoryCourse, pages: readonly { id: string; title: string }[], bank: ExamBank): TestChapter[] {
  const out: TestChapter[] = []
  for (const p of pages) {
    const id = partOfPage(course, p.id)
    if (out.some((c) => c.id === id)) continue
    const topics = bank.topics.filter((t) => t.part === id).map((t) => ({ id: t.id, title: t.title, ids: bank.questions.filter((q) => q.topic === t.id && testable(q)).map((q) => q.id) }))
    if (!topics.length) continue
    // "BPMN, part 1" is the chapter "BPMN"
    out.push({ id, num: id.replace(/^ch/, ''), title: p.title.replace(/[,:]?\s*\(?part \d\)?$/i, ''), page: p.id, topics })
  }
  return out
}

/** The theory page of the chapter after this one; null after the last. */
export function nextChapterPage(chapters: readonly TestChapter[], id: string): TestChapter | null {
  const i = chapters.findIndex((c) => c.id === id)
  return i < 0 ? null : (chapters[i + 1] ?? null)
}

/** Never seen or answered wrong: what a test asks first. */
export const isDue = (p: DmProgress, id: string) => !solved(p[id])

export function shuffle<T>(list: readonly T[], rnd: () => number): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Up to `size` question ids of the pool: the due ones first (spread over the topics), then ones already right. */
export function drawTest(pool: readonly BankQuestion[], progress: DmProgress, seed: number, size = TEST_SIZE): string[] {
  const rnd = mulberry32(hashString(`course-test|${seed}`))
  const due = spreadDraw(pool.filter((q) => isDue(progress, q.id)), size, rnd)
  const rest = spreadDraw(pool.filter((q) => !isDue(progress, q.id)), size - due.length, rnd)
  return shuffle([...due, ...rest], rnd).map((q) => q.id)
}

export interface TestSpec {
  /** null for "My mistakes" */
  kind: 'chapter' | 'topic' | 'mistakes'
  id: string
  title: string
  /** the chapter the test belongs to; null for "My mistakes" */
  chapter: TestChapter | null
  /** the questions it can draw from */
  pool: BankQuestion[]
}

/** The test of an address, or null: no such chapter or topic. A topic with no question has an empty pool. */
export function testOf(bank: ExamBank, chapters: readonly TestChapter[], id: string): TestSpec | null {
  const byIds = (ids: readonly string[]) => bank.questions.filter((q) => ids.includes(q.id))
  const chapter = chapters.find((c) => c.id === id)
  if (chapter) return { kind: 'chapter', id, title: `Chapter ${chapter.num} test: ${chapter.title}`, chapter, pool: byIds(chapter.topics.flatMap((t) => t.ids)) }
  for (const c of chapters) {
    const t = c.topics.find((x) => x.id === id)
    if (t) return { kind: 'topic', id, title: `Topic test: ${t.title}`, chapter: c, pool: byIds(t.ids) }
  }
  return null
}

/** The course's topics for "My mistakes", case questions included. */
export const mistakeTopics = (bank: ExamBank) => bank.topics.map((t) => ({ ids: bank.questions.filter((q) => q.topic === t.id).map((q) => q.id) }))

export interface Tally {
  total: number
  right: number
  wrong: number
  fresh: number
}

export function tally(ids: readonly string[], p: DmProgress): Tally {
  const right = ids.filter((id) => solved(p[id])).length
  const wrong = ids.filter((id) => p[id] === 'w').length
  return { total: ids.length, right, wrong, fresh: ids.length - right - wrong }
}

// ------------------------------------------------------------------ a run

export interface CourseRun {
  ids: string[]
  seed: number
  index: number
  /** positions as shown (mcq: a number, multi: numbers) or true / false */
  answers: Record<string, Answer>
  checked: Record<string, true>
  done: boolean
}

export const newRun = (ids: string[], seed: number): CourseRun => ({ ids, seed, index: 0, answers: {}, checked: {}, done: false })

export const itemOf = (q: BankQuestion, seed: number): PaperItem => ({ id: q.id, points: 1, order: optionOrder(q, seed) })

/** The share of the question's one point: the mock exam's rule for "select all that apply", else right or nothing. */
export function shareOf(q: BankQuestion, item: PaperItem, a: Answer | undefined): number {
  if (a === undefined) return 0
  return q.kind === 'multi' ? multiShare(q, item, a) : isRight(q, item, a) ? 1 : 0
}

export const hasAnswer = (a: Answer | undefined) => a !== undefined && !(Array.isArray(a) && !a.length)

/** Checked questions not fully right, in the run's order. */
export function missedIn(bank: ExamBank, run: CourseRun): string[] {
  return run.ids.filter((id) => {
    const q = bank.questions.find((x) => x.id === id)
    return !!q && shareOf(q, itemOf(q, run.seed), run.answers[id]) < 1
  })
}

export const scoreOf = (bank: ExamBank, run: CourseRun) =>
  run.ids.reduce((n, id) => {
    const q = bank.questions.find((x) => x.id === id)
    return q ? n + shareOf(q, itemOf(q, run.seed), run.answers[id]) : n
  }, 0)

/**
 * A saved run against the bank as it is now: ids it no longer has are dropped, so is anything that is not the shape of a run.
 * Null when nothing of it is left.
 */
export function parseRun(raw: string | null | undefined, bank: ExamBank): CourseRun | null {
  try {
    const v = JSON.parse(raw ?? '') as Partial<CourseRun> | null
    if (!v || !Array.isArray(v.ids) || typeof v.seed !== 'number') return null
    const known = new Set(bank.questions.map((q) => q.id))
    const ids = [...new Set(v.ids)].filter((id): id is string => typeof id === 'string' && known.has(id))
    if (!ids.length) return null
    const obj = <T,>(o: unknown) => (o && typeof o === 'object' && !Array.isArray(o) ? (o as Record<string, T>) : {})
    const at = Number.isInteger(v.index) && v.index! >= 0 ? v.index! : 0
    return { ids, seed: v.seed, index: Math.min(at, ids.length - 1), answers: obj<Answer>(v.answers), checked: obj<true>(v.checked), done: v.done === true }
  } catch {
    return null
  }
}
