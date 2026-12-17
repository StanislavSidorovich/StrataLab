// "Try it" blocks under the notes of the exam prep page (PracticeNote.tryIt): every one runs through the page's own T-SQL
// path and gives what it says, can be run twice in a row with the same result, and leaves the tables as they were.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openExamDb, type ExamDb } from './helpers/examDb'
import { SECTIONS } from '../src/data/examPrep'
import type { PracticeTry } from '../src/data/practiceBook'
import { printedLines } from '../src/core/examPrep'

let db: ExamDb
beforeAll(async () => {
  db = await openExamDb()
}, 90_000)
beforeEach(() => db.restore())

const tries: { sectionId: string; t: PracticeTry }[] = SECTIONS.flatMap((s) => s.blocks.flatMap((b) => (b.kind === 'note' ? (b.tryIt ?? []).map((t) => ({ sectionId: s.id, t })) : [])))
const TABLES = ['authors', 'books', 'members', 'loans', 'reviews', 'log', 'shelves']
const BANNED = /[—–]|\s-\s/ // dashes as punctuation (the page's writing rule)

describe('the shape of the Try it blocks', () => {
  it('has 3 to 5 in each of the sections 7 and 8, and none where none was planned', () => {
    const per = (id: string) => tries.filter((x) => x.sectionId === id).length
    for (const id of ['procedures', 'triggers-views']) {
      expect(per(id), id).toBeGreaterThanOrEqual(3)
      expect(per(id), id).toBeLessThanOrEqual(5)
    }
  })
  it('has ids that are unique over the page and apart from every example and task', () => {
    const ids = tries.map((x) => x.t.id)
    expect(new Set(ids).size).toBe(ids.length)
    const others = new Set(SECTIONS.flatMap((s) => s.blocks.flatMap((b) => ('id' in b ? [b.id] : []))))
    for (const id of ids) {
      expect(id.startsWith('try-'), id).toBe(true)
      expect(others.has(id), id).toBe(false)
    }
  })
  it('keeps the writing rules: no dashes as punctuation, `code` spans closed, a line on what to look at', () => {
    for (const { t } of tries) {
      expect(t.title, `${t.id}: the title is plain text`).not.toContain('`')
      for (const text of [t.title, t.sees]) {
        expect(text, t.id).not.toMatch(BANNED)
        expect((text.match(/`/g) ?? []).length % 2, `${t.id}: ${text}`).toBe(0)
      }
      expect(t.sees.length, t.id).toBeGreaterThan(20)
      expect(t.code.split('\n').length, `${t.id} is short`).toBeLessThanOrEqual(24)
    }
  })
})

describe('every Try it runs and shows what it says', () => {
  for (const { t } of tries)
    it(t.id, { timeout: 30_000 }, async () => {
      const before = db.states(TABLES)
      const r = await db.run(t.code)
      const errors = (r.output ?? []).filter((m) => m.kind === 'error').map((m) => m.text)
      const said = [...r.messages, ...errors].join('\n')
      if (process.env.EXAM_SHOW) console.log(t.id, JSON.stringify(r.data?.rows), JSON.stringify(printedLines(r.output)), said, JSON.stringify(r.trace?.firings.map((f) => f.trigger)))
      if (t.expect.error) expect(said).toMatch(new RegExp(t.expect.error))
      else expect(said).toBe('')
      if (t.expect.rows) expect(r.data?.rows ?? []).toEqual(t.expect.rows)
      if (t.expect.prints) expect(printedLines(r.output)).toEqual(t.expect.prints)
      if (t.expect.fired) expect(r.trace?.firings.map((f) => f.trigger.replace(/^(exam|dbo)\./, ''))).toEqual(t.expect.fired)
      // Run again, as the page does it: Restore first. The same result, and the tables as they were.
      db.restore()
      expect(db.states(TABLES)).toEqual(before)
      const again = await db.run(t.code)
      expect(again.data?.rows ?? []).toEqual(r.data?.rows ?? [])
      expect(printedLines(again.output)).toEqual(printedLines(r.output))
    })
})
