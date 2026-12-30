// Data Governance, the fourth course: the addresses, the draw of the exam format, the partial score of "select all that
// apply", the bank import and the committed bank.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { courseFromHash, courseHash } from '../src/core/courseLink'
import { DG_CHAPTER_TITLES, DG_EXAM, DG_SHORT_EXAM, dgBreakdown, dgExam, dgPartOf } from '../src/core/dgExam'
import { parseDgSource, toDgBank, type DgSource, type DgSourceQuestion } from '../src/core/dgBankImport'
import { chapterCount, tabsOf } from '../src/core/dmShort'
import { seededOrder } from '../src/core/shortPick'
import { factsFor, parseSprint, SPRINT_LENGTHS } from '../src/core/sprint'
import dgFile from '../src/data/examBanks/dg.bank.json'
import { checkBank, drawPaper, multiShare, paperOf, scorePaper, type Answer, type ExamBank, type Paper } from '../src/core/examBank'
import { mockFromHash, mockHash } from '../src/core/mockLink'
import { drawPreset, presetUnits } from '../src/core/mockPreset'
import { reviewLinks, reviewTopics } from '../src/core/mockReview'
import { CHAPTERS } from '../src/data/dgShort/chapters'

const opts = (n: number, right: number[]) => Array.from({ length: n }, (_, i) => ({ text: `o${i}`, ...(right.includes(i) && { right: true }), why: 'w' }))
const q = (id: string, part: 'A' | 'B' | 'C', session: number, right = part === 'B' ? [0, 1] : [0]): DgSourceQuestion => ({
  id, part, session, topic: `topic-${session}`, kind: part === 'B' ? 'multi' : 'mcq', level: 'core', stem: `Stem ${id}?`, options: opts(part === 'B' ? 5 : 4, right), why: 'w', source: 'own', sourceRef: 'a private note, p. 3',
})
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
/** 36 pick-one (6 a session), 12 multi, two cases of 8: more than a paper takes */
const source = (): DgSource => ({
  questions: [...range(36).map((i) => q(`a${i}`, 'A', (i % 6) + 1)), ...range(12).map((i) => q(`b${i}`, 'B', (i % 6) + 1))],
  cases: ['x', 'y'].map((c) => ({ id: c, title: `Case ${c}`, text: ['p'], table: { columns: ['a'], rows: [[1]] }, questions: range(8).map((i) => q(`${c}${i}`, 'C', (i % 6) + 1)) })),
})
const bank = toDgBank(source())
const byId = new Map(bank.questions.map((x) => [x.id, x]))
const paperFor = (b: ExamBank, id: string, seed: number) => drawPaper(b, dgExam(b, id, seed)!, seed)

describe('the addresses', () => {
  it('opens the theory and the mock exam', () => {
    expect(courseFromHash('#course=dg')).toMatchObject({ course: 'dg', theory: '1' })
    expect(courseFromHash(courseHash({ course: 'dg', theory: 'ch4' }))).toMatchObject({ course: 'dg', theory: 'ch4' })
    expect(courseFromHash('#course=dg&theory=1')).toMatchObject({ course: 'dg', theory: '1' })
    expect(mockFromHash(mockHash({ course: 'dg', exam: DG_EXAM, seed: 7 }))).toMatchObject({ course: 'dg', exam: DG_EXAM, seed: 7 })
  })
  it('has the six chapters, each leading to its test, then the exam sprint', () => {
    const chapters = CHAPTERS.filter((c) => !c.single)
    expect(CHAPTERS.map((c) => c.id)).toEqual(['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'sprint'])
    expect(chapters.map((c) => c.title)).toEqual([...DG_CHAPTER_TITLES])
    for (const c of chapters) expect(c.links).toEqual([])
    expect(chapterCount(CHAPTERS)).toBe(6)
    expect(tabsOf(CHAPTERS[6]).map((t) => t.id)).toEqual(['ideas'])
    for (const c of chapters) expect(tabsOf(c).map((t) => t.label)).toEqual(expect.arrayContaining(['How to', 'One-pager', 'Mix-ups', 'Try it']))
  })
  it('uses every figure file, names no missing one and has no long dash', () => {
    const all = JSON.stringify(CHAPTERS)
    const used = [...all.matchAll(/<!--fig:([\w-]+)-->/g)].map((m) => m[1])
    expect([...new Set(used)].sort()).toEqual(readdirSync('src/data/dgShort/figures').map((f) => f.replace(/\.svg$/, '')).sort())
    expect(all).not.toMatch(/\u2014/)
    expect(reviewLinks('dg', 'dg-topic-3', 'ch3')).toEqual([{ label: 'Theory in short: chapter 3', href: '#course=dg&theory=ch3' }])
    expect(reviewLinks('dg', 'x', undefined)).toEqual([])
  })
})

describe('the exam format', () => {
  it('is 20 + 8 + 8 questions in that order, 90 minutes, out of 20 with parts of 10, 6 and 4', () => {
    for (const seed of [1, 2, 3, 99]) {
      const exam = dgExam(bank, DG_EXAM, seed)!
      expect(exam.minutes).toBe(90)
      const p = paperFor(bank, DG_EXAM, seed)
      expect(p.items.map((i) => dgPartOf(byId.get(i.id)!)).join('')).toBe('A'.repeat(20) + 'B'.repeat(8) + 'C'.repeat(8))
      expect(new Set(p.items.map((i) => i.id)).size).toBe(36)
      const total = (from: number, to: number) => p.items.slice(from, to).reduce((a, i) => a + i.points, 0)
      expect(total(0, 20)).toBeCloseTo(10)
      expect(total(20, 28)).toBeCloseTo(6)
      expect(total(28, 36)).toBeCloseTo(4)
      // the sessions share part A: 3 or 4 each
      const per = range(6).map((s) => p.items.slice(0, 20).filter((i) => byId.get(i.id)!.lesson === s + 1).length)
      expect([...per].sort()).toEqual([3, 3, 3, 3, 4, 4])
      // one case, its questions in the order of the file
      const c = byId.get(p.items[28].id)!.case!
      expect(p.items.slice(28).map((i) => i.id)).toEqual(range(8).map((i) => `${c}${i}`))
    }
  })
  it('gives the same paper for a seed, and both cases over seeds', () => {
    expect(dgExam(bank, DG_EXAM, 5)).toEqual(dgExam(bank, DG_EXAM, 5))
    expect(new Set(range(20).map((s) => byId.get(paperFor(bank, DG_EXAM, s).items[28].id)!.case))).toEqual(new Set(['x', 'y']))
  })
  it('has a short paper of half the size', () => {
    const p = paperFor(bank, DG_SHORT_EXAM, 1)
    expect(p.items).toHaveLength(18)
    expect(p.items.reduce((a, i) => a + i.points, 0)).toBeCloseTo(20)
  })
  it('stays out of 20 when the bank is short, and is nothing for an empty bank or another course', () => {
    const few = { ...bank, questions: bank.questions.filter((x) => ['a0', 'a1', 'b0'].includes(x.id)) }
    const p = paperFor(few, DG_EXAM, 1)
    expect(p.items).toHaveLength(3)
    expect(p.items.reduce((a, i) => a + i.points, 0)).toBeCloseTo(20)
    expect(dgExam({ ...bank, questions: [] }, DG_EXAM, 1)).toBeNull()
    expect(dgExam({ ...bank, course: 'bpm' }, DG_EXAM, 1)).toBeNull()
    expect(dgExam(bank, 'constructor', 1)).toBeNull()
  })
  it('keeps the case questions out of the chapter tests', () => {
    expect(presetUnits(bank).map((u) => u.id)).toEqual(['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6'])
    const ids = drawPreset(bank, 'quick', ['ch2'], 1)
    expect(ids).toHaveLength(8) // 6 pick-one and 2 multi of session 2
    for (const id of ids) expect(byId.get(id)!.case ?? byId.get(id)!.lesson).toBe(2)
  })
})

describe('select all that apply', () => {
  const item = { id: 'm', points: 2, order: [0, 1, 2, 3, 4] }
  const two = byId.get('b0')!
  const three = { ...two, options: opts(5, [0, 1, 2]) }
  it('gives right minus wrong over the number right, never below 0', () => {
    expect(multiShare(two, item, [0, 1])).toBe(1)
    expect(multiShare(two, item, [0])).toBe(0.5)
    expect(multiShare(two, item, [0, 1, 2])).toBe(0.5)
    expect(multiShare(two, item, [2, 3, 4])).toBe(0)
    expect(multiShare(three, item, [0, 1])).toBeCloseTo(2 / 3)
    expect(multiShare(two, item, [])).toBe(0)
    expect(multiShare(two, item, undefined)).toBe(0)
    expect(multiShare(two, item, [0, 0, 9])).toBe(0.5)
  })
  it('with all five ticked follows the formula: 0 when two are right, a third when three are', () => {
    expect(multiShare(two, item, [0, 1, 2, 3, 4])).toBe(0)
    expect(multiShare(three, item, [0, 1, 2, 3, 4])).toBeCloseTo(1 / 3)
  })
  it('reads the positions through the shuffled order', () => {
    expect(multiShare(two, { ...item, order: [4, 3, 2, 1, 0] }, [3, 4])).toBe(1)
  })
  it('is scored as full, partial, wrong or blank, and a partial one is to review', () => {
    const b = { ...bank, questions: [two] }
    const paper: Paper = { examId: 'e', seed: 1, short: 0, items: [{ ...item, id: two.id }] }
    const of = (a: Answer) => scorePaper(b, paper, a === undefined ? {} : { [two.id]: a }, {}).items[0]
    expect(of([0, 1])).toMatchObject({ state: 'right', earned: 2 })
    expect(of([0])).toMatchObject({ state: 'partial', earned: 1 })
    expect(of([3])).toMatchObject({ state: 'wrong', earned: 0 })
    expect(of([])).toMatchObject({ state: 'blank', earned: 0 })
    expect(of(undefined)).toMatchObject({ state: 'blank', earned: 0 })
    expect(reviewTopics([of([0])])[0]).toMatchObject({ wrong: 1, missed: 1, lost: 1 })
  })
  it('splits a full paper by part and by session', () => {
    const p = paperFor(bank, DG_EXAM, 3)
    const answers = Object.fromEntries(p.items.map((it) => {
      const x = byId.get(it.id)!
      const right = it.order.flatMap((o, pos) => (x.options![o].right ? [pos] : []))
      return [it.id, x.kind === 'multi' ? right : right[0]]
    }))
    const r = scorePaper(bank, p, answers, {})
    expect(r.total).toBeCloseTo(20, 2)
    const b = dgBreakdown(bank, r)
    expect(b.parts.map((x) => [x.id, x.questions])).toEqual([['A', 20], ['B', 8], ['C', 8]])
    expect(b.parts.map((x) => Math.round(x.max * 100) / 100)).toEqual([10, 6, 4])
    expect(b.sessions.map((x) => x.id)).toEqual(['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6'])
    expect(b.sessions.reduce((a, x) => a + x.max, 0)).toBeCloseTo(20, 2)
    // the paper kept with the attempt gives the same points after a reload
    expect(paperOf(bank, DG_EXAM, 3, p.items.map(({ id, points }) => ({ id, points }))).items).toEqual(p.items)
  })
})

describe('the import', () => {
  const broken = (change: (s: DgSource) => void) => () => {
    const s = source()
    change(s)
    toDgBank(s)
  }
  it('turns the source into a bank that passes the checker, without the private references', () => {
    expect(checkBank(bank, true).errors).toEqual([])
    expect(bank.cases).toHaveLength(2)
    expect(JSON.stringify(bank)).not.toContain('private note')
    expect(byId.get('a0')!.sourceRef).toBe('Session 1')
    expect(bank.topics[0]).toEqual({ id: 'dg-topic-1', title: 'Topic 1', part: 'ch1', lesson: 1 })
  })
  it('reads fenced JSON, and says when there is nothing to read', () => {
    expect(parseDgSource('```json\n{"questions":[]}\n```').cases).toEqual([])
    expect(() => parseDgSource(' ')).toThrow(/empty/)
    expect(() => parseDgSource('{')).toThrow(/not JSON/)
    expect(() => parseDgSource('{}')).toThrow(/questions/)
  })
  it('splits a topic name used in a second session, and titles the known ones', () => {
    const s = source()
    s.questions[0].topic = 'dg-value-chain'
    const other = s.questions.find((q) => q.session === 2)!
    other.topic = 'dg-value-chain'
    const topics = toDgBank(s).topics.filter((t) => t.id.startsWith('dg-value-chain'))
    expect(topics.map((t) => [t.id, t.title, t.lesson])).toEqual([['dg-value-chain', 'The data-to-value chain', 1], ['dg-value-chain-s2', 'The data-to-value chain', 2]])
  })
  it('refuses what the format does not allow', () => {
    expect(broken((s) => (s.questions[1].id = 'a0'))).toThrow(/duplicate question id/)
    expect(broken((s) => (s.cases[1].id = 'x'))).toThrow(/duplicate case id/)
    expect(broken((s) => (s.questions[0].options = opts(4, [0, 1])))).toThrow(/exactly one right/)
    expect(broken((s) => (s.questions[36].options = opts(5, [0])))).toThrow(/two or three/)
    expect(broken((s) => (s.questions[36].options = opts(5, [0, 1, 2, 3])))).toThrow(/two or three/)
    expect(broken((s) => (s.questions[0].options[2].why = ' '))).toThrow(/option C has no why/)
    expect(broken((s) => (s.questions[0].session = 7))).toThrow(/session must be 1 to 6/)
    expect(broken((s) => (s.questions[0].part = 'C'))).toThrow(/inside a case/)
    expect(broken((s) => (s.topics = [{ id: 'topic-1', title: 'T', session: 1 }]))).toThrow(/unknown topic "topic-2"/)
  })
})

describe('the committed bank', () => {
  const committed = JSON.parse(readFileSync('src/data/examBanks/dg.bank.json', 'utf8')) as ExamBank
  it('passes the checker and fills something of every part', () => {
    expect(checkBank(committed, true).errors).toEqual([])
    const p = paperFor(committed, DG_EXAM, 1)
    expect(new Set(p.items.map((i) => dgPartOf(committed.questions.find((x) => x.id === i.id)!)))).toEqual(new Set(['A', 'B', 'C']))
    expect(JSON.stringify(committed)).not.toMatch(/\u2014/)
  })
})

describe('Try it by choosing', () => {
  const chapters = CHAPTERS.filter((c) => !c.single)
  const picks = chapters.flatMap((c) => [c.pick!, ...c.extraTasks!.map((t) => t.pick!)])
  it('has two tasks in every chapter, four parts each, one right option of four', () => {
    expect(picks).toHaveLength(12)
    for (const p of picks) {
      expect(p.parts).toHaveLength(4)
      for (const part of p.parts) {
        const [g] = part.groups!
        expect(new Set(g.options).size).toBe(4)
        expect(g.options).toContain(g.right[0])
        expect(part.why).toBeTruthy()
      }
    }
    expect(JSON.stringify(picks)).not.toMatch(/\u2014/)
  })
  it('keeps the order for a task id, and does not always put the right one in one place', () => {
    const list = ['a', 'b', 'c', 'd']
    expect(seededOrder(list, 'x.0')).toEqual(seededOrder(list, 'x.0'))
    expect([...seededOrder(list, 'x.0')].sort()).toEqual(list)
    const places = picks.flatMap((p) => p.parts.map((x) => x.groups![0].options.indexOf(x.groups![0].right[0])))
    expect(new Set(places).size).toBe(4)
  })
})

describe('the Exam sprint facts', () => {
  const file = JSON.parse(readFileSync('src/data/dgShort/sprint.json', 'utf8')) as { facts: Record<string, unknown>[] }
  const { facts, problems } = parseSprint(file)
  it('reads all 36, by tier 18, 28 and 36', () => {
    expect(problems).toEqual([])
    expect(SPRINT_LENGTHS.map((l) => factsFor(facts, l.minutes).length)).toEqual([18, 28, 36])
    expect(new Set(facts.map((f) => f.id)).size).toBe(36)
  })
  it('names a topic of the bank and a chapter, and ships no note about the sources', () => {
    const topics = new Set((dgFile as unknown as ExamBank).topics.map((t) => t.id))
    for (const f of facts) {
      expect(topics.has(f.topic), f.id).toBe(true)
      expect(f.session, f.id).toBeGreaterThanOrEqual(1)
    }
    expect(JSON.stringify(file)).not.toMatch(/"sourceRef"|"evidence":|\.txt|\u2014/)
  })
  it('has an address of its own, with a print view', () => {
    expect(courseFromHash('#course=dg&theory=sprint&print=45')).toMatchObject({ theory: 'sprint', print: 45 })
    expect(courseFromHash('#course=dg&sprint=1')).toMatchObject({ theory: 'sprint' })
    expect(courseFromHash(courseHash({ course: 'dg', theory: 'sprint', print: 30 }))).toMatchObject({ theory: 'sprint', print: 30 })
    expect(courseFromHash('#course=dg&theory=sprint&print=7')!.print).toBeUndefined()
  })
})
