// Lab's own exam banks (src/data/examBanks): several files per course merged into one, topics of weight 0, and the public
// banks as shipped: no checker errors, the Data Mining full exam drawn to 100 points. `npm run bank:check` runs the same checks
// plus the `sql.options` run.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkBank, drawPaper, mergeBanks, rightPositions, scorePaper, showPoints, type BankQuestion, type ExamBank } from '../src/core/examBank'
import { courseOfFile } from '../src/data/examBanks'

const DIR = 'src/data/examBanks'
const files = readdirSync(DIR).filter((f) => f.endsWith('.bank.json')).sort()
const read = (f: string) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as ExamBank
const mcq = (id: string, topic: string): BankQuestion => ({
  id,
  topic,
  kind: 'mcq',
  level: 'core',
  stem: `Question ${id}?`,
  options: [0, 1, 2, 3].map((i) => ({ text: `option ${i} of ${id}`, why: `why ${i}`, ...(i === 0 ? { right: true } : {}) })),
  why: 'The idea.',
  source: 'own',
  sourceRef: 'slide 1',
})
const mini = (course: string, topics: ExamBank['topics'], qs: BankQuestion[], exams: ExamBank['exams'] = []): ExamBank => ({ format: 'quaera-exam-bank', version: 1, course, title: 'T', topics, questions: qs, exams })

describe('topic weights', () => {
  it('accepts weight 0 (a topic never examined), refuses a negative one', () => {
    const ok = mini('dm', [{ id: 'a', title: 'A', part: 'p', weight: 0 }, { id: 'b', title: 'B', part: 'p', weight: 2 }], [mcq('q1', 'a'), mcq('q2', 'b')])
    expect(checkBank(ok, true).errors).toEqual([])
    const bad = mini('dm', [{ id: 'a', title: 'A', weight: -1 }], [mcq('q1', 'a')])
    expect(checkBank(bad, true).errors.join(' ')).toMatch(/weight of "a"/)
  })
  it('a byWeight draw never picks from a weight-0 topic, but a draw by part still can', () => {
    const qs = [...Array.from({ length: 6 }, (_, i) => mcq(`z${i}`, 'zero')), ...Array.from({ length: 6 }, (_, i) => mcq(`w${i}`, 'w'))]
    const b = mini('dm', [{ id: 'zero', title: 'Z', part: 'p', weight: 0 }, { id: 'w', title: 'W', part: 'p', weight: 1 }], qs, [
      { id: 'by-weight', title: 'W', draw: [{ kind: 'mcq', count: 4, points: 1, byWeight: true }], seeds: [1] },
      { id: 'quiz', title: 'Q', draw: [{ kind: 'mcq', count: 12, points: 1, parts: ['p'] }], seeds: [1] },
    ])
    for (let seed = 1; seed <= 20; seed++) expect(drawPaper(b, b.exams[0], seed).items.every((i) => i.id.startsWith('w'))).toBe(true)
    // when the weighted topics run out, the group stays short instead of taking the weight-0 ones
    const short = { ...b, exams: [{ id: 's', title: 'S', draw: [{ kind: 'mcq' as const, count: 9, points: 1, byWeight: true }], seeds: [1] }] }
    expect(drawPaper(short, short.exams[0], 1)).toMatchObject({ short: 3 })
    expect(drawPaper(b, b.exams[1], 1).items).toHaveLength(12)
  })
})

describe('several bank files for one course', () => {
  it('finds the course in the file name', () => {
    expect(courseOfFile('./dbms.bank.json')).toBe('dbms')
    expect(courseOfFile('./dbms-slides.bank.json')).toBe('dbms')
    expect(courseOfFile('./dbms-modeling.bank.json')).toBe('dbms')
    expect(courseOfFile('src/data/examBanks/dm.bank.json')).toBe('dm')
    expect(courseOfFile('C:\\x\\dm-extra.bank.json')).toBe('dm')
  })
  it('merges topics (the union), questions and exams of all files', () => {
    const a = mini('dbms', [{ id: 't1', title: 'One' }, { id: 'shared', title: 'Shared' }], [mcq('a1', 't1')], [{ id: 'ea', title: 'A', draw: [{ kind: 'mcq', count: 1, points: 1 }] }])
    const b = mini('dbms', [{ id: 't2', title: 'Two' }, { id: 'shared', title: 'Shared' }], [mcq('b1', 't2'), mcq('b2', 'shared')], [{ id: 'eb', title: 'B', draw: [{ kind: 'mcq', count: 2, points: 1 }] }])
    const m = mergeBanks([a, b])
    expect(m.errors).toEqual([])
    expect(m.bank.topics.map((t) => t.id)).toEqual(['t1', 'shared', 't2'])
    expect(m.bank.questions.map((q) => q.id)).toEqual(['a1', 'b1', 'b2'])
    expect(m.bank.exams.map((e) => e.id)).toEqual(['ea', 'eb'])
  })
  it('a topic id with two titles, a repeated question id or exam id, another course: errors', () => {
    const a = mini('dbms', [{ id: 'x', title: 'One' }], [mcq('q', 'x')], [{ id: 'e', title: 'E', draw: [] }])
    const b = mini('dbms', [{ id: 'x', title: 'Other title' }], [mcq('q', 'x')], [{ id: 'e', title: 'E', draw: [] }])
    const errors = mergeBanks([a, b, { ...a, course: 'dm' }]).errors.join(' | ')
    expect(errors).toMatch(/topic "x" is "One" in one file and "Other title"/)
    expect(errors).toMatch(/question id "q" is in two files/)
    expect(errors).toMatch(/exam id "e" is in two files/)
    expect(errors).toMatch(/course "dm"/)
  })
  it('an exam may draw from the questions of a sibling file', () => {
    const a = mini('dbms', [{ id: 't1', title: 'One', part: 'modeling' }], [mcq('a1', 't1')])
    const b = mini('dbms', [{ id: 't2', title: 'Two', part: 'sql' }], [mcq('b1', 't2'), mcq('b2', 't2')], [{ id: 'full', title: 'Full', draw: [{ kind: 'mcq', count: 1, points: 1, parts: ['modeling'] }, { kind: 'mcq', count: 2, points: 1, parts: ['sql'] }] }])
    expect(checkBank(b, true).errors.join(' ')).toMatch(/draw asks for 1 more/)
    expect(checkBank(b, true, [a]).errors).toEqual([])
  })
})

describe('the public banks as shipped', () => {
  const byCourse = new Map<string, string[]>()
  for (const f of files) byCourse.set(courseOfFile(f), [...(byCourse.get(courseOfFile(f)) ?? []), f])

  for (const f of files) {
    it(`${f}: no checker errors, own questions only`, () => {
      const raw = read(f)
      const siblings = (byCourse.get(courseOfFile(f)) ?? []).filter((g) => g !== f).map(read)
      expect(checkBank(raw, true, siblings).errors).toEqual([])
      expect(raw.questions.every((q) => q.source === 'own')).toBe(true)
    })
  }
  for (const [course, list] of byCourse) {
    it(`${course}: the files merge without a clash and the merged bank passes`, () => {
      const m = mergeBanks(list.map(read))
      expect(m.errors).toEqual([])
      expect(checkBank(m.bank, true).errors).toEqual([])
    })
  }
  it('the right option is not the longest by habit, and sits in all four places', () => {
    for (const f of files) {
      const qs = read(f).questions.filter((q) => q.kind === 'mcq')
      if (!qs.length) continue // an open-questions file (dbms-open) has no pick-one question to look at
      const n = qs.filter((q) => {
        const l = q.options!.map((o) => o.text.length)
        const r = q.options!.findIndex((o) => o.right)
        return l[r] === Math.max(...l) && l.filter((x) => x === l[r]).length === 1
      }).length
      if (f.startsWith('dbms-') || f.startsWith('dm.')) expect(n / qs.length, `${f}: right option longest`).toBeLessThanOrEqual(0.3)
      const pos = rightPositions(qs)
      expect(Math.max(...pos) / qs.length, `${f}: right answer in one position`).toBeLessThan(0.4)
    }
  })

  // the Data Mining files (dm.bank.json and its figure questions in dm-figures.bank.json) are one bank
  const dm = files.includes('dm.bank.json') ? mergeBanks(files.filter((f) => /^dm(-[^.]*)?\.bank\.json$/.test(f)).map(read)).bank : null
  it.skipIf(!dm)('dm-full: 15 mcq x 5 + 6 tf x 2.5 + 1 essay x 10 = 100 points for seeds 1 to 3, skip with penalty 0.25', () => {
    const exam = dm!.exams.find((e) => e.id === 'dm-full')!
    expect(exam.skip).toBe(true)
    expect(exam.penalty).toBe(0.25)
    expect(exam.seeds).toEqual([1, 2, 3])
    const weight = new Map(dm!.topics.map((t) => [t.id, t.weight ?? 0]))
    const qOf = new Map(dm!.questions.map((q) => [q.id, q]))
    for (const seed of [1, 2, 3, 4821]) {
      const p = drawPaper(dm!, exam, seed)
      expect(p.short, `seed ${seed} short`).toBe(0)
      const kinds = { mcq: 0, tf: 0, multi: 0, essay: 0 }
      for (const it of p.items) kinds[qOf.get(it.id)!.kind]++
      expect(kinds).toEqual({ mcq: 15, tf: 6, multi: 0, essay: 1 })
      expect(p.items.reduce((a, i) => a + i.points, 0)).toBe(100)
      expect(new Set(p.items.map((i) => i.id)).size).toBe(22)
      for (const it of p.items) expect(weight.get(qOf.get(it.id)!.topic), `${it.id} comes from a weight-0 topic`).toBeGreaterThan(0)
    }
  })
  it.skipIf(!dm)('dm-2026: 30 mcq, 45 min, 20 points, a wrong answer costs a quarter, fractional points show as 0.67 / -0.17', () => {
    const exam = dm!.exams.find((e) => e.id === 'dm-2026')!
    expect(dm!.exams[0].id).toBe('dm-2026')
    expect(exam.minutes).toBe(45)
    expect(exam.penalty).toBe(0.25)
    expect(exam.skip).toBe(true)
    const qOf = new Map(dm!.questions.map((q) => [q.id, q]))
    for (const seed of [1, 2, 3, 4821]) {
      const p = drawPaper(dm!, exam, seed)
      expect(p.short, `seed ${seed} short`).toBe(0)
      expect(p.items).toHaveLength(30)
      expect(p.items.every((i) => qOf.get(i.id)!.kind === 'mcq' && qOf.get(i.id)!.options!.length === 4)).toBe(true)
      expect(scorePaper(dm!, p, {}, {}, 0.25)).toMatchObject({ total: 0, max: 20 })
      const first = p.items[0]
      const q = qOf.get(first.id)!
      const right = first.order.findIndex((oi) => q.options![oi].right)
      const r = scorePaper(dm!, p, { [first.id]: right }, {}, 0.25)
      expect(showPoints(r.items[0].earned)).toBe('0.67')
      expect(r.total).toBeCloseTo(0.667, 3)
      const wrong = scorePaper(dm!, p, { [first.id]: (right + 1) % 4 }, {}, 0.25)
      expect(showPoints(wrong.items[0].earned)).toBe('-0.17')
      expect(wrong.total).toBeLessThan(0)
    }
    const allRight = Object.fromEntries(drawPaper(dm!, exam, 1).items.map((i) => [i.id, i.order.findIndex((oi) => qOf.get(i.id)!.options![oi].right)]))
    expect(showPoints(scorePaper(dm!, drawPaper(dm!, exam, 1), allRight, {}, 0.25).total)).toBe('20')
  })
  it('dbms-full: 6 modeling + 24 SQL questions for seeds 1 and 2, no exam id used twice across the dbms files', () => {
    const list = byCourse.get('dbms') ?? []
    const ids = list.flatMap((g) => read(g).exams.map((e) => e.id))
    expect(new Set(ids).size).toBe(ids.length)
    const m = mergeBanks(list.map(read)).bank
    const exam = m.exams.find((e) => e.id === 'dbms-full')!
    const qOf = new Map(m.questions.map((q) => [q.id, q]))
    const partOf = new Map(m.topics.map((t) => [t.id, t.part ?? '?']))
    for (const seed of [1, 2]) {
      const p = drawPaper(m, exam, seed)
      expect(p.short, `seed ${seed} short`).toBe(0)
      const parts = { modeling: 0, sql: 0 } as Record<string, number>
      for (const it of p.items) {
        const k = partOf.get(qOf.get(it.id)!.topic)!
        parts[k] = (parts[k] ?? 0) + 1
      }
      expect(parts, `seed ${seed}`).toEqual({ modeling: 6, sql: 24 })
    }
  })
  it.skipIf(!dm)('every dm essay has a rubric of 3 to 5 points and a model answer', () => {
    for (const q of dm!.questions.filter((q) => q.kind === 'essay')) {
      expect(q.rubric!.length, q.id).toBeGreaterThanOrEqual(3)
      expect(q.rubric!.length, q.id).toBeLessThanOrEqual(5)
      expect(q.modelAnswer, q.id).toBeTruthy()
    }
  })
})
