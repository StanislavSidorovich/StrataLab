// Lesson question packs (src/core/lessonPack.ts, docs/lesson-pack-spec.md): the file check with every refusal the spec lists, the
// link codec, `p:<pack>:<n>` in plans, the scores of a pack item (worked out by the teacher's browser from the pack), and the example
// pack's options run on the real demo shop the way Lab runs them (T-SQL through sqlglot, DuckDB), DML inside a rolled-back transaction.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { loadPyodide, type PyodideInterface } from 'pyodide'
import { PACK_FORMAT, PACK_ID_RE, PACK_MAX_BYTES, decodePack, encodePack, fileTooLarge, hashWithoutPack, isWriteSql, packDataFromHash, packInFileOrder, packItemKey, packLinkText, readPack, rolledBack, type LessonPack } from '../src/core/lessonPack'
import { BLANK_RE, WORDS_MAX, hashWithoutLesson, isPackKey, stemParts, warmOptions, isRoomItem, lessonFromHash, parsePlan, planFromHash, planHash, planKey, type PlanCatalog, type PlanItem } from '../src/core/lesson'
import { computeScores, scoresCsv, type ScoresData } from '../src/core/lessonScores'
import { compareResults, type ResultData } from '../src/core/check'
import { resultRows } from '../src/db/export'
import { DEMO_SQL } from '../src/data/demo'
import { SQLGLOT_VERSION, duckdbScript, type TranslatedStatement } from '../src/dialects/tsql'
import { closePack, openPack, usePack } from '../src/ui/lessonPackStore'
import { planSchema, resultItems, stripTables } from '../src/ui/LessonPlanSlides'

const require = createRequire(import.meta.url)
const FIXTURE = readFileSync('tests/fixtures/lesson-pack-demo.json', 'utf8')
const BLANK = readFileSync('tests/fixtures/lesson-pack-blank.json', 'utf8')

/** A small valid pack as an object, to break one thing at a time. */
const base = () => ({
  format: PACK_FORMAT,
  version: 1,
  id: 'test-pack',
  title: 'Test pack',
  questions: [
    { id: 'a1', question: 'Which one?', right: 1, why: 'Because.', options: [{ text: 'One', why: 'no' }, { text: 'Two', why: 'yes' }] },
    { id: 'a2', question: 'And this?', right: 0, star: true, level: 'hard', options: [{ text: 'X' }, { text: 'Y' }, { text: 'Z' }, { text: 'W' }] },
  ],
})
const errorsOf = (v: unknown): string[] => {
  const r = readPack(typeof v === 'string' ? v : JSON.stringify(v))
  return r.ok ? [] : r.errors
}
const packOf = (v: unknown): LessonPack => {
  const r = readPack(typeof v === 'string' ? v : JSON.stringify(v))
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r.pack
}

describe('reading a pack file', () => {
  it('opens the example pack', () => {
    const p = packOf(FIXTURE)
    expect(p.id).toBe('demo-shop-quiz')
    expect(p.schema).toBe('demo')
    expect(p.questions).toHaveLength(6)
    expect(p.questions.filter((q) => q.star).map((q) => q.id)).toEqual(['q1', 'q2', 'q3', 'q4'])
    expect(p.questions[2].options).toHaveLength(3)
    expect(p.questions[5].options).toHaveLength(2)
    expect(p.unused).toEqual([])
  })
  it('reads UTF-8 with a BOM, lower-cases ids and maps "hard" to the slide level "tricky"', () => {
    const v = base()
    v.id = 'Test-Pack'
    v.questions[0].id = 'A1'
    const p = packOf('﻿' + JSON.stringify(v))
    expect(p.id).toBe('test-pack')
    expect(p.questions[0].id).toBe('a1')
    expect(p.questions[1].level).toBe('tricky')
    expect(p.questions[0].level).toBe('medium') // no level given
    expect(p.questions[1].why).toBe('') // optional
  })
  it('empty file, not JSON, not a pack, a newer version', () => {
    expect(errorsOf('')).toEqual(['This file is empty.'])
    expect(errorsOf('  \n')).toEqual(['This file is empty.'])
    expect(errorsOf('{ not json')[0]).toMatch(/^This is not a JSON file/)
    expect(errorsOf('[1,2]')[0]).toMatch(/holds no object/)
    expect(errorsOf({ ...base(), format: 'other' })[0]).toMatch(/"format" should be "quaera-lesson-pack"/)
    expect(errorsOf({ ...base(), version: 2 })).toEqual([expect.stringMatching(/made by a newer Lab \(version 2/)])
    expect(errorsOf({ ...base(), version: '1' })).toEqual(['"version" should be 1.'])
  })
  it('lists every problem of a question at once: right outside the options, 1 or 5 options, duplicate ids, missing text', () => {
    const v: Record<string, unknown> = { ...base() }
    v.questions = [
      { id: 'a1', question: 'Q', right: 2, options: [{ text: 'One' }, { text: 'Two' }] },
      { id: 'a2', question: 'Q', right: 0, options: [{ text: 'One' }] },
      { id: 'a3', question: 'Q', right: 0, options: ['A', 'B', 'C', 'D', 'E'].map((text) => ({ text })) },
      { id: 'a1', question: 'Q', right: 0, options: [{ text: 'One' }, { text: 'Two' }] },
      { id: 'a5', question: '  ', right: 0, options: [{ text: 'One' }, { text: '' }] },
      { id: 'bad id!', question: 'Q', right: 'B', options: [{ text: 'One' }, { text: 'Two' }] },
    ]
    const e = errorsOf(v)
    expect(e).toEqual([
      'Question 1 (a1): "right" is 2, but the options are 0 to 1.',
      'Question 2 (a2): 1 option; a question has 2 to 4 (A to D).',
      'Question 3 (a3): 5 options; a question has 2 to 4 (A to D).',
      'Question 4 (a1): the id "a1" is used twice.',
      'Question 5 (a5): the question text is missing.',
      'Question 5 (a5), option B: the text is missing.',
      'Question 6 (bad id!): "id" should be 1 to 40 characters: letters a-z, digits and "-".',
      'Question 6 (bad id!): "right" should be the number of the right option (0 for A, 1 for B, ...).',
    ])
  })
  it('refuses a bad pack id, a missing title, a bad schema, no questions and more than 200', () => {
    expect(errorsOf({ ...base(), id: 'x'.repeat(33) })[0]).toMatch(/"id" should be 1 to 32/)
    expect(errorsOf({ ...base(), id: 'a b' })[0]).toMatch(/"id" should be/)
    expect(errorsOf({ ...base(), title: '' })).toEqual(['"title" is missing.'])
    expect(errorsOf({ ...base(), schema: 'drop table;' })[0]).toMatch(/"schema" should be a schema name/)
    expect(errorsOf({ ...base(), questions: [] })).toEqual(['The pack has no questions.'])
    const many = Array.from({ length: 201 }, (_, i) => ({ ...base().questions[0], id: `q${i}` }))
    expect(errorsOf({ ...base(), questions: many })).toEqual(['The pack has 201 questions; a pack holds at most 200.'])
    expect(errorsOf({ ...base(), questions: many.slice(0, 200) })).toEqual([])
  })
  it('a pack of practice tasks only is refused with a clear message; tasks next to questions are said, not dropped silently', () => {
    const { questions: _q, ...noQuestions } = base()
    expect(errorsOf({ ...noQuestions, tasks: [{ id: 't1' }] })).toEqual(['This pack has practice tasks only. This Lab opens lesson questions ("questions"); practice tasks come later.'])
    expect(packOf({ ...base(), tasks: [{ id: 't1' }, { id: 't2' }] }).unused).toEqual(['2 practice tasks (not used by this Lab yet: lesson questions only)'])
  })
  it('keeps text as text (rendered by React, never as HTML)', () => {
    const v = base()
    v.questions[0].question = '<img src=x onerror=alert(1)> Which?'
    expect(packOf(v).questions[0].question).toBe('<img src=x onerror=alert(1)> Which?')
  })
  it('refuses a file over 2 MB before reading it', () => {
    expect(fileTooLarge(PACK_MAX_BYTES)).toBeNull()
    expect(fileTooLarge(PACK_MAX_BYTES + 1)).toMatch(/at most 2 MB/)
  })
  it('the room key of the longest pack id and the 200th question fits Supabase (40 characters)', () => {
    const id = 'x'.repeat(32)
    expect(PACK_ID_RE.test(id)).toBe(true)
    expect(packItemKey(id, 200).length).toBeLessThanOrEqual(40)
    expect(packItemKey(id, 200)).toMatch(/^[A-Za-z0-9:_-]+$/) // supabase/0001's key rule
  })
})

describe('fill the blank and line breaks (v0.97.1)', () => {
  it('a blank question shows the words of an option with a query; the answer page gets the query', () => {
    const p = packOf(BLANK)
    const [b1, b2, b3] = p.questions
    expect(BLANK_RE.test(b1.question)).toBe(true)
    const o = warmOptions(b1)
    expect(o.map((x) => x.words)).toEqual([true, true, true])
    expect(o.map((x) => x.text)).toEqual(['WHERE', 'HAVING', 'ORDER BY'])
    expect(o[1].sql).toContain('HAVING COUNT(*) > 3')
    // no blank: unchanged (query under the words); an option without a query: plain words
    expect(warmOptions(b3).some((x) => x.words)).toBe(false)
    expect(warmOptions(b2).some((x) => x.words)).toBe(false)
  })
  it('the demo pack: its `___` question now shows words; an option whose text is its whole query keeps the old shape', () => {
    const p = packOf(FIXTURE)
    expect(warmOptions(p.questions[2]).every((x) => x.words)).toBe(true)
    const whole = { ...base().questions[0], question: 'Pick ____.', options: [{ text: 'SELECT 1;', sql: 'SELECT 1;', why: '' }, { text: 'B', why: '' }] }
    expect(warmOptions(packOf({ ...base(), questions: [whole] }).questions[0]).map((x) => !!x.words)).toEqual([false, false])
  })
  it('a blank with no queries anywhere is plain text, as before', () => {
    const q = packOf({ ...base(), questions: [{ id: 'n', question: 'SELECT ____ FROM t;', right: 0, options: [{ text: 'a' }, { text: 'b' }] }] }).questions[0]
    expect(warmOptions(q).some((x) => x.words)).toBe(false)
  })
  it('refuses a blank whose words are too long, and an empty text as before', () => {
    const long = 'x'.repeat(WORDS_MAX + 1)
    const v = { ...base(), questions: [{ id: 'l', question: 'Fill ____ in.', right: 0, options: [{ text: long, sql: 'SELECT 1;' }, { text: '   ', sql: 'SELECT 2;' }] }] }
    const errs = errorsOf(v)
    expect(errs).toContain(`Question 1 (l), option A: the question has a blank (____), so the slide shows this text in place of the query until Reveal; it is longer than ${WORDS_MAX} characters. Shorten it to the words that fill the blank.`)
    expect(errs).toContain('Question 1 (l), option B: the text is missing.')
    // the same long text without a blank, or without a query, is fine
    expect(errorsOf({ ...v, questions: [{ ...v.questions[0], question: 'No blank.', options: [{ text: long, sql: 'SELECT 1;' }, { text: 'B' }] }] })).toEqual([])
    expect(errorsOf({ ...v, questions: [{ ...v.questions[0], options: [{ text: long }, { text: 'B' }] }] })).toEqual([])
  })
  it('keeps line breaks: CRLF read as one break, spaces at line ends dropped, SQL lines as one code block', () => {
    const b2 = packOf(BLANK).questions[1]
    expect(b2.question).not.toMatch(/\r|[ \t]\n/)
    const parts = stemParts(b2.question)
    expect(parts.map((x) => x.kind)).toEqual(['text', 'code', 'text'])
    expect(parts[0].text).toBe('Read the query.\nHow many rows does it return?')
    expect(parts[1].text.split('\n')).toHaveLength(11)
    expect(parts[1].text).toContain('\n       COUNT(DISTINCT c.customer_id) AS customers,')
    expect(parts[1].text).toContain('\n  ON o.customer_id = c.customer_id')
    expect(parts[2].text).toBe('The `LEFT JOIN` keeps customers with no delivered order.')
    // a line that starts with the blank, right after SQL, belongs to the code block
    expect(stemParts(packOf(BLANK).questions[0].question)).toEqual([
      { kind: 'text', text: 'Customers with more than three orders. Which word fills the blank?' },
      { kind: 'code', text: 'SELECT customer_id, COUNT(*) AS orders\nFROM orders\nGROUP BY customer_id\n____ COUNT(*) > 3;' },
    ])
    expect(stemParts('Pick one.\r\n\r\n\r\nSELECT 1;  ')).toEqual([{ kind: 'text', text: 'Pick one.' }, { kind: 'code', text: 'SELECT 1;' }])
  })
  it('a question without a line break is one piece of text, as before (inline `code` included)', () => {
    expect(stemParts('What does `SELECT 1` return?')).toEqual([{ kind: 'text', text: 'What does `SELECT 1` return?' }])
    expect(stemParts('Select the right one\nand explain.')).toEqual([{ kind: 'text', text: 'Select the right one\nand explain.' }])
  })
})

describe('the pack link', () => {
  it('round trip: what the link carries opens as the same pack', async () => {
    const p = packOf(FIXTURE)
    const data = await encodePack(packLinkText(p))
    expect(data).toMatch(/^[A-Za-z0-9_-]+$/)
    const back = packOf(await decodePack(data))
    expect(back).toEqual(p)
  })
  it('a damaged link says so', async () => {
    const data = await encodePack(FIXTURE)
    await expect(decodePack(data.slice(0, 40))).rejects.toThrow('This pack link is damaged')
    await expect(decodePack('%%%')).rejects.toThrow('This pack link is damaged')
  })
  it('reads and drops pack= in the address; the lesson keeps the rest', () => {
    expect(packDataFromHash('#lesson=sql&pack=abc_-1')).toBe('abc_-1')
    expect(packDataFromHash('#lesson=sql&plan=w1')).toBeNull()
    expect(hashWithoutPack('#lesson=sql&pack=abc&plan=w1')).toBe('#lesson=sql&plan=w1')
    expect(hashWithoutLesson('#lesson=sql&pack=abc&ds=quaera')).toBe('#ds=quaera')
    expect(lessonFromHash('#lesson=sql&pack=abc')).toMatchObject({ kind: 'sql', set: null, n: null, mode: 'task' }) // the plan builder
  })
})

describe('p:<pack>:<n> in a plan', () => {
  const cat = (pack?: PlanCatalog['pack']): PlanCatalog => ({ warm: 30, shop: 11, fill: 4, votes: {}, tasks: {}, pack })
  it('reads, writes and keys pack items', () => {
    const { items, bad } = parsePlan('s,p:demo-shop-quiz:2,d1,P:Demo-Shop-Quiz:2,p:x:0,p::1,r')
    expect(items.map(planKey)).toEqual(['s', 'p:demo-shop-quiz:2', 'd1', 'r'])
    expect(bad).toEqual(['p:x:0', 'p::1'])
    expect(isRoomItem(items[1])).toBe(true)
    expect(isPackKey('p:demo-shop-quiz:2')).toBe(true)
    expect(isPackKey('d1')).toBe(false)
    expect(planHash('', items)).toBe('#lesson=sql&plan=s,p:demo-shop-quiz:2,d1,r')
  })
  it('keeps a pack item only while that pack is open; asks for the pack file otherwise', () => {
    const hash = '#lesson=sql&plan=s,p:demo-shop-quiz:1,p:demo-shop-quiz:9,d1'
    const open = planFromHash(hash, cat({ id: 'demo-shop-quiz', count: 5 }))!
    expect(open.items.map(planKey)).toEqual(['s', 'p:demo-shop-quiz:1', 'd1'])
    expect(open.skipped).toEqual(['p:demo-shop-quiz:9'])
    expect(open.needPack).toEqual([])
    const none = planFromHash(hash, cat())!
    expect(none.items.map(planKey)).toEqual(['s', 'd1'])
    expect(none.needPack).toEqual(['p:demo-shop-quiz:1', 'p:demo-shop-quiz:9'])
    const other = planFromHash(hash, cat({ id: 'music-festivals', count: 23 }))!
    expect(other.needPack).toHaveLength(2)
  })
  it('puts the pack items in file order in the places the ticks gave them', () => {
    const p = (n: number): PlanItem => ({ kind: 'p', pack: 'x', n })
    const items: PlanItem[] = [p(3), { kind: 'd', n: 1 }, p(1), { kind: 'r' }, p(2)]
    expect(packInFileOrder(items, (it) => (it.kind === 'p' ? it.n : null)).map(planKey)).toEqual(['p:x:1', 'd1', 'p:x:2', 'r', 'p:x:3'])
  })
  it('runs a query that changes rows inside a transaction that is rolled back', () => {
    expect(isWriteSql('UPDATE t SET a = 1')).toBe(true)
    expect(isWriteSql('-- raise\n  delete from t')).toBe(true)
    expect(isWriteSql('/* x */ INSERT INTO t VALUES (1)')).toBe(true)
    expect(isWriteSql('SELECT * FROM updates')).toBe(false)
    expect(rolledBack('UPDATE t SET a = 1;  ')).toBe('BEGIN TRANSACTION;\nUPDATE t SET a = 1;\nROLLBACK;')
  })
})

describe('a pack open in the teacher’s browser: slides and scores', () => {
  beforeAll(() => {
    closePack()
    expect(openPack(FIXTURE)).not.toBeNull()
  })
  it('a second open of the same pack replaces it; a broken file opens nothing and keeps the open pack', () => {
    expect(openPack(FIXTURE)!.id).toBe('demo-shop-quiz')
    expect(usePack.getState().note).toMatch(/opened again/)
    expect(openPack('{')).toBeNull()
    expect(usePack.getState().pack?.id).toBe('demo-shop-quiz')
    expect(usePack.getState().errors?.[0]).toMatch(/not a JSON file/)
    // another pack: refused when the teacher says no
    const other = JSON.stringify({ ...base(), id: 'other' })
    expect(openPack(other, () => false)).toBeNull()
    expect(usePack.getState().pack?.id).toBe('demo-shop-quiz')
  })
  it('a demo-schema pack shows the demo tables on the strip and the schema slide', () => {
    const item: PlanItem = { kind: 'p', pack: 'demo-shop-quiz', n: 5 }
    expect(stripTables(item).schema).toBe('demo')
    expect(stripTables(item).tables.map((t) => t.name)).toEqual(['customers', 'orders'])
    expect(planSchema([{ kind: 's' }, item]).map((t) => t.name).sort()).toEqual(['customers', 'order_items', 'orders', 'products'])
  })
  it('scores a pack item from the pack’s right letter (the server keeps only keys and letters)', () => {
    const items: PlanItem[] = [{ kind: 'p', pack: 'demo-shop-quiz', n: 1 }, { kind: 'd', n: 7 }, { kind: 'p', pack: 'demo-shop-quiz', n: 3 }, { kind: 'r' }]
    const ri = resultItems(items)
    expect(ri.map((r) => [r.step, r.key, r.right])).toEqual([
      [1, 'p:demo-shop-quiz:1', 'A'],
      [2, 'd7', 'A'],
      [3, 'p:demo-shop-quiz:3', 'B'],
    ])
    const at = '2026-12-09T10:00:00Z'
    const data: ScoresData = {
      askNumber: true,
      closed: { 'p:demo-shop-quiz:1': Date.parse(at) + 1, d7: Date.parse(at) + 2, 'p:demo-shop-quiz:3': Date.parse(at) + 3 },
      devices: [
        { device: 1, number: '20260259', joined: Date.parse(at), votes: [{ q: 'p:demo-shop-quiz:1', a: 'A', at: 1 }, { q: 'p:demo-shop-quiz:3', a: 'C', at: 2 }], fills: [] },
        { device: 2, number: '20260300', joined: Date.parse(at), votes: [{ q: 'p:demo-shop-quiz:3', a: 'B', at: 3 }], fills: [] },
      ],
    }
    const rows = computeScores(ri, data)
    expect(rows.map((r) => [r.number, r.steps, r.correct, r.seen])).toEqual([
      ['20260259', [true, false, false], 1, 3],
      ['20260300', [false, false, true], 1, 3],
    ])
    expect(scoresCsv(ri, rows).split('\r\n')[0]).toBe('﻿"Nickname";"Correct";"Answered";"Seen";"Percent";"Step 1 (p:demo-shop-quiz:1)";"Step 2 (d7)";"Step 3 (p:demo-shop-quiz:3)"')
  })
  it('without the pack (closed, or another device) a pack item has nothing to score', () => {
    closePack()
    expect(resultItems([{ kind: 'p', pack: 'demo-shop-quiz', n: 1 }])).toEqual([])
    openPack(FIXTURE)
  })
})

describe('the example pack on the demo shop data', () => {
  let py: PyodideInterface
  let duck: { query: (sql: string) => Parameters<typeof resultRows>[0] }
  beforeAll(async () => {
    const duckdb = require('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs')
    const dist = resolve('node_modules/@duckdb/duckdb-wasm/dist')
    const db = await duckdb.createDuckDB({ mvp: { mainModule: `${dist}/duckdb-mvp.wasm`, mainWorker: '' }, eh: { mainModule: `${dist}/duckdb-eh.wasm`, mainWorker: '' } }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME)
    await db.instantiate()
    duck = db.connect()
    for (const s of DEMO_SQL.split(';\n').map((x) => x.trim()).filter(Boolean)) duck.query(s)
    duck.query("SET search_path = 'demo,main'") // what runPracticeQuery does for a pack with "schema": "demo"
    py = await loadPyodide()
    py.unpackArchive(new Uint8Array(readFileSync(`public/sqlglot/sqlglot-${SQLGLOT_VERSION}-py3-none-any.whl`)), 'wheel')
    py.runPython(readFileSync('src/dialects/translate.py', 'utf8'))
  }, 180_000)

  function attempt(sql: string): ResultData | { error: string } {
    py.globals.set('_script', isWriteSql(sql) ? rolledBack(sql) : sql)
    const t = JSON.parse(py.runPython('import json\njson.dumps(translate(_script))')) as TranslatedStatement[]
    if (t.some((s) => s.error)) return { error: t.find((s) => s.error)!.error! }
    try {
      return resultRows(duck.query(duckdbScript(t)))
    } catch (e) {
      try {
        duck.query('ROLLBACK')
      } catch {
        /* no transaction open */
      }
      return { error: String(e) }
    }
  }
  const isError = (r: ReturnType<typeof attempt>): r is { error: string } => 'error' in r

  it('every right option answers; every wrong one fails or answers differently; an SQL Server line only where it fails here', () => {
    for (const q of [...packOf(FIXTURE).questions, ...packOf(BLANK).questions]) {
      const right = q.options[q.right]
      if (!right.sql) continue // a question answered by words alone (lesson-pack-blank b2)
      const good = attempt(right.sql!)
      expect(isError(good) ? good.error : 'ok', `${q.id}: right option`).toBe('ok')
      q.options.forEach((o, i) => {
        if (i === q.right || !o.sql) return
        const got = attempt(o.sql)
        // mssqlOnly: DuckDB runs it, only SQL Server refuses it (a stale flag fails here too)
        if (o.mssql) expect(isError(got), `${q.id} ${'ABCD'[i]} ${o.mssqlOnly ? 'is marked mssqlOnly but fails here' : 'has an SQL Server message but runs'}`).toBe(!o.mssqlOnly)
        if (isError(got) || o.mssqlOnly || isWriteSql(right.sql!)) return
        expect(compareResults(got, good as ResultData, false).ok, `${q.id}: option ${'ABCD'[i]} gives the right answer`).toBe(false)
      })
    }
  }, 60_000)

  it('the UPDATE options leave the shop as it was', () => {
    const before = resultRows(duck.query('SELECT SUM(price) AS s FROM demo.products')).rows[0][0]
    for (const o of packOf(FIXTURE).questions[3].options) if (o.sql) attempt(o.sql)
    expect(resultRows(duck.query('SELECT SUM(price) AS s FROM demo.products')).rows[0][0]).toBe(before)
  })
})

describe('packCourseLabel (v0.170.0)', () => {
  it('names Data Mining for the DM class test pack and SQL for every other pack', async () => {
    const { packCourseLabel } = await import('../src/core/lessonPack')
    expect(packCourseLabel('class-dm-1x2y-1')).toBe('Data Mining')
    expect(packCourseLabel('class-abc12-3')).toBe('SQL')
    expect(packCourseLabel('music-festivals')).toBe('SQL')
    expect(packCourseLabel('')).toBe('SQL')
  })
})
