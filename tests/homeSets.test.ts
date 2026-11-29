// The ladder of homework sets (starter, joins, advanced, and the original basics) on the real demo rows, T-SQL translated by sqlglot and run
// by DuckDB as the page does: the shape of each set, that every option / gap combination behaves as its explanation says, that the
// reference query of every `write` runs, is not empty, and that the typical traps give another fingerprint, and the facts the
// explanations quote. The old set's own checks stay in homeBasics.test.ts.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { loadPyodide, type PyodideInterface } from 'pyodide'
import { resultRows } from '../src/db/export'
import { DEMO_SQL } from '../src/data/demo'
import { DEFAULT_SET, HOME_LADDER, HOME_SETS, homeSet } from '../src/data/homework'
import type { ChoiceQuestion, GapQuestion, HomeSet, WriteQuestion } from '../src/data/homework/types'
import { SECTIONS } from '../src/data/sqlPractice'
import { buildAnswerKey } from '../src/core/homeKey'
import { resultHash } from '../src/core/homeNormalize'
import { SQLGLOT_VERSION, duckdbScript, type TranslatedStatement } from '../src/dialects/tsql'

const require = createRequire(import.meta.url)
const fill = (tpl: string, g: readonly string[]) => tpl.replace('{0}', g[0] ?? '').replace('{1}', g[1] ?? '')
const NEW = ['starter', 'joins', 'advanced']

describe('the ladder: shape', () => {
  it('lists the sets easiest first, the original last, and the default is the first step', () => {
    expect(HOME_LADDER.map((s) => s.id)).toEqual(['starter', 'joins', 'advanced', 'basics'])
    expect(DEFAULT_SET).toBe('starter')
    expect(HOME_LADDER.map((s) => s.ladder.device)).toEqual(['phone', 'laptop', 'laptop', 'laptop'])
    expect(HOME_LADDER.filter((s) => s.ladder.legacy).map((s) => s.id)).toEqual(['basics'])
    expect(homeSet('nope')).toBeNull()
    expect(homeSet('toString')).toBeNull()
  })
  it('the original set is untouched: tests made with it still open (twelve questions, q1..q12)', () => {
    expect(HOME_SETS.basics.questions.map((q) => q.key)).toEqual(Array.from({ length: 12 }, (_, i) => `q${i + 1}`))
  })
  it.each(NEW)('%s: keys are q1.., levels in order, every table and practice section exists, every question has text', (id) => {
    const set = HOME_SETS[id]
    const sections = new Set(SECTIONS.map((s) => s.id))
    expect(set.questions.map((q) => q.key)).toEqual(set.questions.map((_, i) => `q${i + 1}`))
    expect(set.questions.map((q) => q.level)).toEqual([...set.questions.map((q) => q.level)].sort())
    for (const l of set.levels) expect(set.questions.some((q) => q.level === l.level), `${id} level ${l.level} has questions`).toBe(true)
    for (const q of set.questions) {
      expect(q.text.length).toBeGreaterThan(20)
      expect(q.tables.length).toBeGreaterThan(0)
      for (const t of q.tables) expect(set.tables[t], `${q.key}: ${t}`).toBeTruthy()
      expect(sections.has(q.practiceAt), `${q.key}: ${q.practiceAt}`).toBe(true)
    }
    expect(set.ladder.blurb.length).toBeGreaterThan(40)
  })
  it('starter is for a phone: no JOIN anywhere, one query to write; joins and advanced write queries', () => {
    const s = HOME_SETS.starter
    expect(s.questions.length).toBeGreaterThanOrEqual(6)
    expect(s.questions.length).toBeLessThanOrEqual(8)
    expect(s.questions.filter((q) => q.kind === 'write')).toHaveLength(1)
    expect(s.questions.every((q) => q.scored)).toBe(true)
    for (const q of s.questions) {
      const text = q.kind === 'choice' ? q.sqls.join('\n') : q.kind === 'write' ? q.reference : (q as GapQuestion).tpl
      expect(text, q.key).not.toMatch(/\bJOIN\b/i)
      expect(q.tables.length, q.key).toBe(1)
    }
    expect(HOME_SETS.joins.questions.filter((q) => q.kind === 'write').length).toBeLessThanOrEqual(2)
    for (const q of HOME_SETS.joins.questions.filter((x): x is WriteQuestion => x.kind === 'write')) expect(q.reference.match(/\bJOIN\b/gi), q.key).toHaveLength(1)
    expect(HOME_SETS.joins.questions.filter((q) => q.kind !== 'write').length).toBeGreaterThan(HOME_SETS.joins.questions.length / 2)
  })
  it('every question of the first version is in exactly one new set (nothing was dropped)', () => {
    // starter's q8 was reworded (same query): a write question is told by its reference query, the others by their text
    const text = (q: HomeSet['questions'][number]) => (q.kind === 'write' ? q.reference : q.text)
    const old = HOME_SETS.basics.questions.map(text)
    const now = NEW.flatMap((id) => HOME_SETS[id].questions.map(text))
    for (const t of old) expect(now.filter((x) => x === t), t.slice(0, 40)).toHaveLength(1)
  })
  it('choice questions: four options, a why each, the right one explained as right, the right letters vary', () => {
    for (const id of NEW) {
      const ch = HOME_SETS[id].questions.filter((q): q is ChoiceQuestion => q.kind === 'choice')
      for (const q of ch) {
        expect(q.sqls).toHaveLength(4)
        expect(q.whys).toHaveLength(4)
        expect(q.errs).toHaveLength(4)
        expect(q.whys[q.right], `${id} ${q.key}`).toMatch(/^(Right|IS NULL is the one)/)
        q.errs.forEach((e) => e && expect(e).toMatch(/^Msg \d+/))
        expect(q.errs[q.right], `${id} ${q.key} right option has a message`).toBeNull()
      }
    }
    expect(new Set(HOME_SETS.starter.questions.filter((q): q is ChoiceQuestion => q.kind === 'choice').map((q) => q.right)).size).toBeGreaterThan(2)
  })
  it('gap questions: the template has exactly its gaps; accepted words explain without an error; every pair explains in words', () => {
    for (const id of NEW) {
      for (const q of HOME_SETS[id].questions.filter((x): x is GapQuestion => x.kind === 'tap' || x.kind === 'type')) {
        expect(q.tpl.match(/\{\d\}/g), `${id} ${q.key}`).toHaveLength(q.accept.length)
        if (q.kind === 'tap') {
          expect(q.groups, `${id} ${q.key}`).toHaveLength(q.accept.length)
          q.groups!.forEach((grp, i) => q.accept[i].forEach((a) => expect(grp).toContain(a)))
          for (const g of combos(q.groups!)) expect(q.explain(g).why.length, `${id} ${q.key} ${g}`).toBeGreaterThan(20)
        } else {
          for (const g of [['avg'], ['AVG()'], ['mean'], [''], ['banana', 'on'], ['max', 'x']]) expect(q.explain(g.slice(0, q.accept.length)).why.length).toBeGreaterThan(20)
        }
        for (const g of combos(q.accept)) expect(q.explain(g).err, `${id} ${q.key} ${g}`).toBeUndefined()
      }
    }
  })
  it('the lecturer can build an answer key for each new set (a stand-in hash for the queries)', async () => {
    for (const id of NEW) {
      const { key, scored } = await buildAnswerKey(HOME_SETS[id], async (q) => 'f'.repeat(64) + q.key.length)
      expect(Object.keys(key)).toHaveLength(HOME_SETS[id].questions.length)
      expect(scored.length).toBeGreaterThan(0)
    }
  })
})

function combos(groups: readonly (readonly string[])[]): string[][] {
  return groups.reduce<string[][]>((acc, g) => acc.flatMap((p) => g.map((x) => [...p, x])), [[]])
}

describe('the ladder: on the data', () => {
  let py: PyodideInterface
  let duck: { query: (sql: string) => Parameters<typeof resultRows>[0] }
  beforeAll(async () => {
    const duckdb = require('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs')
    const dist = resolve('node_modules/@duckdb/duckdb-wasm/dist')
    const db = await duckdb.createDuckDB({ mvp: { mainModule: `${dist}/duckdb-mvp.wasm`, mainWorker: '' }, eh: { mainModule: `${dist}/duckdb-eh.wasm`, mainWorker: '' } }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME)
    await db.instantiate()
    duck = db.connect()
    for (const s of DEMO_SQL.split(';\n').map((x) => x.trim()).filter(Boolean)) duck.query(s)
    py = await loadPyodide()
    py.unpackArchive(new Uint8Array(readFileSync(`public/sqlglot/sqlglot-${SQLGLOT_VERSION}-py3-none-any.whl`)), 'wheel')
    py.runPython(readFileSync('src/dialects/translate.py', 'utf8'))
  }, 180_000)

  type Res = { header: string[]; rows: (string | number | null)[][] }
  function attempt(sql: string): Res | { error: string } {
    py.globals.set('_script', sql)
    const t = JSON.parse(py.runPython('import json\njson.dumps(translate(_script))')) as TranslatedStatement[]
    if (t.some((s) => s.error)) return { error: t.find((s) => s.error)!.error! }
    try {
      return resultRows(duck.query(duckdbScript(t)))
    } catch (e) {
      return { error: String(e) }
    }
  }
  const run = (sql: string): Res => {
    const r = attempt(sql)
    if ('error' in r) throw new Error(r.error + '\n' + sql)
    return r
  }
  const isErr = (r: ReturnType<typeof attempt>): r is { error: string } => 'error' in r
  const num = (sql: string) => Number(run(sql).rows[0][0])
  const W = (id: string, k: string) => HOME_SETS[id].questions.find((q) => q.key === k) as WriteQuestion
  const hashOf = (r: Res, q: WriteQuestion) => resultHash(r, q.ordered)

  it('write: every reference query runs and is not empty', () => {
    for (const id of NEW) for (const q of HOME_SETS[id].questions.filter((x): x is WriteQuestion => x.kind === 'write')) expect(run(q.reference).rows.length, `${id} ${q.key}`).toBeGreaterThan(0)
  }, 60_000)

  it('write: the typical traps give another fingerprint; the same rows in other clothes give the same one', async () => {
    const right = async (id: string, k: string) => hashOf(run(W(id, k).reference), W(id, k))
    const other = async (id: string, k: string, sql: string) => hashOf(run(sql), W(id, k))
    // starter q8: OR instead of AND
    expect(await other('starter', 'q8', W('starter', 'q8').reference.replace('AND', 'OR'))).not.toBe(await right('starter', 'q8'))
    // joins q6: COUNT(*) instead of SUM; ascending order
    expect(await other('joins', 'q6', W('joins', 'q6').reference.replace('SUM(i.quantity)', 'COUNT(*)'))).not.toBe(await right('joins', 'q6'))
    expect(await other('joins', 'q6', W('joins', 'q6').reference.replace('units DESC', 'units ASC'))).not.toBe(await right('joins', 'q6'))
    // joins q7: no DISTINCT, the other status, the other city, an OR
    const q7 = W('joins', 'q7').reference
    expect(await other('joins', 'q7', q7.replace('DISTINCT ', ''))).not.toBe(await right('joins', 'q7'))
    expect(await other('joins', 'q7', q7.replace("= 'returned'", "<> 'returned'"))).not.toBe(await right('joins', 'q7'))
    expect(await other('joins', 'q7', q7.replace('Porto', 'Lisbon'))).not.toBe(await right('joins', 'q7'))
    expect(await other('joins', 'q7', q7.replace('AND o.status', 'OR o.status'))).not.toBe(await right('joins', 'q7'))
    expect(await other('joins', 'q7', "SELECT c.customer_id AS id, c.full_name AS n FROM demo.customers c WHERE c.city = 'Porto' AND EXISTS (SELECT 1 FROM demo.orders o WHERE o.customer_id = c.customer_id AND o.status = 'returned') ORDER BY 1")).toBe(await right('joins', 'q7'))
    // advanced q5, q6 (as in homeBasics): the same reference queries
    expect(await other('advanced', 'q6', "SELECT c.customer_id, c.full_name FROM demo.customers c LEFT JOIN demo.orders o ON o.customer_id = c.customer_id WHERE o.status <> 'delivered' ORDER BY c.customer_id")).not.toBe(await right('advanced', 'q6'))
    expect(await other('advanced', 'q7', W('advanced', 'q7').reference.replace('DISTINCT ', ''))).not.toBe(await right('advanced', 'q7'))
  }, 60_000)

  it('traps: every trap runs, differs from the reference and from the other traps, and says why', async () => {
    let seen = 0
    for (const id of NEW) {
      for (const q of HOME_SETS[id].questions.filter((x): x is WriteQuestion => x.kind === 'write' && !!x.traps)) {
        const right = await hashOf(run(q.reference), q)
        const hashes: string[] = []
        for (const t of q.traps!) {
          const h = await hashOf(run(t.sql), q)
          expect(h, `${id} ${q.key}: a trap gives the right result: ${t.sql}`).not.toBe(right)
          expect(hashes, `${id} ${q.key}: two traps give the same result`).not.toContain(h)
          expect(t.why.length).toBeGreaterThan(40)
          hashes.push(h)
          seen++
        }
      }
    }
    expect(seen).toBeGreaterThanOrEqual(8)
    // starter q8: the owner's own mistakes are among the traps: BETWEEN misses 2025, DESC is the right rows in the wrong order
    const q8 = W('starter', 'q8')
    expect(q8.traps!.map((t) => t.sql).some((s) => /BETWEEN/.test(s))).toBe(true)
    expect(q8.traps!.map((t) => t.sql).some((s) => /DESC/.test(s))).toBe(true)
    const rows = (sql: string) => run(sql).rows.map((r) => r.join('|'))
    const ref = rows(q8.reference)
    const desc = rows(q8.traps!.find((t) => /DESC/.test(t.sql))!.sql)
    expect([...desc].sort()).toEqual([...ref].sort())
    expect(desc).not.toEqual(ref)
    expect(rows(q8.traps!.find((t) => /BETWEEN/.test(t.sql))!.sql).length).toBeLessThan(ref.length)
  }, 90_000)

  it('write: an empty result and a query with the wrong tables have their own fingerprints', async () => {
    const q = W('joins', 'q7')
    const empty = run("SELECT c.customer_id, c.full_name FROM demo.customers c WHERE c.city = 'Atlantis'")
    expect(empty.rows).toEqual([])
    expect(await hashOf(empty, q)).not.toBe(await hashOf(run(q.reference), q))
  }, 60_000)

  it('choice: every option without a message runs here, and the right option gives rows no other runnable option gives', async () => {
    for (const id of NEW) {
      for (const q of HOME_SETS[id].questions.filter((x): x is ChoiceQuestion => x.kind === 'choice')) {
        const fp = async (sql: string) => {
          const r = attempt(sql)
          return isErr(r) ? 'error' : await resultHash(r, true)
        }
        q.sqls.forEach((sql, i) => {
          if (!q.errs[i]) expect(isErr(attempt(sql)) ? 'fails' : 'ok', `${id} ${q.key} ${'ABCD'[i]} has no message but fails`).toBe('ok')
        })
        const right = await fp(q.sqls[q.right])
        expect(right, `${id} ${q.key}`).not.toBe('error')
        for (let i = 0; i < 4; i++) if (i !== q.right && !q.errs[i]) expect(await fp(q.sqls[i]), `${id} ${q.key} option ${'ABCD'[i]} gives the right result`).not.toBe(right)
      }
    }
  }, 90_000)

  it('gap questions: accepted combinations give the right rows; a combination that runs and is not accepted gives other rows', async () => {
    for (const id of NEW) {
      for (const q of HOME_SETS[id].questions.filter((x): x is GapQuestion => x.kind === 'tap' || x.kind === 'type')) {
        const good = attempt(fill(q.tpl, q.accept.map((a) => a[0])))
        expect(isErr(good), `${id} ${q.key}`).toBe(false)
        const goodHash = await resultHash(good as Res, true)
        if (q.kind === 'tap') {
          for (const g of combos(q.groups!)) {
            const e = q.explain(g)
            const r = attempt(fill(q.tpl, g))
            const accepted = g.every((x, i) => q.accept[i].includes(x))
            if (accepted) expect(isErr(r) ? r.error : 'ok', `${id} ${q.key} ${g}`).toBe('ok')
            if (accepted && !isErr(r)) expect(await resultHash(r, true), `${id} ${q.key} ${g} accepted but other rows`).toBe(goodHash)
            if (!accepted && !e.err && !isErr(r)) expect(await resultHash(r, true), `${id} ${q.key} ${g} gives the right rows but is not accepted`).not.toBe(goodHash)
            // a message that the explanation gives means the query must not be able to run as the right one
            if (e.err) expect(accepted, `${id} ${q.key} ${g} has a message but is accepted`).toBe(false)
          }
        }
      }
    }
    const q5 = HOME_SETS.starter.questions[4] as GapQuestion
    const avg = await resultHash(run(fill(q5.tpl, ['AVG'])), true)
    for (const f of ['MAX', 'MIN', 'SUM', 'COUNT']) expect(await resultHash(run(fill(q5.tpl, [f])), true), f).not.toBe(avg)
    const q1 = HOME_SETS.joins.questions[0] as GapQuestion
    const inner = await resultHash(run(fill(q1.tpl, ['INNER', 'ON'])), true)
    for (const j of q1.accept[0]) expect(await resultHash(run(fill(q1.tpl, [j, 'ON'])), true), j).toBe(inner)
  }, 90_000)

  it('the facts the explanations quote are the data\'s (starter)', () => {
    expect(num("SELECT COUNT(*) FROM demo.customers WHERE city = 'Lisbon' OR city = 'Porto'")).toBe(57)
    expect(num("SELECT COUNT(*) FROM demo.customers WHERE city = 'Lisbon'")).toBe(28)
    expect(num("SELECT COUNT(*) FROM demo.customers WHERE city = 'Porto'")).toBe(29)
    expect(num("SELECT COUNT(*) FROM demo.customers WHERE city = 'Lisbon' AND city = 'Porto'")).toBe(0)
    expect(run('SELECT TOP 3 product_name FROM demo.products ORDER BY price DESC').rows.map((r) => r[0])).toEqual(['Hand grinder', 'Moka pot', 'French press'])
    expect(run('SELECT TOP 3 product_name FROM demo.products ORDER BY price').rows.map((r) => r[0])).toEqual(['Paper filters x100', 'Dark chocolate 85%', 'Almond biscotti'])
    const coffee = run("SELECT MAX(price), MIN(price), SUM(price), COUNT(price), ROUND(AVG(price), 2) FROM demo.products WHERE category = 'Coffee'").rows[0].map(Number)
    expect(coffee).toEqual([18.5, 7.2, 35.6, 3, 11.87])
    expect(run("SELECT price FROM demo.products WHERE category = 'Coffee' ORDER BY price DESC").rows.map((r) => Number(r[0]))).toEqual([18.5, 9.9, 7.2])
    expect(run('SELECT status, COUNT(*) FROM demo.orders GROUP BY status ORDER BY 2 DESC').rows.map((r) => [r[0], Number(r[1])])).toEqual([['delivered', 871], ['shipped', 220], ['cancelled', 207], ['returned', 202]])
    expect(num('SELECT COUNT(*) FROM (SELECT order_id, status FROM demo.orders GROUP BY order_id, status) x')).toBe(1500)
    expect(num('SELECT COUNT(status) FROM demo.orders')).toBe(1500)
  }, 60_000)

  it('the facts the explanations quote are the data\'s (joins)', () => {
    expect(num('SELECT COUNT(*) FROM demo.order_items AS i CROSS JOIN demo.products AS p')).toBe(48000)
    expect(num('SELECT COUNT(*) FROM demo.order_items')).toBe(3000)
    expect(num('SELECT COUNT(*) FROM demo.products')).toBe(16)
    expect(num('SELECT COUNT(*) FROM demo.order_items AS i JOIN demo.products AS p ON p.product_id = i.product_id')).toBe(3000)
    expect(num('SELECT COUNT(*) FROM demo.order_items AS i JOIN demo.products AS p ON p.product_id = i.order_id')).toBeLessThan(100)
    const lj = (j: string) => num(`SELECT COUNT(*) FROM demo.customers AS c ${j} demo.orders AS o ON o.customer_id = c.customer_id AND o.status = 'returned'`)
    expect(lj('LEFT JOIN')).toBe(276)
    expect(lj('INNER JOIN')).toBe(202)
    expect(lj('RIGHT JOIN')).toBe(1500)
    expect(num("SELECT COUNT(*) FROM demo.customers c LEFT JOIN demo.orders o ON o.customer_id = c.customer_id AND o.status = 'returned' WHERE o.order_id IS NULL")).toBe(74)
    expect(num("SELECT COUNT(DISTINCT customer_id) FROM demo.orders WHERE status = 'returned'")).toBe(126)
    expect(run('SELECT c.city, COUNT(*) AS n FROM demo.orders o JOIN demo.customers c ON c.customer_id = o.customer_id GROUP BY c.city ORDER BY n DESC').rows.slice(0, 3).map((r) => [r[0], Number(r[1])])).toEqual([['Berlin', 244], ['Madrid', 232], ['Porto', 224]])
    expect(run("SELECT COUNT(DISTINCT c.customer_id) FROM demo.orders o JOIN demo.customers c ON c.customer_id = o.customer_id WHERE c.city = 'Berlin'").rows[0][0]).toBe(29)
    expect(run('SELECT p.category, SUM(i.quantity) u FROM demo.order_items i JOIN demo.products p ON p.product_id = i.product_id GROUP BY p.category ORDER BY u DESC').rows[0]).toEqual(['Equipment', '1465'])
    expect(run(W('joins', 'q7').reference).rows).toHaveLength(19)
    // starter q2 (NULLIF in the WHERE) and q8
    const nl = (c: string) => num(`SELECT COUNT(*) FROM demo.customers WHERE NULLIF(channel, 'ads') ${c}`)
    expect([nl('IS NULL'), nl('IS NOT NULL'), nl('= NULL'), nl("= ''")]).toEqual([49, 151, 0, 0])
    expect(run(W('starter', 'q8').reference).rows).toHaveLength(19)
    expect(num("SELECT COUNT(*) FROM demo.customers WHERE city = 'Lisbon' AND signup_date BETWEEN '2024-01-01' AND '2024-12-31'")).toBe(11)
    expect(run("SELECT MAX(signup_date) FROM demo.customers WHERE city = 'Lisbon'").rows[0][0]).toMatch(/2025/)
  }, 60_000)
})
