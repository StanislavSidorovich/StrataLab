// The tests of the Data Mining course page (`#course=dm&test=…`): the end-of-chapter test, the end-of-topic test (only for a
// topic with enough questions) and "Test several chapters". Each is a seeded draw of the bank's auto-marked questions, spread
// over the topics, so the same address is the same test. Pure TypeScript; tests/dmTest.test.ts.
import { hashString, mulberry32, optionOrder, type BankQuestion, type ExamBank, type Paper } from './examBank'
import { courseParts, type CoursePart } from './dmCourse'

export const CHAPTER_COUNT = 10
/** A chapter with fewer questions than this has no test ("Questions coming"). */
export const CHAPTER_MIN = 5
/** A topic with fewer questions than this in the bank has no test of its own: its chapter's test covers it. */
export const TOPIC_MIN = 4
/** ...and of them at least this many must be markable (an essay is not asked). */
export const TOPIC_MIN_GRADABLE = 3
export const MIX_SIZES = [10, 20, 30] as const
export const MIX_DEFAULT = 20
/** The mock exam's scoring (dm-2026), used when the bank has no such exam: +0.667 right, a quarter of it off for wrong, nothing for blank. */
export const MOCK_POINTS = 0.666667
export const MOCK_PENALTY = 0.25

export type DmTestKind = 'chapter' | 'topic' | 'mix' | 'class'

/** Questions a test can mark by itself: pick-one and true/false. */
export const isGradable = (q: BankQuestion) => q.kind === 'tf' || (q.kind === 'mcq' && !!q.options && q.options.length >= 2 && q.options.length <= 4)

export interface DmTest {
  kind: DmTestKind
  /** the same for the same questions: key of the saved run */
  key: string
  /** key of the best score: the seed does not count */
  bestKey: string
  title: string
  paper: Paper
  /** points of a right answer and the share of them a wrong one costs */
  points: number
  penalty: number
  /** the chapters the questions come from */
  parts: string[]
  topic: string | null
  /** said on the page when there are fewer questions than asked for */
  note: string | null
  /** where the result's "back" and "Another set" go, when not the usual (the class test, src/core/dmClass.ts) */
  back?: { href: string; label: string }
  another?: string
}

const topicsOfPart = (bank: ExamBank, part: string) => bank.topics.filter((t) => (t.part ?? 'other') === part).map((t) => t.id)

/** The chapter (bank part) of a topic. */
export const partOfTopic = (bank: ExamBank, topic: string): string | null => {
  const t = bank.topics.find((x) => x.id === topic)
  return t ? (t.part ?? 'other') : null
}

export const gradableIn = (bank: ExamBank, topics: readonly string[], mcqOnly = false) => bank.questions.filter((q) => topics.includes(q.topic) && isGradable(q) && (!mcqOnly || q.kind === 'mcq'))

export const chapterHasTest = (bank: ExamBank, part: string) => gradableIn(bank, topicsOfPart(bank, part)).length >= CHAPTER_MIN
export const topicHasTest = (bank: ExamBank, topic: string) => bank.questions.filter((q) => q.topic === topic).length >= TOPIC_MIN && gradableIn(bank, [topic]).length >= TOPIC_MIN_GRADABLE

function shuffle<T>(list: readonly T[], rnd: () => number): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** `count` questions of a pool, one topic after another (topics and questions shuffled), so a test covers as many topics as it can. No question twice. */
export function spreadDraw(pool: readonly BankQuestion[], count: number, rnd: () => number): BankQuestion[] {
  const by = new Map<string, BankQuestion[]>()
  const seen = new Set<string>()
  for (const q of pool) {
    if (seen.has(q.id)) continue
    seen.add(q.id)
    by.set(q.topic, [...(by.get(q.topic) ?? []), q])
  }
  const lists = shuffle([...by.values()], rnd).map((l) => shuffle(l, rnd))
  const out: BankQuestion[] = []
  for (let round = 0; out.length < count && lists.some((l) => l.length > round); round++) {
    for (const l of lists) {
      if (out.length >= count) break
      if (l[round]) out.push(l[round])
    }
  }
  return shuffle(out, rnd)
}

export interface DmTestSpec {
  /** a chapter id, a topic id, or `mix` */
  test: string
  /** the chapters of a `mix` */
  parts?: string[]
  /** the size of a `mix` */
  n?: number | null
  seed?: number | null
}

export const paperFrom = (examId: string, seed: number, qs: BankQuestion[], points: number): Paper => ({ examId, seed, items: qs.map((q) => ({ id: q.id, points, order: optionOrder(q, seed) })), short: 0 })

/** The test of an address, or null: an unknown chapter or topic, one with too few questions, or a mix of no chapter. */
export function buildTest(bank: ExamBank, spec: DmTestSpec, cards: Parameters<typeof courseParts>[1] = [], cardTopic: Record<string, string> = {}): DmTest | null {
  const seed = spec.seed && spec.seed > 0 ? spec.seed : 1
  const chapters: CoursePart[] = courseParts(bank, cards, cardTopic)
  const draw = (examId: string, pool: BankQuestion[], count: number, points: number) => paperFrom(examId, seed, spreadDraw(pool, count, mulberry32(hashString(`${examId}|${seed}`))), points)
  const short = (have: number, want: number) => (have < want ? `Only ${have} questions here so far (${want} are planned).` : null)

  if (spec.test === 'mix') {
    const parts = chapters.map((c) => c.id).filter((id) => spec.parts?.includes(id))
    if (!parts.length) return null
    const n = (MIX_SIZES as readonly number[]).includes(spec.n ?? 0) ? spec.n! : MIX_DEFAULT
    // the mock exam is pick-one only, so is a mix of chapters; its scoring is the mock's
    const pool = gradableIn(bank, parts.flatMap((p) => topicsOfPart(bank, p)), true)
    if (!pool.length) return null
    const mock = bank.exams.find((e) => e.id === 'dm-2026')
    const points = mock?.draw?.[0]?.points ?? MOCK_POINTS
    const examId = `dm-mix-${parts.join('-')}-${n}`
    const paper = draw(examId, pool, n, points)
    return { kind: 'mix', key: `${examId}-${seed}`, bestKey: examId, title: `Test: ${parts.length} chapter${parts.length === 1 ? '' : 's'}, ${paper.items.length} questions`, paper, points, penalty: mock?.penalty ?? MOCK_PENALTY, parts, topic: null, note: pool.length < n ? `Only ${pool.length} pick-one questions in the chapters chosen, so the test has ${pool.length}.` : null }
  }

  const chapter = chapters.find((c) => c.id === spec.test)
  if (chapter) {
    const pool = gradableIn(bank, topicsOfPart(bank, chapter.id))
    if (pool.length < CHAPTER_MIN) return null
    const examId = `dm-chapter-${chapter.id}`
    const paper = draw(examId, pool, CHAPTER_COUNT, 1)
    return { kind: 'chapter', key: `${examId}-${seed}`, bestKey: examId, title: `Chapter test: ${chapter.name}`, paper, points: 1, penalty: 0, parts: [chapter.id], topic: null, note: short(pool.length, CHAPTER_COUNT) }
  }

  const topic = chapters.flatMap((c) => c.topics.map((t) => ({ ...t, part: c.id }))).find((t) => t.topic.id === spec.test)
  if (!topic) return null
  if (!topicHasTest(bank, topic.topic.id)) return null
  const pool = gradableIn(bank, [topic.topic.id])
  const examId = `dm-topic-${topic.topic.id}`
  return { kind: 'topic', key: `${examId}-${seed}`, bestKey: examId, title: `Topic test: ${topic.title}`, paper: draw(examId, pool, CHAPTER_COUNT, 1), points: 1, penalty: 0, parts: [topic.part], topic: topic.topic.id, note: null }
}

// ------------------------------------------------------------------ best scores

export const DM_BESTS_KEY = 'stratalab.dm-tests'

export interface DmBest {
  score: number
  max: number
}

/** What was saved, defensively: entries that are not a score out of a positive maximum are dropped. */
export function parseTestBests(raw: string | null | undefined): Record<string, DmBest> {
  if (!raw) return {}
  try {
    const v: unknown = JSON.parse(raw)
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    const out: Record<string, DmBest> = {}
    for (const [k, b] of Object.entries(v as Record<string, Partial<DmBest> | null>)) {
      if (b && typeof b.score === 'number' && typeof b.max === 'number' && Number.isFinite(b.score) && b.max > 0) out[k] = { score: b.score, max: b.max }
    }
    return out
  } catch {
    return {}
  }
}

/** One entry per test, by its share of the points: finishing again never adds a row and never lowers the best. */
export function betterBest(all: Record<string, DmBest>, key: string, score: number, max: number): Record<string, DmBest> {
  if (!(max > 0)) return all
  const next = { score: Math.max(0, score), max }
  const was = all[key]
  return was && was.score / was.max >= next.score / next.max ? all : { ...all, [key]: next }
}
