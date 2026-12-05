// "Build a quiz" (src/core/quizBuild.ts), the pack fields it reads (`length`, `section` in readPack) and the tags of every built-in
// vote question (each has a length and a section, so the plan builder's contents and the quiz see them all).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MIX_PRESETS, buildQuiz, lengthOf, minutesProblem, mixCounts, mixProblem, quizSummary, secondsOf, type QuizCandidate } from '../src/core/quizBuild'
import { PACK_FORMAT, SECTION_MAX, packLinkText, readPack } from '../src/core/lessonPack'
import { PLAN_MAX, type QuestionLength } from '../src/core/lesson'
import { SHOP_VOTES, VOTES, WARMUP } from '../src/data/lessonVotes'

const pool = (spec: string, sections = ['A', 'B', 'C']): QuizCandidate[] =>
  [...spec].map((c, i) => ({ key: `k${i + 1}`, length: ({ s: 'short', m: 'medium', l: 'long', '?': undefined } as const)[c as 's'], section: sections[i % sections.length] }))
const lengthsOf = (p: QuizCandidate[], keys: string[]) => keys.map((k) => lengthOf(p.find((q) => q.key === k)!))
const big = pool('s'.repeat(30) + 'm'.repeat(30) + 'l'.repeat(30))

describe('buildQuiz', () => {
  it('fills the minutes without going over, with the mix', () => {
    for (const [name, { mix }] of Object.entries(MIX_PRESETS))
      for (const minutes of [5, 10, 15, 25, 40]) {
        const r = buildQuiz(big, { minutes, mix, seed: 1, max: 100 })
        expect(r.seconds, `${name} ${minutes}`).toBeLessThanOrEqual(minutes * 60)
        expect(r.seconds, `${name} ${minutes}`).toBeGreaterThan(minutes * 60 - 105) // not much time left unused
        expect(r.notes).toEqual([])
        const n = r.keys.length
        const want = mixCounts(n, mix)
        for (const l of ['short', 'medium', 'long'] as const) expect(Math.abs(r.counts[l] - want[l]), `${name} ${minutes} ${l}`).toBeLessThanOrEqual(2)
      }
  })
  it('15 minutes Balanced: the counts and the summary line', () => {
    const r = buildQuiz(big, { minutes: 15, mix: MIX_PRESETS.balanced.mix, seed: 7, max: 100 })
    expect(r.counts).toEqual(mixCounts(r.keys.length, MIX_PRESETS.balanced.mix))
    expect(quizSummary(lengthsOf(big, r.keys))).toBe(`${r.keys.length} questions, ≈${Math.round(r.seconds / 60)} min: ${r.counts.short} quick, ${r.counts.medium} medium, ${r.counts.long} long`)
  })
  it('the same seed gives the same pick; another seed another; keys in file order', () => {
    const o = { minutes: 10, mix: MIX_PRESETS.balanced.mix, seed: 42, max: 100 }
    const a = buildQuiz(big, o)
    expect(buildQuiz(big, o)).toEqual(a)
    expect(buildQuiz(big, { ...o, seed: 43 }).keys).not.toEqual(a.keys)
    const at = a.keys.map((k) => big.findIndex((q) => q.key === k))
    expect([...at].sort((x, y) => x - y)).toEqual(at)
  })
  it('★ questions first, sections spread', () => {
    const p = pool('ssssssmmmmmm', ['A', 'A', 'A', 'B', 'B', 'C']).map((q, i) => ({ ...q, star: i === 11 }))
    const r = buildQuiz(p, { minutes: 5, mix: [50, 50, 0], seed: 3, max: 100 })
    expect(r.keys).toContain('k12')
    const secs = r.keys.map((k) => p.find((q) => q.key === k)!.section)
    expect(new Set(secs).size).toBe(3)
  })
  it('a length the pool lacks is filled from the nearest one, and the note says so', () => {
    const p = pool('ssssssssmmmmmmmml') // one long only
    const r = buildQuiz(p, { minutes: 10, mix: MIX_PRESETS.deep.mix, seed: 1, max: 100 })
    expect(r.counts.long).toBe(1)
    expect(r.counts.medium).toBeGreaterThan(r.counts.short)
    expect(r.notes.join(' ')).toMatch(/^Only 1 long question to choose from: \d+ medium( and \d+ quick)? instead\.$/)
    expect(r.seconds).toBeLessThanOrEqual(600)
  })
  it('untagged questions count as medium', () => {
    const p = pool('??????????')
    const r = buildQuiz(p, { minutes: 5, mix: MIX_PRESETS.balanced.mix, seed: 1, max: 100 })
    expect(r.counts).toEqual({ short: 0, medium: 5, long: 0 })
    expect(r.notes.join(' ')).toContain('No quick questions to choose from')
    expect(r.seconds).toBe(5 * secondsOf('medium'))
  })
  it('a pool smaller than the minutes: all ticked, and said', () => {
    const p = pool('sml')
    const r = buildQuiz(p, { minutes: 30, mix: MIX_PRESETS.balanced.mix, seed: 1, max: 100 })
    expect(r.keys).toEqual(['k1', 'k2', 'k3'])
    expect(r.notes.at(-1)).toBe('All 3 questions are ticked, ≈3 min: fewer than 30 minutes.')
  })
  it('empty pool, no room in the plan, too few minutes for a long-only pool', () => {
    expect(buildQuiz([], { minutes: 15, mix: MIX_PRESETS.balanced.mix, seed: 1, max: 20 })).toEqual({ keys: [], counts: { short: 0, medium: 0, long: 0 }, seconds: 0, notes: ['There are no questions to choose from.'] })
    expect(buildQuiz(big, { minutes: 15, mix: MIX_PRESETS.balanced.mix, seed: 1, max: 0 }).notes).toEqual(['The plan is full: untick something first.'])
    expect(buildQuiz(pool('l'), { minutes: 1, mix: MIX_PRESETS.balanced.mix, seed: 1, max: 20 }).notes.at(-1)).toBe('1 minutes is too short for one question.')
  })
  it('stops at the room the plan has, and says so', () => {
    const r = buildQuiz(pool('s'.repeat(40)), { minutes: 40, mix: MIX_PRESETS.light.mix, seed: 1, max: PLAN_MAX - 2 })
    expect(r.keys).toHaveLength(PLAN_MAX - 2)
    expect(r.notes.at(-1)).toMatch(new RegExp(`^A plan holds at most ${PLAN_MAX} items, so the quiz stops at 18 questions`))
  })
})

describe('mix and minutes checks', () => {
  it('Custom mix must add up to 100', () => {
    expect(mixProblem([50, 30, 20])).toBeNull()
    expect(mixProblem([100, 0, 0])).toBeNull()
    expect(mixProblem([50, 30, 10])).toBe('The three shares add up to 90, not 100.')
    expect(mixProblem([50, 30, 20.5])).toBe('Each share is a whole number from 0 to 100.')
    expect(mixProblem([150, -50, 0])).toBe('Each share is a whole number from 0 to 100.')
    expect(mixProblem([NaN, 50, 50])).toBe('Each share is a whole number from 0 to 100.')
  })
  it('minutes 5 to 40', () => {
    for (const m of [5, 15, 40]) expect(minutesProblem(m)).toBeNull()
    for (const m of [4, 41, 0, NaN, 7.5]) expect(minutesProblem(m)).toBe('Minutes: a whole number from 5 to 40.')
  })
  it('mixCounts adds up to n and follows the shares', () => {
    expect(mixCounts(10, [60, 30, 10])).toEqual({ short: 6, medium: 3, long: 1 })
    expect(mixCounts(12, [40, 40, 20])).toEqual({ short: 5, medium: 5, long: 2 })
    for (let n = 0; n < 25; n++) for (const { mix } of Object.values(MIX_PRESETS)) expect(Object.values(mixCounts(n, mix)).reduce((a, b) => a + b, 0)).toBe(n)
  })
})

describe('readPack: length and section', () => {
  const pack = (q: Record<string, unknown>) =>
    JSON.stringify({ format: PACK_FORMAT, version: 1, id: 't', title: 'T', questions: [{ id: 'a', question: 'Q?', right: 0, options: [{ text: 'x' }, { text: 'y' }], ...q }] })
  it('reads both, trims, accepts any case and "quick"', () => {
    const r = readPack(pack({ length: ' Long ', section: '  Joins   and keys ' }))
    expect(r.ok && r.pack.questions[0]).toMatchObject({ length: 'long', section: 'Joins and keys' })
    const q = readPack(pack({ length: 'quick' }))
    expect(q.ok && q.pack.questions[0].length).toBe('short')
  })
  it('a pack without them opens as before (no length: counted as medium)', () => {
    const r = readPack(pack({}))
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect('length' in r.pack.questions[0]).toBe(false)
      expect('section' in r.pack.questions[0]).toBe(false)
      expect(lengthOf(r.pack.questions[0])).toBe('medium')
    }
  })
  it('a wrong value is listed with the other problems', () => {
    const r = readPack(pack({ length: 'huge', section: 'x'.repeat(SECTION_MAX + 1) }))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors).toEqual(['Question 1 (a): "length" should be short, medium or long.', `Question 1 (a): "section" is longer than ${SECTION_MAX} characters.`])
    const n = readPack(pack({ length: 3, section: 7 }))
    expect(!n.ok && n.errors).toEqual(['Question 1 (a): "length" should be short, medium or long.', 'Question 1 (a): "section" should be text.'])
  })
  it('the pack link keeps them', () => {
    const r = readPack(pack({ length: 'short', section: 'Filtering' }))
    if (!r.ok) throw new Error('no')
    const again = readPack(packLinkText(r.pack))
    expect(again.ok && again.pack.questions[0]).toMatchObject({ length: 'short', section: 'Filtering' })
  })
  it('the example pack has every question tagged, with all three lengths', () => {
    const r = readPack(readFileSync('tests/fixtures/lesson-pack-demo.json', 'utf8'))
    if (!r.ok) throw new Error(r.errors.join('\n'))
    expect(r.pack.questions.every((q) => q.length && q.section)).toBe(true)
    expect(new Set(r.pack.questions.map((q) => q.length))).toEqual(new Set(['short', 'medium', 'long']))
  })
})

describe('built-in vote questions are tagged', () => {
  const all: { key: string; length?: QuestionLength; section?: string }[] = [
    ...WARMUP.map((q, i) => ({ key: `w${i + 1}`, length: q.length, section: q.section })),
    ...SHOP_VOTES.map((q, i) => ({ key: `d${i + 1}`, length: q.length, section: q.section })),
    ...Object.entries(VOTES).flatMap(([set, qs]) => qs.map((q, i) => ({ key: `v:${set}:${i + 1}`, length: q.length, section: q.section }))),
  ]
  it.each(all)('$key has a length and a section', ({ length, section }) => {
    expect(['short', 'medium', 'long']).toContain(length)
    expect(section && section.length <= SECTION_MAX && section === section.trim()).toBeTruthy()
  })
  it('each dataset has quick, medium and long questions', () => {
    const kaiyo = all.filter((q) => !q.key.startsWith('d'))
    const shop = all.filter((q) => q.key.startsWith('d'))
    for (const set of [kaiyo, shop]) expect(new Set(set.map((q) => q.length))).toEqual(new Set(['short', 'medium', 'long']))
  })
})

describe('the example pack (what e2e/quizBuild.spec.ts sees)', () => {
  const r = readPack(readFileSync('tests/fixtures/lesson-pack-demo.json', 'utf8'))
  if (!r.ok) throw new Error(r.errors.join('\n'))
  const p = r.pack.questions.map((q, i) => ({ key: `q${i + 1}`, length: q.length, section: q.section!, star: q.star }))
  const run = (minutes: number, mix: keyof typeof MIX_PRESETS) => {
    const b = buildQuiz(p, { minutes, mix: MIX_PRESETS[mix].mix, seed: 1, max: PLAN_MAX - 2 })
    return { keys: b.keys, notes: b.notes, summary: quizSummary(lengthsOf(p, b.keys)) }
  }
  it('Light, 5 minutes: five questions, one quick short', () => {
    expect(run(5, 'light')).toEqual({ keys: ['q1', 'q2', 'q3', 'q4', 'q6'], notes: ['Only 2 quick questions to choose from: 1 long instead.'], summary: '5 questions, ≈5 min: 2 quick, 2 medium, 1 long' })
  })
  it('Deep, 10 minutes: the whole pack, fewer minutes than asked', () => {
    expect(run(10, 'deep')).toEqual({ keys: ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'], notes: ['All 6 questions are ticked, ≈7 min: fewer than 10 minutes.'], summary: '6 questions, ≈7 min: 2 quick, 2 medium, 2 long' })
  })
})
