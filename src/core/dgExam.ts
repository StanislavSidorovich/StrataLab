// The mock exam of Data Governance (`#mock=dg`), in the official format: 90 minutes, 36 questions, a mark from 0 to 20.
//   Part A, Concepts in Context: 20 pick-one questions, 50% of the mark, balanced over the six sessions.
//   Part B, Composite Judgements: 8 "select all that apply", 30%.
//   Part C, Integrated Case: one case with 8 pick-one questions, 20%.
// A paper is a list of question ids with their points (the points of a paper add up to 20), so the attempt, the reload and
// the scoring are those of every other mock (src/core/examBank.ts). A short paper is about half of it. Pure.
import { hashString, inMock, mulberry32, round2, weightedQuotas, type BankExam, type BankQuestion, type ExamBank, type PaperResult } from './examBank'

export const DG_EXAM = 'dg-exam'
export const DG_SHORT_EXAM = 'dg-short'
export const DG_SCALE = 20

export type DgPart = 'A' | 'B' | 'C'
export const DG_PARTS: readonly DgPart[] = ['A', 'B', 'C']
export const DG_PART_NAMES: Record<DgPart, string> = { A: 'Concepts in Context', B: 'Composite Judgements', C: 'Integrated Case' }
export const DG_SHARES: Record<DgPart, number> = { A: 0.5, B: 0.3, C: 0.2 }

export const DG_FORMATS: Record<string, { title: string; minutes: number; count: Record<DgPart, number> }> = {
  [DG_EXAM]: { title: 'Exam format', minutes: 90, count: { A: 20, B: 8, C: 8 } },
  [DG_SHORT_EXAM]: { title: 'Short exam', minutes: 45, count: { A: 10, B: 4, C: 4 } },
}

/** The six sessions, one chapter each. */
export const DG_CHAPTER_TITLES = [
  'Foundations',
  'From Data to Value',
  'Governing Information and Technology',
  'COBIT 2019 and APO14',
  'From COBIT to DMM',
  'Data Governance Deep Dive',
] as const
export const DG_CHAPTER_NAMES: Record<string, string> = Object.fromEntries(DG_CHAPTER_TITLES.map((t, i) => [`ch${i + 1}`, `Chapter ${i + 1}: ${t}`]))

/** The part of the paper a question belongs to: a case question is C, a "select all" is B, a pick-one is A. */
export function dgPartOf(q: BankQuestion): DgPart | null {
  if (q.case) return q.kind === 'mcq' ? 'C' : null
  return q.kind === 'multi' ? 'B' : q.kind === 'mcq' ? 'A' : null
}

function shuffle<T>(list: readonly T[], rnd: () => number): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** `count` questions, the sessions sharing them equally; which session gets one more is the seed's choice. */
function balanced(bank: ExamBank, pool: readonly BankQuestion[], count: number, rnd: () => number): BankQuestion[] {
  const session = new Map(bank.topics.map((t) => [t.id, t.part ?? ''] as const))
  const groups = new Map<string, BankQuestion[]>()
  for (const q of pool) groups.set(session.get(q.topic) ?? '', [...(groups.get(session.get(q.topic) ?? '') ?? []), q])
  const quotas = weightedQuotas(count, [...groups].map(([id, list]) => ({ id, weight: 1, available: list.length })), rnd)
  return shuffle([...groups].flatMap(([id, list]) => shuffle(list, rnd).slice(0, quotas.get(id) ?? 0)), rnd)
}

/** The questions of each part of a paper. A part the bank cannot fill is shorter, or empty. */
function pick(bank: ExamBank, count: Record<DgPart, number>, seed: number): Record<DgPart, BankQuestion[]> {
  const rnd = mulberry32(hashString(`dg|${count.A}|${seed}`))
  const of = (p: DgPart) => bank.questions.filter((q) => inMock(q) && dgPartOf(q) === p)
  const cases = [...new Set(of('C').map((q) => q.case!))]
  // the case with enough questions first, then any: one case, its questions in the order of the file
  const full = cases.filter((c) => of('C').filter((q) => q.case === c).length >= count.C)
  const from = full.length ? full : cases
  const chosen = from.length ? from[Math.floor(rnd() * from.length)] : null
  return {
    A: balanced(bank, of('A'), count.A, rnd),
    B: balanced(bank, of('B'), count.B, rnd),
    C: of('C').filter((q) => q.case === chosen).slice(0, count.C),
  }
}

/** The points of one question of each part: the part's share of 20 over its questions. An empty part gives its share to the others. */
function pointsOf(drawn: Record<DgPart, BankQuestion[]>): Record<DgPart, number> {
  const present = DG_PARTS.filter((p) => drawn[p].length)
  const whole = present.reduce((s, p) => s + DG_SHARES[p], 0)
  return Object.fromEntries(DG_PARTS.map((p) => [p, drawn[p].length ? (DG_SCALE * DG_SHARES[p]) / whole / drawn[p].length : 0])) as Record<DgPart, number>
}

/** The exam an id and a seed stand for, or null for another id, another course or a bank with nothing to draw. */
export function dgExam(bank: ExamBank, examId: string, seed: number): BankExam | null {
  const format = Object.hasOwn(DG_FORMATS, examId) ? DG_FORMATS[examId] : null
  if (!format || bank.course !== 'dg') return null
  const drawn = pick(bank, format.count, seed)
  const points = pointsOf(drawn)
  const fixed = DG_PARTS.flatMap((p) => drawn[p].map((q) => q.id))
  if (!fixed.length) return null
  const pointsById = Object.fromEntries(DG_PARTS.flatMap((p) => drawn[p].map((q) => [q.id, points[p]])))
  return { id: examId, title: format.title, minutes: format.minutes, draw: [], fixed, pointsById }
}

export const dgSize = (id: string) => DG_PARTS.reduce((n, p) => n + DG_FORMATS[id].count[p], 0)

export interface DgScore {
  id: string
  earned: number
  max: number
  questions: number
}

/** The result split by part (A, B, C) and by session (ch1 to ch6); only what the paper holds. */
export function dgBreakdown(bank: ExamBank, result: PaperResult): { parts: DgScore[]; sessions: DgScore[] } {
  const qs = new Map(bank.questions.map((q) => [q.id, q] as const))
  const session = new Map(bank.topics.map((t) => [t.id, t.part ?? ''] as const))
  const sum = (key: (id: string) => string | null) => {
    const by = new Map<string, DgScore>()
    for (const r of result.items) {
      const id = key(r.id)
      if (!id) continue
      const s = by.get(id) ?? { id, earned: 0, max: 0, questions: 0 }
      s.earned += r.earned
      s.max += r.points
      s.questions++
      by.set(id, s)
    }
    return [...by.values()].map((s) => ({ ...s, earned: round2(s.earned), max: round2(s.max) })).sort((a, b) => a.id.localeCompare(b.id))
  }
  return { parts: sum((id) => (qs.get(id) ? dgPartOf(qs.get(id)!) : null)), sessions: sum((id) => session.get(qs.get(id)?.topic ?? '') || null) }
}
