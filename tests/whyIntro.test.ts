// The "Why this topic" cards of the exam prep page: every strip's mini tables and its result are produced by the real engine
// (T-SQL through the translator into DuckDB-WASM, as the page runs them) and must equal what the card shows.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openExamDb, type ExamDb } from './helpers/examDb'
import { SECTIONS, PAGE_SECTIONS } from '../src/data/examPrep'
import type { WhyTable } from '../src/data/practiceWhy'
import { whyKey } from '../src/core/whyIntro'

let db: ExamDb
beforeAll(async () => {
  db = await openExamDb()
}, 90_000)
beforeEach(() => db.restore())

const shown = (t: WhyTable) => ({ header: t.columns, rows: t.rows })
const withWhy = SECTIONS.filter((s) => s.why)

describe('why cards: texts', () => {
  it('every section of the lessons (1 to 8) has a card, the library page has none', () => {
    expect(SECTIONS.filter((s) => s.n >= 1).every((s) => s.why)).toBe(true)
    expect(SECTIONS.find((s) => s.n === 0)?.why).toBeUndefined()
  })
  it.each(withWhy.map((s) => [s.n, s] as const))('section %i: short, filled in, no em dash, shows 2 to 4 result rows', (_n, s) => {
    const w = s.why!
    for (const text of [w.title, w.buildsOn, w.problem, w.atWork, w.trap, ...w.inside, w.strip.note ?? '']) {
      expect(text).not.toMatch(/[—–]/)
    }
    expect(w.problem.length).toBeGreaterThan(40)
    expect(w.buildsOn.length).toBeLessThan(90)
    expect(w.inside.length).toBeGreaterThanOrEqual(3)
    expect(w.inside.length).toBeLessThanOrEqual(4)
    const o = w.strip.output
    if (o.kind !== 'refused') expect(o.table.rows.length).toBeGreaterThanOrEqual(2)
    for (const i of w.strip.inputs) expect(i.table.rows.length).toBeLessThanOrEqual(4)
    if (o.kind !== 'refused') expect(o.table.rows.length).toBeLessThanOrEqual(4)
  })
  it('a part of a long section carries its section\'s card, and the key is the section\'s', () => {
    for (const p of PAGE_SECTIONS.filter((p) => p.parent)) {
      const parent = SECTIONS.find((s) => s.id === p.parent)!
      expect(p.why).toBe(parent.why)
      expect(whyKey(p)).toBe(`why.${parent.id}`)
    }
  })
})

describe('why cards: every strip on the real data', () => {
  it.each(withWhy.map((s) => [s.n, s] as const))('section %i', async (_n, s) => {
    const { strip } = s.why!
    // the mini tables are real rows
    for (const input of strip.inputs) {
      const r = await db.run(input.sql)
      expect(r.data, input.sql).toEqual(shown(input.table))
    }
    const script = (strip.setup ? `${strip.setup}\nGO\n` : '') + strip.query
    const out = strip.output
    if (out.kind === 'refused') {
      // the engine says no, with the number and the sentence shown, and nothing was added
      const before = db.rows('SELECT count(*)::INT AS n FROM exam.loans, exam.books')[0].n
      let said = ''
      try {
        const r = await db.run(script)
        said = (r.output ?? []).filter((o) => o.kind === 'error').map((o) => o.text).join('\n') + r.messages.join('\n')
      } catch (e) {
        said = (e as Error).message
      }
      expect(said).toContain(`Msg ${out.code}`)
      expect(said).toContain(out.text)
      expect(db.rows('SELECT count(*)::INT AS n FROM exam.loans, exam.books')[0].n).toBe(before)
    } else if (out.kind === 'after') {
      const r = await db.run(script)
      expect(r.output?.filter((o) => o.kind === 'error') ?? []).toEqual([])
      const again = await db.run(strip.inputs[0].sql)
      expect(again.data).toEqual(shown(out.table))
      // the highlighted cells are exactly the cells that changed
      const before = strip.inputs[0].table
      const changed: [number, number][] = []
      out.table.rows.forEach((row, i) => row.forEach((v, j) => { if (v !== before.rows[i][j]) changed.push([i, j]) }))
      expect(out.table.mark ?? []).toEqual(changed)
    } else {
      const r = await db.run(script)
      expect(r.data).toEqual(shown(out.table))
    }
  }, 60_000)
})
