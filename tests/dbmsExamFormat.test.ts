// The DBMS exam format (10 pick-one + 3 open, 90 minutes, 20 points): the bank loads, the paper is the same for a seed,
// the three open questions come one from each lecture group, views and cursors stay out until the constant says otherwise,
// the total is out of 20, and the text for a chatbot has what a checker needs.
import { describe, expect, it } from 'vitest'
import { drawPaper, scorePaper, type Paper } from '../src/core/examBank'
import { AI_ANSWER_LIMIT, DBMS_FORMAT_EXAM, DBMS_OPEN_ONLY_EXAM, EXCLUDED_TOPICS, MORE_SQL_TOPICS, VIEWS_AND_CURSORS, aiCheckText, formatTotal, openShort, parseOpenCount, withExamFormat, withOpenCount } from '../src/core/dbmsExamFormat'
import { mockFromHash, mockHash } from '../src/core/mockLink'
import { loadPublicBank } from '../src/data/examBanks'

const raw = (await loadPublicBank('dbms'))!
const bank = withExamFormat(raw)
const exam = bank.exams.find((e) => e.id === DBMS_FORMAT_EXAM)!
const openOnly = bank.exams.find((e) => e.id === DBMS_OPEN_ONLY_EXAM)!
const q = new Map(bank.questions.map((x) => [x.id, x]))
const GROUPS = [[1, 2, 4, 9], [10, 11], [12, 13]]

describe('the bank', () => {
  it('loads with the open questions and both exams, and merges without a clash', () => {
    expect(bank.questions.filter((x) => x.kind === 'essay')).toHaveLength(22)
    expect(exam).toBeTruthy()
    expect(openOnly).toBeTruthy()
    expect(exam.minutes).toBe(90)
    expect(openOnly.minutes).toBe(0)
  })
  it('has a model answer and 3 to 5 rubric points on every open question', () => {
    for (const x of bank.questions.filter((y) => y.kind === 'essay')) {
      expect(x.modelAnswer, x.id).toBeTruthy()
      expect(x.rubric!.length, x.id).toBeGreaterThanOrEqual(3)
      expect(x.rubric!.length, x.id).toBeLessThanOrEqual(5)
    }
  })
})

describe('the paper', () => {
  it('is 10 pick-one and 3 open questions, 20 points', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const p = drawPaper(bank, exam, seed)
      expect(p.short).toBe(0)
      expect(p.items).toHaveLength(13)
      expect(p.items.filter((i) => q.get(i.id)!.kind === 'mcq')).toHaveLength(10)
      expect(p.items.filter((i) => q.get(i.id)!.kind === 'essay')).toHaveLength(3)
      expect(new Set(p.items.map((i) => i.id)).size).toBe(13)
      expect(p.items.reduce((a, i) => a + i.points, 0)).toBeCloseTo(20, 3)
    }
  })
  it('gives the same paper for the same seed and another for another', () => {
    expect(drawPaper(bank, exam, 2027)).toEqual(drawPaper(bank, exam, 2027))
    const ids = (s: number) => drawPaper(bank, exam, s).items.map((i) => i.id).join()
    expect(new Set([1, 2, 3, 4, 5, 6].map(ids)).size).toBeGreaterThan(3)
  })
  it('takes the three open questions one from each lecture group, in that order', () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const e of [exam, openOnly]) {
        const open = drawPaper(bank, e, seed).items.filter((i) => q.get(i.id)!.kind === 'essay').map((i) => q.get(i.id)!.lesson!)
        expect(open).toHaveLength(3)
        GROUPS.forEach((g, k) => expect(g).toContain(open[k]))
      }
    }
  })
  it('asks 2 modelling and 8 SQL pick-one questions', () => {
    const part = new Map(bank.topics.map((t) => [t.id, t.part] as const))
    for (let seed = 1; seed <= 30; seed++) {
      const mcq = drawPaper(bank, exam, seed).items.filter((i) => q.get(i.id)!.kind === 'mcq')
      expect(mcq.filter((i) => part.get(q.get(i.id)!.topic) === 'modeling')).toHaveLength(2)
      expect(mcq.filter((i) => part.get(q.get(i.id)!.topic) === 'sql')).toHaveLength(8)
    }
  })

  it('draws SQL topics of the other banks too, constraints and procedures of lecture 12 among them', () => {
    const sql = bank.exams.find((e) => e.id === DBMS_FORMAT_EXAM)!.draw.find((g) => g.kind === 'mcq' && g.topics?.includes('sql-select-where'))!
    for (const t of MORE_SQL_TOPICS) if (bank.topics.some((x) => x.id === t)) expect(sql.topics).toContain(t)
    expect(sql.topics).toContain('sql-constraints')
    expect(sql.topics).toContain('sql-procedures')
  })
  it('the open-only paper is the three open questions', () => {
    const p = drawPaper(bank, openOnly, 5)
    expect(p.items).toHaveLength(3)
    expect(p.items.every((i) => q.get(i.id)!.kind === 'essay')).toBe(true)
  })
})

describe('excluded topics', () => {
  it('are views and cursors by default, and never drawn', () => {
    expect(EXCLUDED_TOPICS).toEqual(VIEWS_AND_CURSORS)
    for (const t of VIEWS_AND_CURSORS) expect(bank.topics.some((x) => x.id === t), t).toBe(true)
    for (let seed = 1; seed <= 60; seed++) for (const i of drawPaper(bank, exam, seed).items) expect(EXCLUDED_TOPICS).not.toContain(q.get(i.id)!.topic)
  })
  it('are drawn once the list is emptied: one line to flip', () => {
    const open = withExamFormat(raw, [])
    const e = open.exams.find((x) => x.id === DBMS_FORMAT_EXAM)!
    const seen = new Set<string>()
    for (let seed = 1; seed <= 200; seed++) for (const i of drawPaper(open, e, seed).items) seen.add(open.questions.find((x) => x.id === i.id)!.topic)
    expect(VIEWS_AND_CURSORS.some((t) => seen.has(t))).toBe(true)
    expect(drawPaper(open, e, 3).short).toBe(0)
  })
  it('leave the other exams of the bank alone', () => {
    const other = raw.exams.filter((e) => e.id !== DBMS_FORMAT_EXAM && e.id !== DBMS_OPEN_ONLY_EXAM)
    expect(bank.exams.filter((e) => e.id !== DBMS_FORMAT_EXAM && e.id !== DBMS_OPEN_ONLY_EXAM)).toEqual(other)
  })
})

describe('the total', () => {
  const score = (paper: Paper, right: number, ticksOf: (n: number) => number[]) => {
    const answers: Record<string, number> = {}
    let k = 0
    for (const it of paper.items) {
      const x = q.get(it.id)!
      if (x.kind === 'mcq' && k++ < right) answers[it.id] = it.order.findIndex((oi) => x.options![oi].right)
    }
    const ticks: Record<string, number[]> = {}
    for (const it of paper.items) if (q.get(it.id)!.kind === 'essay') ticks[it.id] = ticksOf(q.get(it.id)!.rubric!.length)
    const r = scorePaper(bank, paper, answers, ticks, exam.penalty ?? 0)
    return formatTotal(r, (id) => q.get(id)?.kind)
  }
  const paper = drawPaper(bank, exam, 11)
  it('is out of 20: 10 for pick-one, 10 for the open questions', () => {
    const full = score(paper, 10, (n) => Array.from({ length: n }, (_, i) => i))
    expect(full).toMatchObject({ mcq: 10, mcqMax: 10, openMax: 10, max: 20 })
    expect(full.open).toBeCloseTo(10, 2)
    expect(full.total).toBeCloseTo(20, 2)
  })
  it('counts nothing for blank answers and no ticks, and adds the two parts', () => {
    expect(score(paper, 0, () => [])).toMatchObject({ mcq: 0, open: 0, total: 0, max: 20 })
    const half = score(paper, 7, (n) => [0].slice(0, n))
    expect(half.mcq).toBe(7)
    expect(half.total).toBeCloseTo(half.mcq + half.open, 2)
    expect(half.open).toBeGreaterThan(0)
    expect(half.open).toBeLessThan(10)
  })
})

describe('the text for a chatbot', () => {
  const x = q.get('dbms-open-004')!
  it('carries the question, the answer, the tables and every rubric point', () => {
    const t = aiCheckText(x, '  SELECT 1  ', 'books (book_id, title)')
    expect(t).toContain(x.stem)
    expect(t).toContain('SELECT 1')
    expect(t).toContain('books (book_id, title)')
    x.rubric!.forEach((r, i) => expect(t).toContain(`${i + 1}. ${r}`))
    expect(t).not.toContain(x.modelAnswer!)
  })
  it('says so for an empty answer and cuts a very long one', () => {
    expect(aiCheckText(x, '   ')).toContain('(I wrote nothing)')
    const long = aiCheckText(x, 'a'.repeat(AI_ANSWER_LIMIT * 3))
    expect(long.length).toBeLessThan(AI_ANSWER_LIMIT + 3000)
    expect(long).toContain('answer cut')
  })
})

describe('the number of open questions (2, 3 or 4)', () => {
  const openOf = (n: number, seed: number) => drawPaper(bank, withOpenCount(bank, exam, n, seed), seed).items.filter((i) => q.get(i.id)!.kind === 'essay')
  const groupOf = (id: string) => GROUPS.findIndex((g) => g.includes(q.get(id)!.lesson!))
  it('3 is the exam as it is, so an old link opens the same paper', () => {
    expect(withOpenCount(bank, exam, 3, 7)).toBe(exam)
    expect(drawPaper(bank, withOpenCount(bank, exam, 3, 7), 7)).toEqual(drawPaper(bank, exam, 7))
  })
  it('reads the count from an address or a stored value: only 2, 3 and 4, otherwise 3', () => {
    expect([2, 3, 4].map(parseOpenCount)).toEqual([2, 3, 4])
    expect(['2', '4', '3'].map(parseOpenCount)).toEqual([2, 4, 3])
    for (const v of [undefined, null, '', 'x', 0, 1, 5, 2.5, -3]) expect(parseOpenCount(v)).toBe(3)
  })
  it('4 is the three groups plus a second question from the largest group, 2.5 points each, no repeat', () => {
    const sizes = GROUPS.map((g) => bank.questions.filter((x) => x.kind === 'essay' && g.includes(x.lesson!)).length)
    const biggest = sizes.indexOf(Math.max(...sizes))
    for (let seed = 1; seed <= 30; seed++) {
      const p = drawPaper(bank, withOpenCount(bank, exam, 4, seed), seed)
      const open = openOf(4, seed)
      expect(p.short).toBe(0)
      expect(open).toHaveLength(4)
      expect(new Set(open.map((i) => i.id)).size).toBe(4)
      expect(open.every((i) => i.points === 2.5)).toBe(true)
      const per = GROUPS.map((_, k) => open.filter((i) => groupOf(i.id) === k).length)
      expect(per.map((_, k) => (k === biggest ? 2 : 1))).toEqual(per)
      expect(p.items.filter((i) => q.get(i.id)!.kind === 'mcq')).toHaveLength(10)
      expect(p.items.reduce((a, i) => a + i.points, 0)).toBeCloseTo(20, 3)
    }
  })
  it('2 is two different lecture groups, 5 points each; the seed decides which, and all three pairs happen', () => {
    const pairs = new Set<string>()
    for (let seed = 1; seed <= 60; seed++) {
      const open = openOf(2, seed)
      expect(open).toHaveLength(2)
      expect(open.every((i) => i.points === 5)).toBe(true)
      const g = open.map((i) => groupOf(i.id))
      expect(new Set(g).size).toBe(2)
      pairs.add(g.join())
      expect(drawPaper(bank, withOpenCount(bank, exam, 2, seed), seed).items.reduce((a, i) => a + i.points, 0)).toBeCloseTo(20, 3)
    }
    expect(pairs.size).toBe(3)
  })
  it('the same seed and count give the same paper, and the timer stays 90 minutes', () => {
    for (const n of [2, 3, 4]) {
      expect(drawPaper(bank, withOpenCount(bank, exam, n, 99), 99)).toEqual(drawPaper(bank, withOpenCount(bank, exam, n, 99), 99))
      expect(withOpenCount(bank, exam, n, 99).minutes).toBe(90)
    }
  })
  it('does not touch the other exams', () => {
    expect(withOpenCount(bank, openOnly, 4, 1)).toBe(openOnly)
  })
  it('a group with fewer questions than asked is reported, not an error', () => {
    expect(openShort(bank, exam, 4)).toBe(0)
    // every group keeps one open question: 3 is whole, 4 has nowhere to take a second from
    const seen = new Set<number>()
    const thin = { ...bank, questions: bank.questions.filter((x) => x.kind !== 'essay' || (!seen.has(GROUPS.findIndex((g) => g.includes(x.lesson!))) && !!seen.add(GROUPS.findIndex((g) => g.includes(x.lesson!))))) }
    expect(openShort(thin, exam, 4)).toBe(1)
    expect(openShort(thin, exam, 3)).toBe(0)
    expect(drawPaper(thin, withOpenCount(thin, exam, 4, 1), 1).items.filter((i) => thin.questions.find((x) => x.id === i.id)!.kind === 'essay')).toHaveLength(3)
  })
  it('lives in the address: `&open=` only when it is not 3; an old link has none and means 3', () => {
    expect(mockHash({ course: 'dbms', exam: DBMS_FORMAT_EXAM, seed: 5, open: 4 })).toBe('#mock=dbms&exam=dbms-exam-format&seed=5&open=4')
    expect(mockHash({ course: 'dbms', exam: DBMS_FORMAT_EXAM, seed: 5, open: 3 })).toBe('#mock=dbms&exam=dbms-exam-format&seed=5')
    expect(mockHash({ course: 'dbms', exam: DBMS_OPEN_ONLY_EXAM, seed: 5, open: 4 })).toBe('#mock=dbms&exam=dbms-open-only&seed=5')
    expect(mockFromHash('#mock=dbms&exam=dbms-exam-format&seed=5&open=2')!.open).toBe(2)
    expect(mockFromHash('#mock=dbms&exam=dbms-exam-format&seed=5&open=9')!.open).toBe(3)
    expect(mockFromHash('#mock=dbms&exam=dbms-exam-format&seed=5')!.open).toBeUndefined()
  })
})
