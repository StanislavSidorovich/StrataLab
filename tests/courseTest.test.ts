// The short tests of BPM and Data Governance: which questions a chapter and a topic test ask, the score, the mistakes, the
// saved run and the addresses (src/core/courseTest.ts, src/core/courseLink.ts). Run on the real banks and theory pages.
import { describe, expect, it } from 'vitest'
import { courseFromHash, courseHash } from '../src/core/courseLink'
import {
  TEST_SIZE,
  drawTest,
  hasAnswer,
  itemOf,
  missedIn,
  mistakeTopics,
  newRun,
  nextChapterPage,
  parseRun,
  scoreOf,
  shareOf,
  tally,
  testChapters,
  testOf,
  testable,
  type TheoryCourse,
} from '../src/core/courseTest'
import { applyMock, mistakeIds } from '../src/core/dmMistakes'
import type { BankQuestion, ExamBank } from '../src/core/examBank'
import { CHAPTERS as BPM_PAGES } from '../src/data/bpmShort/chapters'
import { CHAPTERS as DG_PAGES } from '../src/data/dgShort/chapters'
import bpmFile from '../src/data/examBanks/bpm.bank.json'
import dgFile from '../src/data/examBanks/dg.bank.json'

const bpm = bpmFile as unknown as ExamBank
const dg = dgFile as unknown as ExamBank
const pages = (c: TheoryCourse) => (c === 'bpm' ? BPM_PAGES : DG_PAGES).filter((p) => !p.single)
const bankOf = (c: TheoryCourse) => (c === 'bpm' ? bpm : dg)
const chaptersOf = (c: TheoryCourse) => testChapters(c, pages(c), bankOf(c))

describe.each(['bpm', 'dg'] as const)('%s chapters', (course) => {
  const bank = bankOf(course)
  const chapters = chaptersOf(course)

  it('holds every topic of the bank once, and every testable question', () => {
    expect(chapters.flatMap((c) => c.topics.map((t) => t.id)).sort()).toEqual(bank.topics.map((t) => t.id).sort())
    expect(chapters.flatMap((c) => c.topics.flatMap((t) => t.ids)).sort()).toEqual(bank.questions.filter(testable).map((q) => q.id).sort())
  })

  it('has a test for every chapter and topic, with no case question and no question twice', () => {
    for (const id of [...chapters.map((c) => c.id), ...bank.topics.map((t) => t.id)]) {
      const spec = testOf(bank, chapters, id)!
      expect(spec, id).not.toBeNull()
      const ids = drawTest(spec.pool, {}, 7)
      expect(ids.length, id).toBe(Math.min(TEST_SIZE, spec.pool.length))
      expect(new Set(ids).size).toBe(ids.length)
      expect(spec.pool.some((q) => q.case)).toBe(false)
    }
    expect(testOf(bank, chapters, 'no-such-topic')).toBeNull()
  })

  it('the next chapter after the last is none', () => {
    expect(nextChapterPage(chapters, chapters[chapters.length - 1].id)).toBeNull()
    expect(nextChapterPage(chapters, chapters[0].id)!.id).toBe(chapters[1].id)
  })
})

it('BPM chapters 3 and 6 are one chapter each, though the theory splits them', () => {
  const ids = chaptersOf('bpm').map((c) => c.id)
  expect(ids).toEqual(['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8'])
  expect(chaptersOf('bpm')[2].title).not.toMatch(/part/i)
})

const q = (id: string, topic = 't'): BankQuestion => ({ id, topic, kind: 'mcq', level: 'core', stem: id, source: 'own', sourceRef: 'x', options: [{ text: 'a', right: true, why: 'w' }, { text: 'b', why: 'w' }, { text: 'c', why: 'w' }, { text: 'd', why: 'w' }] })

describe('the draw', () => {
  const pool = Array.from({ length: 30 }, (_, i) => q(`q${i}`, `t${i % 3}`))

  it('asks the unseen and the wrong ones first', () => {
    const marks = Object.fromEntries(pool.map((x, i) => [x.id, i < 6 ? 'w' : i < 10 ? undefined : 'r']).filter(([, m]) => m)) as Record<string, 'w' | 'r'>
    for (const seed of [1, 2, 3]) expect(drawTest(pool, marks, seed).sort()).toEqual(pool.slice(0, 10).map((x) => x.id).sort())
  })

  it('fills up with questions already right when few are due, and asks them all again when everything is right', () => {
    const right = Object.fromEntries(pool.map((x) => [x.id, 'r' as const]))
    expect(drawTest(pool, right, 1)).toHaveLength(TEST_SIZE)
    const two = { ...right, q0: 'w' as const, q1: 'c' as const }
    expect(drawTest(pool, two, 1)).toContain('q0')
  })

  it('works with no question and with one', () => {
    expect(drawTest([], {}, 1)).toEqual([])
    expect(drawTest([q('a')], {}, 1)).toEqual(['a'])
    expect(testOf({ ...dg, topics: [{ id: 'empty', title: 'E', part: 'ch1' }], questions: [] }, testChapters('dg', [{ id: 'ch1', title: 'F' }], { ...dg, topics: [{ id: 'empty', title: 'E', part: 'ch1' }], questions: [] }), 'empty')!.pool).toEqual([])
  })
})

describe('the score', () => {
  const multi = dg.questions.find((x) => x.kind === 'multi' && !x.case)!
  const item = itemOf(multi, 5)
  const rightPos = item.order.map((oi, pos) => (multi.options![oi].right ? pos : -1)).filter((p) => p >= 0)
  const wrongPos = item.order.map((oi, pos) => (multi.options![oi].right ? -1 : pos)).filter((p) => p >= 0)

  it('scores "select all that apply" by the rule of the mock exam', () => {
    expect(shareOf(multi, item, rightPos)).toBe(1)
    expect(shareOf(multi, item, rightPos.slice(0, 1))).toBeCloseTo(1 / rightPos.length)
    expect(shareOf(multi, item, [...rightPos, wrongPos[0]])).toBeCloseTo((rightPos.length - 1) / rightPos.length)
    expect(shareOf(multi, item, [wrongPos[0]])).toBe(0)
    expect(shareOf(multi, item, undefined)).toBe(0)
    expect(hasAnswer([])).toBe(false)
    expect(hasAnswer(0)).toBe(true)
  })

  it('lists what is not fully right, and nothing when all are', () => {
    const run = { ...newRun([multi.id], 5), answers: { [multi.id]: rightPos } }
    expect(missedIn(dg, run)).toEqual([])
    expect(scoreOf(dg, run)).toBe(1)
    expect(missedIn(dg, { ...run, answers: { [multi.id]: rightPos.slice(0, 1) } })).toEqual([multi.id])
  })
})

describe('a saved run', () => {
  const ids = dg.questions.slice(0, 3).map((x) => x.id)
  it('drops ids the bank no longer has and keeps the place inside', () => {
    const raw = JSON.stringify({ ...newRun([ids[0], 'gone', ids[1]], 3), index: 9 })
    const run = parseRun(raw, dg)!
    expect(run.ids).toEqual([ids[0], ids[1]])
    expect(run.index).toBe(1)
  })
  it('is nothing when it is broken or nothing of it is left', () => {
    for (const raw of [null, '', 'x', '[]', '{"ids":1}', JSON.stringify(newRun(['gone'], 1))]) expect(parseRun(raw, dg)).toBeNull()
  })
})

describe('my mistakes', () => {
  it('lists wrong questions, case ones too, and not ids the bank lost', () => {
    const cased = dg.questions.find((x) => x.case)!
    const marks = { [cased.id]: 'w' as const, gone: 'w' as const, [dg.questions[0].id]: 'c' as const }
    expect(mistakeIds(marks, mistakeTopics(dg))).toEqual([cased.id])
    expect(mistakeIds({}, mistakeTopics(dg))).toEqual([])
  })
  it('a mock puts a partly right "select all" there too', () => {
    expect(applyMock({}, [{ id: 'a', state: 'partial' }, { id: 'b', state: 'blank' }])).toEqual({ a: 'w' })
  })
  it('counts per topic', () => {
    expect(tally(['a', 'b', 'c', 'd'], { a: 'r', b: 'w', c: 'c' })).toEqual({ total: 4, right: 2, wrong: 1, fresh: 1 })
  })
})

describe('addresses', () => {
  it.each(['bpm', 'dg'] as const)('%s: the list, a test and the mistakes', (course) => {
    expect(courseFromHash(courseHash({ course, tests: true }))).toMatchObject({ course, tests: true })
    expect(courseFromHash(courseHash({ course, test: 'ch3' }))).toMatchObject({ course, test: 'ch3' })
    expect(courseFromHash(courseHash({ course, mistakes: true }))).toMatchObject({ course, mistakes: true })
    for (const h of [courseHash({ course, tests: true }), courseHash({ course, test: 'ch3' }), courseHash({ course, mistakes: true })]) expect(courseFromHash(h)!.theory).toBeUndefined()
  })
  it('keeps the old theory addresses', () => {
    expect(courseFromHash('#course=bpm')).toMatchObject({ theory: '1' })
    expect(courseFromHash('#course=dg&theory=ch2&tab=more&test=x')).toMatchObject({ theory: 'ch2', tab: 'more' })
    expect(courseFromHash('#course=dg&theory=ch2&tab=more&test=x')!.test).toBeUndefined()
    expect(courseFromHash('#course=dg&test=NO%20SUCH')).toMatchObject({ theory: '1' })
  })
  it('every bank topic id fits in an address', () => {
    for (const t of [...bpm.topics, ...dg.topics]) expect(courseFromHash(courseHash({ course: 'dg', test: t.id }))!.test).toBe(t.id)
  })
})
