// The "Go deeper" theory of the exam prep page (src/data/deepTheory): data only. Every example runs through the page's own
// T-SQL path and must give what it says, every `query` table must give its rows on the fresh library, every task id must exist.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openExamDb, type ExamDb } from './helpers/examDb'
import { DEEP_BONUS, DEEP_THEORY, deepStepById, deepTheoryOf } from '../src/data/deepTheory'
import type { DeepCell, DeepStep, DeepTable } from '../src/data/deepTheory'
import { SECTIONS, SECTION_TASKS } from '../src/data/examPrep'
import { printedLines } from '../src/core/examPrep'
import { codeLines, notesFit } from '../src/core/annotated'

let db: ExamDb
beforeAll(async () => {
  db = await openExamDb()
}, 90_000)
beforeEach(() => db.restore())

const steps: { sectionId: string; step: DeepStep }[] = DEEP_THEORY.flatMap((s) => s.steps.map((step) => ({ sectionId: s.sectionId, step })))
const taskIds = new Set(SECTION_TASKS.flatMap((s) => s.taskIds))
const tables = (step: DeepStep): DeepTable[] => [step.before, step.after, ...(step.virtual ?? [])].filter((t): t is DeepTable => !!t)
/** The writing of the newer parts of a step: flow boxes, quiz questions and answers, and every note. */
const proseOf = (step: DeepStep): string[] => [
  ...(step.flow ? [step.flow.caption, ...step.flow.steps.flatMap((x) => [x.title, x.text])] : []),
  ...(step.quizzes ?? []).flatMap((q) => [q.ask, ...q.answer, ...(q.notes ?? []).filter((n): n is string => !!n)]),
  ...(step.notes ?? []).filter((n): n is string => !!n),
  ...(step.example?.notes ?? []).filter((n): n is string => !!n),
]
const BANNED = /[—–]|\s-\s|<-+>/ // em and en dashes, and a spaced hyphen used as a dash

describe('the shape of the content', () => {
  it('has the 8 sections of the page after the library, once each, in order', () => {
    expect(DEEP_THEORY.map((s) => s.sectionId)).toEqual(SECTIONS.slice(1).map((s) => s.id))
    for (const id of DEEP_THEORY.map((s) => s.sectionId)) expect(deepTheoryOf(id)?.sectionId).toBe(id)
  })
  it('flags the hard sections, and only those', () => {
    const hard = DEEP_THEORY.filter((s) => s.hard).map((s) => s.sectionId)
    expect(hard).toEqual(['select-null', 'joins', 'group-by', 'change', 'procedures', 'triggers-views'])
    for (const s of DEEP_THEORY) expect(s.hard === s.steps.some((st) => st.hard), s.sectionId).toBe(true)
  })
  it('has 3 to 6 steps a section, 6 to 14 in sections 7 and 8 (they go from the smallest code up), and a reading time', () => {
    for (const s of DEEP_THEORY) {
      const [lo, hi] = ['procedures', 'triggers-views'].includes(s.sectionId) ? [6, 14] : [3, 6]
      expect(s.steps.length, s.sectionId).toBeGreaterThanOrEqual(lo)
      expect(s.steps.length, s.sectionId).toBeLessThanOrEqual(hi)
      expect(s.minutes, s.sectionId).toBeGreaterThan(0)
    }
  })
  it('has unique ids, with the section in the step id and `dt-` in the example id', () => {
    const ids = steps.map((x) => x.step.id)
    expect(new Set(ids).size).toBe(ids.length)
    const ex = steps.flatMap((x) => (x.step.example ? [x.step.example.id] : []))
    expect(new Set(ex).size).toBe(ex.length)
    for (const x of steps) {
      expect(x.step.id.startsWith(`${x.sectionId}-`), x.step.id).toBe(true)
      if (x.step.example) expect(x.step.example.id.startsWith('dt-'), x.step.example.id).toBe(true)
      expect(deepStepById(x.step.id)?.step).toBe(x.step)
    }
  })
  it('keeps the writing rules: no dashes as punctuation, a body, short paragraphs', () => {
    for (const { step } of steps) {
      const texts = [step.title, ...step.body, ...(step.mistakes ?? []).map((m) => m.text), step.example?.sees ?? '', ...tables(step).map((t) => t.caption), ...proseOf(step)]
      for (const t of texts) expect(t, `${step.id}: ${t}`).not.toMatch(BANNED)
      expect(step.body.length, step.id).toBeGreaterThan(0)
      expect(step.body.length, step.id).toBeLessThanOrEqual(5)
      for (const p of step.body) expect(p.length, `${step.id}: ${p.slice(0, 40)}`).toBeLessThan(900)
    }
  })
  it('closes every `code` span', () => {
    for (const { step } of steps) for (const t of [step.title, ...step.body, ...(step.mistakes ?? []).map((m) => m.text), step.example?.sees ?? '', ...proseOf(step)]) expect((t.match(/`/g) ?? []).length % 2, `${step.id}: ${t.slice(0, 50)}`).toBe(0)
  })
  it('keeps notes in line with their code: one entry per line, at least one note, short', () => {
    for (const { step } of steps) {
      const pairs: [string, string, (string | null)[] | undefined][] = [
        [step.id, step.code ?? '', step.notes],
        ...(step.example ? [[step.example.id, step.example.sql, step.example.notes] as [string, string, (string | null)[] | undefined]] : []),
        ...(step.quizzes ?? []).map((q, i): [string, string, (string | null)[] | undefined] => [`${step.id} quiz ${i + 1}`, q.code, q.notes]),
      ]
      for (const [what, code, notes] of pairs) {
        if (!notes) continue
        expect(notes.length, `${what}: ${notes.length} notes for ${codeLines(code)} lines`).toBe(codeLines(code))
        expect(notesFit(code, notes), what).toBe(true)
        for (const n of notes) if (n) expect(n.length, `${what}: ${n}`).toBeLessThan(200)
      }
      if (step.notes) expect(step.code, step.id).toBeTruthy()
    }
  })
  it('gives every quiz an answer, and an expectation where the code runs', () => {
    for (const { step } of steps)
      for (const q of step.quizzes ?? []) {
        expect(q.answer.length, step.id).toBeGreaterThan(0)
        if (q.kind === 'output') expect(q.expect, `${step.id}: ${q.ask}`).toBeTruthy()
        if (q.fixed) expect(q.kind, step.id).toBe('bug')
      }
  })
  it('only names tasks that exist', () => {
    for (const { step } of steps) for (const m of step.mistakes ?? []) for (const id of m.taskIds) expect(taskIds.has(id), `${step.id}: ${id}`).toBe(true)
  })
  it('has no table with a row of the wrong width', () => {
    for (const { step } of steps) for (const t of tables(step)) for (const r of t.rows) expect(r.length, `${step.id}: ${t.caption}`).toBe(t.columns.length)
  })
})

/** What the page shows for a value: DuckDB's own types, the same as the examples of examPrep.test.ts. */
const rowsOf = (data: { rows: unknown[][] } | null | undefined) => (data?.rows ?? []) as DeepCell[][]
const results = new Map<string, { rows: DeepCell[][] }>()

describe('the examples run and show what they say', () => {
  // the bonus block's examples run too; its shape rules differ (tests/examBonus.test.ts)
  for (const { step } of [...steps, ...DEEP_BONUS.steps.map((step) => ({ step }))].filter((x) => x.step.example))
    it(`${step.example!.id}`, { timeout: 30_000 }, async () => {
      const e = step.example!
      const r = await db.run(e.sql)
      if (process.env.EXAM_SHOW) console.log(e.id, JSON.stringify(r.data?.rows), JSON.stringify(printedLines(r.output)), r.messages, (r.output ?? []).filter((m) => m.kind === 'error').map((m) => m.text))
      const said = [...r.messages, ...(r.output ?? []).filter((m) => m.kind === 'error').map((m) => m.text)].join('\n')
      if (e.expect.error) expect(said).toMatch(new RegExp(e.expect.error))
      else expect(said).toBe('')
      if (e.expect.rows) expect(rowsOf(r.data)).toEqual(e.expect.rows)
      if (e.expect.prints) expect(printedLines(r.output)).toEqual(e.expect.prints)
      results.set(step.id, { rows: rowsOf(r.data) })
    })
})

describe('the pictures agree with the library and with the examples', () => {
  for (const { step } of steps)
    for (const t of tables(step).filter((x) => x.query || x.fromExample))
      it(`${step.id}: ${t.caption}`, { timeout: 30_000 }, async () => {
        if (t.query) {
          const r = await db.run(t.query)
          expect(r.messages).toEqual([])
          expect(rowsOf(r.data)).toEqual(t.rows)
          expect(r.data!.header).toEqual(t.columns)
        }
        if (t.fromExample) {
          const e = step.example!
          const r = await db.run(e.sql)
          expect(rowsOf(r.data)).toEqual(t.rows)
          expect(r.data!.header).toEqual(t.columns)
        }
      })
})

describe('the mini tasks run and give what the answer says', () => {
  const quizzes = steps.flatMap(({ step }) => (step.quizzes ?? []).map((q, i) => ({ step, q, i })))
  for (const { step, q, i } of quizzes) {
    if (q.expect)
      it(`${step.id} quiz ${i + 1}: the code`, { timeout: 30_000 }, async () => {
        const r = await db.run(q.code)
        if (process.env.EXAM_SHOW) console.log(step.id, i + 1, JSON.stringify(r.data?.rows), JSON.stringify(printedLines(r.output)), r.messages)
        const said = [...r.messages, ...(r.output ?? []).filter((m) => m.kind === 'error').map((m) => m.text)].join('\n')
        if (q.expect!.error) expect(said).toMatch(new RegExp(q.expect!.error))
        else expect(said).toBe('')
        if (q.expect!.rows) expect(rowsOf(r.data)).toEqual(q.expect!.rows)
        if (q.expect!.prints) expect(printedLines(r.output)).toEqual(q.expect!.prints)
      })
    if (q.fixed)
      it(`${step.id} quiz ${i + 1}: the fixed code`, { timeout: 30_000 }, async () => {
        const r = await db.run(q.fixed!.sql)
        if (process.env.EXAM_SHOW) console.log(step.id, i + 1, 'fixed', JSON.stringify(r.data?.rows), JSON.stringify(printedLines(r.output)), r.messages)
        const said = [...r.messages, ...(r.output ?? []).filter((m) => m.kind === 'error').map((m) => m.text)].join('\n')
        if (q.fixed!.expect.error) expect(said).toMatch(new RegExp(q.fixed!.expect.error))
        else expect(said).toBe('')
        if (q.fixed!.expect.rows) expect(rowsOf(r.data)).toEqual(q.fixed!.expect.rows)
        if (q.fixed!.expect.prints) expect(printedLines(r.output)).toEqual(q.fixed!.expect.prints)
      })
  }
})
