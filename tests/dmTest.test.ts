// The tests of the Data Mining course page (src/core/dmTest.ts): every chapter is mapped, no question twice, every id exists, the
// minimums, the same address drawing the same test, the mock scoring of a mix, and the best scores.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { mergeBanks, scorePaper, type ExamBank } from '../src/core/examBank'
import { courseFromHash, courseHash } from '../src/core/courseLink'
import { courseParts, PART_NAMES } from '../src/core/dmCourse'
import { CHAPTER_COUNT, MIX_SIZES, TOPIC_MIN, betterBest, buildTest, chapterHasTest, gradableIn, parseTestBests, topicHasTest } from '../src/core/dmTest'
import { CARD_TOPIC, DM_CARDS } from '../src/data/dmCards'

const DIR = 'src/data/examBanks'
const files = readdirSync(DIR).filter((f) => /^dm(-[^.]*)?\.bank\.json$/.test(f)).sort()
const bank = mergeBanks(files.map((f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as ExamBank)).bank
const chapters = courseParts(bank, DM_CARDS, CARD_TOPIC)
const ids = new Set(bank.questions.map((q) => q.id))

describe('chapters', () => {
  it('maps every topic of the bank to one named chapter', () => {
    const listed = chapters.flatMap((c) => c.topics.map((t) => t.topic.id))
    expect([...listed].sort()).toEqual(bank.topics.map((t) => t.id).sort())
    expect(new Set(listed).size).toBe(listed.length)
    for (const c of chapters) expect(PART_NAMES[c.id], c.id).toBeTruthy()
  })
  it('puts every question in a chapter', () => {
    const total = chapters.reduce((n, c) => n + c.topics.reduce((m, t) => m + t.questions, 0), 0)
    expect(total).toBe(bank.questions.length)
    expect(ids.size).toBe(bank.questions.length)
  })
  it('has a test for every chapter today', () => {
    for (const c of chapters) expect(chapterHasTest(bank, c.id), c.id).toBe(true)
  })
})

describe('chapter and topic tests', () => {
  it('draws existing questions, none twice, over as many topics as it can, several seeds', () => {
    for (const c of chapters) {
      for (const seed of [1, 2, 99]) {
        const t = buildTest(bank, { test: c.id, seed }, DM_CARDS, CARD_TOPIC)!
        const got = t.paper.items.map((i) => i.id)
        expect(got.length).toBeGreaterThanOrEqual(5)
        expect(got.length).toBeLessThanOrEqual(CHAPTER_COUNT)
        expect(new Set(got).size).toBe(got.length)
        for (const id of got) expect(ids.has(id), id).toBe(true)
        const topics = new Set(got.map((id) => bank.questions.find((q) => q.id === id)!.topic))
        const withQ = c.topics.filter((x) => gradableIn(bank, [x.topic.id]).length).length
        expect(topics.size).toBe(Math.min(got.length, withQ))
        expect(t.penalty).toBe(0)
      }
    }
  })
  it('is the same for the same seed and another for the next', () => {
    const of = (seed: number) => buildTest(bank, { test: 'clust', seed })!.paper.items.map((i) => i.id)
    expect(of(3)).toEqual(of(3))
    expect(of(3)).not.toEqual(of(4))
  })
  it('offers a topic test only from 4 questions, essays not asked', () => {
    for (const t of bank.topics) {
      const n = bank.questions.filter((q) => q.topic === t.id).length
      expect(topicHasTest(bank, t.id), t.id).toBe(n >= TOPIC_MIN)
      const built = buildTest(bank, { test: t.id })
      if (built) expect(built.paper.items.every((i) => bank.questions.find((q) => q.id === i.id)!.kind !== 'essay')).toBe(true)
      if (n >= TOPIC_MIN) expect(built!.paper.items.every((i) => bank.questions.find((q) => q.id === i.id)!.topic === t.id)).toBe(true)
      else expect(built).toBeNull()
    }
  })
  it('has no test for an unknown chapter or a chapter with too few questions', () => {
    expect(buildTest(bank, { test: 'nope' })).toBeNull()
    const thin: ExamBank = { ...bank, questions: bank.questions.filter((q) => q.topic === 'intro-01').slice(0, 4) }
    expect(chapterHasTest(thin, 'intro')).toBe(false)
    expect(buildTest(thin, { test: 'intro' })).toBeNull()
  })
})

describe('several chapters', () => {
  it('draws pick-one questions of the chosen chapters only, with the mock scoring', () => {
    for (const n of MIX_SIZES) {
      const t = buildTest(bank, { test: 'mix', parts: ['rfm', 'som'], n, seed: 7 }, DM_CARDS, CARD_TOPIC)!
      const qs = t.paper.items.map((i) => bank.questions.find((q) => q.id === i.id)!)
      expect(qs).toHaveLength(Math.min(n, gradableIn(bank, bank.topics.filter((x) => ['rfm', 'som'].includes(x.part!)).map((x) => x.id), true).length))
      expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length)
      for (const q of qs) {
        expect(q.kind).toBe('mcq')
        expect(['rfm', 'som']).toContain(bank.topics.find((x) => x.id === q.topic)!.part)
      }
      expect(t.points).toBeCloseTo(0.666667, 5)
      expect(t.penalty).toBe(0.25)
      const right = Object.fromEntries(t.paper.items.map((i) => [i.id, i.order.findIndex((o) => bank.questions.find((q) => q.id === i.id)!.options![o].right)]))
      expect(scorePaper(bank, t.paper, right, {}, t.penalty).total).toBeCloseTo(qs.length * 0.666667, 2)
    }
  })
  it('says so when the chapters hold fewer than asked, and is nothing without a chapter', () => {
    // one topic only, so the chapter holds fewer than the 30 asked for
    const few: ExamBank = { ...bank, questions: bank.questions.filter((q) => q.topic === 'assoc-01') }
    const t = buildTest(few, { test: 'mix', parts: ['assoc'], n: 30 })!
    expect(t.paper.items.length).toBeLessThan(30)
    expect(t.note).toContain('Only')
    expect(buildTest(bank, { test: 'mix', parts: [] })).toBeNull()
    expect(buildTest(bank, { test: 'mix', parts: ['nope'] })).toBeNull()
    // a size that is not offered falls back to 20
    expect(buildTest(bank, { test: 'mix', parts: ['clust'], n: 7 })!.paper.items).toHaveLength(20)
  })
})

describe('the address', () => {
  it('reads and writes tests, and keeps the old links', () => {
    expect(courseFromHash('#course=dm&test=clust')).toMatchObject({ test: 'clust', seed: null, topic: null })
    const h = courseHash({ course: 'dm', test: 'mix', parts: ['rfm', 'som'], n: 20, seed: 5 })
    expect(h).toBe('#course=dm&test=mix&parts=rfm,som&n=20&seed=5')
    expect(courseFromHash(h)).toMatchObject({ test: 'mix', parts: ['rfm', 'som'], n: 20, seed: 5 })
    expect(courseFromHash('#course=dm&test=<x>')!.test).toBeUndefined()
    expect(courseFromHash('#course=dm&topic=som-02&gen=som-update&seed=42')).toMatchObject({ topic: 'som-02', gen: 'som-update', seed: 42 })
    expect(courseHash({ course: 'dm', topic: 'som-02', gen: 'som-update', seed: 42 })).toBe('#course=dm&topic=som-02&gen=som-update&seed=42')
    expect(courseFromHash('#course=dm&gen=som-update&seed=42')).toMatchObject({ topic: null, gen: 'som-update', seed: 42 })
  })
})

describe('best scores', () => {
  it('keeps one entry per test, the better one, and drops rubbish', () => {
    let all = betterBest({}, 'a', 6, 10)
    all = betterBest(all, 'a', 4, 10)
    expect(all).toEqual({ a: { score: 6, max: 10 } })
    all = betterBest(all, 'a', 8, 10)
    all = betterBest(all, 'a', 8, 10)
    expect(all).toEqual({ a: { score: 8, max: 10 } })
    expect(betterBest(all, 'b', -1, 10).b).toEqual({ score: 0, max: 10 })
    expect(betterBest(all, 'b', 1, 0)).toBe(all)
    expect(parseTestBests('{"a":{"score":1,"max":2},"b":{"score":"x","max":2},"c":null}')).toEqual({ a: { score: 1, max: 2 } })
    expect(parseTestBests('nonsense')).toEqual({})
    expect(parseTestBests(null)).toEqual({})
  })
})
