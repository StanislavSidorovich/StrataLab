import { describe, expect, it } from 'vitest'
import { drawPaper, mergeBanks, weightedQuotas, type ExamBank } from '../src/core/examBank'
import main from '../src/data/examBanks/dm.bank.json'
import figures from '../src/data/examBanks/dm-figures.bank.json'

const bank = mergeBanks([main, figures] as unknown as ExamBank[]).bank
const FULL = ['dm-2026', 'dm-exam-level', 'dm-full']
/** topics new on the 2026/27 slides: a full exam always holds at least one question from them */
const NEW = ['hdbscan-01', 'spect-01', 'spect-02', 'eval-05', 'eval-06', 'eval-08']
const topicOf = new Map(bank.questions.map((q) => [q.id, q.topic]))

describe('the DM mock follows the slides of the year', () => {
  it('has topic weights that add up to 1, and every weighted topic has a question to draw', () => {
    expect(bank.topics.reduce((a, t) => a + (t.weight ?? 0), 0)).toBeCloseTo(1, 2)
    for (const t of bank.topics) if (t.weight) expect(bank.questions.some((q) => q.topic === t.id && q.mock !== false), t.id).toBe(true)
  })

  it('every full exam over 200 seeds: full length, no repeat, a new topic, at most one DBCV, no excluded question', () => {
    const out = new Set(bank.questions.filter((q) => q.mock === false).map((q) => q.id))
    for (const id of FULL) {
      const exam = bank.exams.find((e) => e.id === id)!
      for (let seed = 1; seed <= 200; seed++) {
        const p = drawPaper(bank, exam, seed)
        const ids = p.items.map((i) => i.id)
        const topics = ids.map((x) => topicOf.get(x)!)
        expect([id, seed, p.short, new Set(ids).size]).toEqual([id, seed, 0, ids.length])
        expect(topics.some((t) => NEW.includes(t)), `${id} ${seed}`).toBe(true)
        expect(topics.filter((t) => t === 'eval-07').length, `${id} ${seed}`).toBeLessThanOrEqual(1)
        expect(ids.filter((x) => out.has(x))).toEqual([])
      }
    }
  })

  it('brings every one of the new topics over the seeds', () => {
    const exam = bank.exams.find((e) => e.id === 'dm-2026')!
    const seen = new Set<string>()
    for (let seed = 1; seed <= 200; seed++) for (const i of drawPaper(bank, exam, seed).items) seen.add(topicOf.get(i.id)!)
    for (const t of [...NEW, 'eval-07']) expect(seen.has(t), t).toBe(true)
  })
})

describe('weightedQuotas with a seeded rest', () => {
  const topics = [
    { id: 'big', weight: 7.4, available: 20 },
    { id: 'small', weight: 0.4, available: 5 },
    { id: 'rest', weight: 2.2, available: 20 },
    { id: 'none', weight: 0, available: 5 },
  ]
  /** a fixed sequence of numbers in [0, 1) */
  const rnd = (seed: number) => () => (seed = (seed * 9301 + 49297) % 233280) / 233280

  it('always gives the whole count, and a small topic its share on average', () => {
    let small = 0
    for (let s = 1; s <= 1000; s++) {
      const q = weightedQuotas(10, topics, rnd(s))
      expect([...q.values()].reduce((a, b) => a + b, 0)).toBe(10)
      expect(q.get('none')).toBe(0)
      expect(q.get('big')).toBeGreaterThanOrEqual(7)
      small += q.get('small')!
    }
    expect(small / 1000).toBeGreaterThan(0.33)
    expect(small / 1000).toBeLessThan(0.47)
    // without a seed the same small share never gets a turn
    expect(weightedQuotas(10, topics).get('small')).toBe(0)
  })
})

describe('maxPerPaper', () => {
  const q = (id: string, topic: string) => ({ id, topic, kind: 'tf', level: 'basic', stem: id, answer: true })
  const b = {
    topics: [
      { id: 'a', title: 'A', weight: 9, maxPerPaper: 1 },
      { id: 'b', title: 'B', weight: 1 },
    ],
    questions: [q('a1', 'a'), q('a2', 'a'), q('a3', 'a'), q('b1', 'b'), q('b2', 'b'), q('b3', 'b')],
  } as unknown as ExamBank

  it('holds over the groups of a paper, weighted or not', () => {
    const group = { kind: 'tf' as const, count: 2, points: 1 }
    for (const byWeight of [true, false])
      for (let seed = 1; seed <= 30; seed++) {
        const p = drawPaper(b, { id: 'e', title: 'E', draw: [{ ...group, byWeight }, { ...group, byWeight }] }, seed)
        expect(p.items.filter((i) => i.id.startsWith('a')).length).toBeLessThanOrEqual(1)
      }
  })
})
