// "Fix the query" in a live lesson (src/core/lessonFix.ts): the items on the real demo rows (Lab's T-SQL path, and the plain DuckDB
// path the phone uses), the plan item x<n>, what the phone keeps and how the board counts who solved it.
import { beforeAll, describe, expect, it } from 'vitest'
import { compareResults } from '../src/core/check'
import { isRoomItem, isShopKey, isVoteItem, parsePlan, planFromHash, planHash, planKey, type PlanCatalog } from '../src/core/lesson'
import { checkFix, fixNumber, fixRefusal, fixSolved, fixedQuery, needsTranslator, readDraft, solvedText, straightQuotes, writeDraft } from '../src/core/lessonFix'
import type { DeviceAnswers } from '../src/core/lessonScores'
import { sourceOf } from '../src/core/planBuild'
import { FIX_QUESTIONS } from '../src/data/lessonFix'
import { FIX_ANSWERS } from '../src/data/lessonFixAnswers'
import { fixTables } from '../src/core/lessonSchema'
import { SHOP_TABLES } from '../src/data/shopTables'
import { DEMO_COLUMNS } from '../src/data/demo'
import { planSchema, resultItems } from '../src/ui/LessonPlanSlides'
import { isError, makeRunner, type Runner } from './helpers/runner'

const cat: PlanCatalog = { warm: 0, fix: FIX_QUESTIONS.length, votes: {}, tasks: {} }

describe('fix the query: the items', () => {
  let run: Runner
  beforeAll(async () => {
    run = await makeRunner()
  }, 120_000)

  it('are numbered x1 to x4 and each is repaired by one word', () => {
    expect(FIX_QUESTIONS.map((q) => q.id)).toEqual(['x1', 'x2', 'x3', 'x4'])
    for (const q of FIX_QUESTIONS) {
      const a = FIX_ANSWERS[q.id]
      expect(a.to, q.id).toMatch(/^([A-Z]+|[a-z_]+)$/)
      expect(a.why.length, q.id).toBeGreaterThan(20)
      expect(q.hint.length, q.id).toBeGreaterThan(20)
      expect(fixedQuery(q.start, a.from, a.to), q.id).not.toBe(q.start)
      expect(fixRefusal(q.start), q.id).toBeNull()
      expect(needsTranslator(q.start), `${q.id}: runs on the phone without the translator`).toBe(false)
    }
  })

  it('the repaired query gives the expected rows and the broken one does not', () => {
    for (const q of FIX_QUESTIONS) {
      const a = FIX_ANSWERS[q.id]
      const right = run.attempt(fixedQuery(q.start, a.from, a.to))
      if (isError(right)) throw new Error(`${q.id}: ${right.error}`)
      expect(compareResults(right, q.expected, q.ordered), q.id).toMatchObject({ ok: true })
      expect(right.header, q.id).toEqual(q.expected.header)
      const broken = run.attempt(q.start)
      if (!isError(broken)) expect(compareResults(broken, q.expected, q.ordered).ok, q.id).toBe(false)
    }
  })

  it('x1 broken answers with fewer rows, x2 broken stops with an error', () => {
    const one = run.attempt(FIX_QUESTIONS[0].start)
    expect(isError(one) ? 0 : one.rows.length).toBe(3)
    expect(isError(run.attempt(FIX_QUESTIONS[1].start))).toBe(true)
  })

  it('x3 broken gives no rows; x4 broken gives five wrong people, and the mark lands on the repaired key', () => {
    const three = run.attempt(FIX_QUESTIONS[2].start)
    expect(isError(three) ? -1 : three.rows.length).toBe(0)
    const q = FIX_QUESTIONS[3]
    const four = run.attempt(q.start)
    if (isError(four)) throw new Error(four.error)
    expect(four.rows.length).toBe(5)
    expect(q.expected.rows.length).toBe(5)
    four.rows.forEach((r, i) => expect(r[0]).not.toBe(q.expected.rows[i][0]))
    // the board marks the first `customer_id` of the repaired query: it must be the one that changed
    const fixed = fixedQuery(q.start, 'order_id', 'customer_id')
    expect(fixed).toContain('ON o.customer_id = c.customer_id')
    expect(fixed.search(/\bcustomer_id\b/)).toBe(q.start.search(/\border_id\b/))
  })
})

describe('fix the query: the plan item', () => {
  it('is read and written as x<n>, repeats dropped', () => {
    const { items, bad } = parsePlan('x1,X2,x1,x0,xx')
    expect(items.map(planKey)).toEqual(['x1', 'x2'])
    expect(bad).toEqual(['x0', 'xx'])
    expect(planHash('', items)).toBe('#lesson=sql&plan=x1,x2')
  })
  it('skips one that does not exist', () => {
    const r = planFromHash('#lesson=sql&plan=x2,x9', cat)!
    expect(r.items.map(planKey)).toEqual(['x2'])
    expect(r.skipped).toEqual(['x9'])
  })
  it('goes to the room, is not a vote, is on the demo shop and is left out of the scores', () => {
    const items = parsePlan('x1,r').items
    expect(isRoomItem(items[0])).toBe(true)
    expect(isVoteItem(items[0])).toBe(false)
    expect(isShopKey('x1')).toBe(true)
    expect(sourceOf(items[0])).toBe('shop')
    expect(resultItems(items)).toEqual([])
    expect(planSchema(items).map((t) => t.name).sort()).toEqual(['customers', 'order_items', 'orders', 'products'])
    expect(fixNumber('x2')).toBe(2)
    for (const k of ['x0', 'f1', 'x', null]) expect(fixNumber(k)).toBeNull()
  })
})

describe('fix the query: what the phone runs and keeps', () => {
  it('refuses an empty text, a change of data and a second statement', () => {
    expect(fixRefusal('  \n -- nothing')).toBe('Type a query first.')
    expect(fixRefusal('DROP TABLE demo.orders')).toMatch(/Only a SELECT/)
    expect(fixRefusal('SELECT 1; DELETE FROM demo.orders')).toMatch(/One query/)
    expect(fixRefusal("SELECT ';' AS x;")).toBeNull()
    expect(fixRefusal('WITH t AS (SELECT 1 AS a) SELECT a FROM t')).toBeNull()
  })
  it('straightens phone quotes and asks for the translator only for T-SQL spellings', () => {
    expect(straightQuotes('o.status = ‘returned’')).toBe("o.status = 'returned'")
    expect(needsTranslator('SELECT TOP (3) * FROM demo.orders')).toBe(true)
    expect(needsTranslator('SELECT [full_name] FROM demo.customers')).toBe(true)
    expect(needsTranslator('SELECT stop FROM t')).toBe(false)
  })
  it('says when the query was not changed, and what differs otherwise', () => {
    const q = FIX_QUESTIONS[0]
    const short = { header: q.expected.header, rows: q.expected.rows.slice(0, 3) }
    expect(checkFix(short, q, q.start)).toEqual({ ok: false, text: 'This is still the starting query. Change one word.' })
    expect(checkFix(short, q, 'SELECT 1')).toMatchObject({ ok: false, text: '3 rows, the answer has 6' })
    expect(checkFix(q.expected, q, 'anything')).toEqual({ ok: true })
  })
  it('keeps a draft per room and step', () => {
    let raw = writeDraft(null, 'K7M2P', 'x1', { sql: 'a', solved: false })
    raw = writeDraft(raw, 'K7M2P', 'x2', { sql: '', solved: true })
    expect(readDraft(raw, 'K7M2P', 'x1')).toEqual({ sql: 'a', solved: false })
    expect(readDraft(raw, 'K7M2P', 'x2')).toEqual({ sql: '', solved: true })
    expect(readDraft(raw, 'ABCDE', 'x1')).toBeNull()
    expect(readDraft('{broken', 'K7M2P', 'x1')).toBeNull()
    expect(readDraft(writeDraft('{broken', 'ABCDE', 'x1', { sql: 'b', solved: false }), 'ABCDE', 'x1')?.sql).toBe('b')
  })
})

describe('fix the query: the counter', () => {
  const phone = (device: number, number: string, at?: number, a: 'A' | 'B' = 'A'): DeviceAnswers => ({ device, number, joined: device, votes: at === undefined ? [] : [{ q: 'x1', a, at }], fills: [] })

  it('counts the nicknames who sent A for this step, the first three in order of solving', () => {
    const devices = [phone(1, 'Ana', 40), phone(2, 'Ben', 10), phone(3, 'Ana', 20), phone(4, 'Cy', 30), phone(5, 'Di'), phone(6, 'Eve', 5, 'B')]
    const s = fixSolved('x1', devices, 4)
    expect(s).toEqual({ solved: 4, total: 6, first: ['Ben', 'Ana (2)', 'Cy'] })
    expect(solvedText(s)).toBe('Solved: 4 of 6')
    expect(fixSolved('x2', devices, 0)).toEqual({ solved: 0, total: 6, first: [] })
  })
  it('without nicknames shows only the room count', () => {
    for (const devices of [null, []]) expect(solvedText(fixSolved('x1', devices, 12))).toBe('Solved: 12')
  })
  it('never shows more solved than the room', () => {
    expect(solvedText(fixSolved('x1', [phone(1, 'Ana', 1)], 3))).toBe('Solved: 3 of 3')
  })
})

describe('fix the query: the tables under the step', () => {
  const names = (sql: string) => fixTables(sql, SHOP_TABLES).map((t) => t.name)
  it('are those the broken query names, in its order', () => {
    expect(FIX_QUESTIONS.map((q) => names(q.start))).toEqual([['customers', 'orders'], ['orders'], ['products'], ['orders', 'customers']])
  })
  it('mark the key and keep the columns of the demo shop', () => {
    for (const t of fixTables(FIX_QUESTIONS[3].start, SHOP_TABLES)) {
      expect(t.columns).toEqual(DEMO_COLUMNS[t.name])
      expect(t.key).toBe(t.columns[0])
    }
  })
  it('are none when the query names no table that can be read', () => {
    expect(names('SELECT 1;')).toEqual([])
    expect(names('SELECT * FROM demo.nothing;')).toEqual([])
    expect(names('')).toEqual([])
  })
})
