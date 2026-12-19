// Figure questions (spec v1.2): the `figure` field, the exam draw's `figure` filter and `mix`, and the shipped Data Mining figures.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FIGURE_MAX_BYTES, checkBank, drawPaper, mergeBanks, type BankQuestion, type ExamBank } from '../src/core/examBank'

const mcq = (id: string, extra: Partial<BankQuestion> = {}): BankQuestion => ({
  id, topic: 't', kind: 'mcq', level: 'core', stem: `Question ${id}?`,
  options: [0, 1, 2, 3].map((i) => ({ text: `option ${i} of ${id}`, why: `why ${i}`, ...(i === 0 ? { right: true } : {}) })),
  why: 'The idea.', source: 'own', sourceRef: 'slide 1', ...extra,
})
const fig = (src = 'figures/dm/a.svg', alt = 'A scatter plot with two groups of points and one far away point.') => ({ src, alt })
const bank = (qs: BankQuestion[], exams: ExamBank['exams'] = []): ExamBank => ({ format: 'quaera-exam-bank', version: 1, course: 'dm', title: 'T', topics: [{ id: 't', title: 'T', part: 'p', weight: 1 }], questions: qs, exams })

describe('figure field', () => {
  it('accepts a figure with a path under figures/ and an alt text', () => {
    expect(checkBank(bank([mcq('a', { figure: { ...fig(), caption: 'Cap' } })]), true).errors).toEqual([])
  })
  it('refuses an empty alt, an unsafe or odd path and an empty caption', () => {
    const e = (f: unknown) => checkBank(bank([mcq('a', { figure: f as never })]), true).errors.join(' ')
    expect(e({ src: 'figures/dm/a.svg', alt: '  ' })).toMatch(/alt is empty/)
    expect(e({ src: '../secret.svg', alt: 'x y z x y z x y' })).toMatch(/figure\.src/)
    expect(e({ src: 'https://example.com/a.svg', alt: 'x y z x y z x y' })).toMatch(/figure\.src/)
    expect(e({ src: 'figures/dm/a.exe', alt: 'x y z x y z x y' })).toMatch(/figure\.src/)
    expect(e({ src: 'figures/dm/a.svg', alt: 'x y z x y z x y', caption: '' })).toMatch(/caption/)
    expect(e('figures/dm/a.svg')).toMatch(/figure must be an object/)
  })
  it('a question without a figure is as valid as before', () => expect(checkBank(bank([mcq('a')]), true)).toEqual({ errors: [], warnings: [] }))
})

describe('draw with figures', () => {
  const qs = [...Array.from({ length: 12 }, (_, i) => mcq(`p${i}`)), ...Array.from({ length: 6 }, (_, i) => mcq(`f${i}`, { figure: fig() }))]
  const exam = { id: 'x', title: 'X', draw: [{ kind: 'mcq' as const, count: 8, points: 1, figure: false }, { kind: 'mcq' as const, count: 4, points: 1, figure: true }], mix: true, seeds: [1] }
  it('figure: true / false split the pool, mix shuffles the groups together', () => {
    const b = bank(qs, [exam])
    const orders = new Set<string>()
    for (let seed = 1; seed <= 12; seed++) {
      const p = drawPaper(b, exam, seed)
      expect(p.short).toBe(0)
      expect(p.items.filter((i) => i.id.startsWith('f'))).toHaveLength(4)
      expect(new Set(p.items.map((i) => i.id)).size).toBe(12)
      orders.add(p.items.map((i) => i.id.startsWith('f')).join())
    }
    expect(orders.size).toBeGreaterThan(3)
    // without mix the figure group stays last
    const plain = drawPaper(bank(qs), { ...exam, mix: undefined }, 1)
    expect(plain.items.slice(0, 8).every((i) => i.id.startsWith('p'))).toBe(true)
  })
  it('a draw asking for more figure questions than exist is reported short', () => {
    const b = bank(qs)
    expect(drawPaper(b, { ...exam, draw: [{ kind: 'mcq', count: 9, points: 1, figure: true }] }, 1).short).toBe(3)
  })
})

describe('the shipped Data Mining figures', () => {
  const DIR = 'src/data/examBanks'
  const files = readdirSync(DIR).filter((f) => /^dm(-[^.]*)?\.bank\.json$/.test(f)).sort()
  const dm = mergeBanks(files.map((f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as ExamBank)).bank
  const withFig = dm.questions.filter((q) => q.figure)
  it('has a first batch of figure questions in several topics, every file there and small', () => {
    expect(withFig.length).toBeGreaterThanOrEqual(25)
    expect(new Set(withFig.map((q) => q.topic)).size).toBeGreaterThanOrEqual(12)
    expect(new Set(withFig.map((q) => q.level))).toEqual(new Set(['basic', 'core', 'exam']))
    for (const q of withFig) {
      const p = `public/${q.figure!.src}`
      expect(existsSync(p), `${q.id}: ${p}`).toBe(true)
      expect(statSync(p).size, p).toBeLessThanOrEqual(FIGURE_MAX_BYTES)
      expect(readFileSync(p, 'utf8'), p).toMatch(/<svg[\s>]/)
    }
  })
  it('the exam-format paper carries about a quarter figure questions, on every variant', () => {
    const exam = dm.exams.find((e) => e.id === 'dm-2026')!
    const fq = new Set(withFig.map((q) => q.id))
    for (const seed of [1, 2, 3, 4821, 77]) {
      const p = drawPaper(dm, exam, seed)
      expect(p.short, `seed ${seed}`).toBe(0)
      expect(p.items).toHaveLength(30)
      expect(p.items.filter((i) => fq.has(i.id)).length, `seed ${seed}`).toBe(7)
    }
  })
})
