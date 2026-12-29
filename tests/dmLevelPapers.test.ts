// The two exam-format papers of the Data Mining mock: "Exam level" (past exams' difficulty) and "Harder than the exam" (dm-2026),
// and the `levels` filter of a draw group that makes the first one.
import { describe, expect, it } from 'vitest'
import { checkBank, drawPaper, type BankQuestion, type ExamBank } from '../src/core/examBank'
import { DM_EXAM_LEVEL, DM_REAL_EXAM, dmLevelNote } from '../src/core/mockPreset'
import { loadPublicBank } from '../src/data/examBanks'

const dm = (await loadPublicBank('dm'))!
const byId = new Map(dm.questions.map((q) => [q.id, q]))
const exam = dm.exams.find((e) => e.id === DM_EXAM_LEVEL)!

describe('Exam level paper', () => {
  it('is in the bank, in the real format', () => {
    expect(exam).toBeTruthy()
    expect(exam.minutes).toBe(45)
    expect(exam.penalty).toBe(0.25)
    expect(exam.skip).toBe(true)
    expect(exam.mix).toBe(true)
  })
  it('over 200 seeds: 30 different pick-one questions, at most 4 Exam+, about half Basic and half Core, 7 with a figure', () => {
    const exams = new Set<number>()
    for (let seed = 1; seed <= 200; seed++) {
      const p = drawPaper(dm, exam, seed)
      expect(p.short).toBe(0)
      const qs = p.items.map((i) => byId.get(i.id)!)
      expect(qs).toHaveLength(30)
      expect(new Set(qs.map((x) => x.id)).size).toBe(30)
      expect(qs.every((x) => x.kind === 'mcq')).toBe(true)
      const n = (l: string) => qs.filter((x) => x.level === l).length
      expect(n('exam')).toBeLessThanOrEqual(4)
      expect(n('basic')).toBe(13)
      expect(n('core')).toBe(13)
      expect(qs.filter((x) => x.figure)).toHaveLength(7)
      exams.add(n('exam'))
    }
    expect([...exams]).toEqual([4])
  })
  it('the same seed gives the same paper, another seed another one', () => {
    const ids = (s: number) => drawPaper(dm, exam, s).items.map((i) => i.id).join()
    expect(ids(5)).toBe(ids(5))
    expect(ids(5)).not.toBe(ids(6))
  })
  it('the harder paper keeps its id and draw', () => {
    const hard = dm.exams.find((e) => e.id === DM_REAL_EXAM)!
    expect(DM_REAL_EXAM).toBe('dm-2026')
    expect(hard.draw.map((g) => [g.count, g.figure])).toEqual([[1, false], [22, false], [7, true]])
    expect(hard.draw.every((g) => !g.levels)).toBe(true)
  })
  it('has a line for each paper and none for others', () => {
    expect(dmLevelNote(DM_EXAM_LEVEL)).toMatch(/Similar difficulty/)
    expect(dmLevelNote(DM_REAL_EXAM)).toMatch(/harder than past exams/)
    expect(dmLevelNote('dm-full')).toBeNull()
  })
})

describe('levels filter of a draw group', () => {
  const mcq = (id: string, level: BankQuestion['level']): BankQuestion => ({
    id, topic: 't', kind: 'mcq', level, stem: `Question ${id}?`,
    options: [0, 1, 2, 3].map((i) => ({ text: `option ${i} of ${id}`, why: `why ${i}`, ...(i === 0 ? { right: true } : {}) })),
    why: 'The idea.', source: 'own', sourceRef: 'slide 1',
  })
  const bank = (qs: BankQuestion[], levels: unknown, count = 3): ExamBank => ({
    format: 'quaera-exam-bank', version: 1, course: 'dm', title: 'T', topics: [{ id: 't', title: 'T', part: 'p', weight: 1 }], questions: qs,
    exams: [{ id: 'x', title: 'X', draw: [{ kind: 'mcq', count, points: 1, levels: levels as never }], seeds: [1] }],
  })
  const qs = [...['a', 'b', 'c', 'd'].map((i) => mcq(`b${i}`, 'basic')), ...['a', 'b'].map((i) => mcq(`e${i}`, 'exam'))]
  it('draws only the levels named', () => {
    const b = bank(qs, ['basic'])
    for (let s = 1; s <= 10; s++) expect(drawPaper(b, b.exams[0], s).items.every((i) => i.id.startsWith('b'))).toBe(true)
  })
  it('the checker refuses an unknown level and an empty list', () => {
    expect(checkBank(bank(qs, ['hard']), true).errors.join(' ')).toMatch(/levels must be/)
    expect(checkBank(bank(qs, []), true).errors.join(' ')).toMatch(/levels must be/)
  })
  it('the checker says which group lacks questions of a level', () => {
    const msg = checkBank(bank(qs, ['exam'], 3), true).errors.join(' ')
    expect(msg).toMatch(/draw\[0\] asks for 3 mcq questions of level exam, but the bank has only 2/)
  })
  it('accepts a bank that holds enough', () => expect(checkBank(bank(qs, ['basic', 'exam'], 3), true).errors).toEqual([]))
})
