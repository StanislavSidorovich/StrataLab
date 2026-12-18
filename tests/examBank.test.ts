// Mock exams: the bank checker, the seeded draw and the scoring (src/core/examBank.ts).
import { describe, expect, it } from 'vitest'
import {
  bestScore,
  checkBank,
  drawPaper,
  examPart,
  examPlayable,
  isRight,
  optionOrder,
  paperOf,
  readPrivateBank,
  rightPositions,
  scorePaper,
  weightedQuotas,
  type BankExam,
  type BankQuestion,
  type ExamBank,
} from '../src/core/examBank'
import { clock, parseAttempt, remainingMs, unansweredNumbers, withBest } from '../src/core/mockAttempt'
import { mockFromHash, mockHash } from '../src/core/mockLink'

const mcq = (id: string, topic: string, right = 0, extra: Partial<BankQuestion> = {}): BankQuestion => ({
  id,
  topic,
  lesson: topic === 'a' ? 9 : 10,
  kind: 'mcq',
  level: 'core',
  stem: `Question ${id}?`,
  options: [0, 1, 2, 3].map((i) => ({ text: `option ${i} of ${id}`, why: `why ${i}`, ...(i === right ? { right: true } : {}) })),
  why: 'The idea.',
  source: 'own',
  sourceRef: 'slide 1',
  ...extra,
})
const tf = (id: string, topic: string, answer: boolean): BankQuestion => ({ id, topic, kind: 'tf', level: 'basic', stem: `Statement ${id}.`, answer, why: 'Because.', source: 'own', sourceRef: 'slide 2' })
const essay = (id: string, topic: string): BankQuestion => ({
  id,
  topic,
  kind: 'essay',
  level: 'exam',
  stem: 'Explain.',
  modelAnswer: Array.from({ length: 90 }, (_, i) => `w${i}`).join(' '),
  rubric: ['one', 'two', 'three', 'four'],
  source: 'own',
  sourceRef: 'slide 3',
})

function bank(over: Partial<ExamBank> = {}): ExamBank {
  const a = Array.from({ length: 12 }, (_, i) => mcq(`a-${i}`, 'a', i % 4))
  const b = Array.from({ length: 8 }, (_, i) => mcq(`b-${i}`, 'b', i % 4))
  return {
    format: 'quaera-exam-bank',
    version: 1,
    course: 'dbms',
    title: 'Test bank',
    topics: [
      { id: 'a', title: 'Topic A', lesson: 9, part: 'sql', weight: 3 },
      { id: 'b', title: 'Topic B', lesson: 10, part: 'modeling', weight: 1 },
    ],
    questions: [...a, ...b, tf('tf-1', 'a', true), tf('tf-2', 'b', false), essay('es-1', 'a')],
    exams: [{ id: 'quiz', title: 'Quiz', draw: [{ kind: 'mcq', count: 10, points: 1 }], seeds: [1, 2] }],
    ...over,
  }
}
const exam = (e: Partial<BankExam> & Pick<BankExam, 'draw'>): BankExam => ({ id: 'x', title: 'X', ...e })

describe('the seeded draw', () => {
  it('gives the same paper for the same seed, and another one for another seed', () => {
    const b = bank()
    const e = b.exams[0]
    const one = drawPaper(b, e, 7)
    expect(drawPaper(b, e, 7)).toEqual(one)
    expect(drawPaper(b, e, 8).items.map((i) => i.id)).not.toEqual(one.items.map((i) => i.id))
    expect(one.items).toHaveLength(10)
    expect(one.short).toBe(0)
  })
  it('never repeats a question, also across two groups that could both pick it', () => {
    const b = bank()
    const e = exam({ draw: [{ kind: 'mcq', count: 12, points: 1, topics: ['a'] }, { kind: 'mcq', count: 8, points: 2, lessons: [9, 10] }] })
    for (let seed = 1; seed <= 20; seed++) {
      const ids = drawPaper(b, e, seed).items.map((i) => i.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids).toHaveLength(20)
    }
  })
  it('filters by topic, lesson and part', () => {
    const b = bank()
    const ids = (g: object) => drawPaper(b, exam({ draw: [{ kind: 'mcq', count: 99, points: 1, ...g }] }), 1).items.map((i) => i.id)
    expect(ids({ topics: ['b'] }).every((i) => i.startsWith('b-'))).toBe(true)
    expect(ids({ lessons: [9] })).toHaveLength(12)
    expect(ids({ parts: ['modeling'] })).toHaveLength(8)
    expect(ids({ parts: ['modeling'], lessons: [9] })).toHaveLength(0)
  })
  it('reports a filter with too few questions, and the checker fails the exam', () => {
    const b = bank()
    const e = exam({ draw: [{ kind: 'mcq', count: 15, points: 1, topics: ['b'] }] })
    const p = drawPaper(b, e, 1)
    expect(p.items).toHaveLength(8)
    expect(p.short).toBe(7)
    const r = checkBank({ ...b, exams: [e] }, true)
    expect(r.errors.join('\n')).toMatch(/exam x: the draw asks for 7 more questions/)
    expect(examPlayable(b, exam({ draw: [{ kind: 'mcq', count: 5, points: 1, topics: ['nope'] }] }))).toBe(false)
  })
  it('spreads byWeight over the topics by their weight (3 : 1)', () => {
    const b = bank()
    const e = exam({ draw: [{ kind: 'mcq', count: 8, points: 1, byWeight: true }] })
    for (let seed = 1; seed <= 10; seed++) {
      const ids = drawPaper(b, e, seed).items.map((i) => i.id)
      expect(ids.filter((i) => i.startsWith('a-'))).toHaveLength(6)
      expect(ids.filter((i) => i.startsWith('b-'))).toHaveLength(2)
    }
  })
  it('byWeight: rounded share first, the rest by largest fraction, never above what a topic has', () => {
    const q = (list: [string, number, number][]) => Object.fromEntries(weightedQuotas(15, list.map(([id, weight, available]) => ({ id, weight, available }))))
    expect(q([['a', 1, 9], ['b', 1, 9], ['c', 1, 9]])).toEqual({ a: 5, b: 5, c: 5 })
    const odd = q([['a', 2, 9], ['b', 2, 9], ['c', 1, 9]])
    expect(Object.values(odd).reduce((x, y) => x + y, 0)).toBe(15)
    expect(odd).toEqual({ a: 6, b: 6, c: 3 })
    // a topic that runs out of questions gives the rest to the others
    expect(q([['a', 5, 2], ['b', 1, 20]])).toEqual({ a: 2, b: 13 })
    // nothing to draw from
    expect(weightedQuotas(5, [])).toEqual(new Map())
  })
  it('shuffles the options by the seed, the same way every time, and keeps the right one findable', () => {
    const b = bank()
    const q = b.questions[0]
    expect(optionOrder(q, 5)).toEqual(optionOrder(q, 5))
    expect([...optionOrder(q, 5)].sort()).toEqual([0, 1, 2, 3])
    const orders = new Set(Array.from({ length: 30 }, (_, s) => optionOrder(q, s).join('')))
    expect(orders.size).toBeGreaterThan(5)
    const p = drawPaper(b, b.exams[0], 3)
    const item = p.items[0]
    const qq = b.questions.find((x) => x.id === item.id)!
    const shown = item.order.findIndex((o) => qq.options![o].right)
    expect(isRight(qq, item, shown)).toBe(true)
    expect(isRight(qq, item, (shown + 1) % 4)).toBe(false)
  })
  it('takes the questions of a fixed exam in order, whatever the seed', () => {
    const b = bank()
    const e = exam({ draw: [], fixed: ['b-3', 'tf-1', 'a-0', 'gone'], points: { tf: 2 } })
    const p = drawPaper(b, e, 99)
    expect(p.items.map((i) => [i.id, i.points])).toEqual([['b-3', 1], ['tf-1', 2], ['a-0', 1]])
    expect(p.short).toBe(1)
  })
  it('groups an exam by its own part, by the one part of its questions, or as a full exam', () => {
    const b = bank()
    expect(examPart(b, exam({ draw: [{ kind: 'mcq', count: 3, points: 1, topics: ['b'] }] }))).toBe('modeling')
    expect(examPart(b, exam({ draw: [{ kind: 'mcq', count: 20, points: 1 }] }))).toBe('full')
    expect(examPart(b, exam({ part: 'mine', draw: [] }))).toBe('mine')
  })
  it('builds the paper of a retry from chosen ids', () => {
    const b = bank()
    const p = paperOf(b, 'quiz', 4, [{ id: 'a-1', points: 1 }, { id: 'nope', points: 1 }])
    expect(p.items.map((i) => i.id)).toEqual(['a-1'])
    expect(p.items[0].order).toEqual(optionOrder(b.questions.find((q) => q.id === 'a-1')!, 4))
    expect(p.short).toBe(1)
  })
})

describe('scoring', () => {
  const b = bank()
  const e = exam({ draw: [{ kind: 'mcq', count: 2, points: 5, topics: ['a'] }, { kind: 'tf', count: 2, points: 2.5 }, { kind: 'essay', count: 1, points: 10 }], penalty: 0.25, skip: true })
  const paper = drawPaper(b, e, 1)
  const shownRight = (id: string) => {
    const it = paper.items.find((i) => i.id === id)!
    return it.order.findIndex((o) => b.questions.find((q) => q.id === id)!.options![o].right)
  }
  const [m1, m2] = paper.items.filter((i) => i.id.startsWith('a-')).map((i) => i.id)
  const wrong = (id: string) => (shownRight(id) + 1) % 4

  it('has a paper of 2 mcq, 2 tf and 1 essay worth 25 points', () => {
    expect(paper.items).toHaveLength(5)
    expect(scorePaper(b, paper, {}, {}).max).toBe(25)
  })
  it('counts right answers fully and a wrong one with the penalty', () => {
    const r = scorePaper(b, paper, { [m1]: shownRight(m1), [m2]: wrong(m2), 'tf-1': true, 'tf-2': true }, {}, 0.25)
    // 5 - 1.25 + 2.5 - 0.625 (tf-2 is false)
    expect(r.total).toBe(5.625)
    expect(r.items.map((i) => i.state)).toEqual(expect.arrayContaining(['right', 'wrong']))
  })
  it('gives 0 for "I don\'t want to answer" and for blank, whatever the penalty', () => {
    const r = scorePaper(b, paper, { [m1]: 'skip', 'tf-1': 'skip' }, {}, 0.5)
    expect(r.total).toBe(0)
    expect(r.items.find((i) => i.id === m1)!.state).toBe('skipped')
    expect(r.items.find((i) => i.id === m2)!.state).toBe('blank')
  })
  it('shows a negative total as it is, and keeps best scores at 0 or more', () => {
    const r = scorePaper(b, paper, { [m1]: wrong(m1), [m2]: wrong(m2), 'tf-1': false, 'tf-2': true }, {}, 0.25)
    expect(r.total).toBe(-3.75)
    expect(bestScore(r.total)).toBe(0)
    expect(bestScore(12.5)).toBe(12.5)
  })
  it('counts an essay by the rubric points ticked, ignoring repeats and numbers out of range', () => {
    const none = scorePaper(b, paper, {}, {})
    expect(none.total).toBe(0)
    const two = scorePaper(b, paper, {}, { 'es-1': [0, 2, 2, 9, -1] })
    expect(two.total).toBe(5)
    expect(scorePaper(b, paper, {}, { 'es-1': [0, 1, 2, 3] }).total).toBe(10)
  })
  it('gives 0 with every why to show when nothing was answered, and orders topics worst first', () => {
    const none = scorePaper(b, paper, {}, {}, 0.25)
    expect(none.total).toBe(0)
    expect(none.items.every((i) => i.state === 'blank' || i.state === 'graded')).toBe(true)
    const r = scorePaper(b, paper, { [m1]: shownRight(m1), [m2]: shownRight(m2), 'tf-1': true, 'tf-2': true }, { 'es-1': [0, 1, 2, 3] }, 0.25)
    expect(r.topics.map((t) => t.topic)).toEqual(['b', 'a'])
    expect(r.topics[0].share).toBeLessThan(r.topics[1].share)
  })
})

describe('the checker', () => {
  const ok = () => bank()
  it('passes a good bank and prints the A–D spread', () => {
    const r = checkBank(ok(), true)
    expect(r.errors).toEqual([])
    expect(rightPositions(ok().questions)).toEqual([5, 5, 5, 5])
  })
  const fails = (mutate: (b: ExamBank) => void, text: RegExp, isPublic = true) => {
    const b = ok()
    mutate(b)
    expect(checkBank(b, isPublic).errors.join('\n')).toMatch(text)
  }
  it('fails on bad JSON shape, duplicates and unknown topics', () => {
    expect(checkBank('x', true).errors[0]).toMatch(/not a JSON object/)
    expect(checkBank({ format: 'other' }, true).errors.join()).toMatch(/format/)
    fails((b) => (b.questions[1].id = b.questions[0].id), /duplicate question id/)
    fails((b) => (b.questions[0].topic = 'zzz'), /unknown topic "zzz"/)
    fails((b) => b.topics.push({ ...b.topics[0] }), /duplicate topic id/)
    fails((b) => (b.exams[0].id = 'x') && b.exams.push({ ...b.exams[0] }), /duplicate exam id/)
  })
  it('fails on an mcq without 4 options or exactly one right', () => {
    fails((b) => b.questions[0].options!.pop(), /exactly 4 options/)
    fails((b) => (b.questions[0].options![1].right = true), /exactly one right option \(has 2\)/)
    fails((b) => delete b.questions[0].options![0].right, /exactly one right option \(has 0\)/)
  })
  it('fails on a tf without an answer and an essay without a rubric', () => {
    fails((b) => delete b.questions.find((q) => q.kind === 'tf')!.answer, /"answer"/)
    fails((b) => (b.questions.find((q) => q.kind === 'essay')!.rubric = ['one', 'two']), /rubric of 3 to 5/)
  })
  it('fails on a missing why or sourceRef', () => {
    fails((b) => delete b.questions[0].why, /no why/)
    fails((b) => ((b.questions[0].options![2] as { why?: string }).why = ''), /option C has no why/)
    fails((b) => (b.questions[0].sourceRef = ' '), /no sourceRef/)
  })
  it('allows a past source only in a private bank', () => {
    const change = (b: ExamBank) => (b.questions[0].source = 'past:2024')
    fails(change, /allowed only in a private bank/, true)
    const b = ok()
    change(b)
    expect(checkBank(b, false).errors).toEqual([])
    fails((x) => (x.questions[0].source = 'other'), /must be "own" or "past:<sitting>"/, false)
  })
  it('warns on a long stem and "all of the above", without failing', () => {
    const b = ok()
    b.questions[0].stem = Array.from({ length: 61 }, () => 'word').join(' ')
    b.questions[1].options![3].text = 'All of the above'
    const r = checkBank(b, true)
    expect(r.errors).toEqual([])
    expect(r.warnings.join('\n')).toMatch(/61 words/)
    expect(r.warnings.join('\n')).toMatch(/of the above/)
  })
  it('warns when the right answer sits in one position too often', () => {
    const b = ok()
    for (const q of b.questions.filter((q) => q.kind === 'mcq')) {
      q.options!.forEach((o, i) => (o.right = i === 3 ? true : undefined))
    }
    expect(checkBank(b, true).warnings.join('\n')).toMatch(/one position too often/)
  })
  it('fails an exam whose draw has no kind, and one that names a fixed question that is not there', () => {
    fails((b) => (b.exams[0].draw[0].kind = 'x' as 'mcq'), /draw\[0\]: kind/)
    fails((b) => (b.exams[0].fixed = ['a-0', 'zz']), /unknown question "zz"/)
  })
  it('reads a private file, or says why not and replaces nothing', () => {
    expect('bank' in readPrivateBank(JSON.stringify(ok()))).toBe(true)
    expect(readPrivateBank('not json')).toEqual({ error: expect.stringMatching(/not JSON/) })
    expect(readPrivateBank('{"format":"other"}')).toEqual({ error: expect.stringMatching(/not a Quaera exam bank/) })
    const bad = ok()
    bad.questions[0].options!.pop()
    expect(readPrivateBank(JSON.stringify(bad))).toEqual({ error: expect.stringMatching(/has problems/) })
  })
})


describe('the page address and what it keeps', () => {
  it('reads and writes #mock=… addresses', () => {
    expect(mockFromHash('#mock=dbms')).toEqual({ course: 'dbms', exam: null, seed: null, bank: null, retry: false })
    expect(mockFromHash('#mock=dm&exam=dm-full&seed=4821&bank=Past%20exams&retry=1')).toEqual({ course: 'dm', exam: 'dm-full', seed: 4821, bank: 'Past exams', retry: true })
    expect(mockFromHash('#practice=exam')).toBeNull()
    expect(mockFromHash('#mock=a b')).toBeNull()
    expect(mockFromHash('#mock=dbms&seed=x')?.seed).toBeNull()
    expect(mockHash({ course: 'dbms', exam: 'e1', seed: 7 })).toBe('#mock=dbms&exam=e1&seed=7')
    expect(mockFromHash(mockHash({ course: 'dm', exam: 'x', seed: 1, bank: 'a&b = c' }))?.bank).toBe('a&b = c')
  })
  it('counts the time left from the wall clock, and has none on an untimed exam', () => {
    expect(remainingMs({ startedAt: 1000, minutes: 15 }, 1000 + 60_000)).toBe(14 * 60_000)
    expect(remainingMs({ startedAt: 1000, minutes: 15 }, 1000 + 16 * 60_000)).toBeLessThan(0)
    expect(remainingMs({ startedAt: 1000, minutes: 0 }, 5000)).toBeNull()
    expect([clock(14 * 60_000), clock(61_000), clock(3_725_000), clock(-5)]).toEqual(['14:00', '1:01', '1:02:05', '0:00'])
    expect([clock(90 * 60_000, true), clock(5_400_000 - 1000, true)]).toEqual(['90:00', '89:59'])
  })
  it('lists unanswered questions, an essay as answered once it has text', () => {
    const b = bank()
    const paper = drawPaper(b, exam({ draw: [{ kind: 'mcq', count: 2, points: 1, topics: ['a'] }, { kind: 'essay', count: 1, points: 5 }] }), 1)
    const kind = (id: string) => b.questions.find((q) => q.id === id)!.kind
    const [m1] = paper.items
    expect(unansweredNumbers(paper, { answers: {}, essays: {} }, kind)).toEqual([1, 2, 3])
    expect(unansweredNumbers(paper, { answers: { [m1.id]: 0 }, essays: { 'es-1': '  ' } }, kind)).toEqual([2, 3])
    expect(unansweredNumbers(paper, { answers: { [m1.id]: 'skip' }, essays: { 'es-1': 'text' } }, kind)).toEqual([2])
  })
  it('keeps the better score, never below 0, and ignores a worse one', () => {
    const one = withBest({}, 'public:quiz', 8, 10, 1)
    expect(one['public:quiz']).toEqual({ score: 8, max: 10, at: 1 })
    expect(withBest(one, 'public:quiz', 5, 10, 2)).toBe(one)
    expect(withBest(one, 'public:quiz', 9, 10, 3)['public:quiz'].score).toBe(9)
    expect(withBest({}, 'k', -4, 10, 1).k.score).toBe(0)
  })
  it('reads an attempt back, and refuses damaged text', () => {
    expect(parseAttempt(null)).toBeNull()
    expect(parseAttempt('{oops')).toBeNull()
    expect(parseAttempt('{"x":1}')).toBeNull()
    const a = parseAttempt(JSON.stringify({ bank: 'public', course: 'dbms', examId: 'q', seed: 3, startedAt: 5, minutes: 20 }))!
    expect(a.answers).toEqual({})
    expect(a.flags).toEqual([])
  })
})
