// The Business Intelligence "Exam format" mock: 20 points in three independent sections. Multiple choice (10 questions,
// 0.9 points each), one open question on the lectures (5) and 2 or 3 open questions on practical work (6 in total, split
// evenly). The sections and points are approximate: the date, the length and the real number of questions are not known.
// Each section can be taken alone. The open questions are in src/data/examBanks/bi-open.bank.json (`part`: lecture or
// practice); the learner grades them, as on the DBMS exam format (src/core/dbmsExamFormat.ts). Pure TypeScript;
// tests/biExamFormat.test.ts.
import { hashString, inMock, mulberry32, round2, type BankExam, type BankQuestion, type ExamBank } from './examBank'
import { drawPreset } from './mockPreset'

export const BI_FORMAT_EXAM = 'bi-exam-format'
export const BI_PICK_EXAM = 'bi-exam-pick'
export const BI_LECTURE_EXAM = 'bi-exam-lecture'
export const BI_PRACTICE_EXAM = 'bi-exam-practice'

export const BI_SECTION_TITLES: Record<string, string> = {
  [BI_FORMAT_EXAM]: 'Exam format',
  [BI_PICK_EXAM]: 'Multiple choice only',
  [BI_LECTURE_EXAM]: 'Lecture question only',
  [BI_PRACTICE_EXAM]: 'Practical questions only',
}

export const BI_PICK = { count: 10, points: 9 }
export const BI_LECTURE_POINTS = 5
export const BI_PRACTICE_POINTS = 6
/** The optional timer, our own pace guess (about 1.5 minutes a pick, 12 for the lecture question, 8 a practical one). Off unless asked for. */
export const BI_TIMER_MINUTES = 50

export const BI_FORMAT_NOTE = 'The sections and points are approximate, and the real number of questions may differ.'

export const BI_OPEN_COUNTS = [2, 3] as const
export type BiOpenCount = (typeof BI_OPEN_COUNTS)[number]
/** How many practical questions: 2 or 3, anything else (nothing, an old value) is 3. */
export const biOpenCount = (v: unknown): BiOpenCount => (Number(v) === 2 ? 2 : 3)

function shuffled<T>(list: readonly T[], rnd: () => number): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const openOf = (bank: ExamBank, part: NonNullable<BankQuestion['part']>) => bank.questions.filter((q) => q.kind === 'essay' && q.part === part && inMock(q))

/** `n` practical questions, one chapter after another, so that they come from different chapters. */
function practical(bank: ExamBank, n: number, rnd: () => number): BankQuestion[] {
  const byChapter = new Map<number, BankQuestion[]>()
  for (const q of shuffled(openOf(bank, 'practice'), rnd)) byChapter.set(q.lesson ?? 0, [...(byChapter.get(q.lesson ?? 0) ?? []), q])
  const queues = shuffled([...byChapter.values()], rnd)
  const out: BankQuestion[] = []
  for (let round = 0; out.length < n && queues.some((x) => round < x.length); round++) for (const x of queues) if (out.length < n && round < x.length) out.push(x[round])
  return out.sort((a, b) => (a.lesson ?? 0) - (b.lesson ?? 0))
}

/**
 * The paper of an exam-format id for a seed: the questions and their points. The same seed and count give the same paper.
 * Null for another id, for another course, or when the bank has nothing for it.
 */
export function biExam(bank: ExamBank, examId: string, seed: number, open?: number): BankExam | null {
  if (bank.course !== 'bi' || !Object.hasOwn(BI_SECTION_TITLES, examId)) return null
  const whole = examId === BI_FORMAT_EXAM
  const rnd = mulberry32(hashString(`bi-open|${seed}`))
  const fixed: string[] = []
  const pointsById: Record<string, number> = {}
  const add = (id: string, points: number) => {
    fixed.push(id)
    pointsById[id] = points
  }
  if (whole || examId === BI_PICK_EXAM) {
    const picks = drawPreset(bank, 'standard', null, seed, BI_PICK.count)
    for (const id of picks) add(id, round2(BI_PICK.points / BI_PICK.count))
  }
  const lecture = shuffled(openOf(bank, 'lecture'), rnd)[0]
  if (lecture && (whole || examId === BI_LECTURE_EXAM)) add(lecture.id, BI_LECTURE_POINTS)
  if (whole || examId === BI_PRACTICE_EXAM) {
    const n = biOpenCount(open)
    const list = practical(bank, n, rnd)
    for (const q of list) add(q.id, round2(BI_PRACTICE_POINTS / list.length))
  }
  return fixed.length ? { id: examId, title: BI_SECTION_TITLES[examId], minutes: 0, draw: [], fixed, pointsById } : null
}

/** The numbers (from 1) of the open questions with an answer the learner has not marked yet: until none, the total is not final. */
export function unmarkedNumbers(items: readonly { id: string }[], kindOf: (id: string) => string | undefined, essays: Record<string, string>, ticks: Record<string, number[]>): number[] {
  return items.flatMap((it, i) => (kindOf(it.id) === 'essay' && essays[it.id]?.trim() && ticks[it.id] === undefined ? [i + 1] : []))
}
