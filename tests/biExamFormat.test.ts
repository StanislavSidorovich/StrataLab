// The Business Intelligence exam format (10 multiple choice for 9 points, a lecture question for 5, 2 or 3 practical ones
// for 6), each section alone, the open bank that goes public, its import, and the links.
import { describe, expect, it } from 'vitest'
import { biExam, biOpenCount, unmarkedNumbers, BI_FORMAT_EXAM, BI_LECTURE_EXAM, BI_PICK_EXAM, BI_PRACTICE_EXAM } from '../src/core/biExamFormat'
import { biOpenErrors, toBiOpenBank, type BiOpenSource } from '../src/core/biOpenImport'
import { checkBank, drawPaper, scorePaper, type ExamBank } from '../src/core/examBank'
import { testable } from '../src/core/courseTest'
import { formatTotal } from '../src/core/dbmsExamFormat'
import { mockFromHash, mockHash } from '../src/core/mockLink'
import { answerLines, stemBlocks } from '../src/core/stemBlocks'
import { parseChoice, presetExam } from '../src/core/mockPreset'
import { loadPublicBank } from '../src/data/examBanks'
import openFile from '../src/data/examBanks/bi-open.bank.json'
import picks from '../src/data/examBanks/bi.bank.json'

const open = openFile as unknown as ExamBank
const bi = picks as unknown as ExamBank
const bank = (await loadPublicBank('bi'))!
const q = new Map(bank.questions.map((x) => [x.id, x]))
const paperOf = (id: string, seed: number, n?: number) => drawPaper(bank, biExam(bank, id, seed, n)!, seed)
const total = (items: { points: number }[]) => items.reduce((a, i) => a + i.points, 0)

describe('the open bank that goes public', () => {
  it('passes the checker with the pick-one bank beside it', () => {
    expect(checkBank(open, true, [bi]).errors).toEqual([])
  })
  it('has our ids, a part, a chapter of that part, 4 to 6 rubric lines and no source note', () => {
    for (const x of open.questions) {
      expect(x.id).toMatch(/^bi-open-\d{3}$/)
      expect(x.kind, x.id).toBe('essay')
      expect(['lecture', 'practice'], x.id).toContain(x.part)
      expect(x.part === 'lecture' ? [1, 2, 3, 4] : [5, 6, 7], x.id).toContain(x.lesson)
      expect(x.rubric!.length, x.id).toBeGreaterThanOrEqual(4)
      expect(x.rubric!.length, x.id).toBeLessThanOrEqual(6)
      expect(x.sourceRef, x.id).toBe(`Chapter ${x.lesson}`)
    }
  })
  it('names nothing of the course and has no long dash', () => {
    const all = JSON.stringify(open)
    expect(all).not.toMatch(/imsales/i)
    expect(all).not.toContain('\u2014')
  })
  it('has 12 lecture and 26 practical questions, no placeholder and no note of the authors', () => {
    const count = (p: string) => open.questions.filter((x) => x.part === p).length
    expect(count('lecture')).toBe(12)
    expect(count('practice')).toBe(26)
    expect(JSON.stringify(open)).not.toMatch(/PLACEHOLDER|doubts/)
  })
  it('shows every stem in its own order, with each table whole', () => {
    for (const x of open.questions) {
      const blocks = stemBlocks(x.stem)
      for (const b of blocks) {
        if ('text' in b) expect(b.text, x.id).not.toMatch(/```|^\|/m)
        if ('table' in b) for (const r of b.table.rows) expect(r, x.id).toHaveLength(b.table.columns.length)
      }
    }
    expect(stemBlocks('a\n\n| x |\n|---|\n| 1 |\n\n(a) b')).toEqual([{ text: 'a' }, { table: { columns: ['x'], rows: [['1']] } }, { text: '(a) b' }])
    expect(answerLines('(a) One. (b) Two (see (a) here).')).toBe('(a) One.\n(b) Two (see (a) here).')
  })
  it('merges without changing the topics or the pick-one questions', () => {
    expect(bank.title).toBe(bi.title)
    expect(bank.topics).toEqual(bi.topics)
    expect(bank.questions.filter((x) => x.kind !== 'essay')).toEqual(bi.questions)
    for (const x of open.questions) expect(testable(x)).toBe(false)
    expect(presetExam(bank, 'preset-standard', 7)).toEqual(presetExam(bi, 'preset-standard', 7))
  })
})

describe('the paper', () => {
  it('is 20 points: 10 multiple choice, a lecture question, 3 practical ones of different chapters', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const p = paperOf(BI_FORMAT_EXAM, seed)
      const picked = p.items.map((i) => q.get(i.id)!)
      expect(picked.filter((x) => x.kind !== 'essay')).toHaveLength(10)
      expect(picked.filter((x) => x.kind === 'multi')).toHaveLength(2)
      expect(picked.filter((x) => x.part === 'lecture')).toHaveLength(1)
      expect(new Set(picked.filter((x) => x.part === 'practice').map((x) => x.lesson)).size).toBe(3)
      expect(p.items.slice(0, 10).every((i) => i.points === 0.9)).toBe(true)
      expect(total(p.items)).toBeCloseTo(20, 6)
      expect(new Set(p.items.map((i) => i.id)).size).toBe(p.items.length)
    }
  })
  it('takes 2 practical questions of 3 points when asked; anything else is 3', () => {
    const p = paperOf(BI_FORMAT_EXAM, 5, 2)
    const pr = p.items.filter((i) => q.get(i.id)!.part === 'practice')
    expect(pr.map((i) => i.points)).toEqual([3, 3])
    expect(total(p.items)).toBeCloseTo(20, 6)
    expect([undefined, 1, 2, 3, 4, '2'].map(biOpenCount)).toEqual([3, 3, 2, 3, 3, 2])
  })
  it('is the same for a seed and has no clock of its own', () => {
    expect(paperOf(BI_FORMAT_EXAM, 9)).toEqual(paperOf(BI_FORMAT_EXAM, 9))
    expect(biExam(bank, BI_FORMAT_EXAM, 9)!.minutes).toBe(0)
  })
  it('gives each section alone its own points', () => {
    expect(total(paperOf(BI_PICK_EXAM, 3).items)).toBeCloseTo(9, 6)
    expect(paperOf(BI_LECTURE_EXAM, 3).items).toHaveLength(1)
    expect(total(paperOf(BI_LECTURE_EXAM, 3).items)).toBe(5)
    expect(paperOf(BI_PRACTICE_EXAM, 3).items).toHaveLength(3)
    expect(total(paperOf(BI_PRACTICE_EXAM, 3, 2).items)).toBe(6)
  })
  it('is null for another course or id', () => {
    expect(biExam(bank, 'preset-exam', 1)).toBeNull()
    expect(biExam({ ...bank, course: 'dg' }, BI_FORMAT_EXAM, 1)).toBeNull()
  })
  it('counts an empty answer as 0 and asks to mark only the written ones', () => {
    const p = paperOf(BI_FORMAT_EXAM, 4)
    const essays = p.items.filter((i) => q.get(i.id)!.kind === 'essay').map((i) => i.id)
    const written = { [essays[0]]: 'my answer', [essays[1]]: '   ' }
    const kind = (id: string) => q.get(id)?.kind
    expect(unmarkedNumbers(p.items, kind, written, {})).toEqual([11])
    expect(unmarkedNumbers(p.items, kind, written, { [essays[0]]: [] })).toEqual([])
    const t = formatTotal(scorePaper(bank, p, {}, {}), kind)
    expect(t).toMatchObject({ mcqMax: 9, openMax: 11, max: 20, total: 0 })
  })
})

describe('links and choices', () => {
  it('keeps the count and the timer in the address', () => {
    expect(mockHash({ course: 'bi', exam: BI_FORMAT_EXAM, seed: 5, open: 2, timed: true })).toBe('#mock=bi&exam=bi-exam-format&seed=5&timer=on&open=2')
    expect(mockHash({ course: 'bi', exam: BI_FORMAT_EXAM, seed: 5, open: 3 })).toBe('#mock=bi&exam=bi-exam-format&seed=5')
    expect(mockFromHash('#mock=bi&exam=bi-exam-practice&seed=5&open=2&timer=on')).toMatchObject({ open: 2, timed: true })
    expect(mockFromHash('#mock=bi&exam=bi-exam-format&seed=5')!.timed).toBeUndefined()
  })
  it('keeps the timer off unless it was switched on', () => {
    expect(parseChoice(null).examTimer).toBeUndefined()
    expect(parseChoice('{"examTimer":true,"open":2}')).toMatchObject({ examTimer: true, open: 2 })
  })
})

describe('the import', () => {
  const source: BiOpenSource = {
    questions: [{ id: 'bi-open-001', part: 'lecture', chapter: 'ch3', topic: 'bi-grain-and-keys', kind: 'essay', level: 'exam+', stem: 'A gym chain keeps one row a visit.\n\n| visit | member |\n|---|---|\n| 1 | 7 |\n\n(a) Name the grain.', modelAnswer: 'One row a visit.', rubric: ['a', 'b', 'c', 'd'], source: 'own', sourceRef: 'some-file.txt p. 4' }],
  }
  it('changes only the shape and drops the source note', () => {
    const out = toBiOpenBank(source, bi)
    expect(out.questions[0]).toMatchObject({ level: 'exam', lesson: 3, part: 'lecture', sourceRef: 'Chapter 3', stem: source.questions[0].stem })
    expect(JSON.stringify(out)).not.toContain('some-file')
    expect(out.topics).toEqual(bi.topics)
  })
  it('lists every problem at once', () => {
    const bad = { ...source.questions[0], part: 'practice', topic: 'nope', rubric: ['a'], stem: 'IMSALES \u2014 x' }
    const errors = biOpenErrors({ questions: [bad, bad] }, new Set(bi.topics.map((t) => t.id))).join(' ')
    for (const words of ['duplicate', 'chapter 5, 6, 7', 'unknown topic', '4 to 6', 'em dash', 'forbidden name']) expect(errors).toContain(words)
  })
})
