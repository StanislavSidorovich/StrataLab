// The `basics` homework set on the real demo rows (T-SQL translated by sqlglot, run by DuckDB, as the page does): the shape of the set,
// that the reference queries give the facts the explanations state, that a typical wrong query has another fingerprint, and that the
// options with an SQL Server message really fail here while the others run.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { loadPyodide, type PyodideInterface } from 'pyodide'
import { resultRows } from '../src/db/export'
import { DEMO_SQL } from '../src/data/demo'
import { BASICS } from '../src/data/homework/basics'
import type { ChoiceQuestion, GapQuestion, WriteQuestion } from '../src/data/homework/types'
import { SECTIONS } from '../src/data/sqlPractice'
import { resultHash } from '../src/core/homeNormalize'
import { buildAnswerKey } from '../src/core/homeKey'
import { SQLGLOT_VERSION, duckdbScript, type TranslatedStatement } from '../src/dialects/tsql'

const require = createRequire(import.meta.url)
const fill = (tpl: string, g: readonly string[]) => tpl.replace('{0}', g[0]).replace('{1}', g[1])

describe('basics: shape', () => {
  it('has two levels of six, ten scored, the two self-checks last', () => {
    expect(BASICS.questions).toHaveLength(12)
    expect(BASICS.questions.map((q) => q.key)).toEqual(Array.from({ length: 12 }, (_, i) => `q${i + 1}`))
    expect(BASICS.questions.filter((q) => q.level === 1)).toHaveLength(6)
    expect(BASICS.questions.filter((q) => q.scored)).toHaveLength(10)
    expect(BASICS.questions.filter((q) => !q.scored).map((q) => q.key)).toEqual(['q11', 'q12'])
    expect(BASICS.questions.filter((q) => q.kind === 'write').map((q) => q.key)).toEqual(['q5', 'q6', 'q11', 'q12'])
  })
  it('every question names tables of the demo shop and a real practice section', () => {
    const sections = new Set(SECTIONS.map((s) => s.id))
    for (const q of BASICS.questions) {
      expect(q.tables.length, q.key).toBeGreaterThan(0)
      for (const t of q.tables) expect(BASICS.tables[t], `${q.key}: ${t}`).toBeTruthy()
      expect(sections.has(q.practiceAt), `${q.key}: ${q.practiceAt}`).toBe(true)
      expect(q.text.length).toBeGreaterThan(20)
    }
  })
  it('choice questions have four options with a why each and one right; their right letters are not all one', () => {
    const ch = BASICS.questions.filter((q): q is ChoiceQuestion => q.kind === 'choice')
    for (const q of ch) {
      expect(q.sqls).toHaveLength(4)
      expect(q.whys).toHaveLength(4)
      expect(q.errs).toHaveLength(4)
      expect(q.whys[q.right]).toMatch(/^(Right|IS NULL is the one|Right:)/)
      q.errs.forEach((e) => e && expect(e).toMatch(/^Msg \d+/))
    }
    expect(new Set(ch.map((q) => q.right)).size).toBeGreaterThan(1)
  })
  it('gap questions: accepted spellings explain without an error, and the template has exactly its gaps', () => {
    for (const q of BASICS.questions.filter((x): x is GapQuestion => x.kind === 'tap' || x.kind === 'type')) {
      expect(q.tpl.match(/\{\d\}/g)).toHaveLength(q.accept.length)
      const combos = q.accept[0].flatMap((a) => q.accept[1].map((b) => [a, b]))
      for (const g of combos) expect(q.explain(g).err, `${q.key} ${g}`).toBeUndefined()
      if (q.kind === 'tap') for (const [i, grp] of q.groups!.entries()) for (const a of q.accept[i]) expect(grp).toContain(a)
    }
  })
  it('the hint wording of a wrong gap answer is not empty for any combination', () => {
    for (const q of BASICS.questions.filter((x): x is GapQuestion => x.kind === 'tap'))
      for (const a of q.groups![0]) for (const b of q.groups![1]) expect(q.explain([a, b]).why.length, `${q.key} ${a} ${b}`).toBeGreaterThan(20)
    const q4 = BASICS.questions[3] as GapQuestion
    for (const g of [['', ''], ['join', 'on'], ['INNER JOIN', 'ON'], ['cross', 'on'], ['inner', 'where'], ['inner', 'having'], ['banana', 'on']]) expect(q4.explain(g).why.length).toBeGreaterThan(20)
    const q10 = BASICS.questions[9] as GapQuestion
    for (const g of [['>', 'mean'], ['~', 'avg'], ['<', 'avg'], ['>', 'max'], ['>', 'count'], ['=', 'min']]) expect(q10.explain(g).why.length).toBeGreaterThan(20)
  })
  it('the mock-up\'s questions are carried word for word (spot checks)', () => {
    expect(BASICS.questions[0].text).toBe('Which query lists the products of the Tea category from the cheapest to the most expensive?')
    expect(BASICS.questions[10].text).toContain('no delivered order at all')
    expect(BASICS.levels.map((l) => l.title)).toEqual(['The basics', 'Joins and subqueries'])
  })
})

describe('basics: on the data', () => {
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
  const run = (sql: string) => {
    const r = attempt(sql)
    if ('error' in r) throw new Error(r.error)
    return r
  }
  const isErr = (r: ReturnType<typeof attempt>): r is { error: string } => 'error' in r
  const W = (k: string) => BASICS.questions.find((q) => q.key === k) as WriteQuestion
  const hashOf = (r: Res, q: WriteQuestion) => resultHash(r, q.ordered)

  it('the reference queries give what the explanations say', () => {
    expect(run(W('q5').reference).rows).toHaveLength(19)
    expect(run(W('q6').reference).rows[0]).toEqual(['Equipment', '1465'])
    expect(run(W('q6').reference).rows).toHaveLength(5)
    expect(run(W('q11').reference).rows).toHaveLength(3)
    expect(run(W('q12').reference).rows).toHaveLength(125)
  }, 60_000)

  it('a typical wrong query has another fingerprint; the same result in other clothes has the same one', async () => {
    const q5 = W('q5'), q6 = W('q6'), q11 = W('q11'), q12 = W('q12')
    const right = async (q: WriteQuestion) => hashOf(run(q.reference), q)
    expect(await hashOf(run(q5.reference.replace('AND', 'OR')), q5)).not.toBe(await right(q5))
    expect(await hashOf(run(q6.reference.replace('SUM(i.quantity)', 'COUNT(*)')), q6)).not.toBe(await right(q6))
    expect(await hashOf(run("SELECT c.customer_id, c.full_name FROM demo.customers AS c LEFT JOIN demo.orders AS o ON o.customer_id = c.customer_id WHERE o.status <> 'delivered' ORDER BY c.customer_id"), q11)).not.toBe(await right(q11))
    expect(await hashOf(run(q12.reference.replace('DISTINCT ', '')), q12)).not.toBe(await right(q12))
    // other names, other letter case, NOT EXISTS instead of the anti-join: same rows, same fingerprint
    expect(await hashOf(run("SELECT c.customer_id AS ID, c.full_name AS Name FROM demo.customers c WHERE NOT EXISTS (SELECT 1 FROM demo.orders o WHERE o.customer_id = c.customer_id AND o.status = 'delivered') ORDER BY 1"), q11)).toBe(await right(q11))
    expect(await hashOf(run("SELECT customer_id, full_name, signup_date FROM demo.customers WHERE signup_date >= '2024-01-01' AND city = 'Lisbon' ORDER BY signup_date, customer_id"), q5)).toBe(await right(q5))
    expect(await hashOf(run(q6.reference.replace('units DESC', 'units ASC')), q6)).not.toBe(await right(q6)) // the order matters here
  }, 60_000)

  it('an empty result (and a query that returns nothing) has its own fingerprint', async () => {
    const q5 = W('q5')
    const empty = run("SELECT customer_id, full_name, signup_date FROM demo.customers WHERE city = 'Atlantis'")
    expect(empty.rows).toEqual([])
    expect(await hashOf(empty, q5)).not.toBe(await hashOf(run(q5.reference), q5))
  }, 60_000)

  it('choice: every option without an SQL Server message runs here (DuckDB may run one that SQL Server refuses: q1 C, whose message is shown instead)', () => {
    for (const q of BASICS.questions.filter((x): x is ChoiceQuestion => x.kind === 'choice')) {
      q.sqls.forEach((sql, i) => {
        const r = attempt(sql)
        if (!q.errs[i]) expect(isErr(r) ? r.error : 'ok', `${q.key} ${'ABCD'[i]} has no message but fails`).toBe('ok')
      })
    }
  }, 60_000)

  it('choice: the facts in the explanations (871, 629, 74, 126, 202) are the data\'s', () => {
    const n = (sql: string) => Number(run(sql).rows[0][0])
    expect(n("SELECT COUNT(*) FROM demo.orders WHERE status = 'delivered'")).toBe(871)
    expect(n("SELECT COUNT(*) FROM demo.orders WHERE status <> 'delivered'")).toBe(629)
    expect(n("SELECT COUNT(*) FROM demo.orders WHERE status = 'returned'")).toBe(202)
    expect(n("SELECT COUNT(*) FROM demo.customers c WHERE NOT EXISTS (SELECT 1 FROM demo.orders o WHERE o.customer_id = c.customer_id AND o.status = 'returned')")).toBe(74)
    expect(n("SELECT COUNT(*) FROM demo.customers c WHERE EXISTS (SELECT 1 FROM demo.orders o WHERE o.customer_id = c.customer_id AND o.status = 'returned')")).toBe(126)
    expect(n('SELECT COUNT(*) FROM demo.products WHERE price > (SELECT AVG(price) FROM demo.products)')).toBe(6)
    expect(n('SELECT ROUND(AVG(price), 2) FROM demo.products')).toBeCloseTo(14.19, 2)
    expect(n('SELECT COUNT(*) FROM demo.orders')).toBe(1500)
  }, 60_000)

  it('the right option of each choice question gives rows that no wrong option gives', async () => {
    for (const q of BASICS.questions.filter((x): x is ChoiceQuestion => x.kind === 'choice')) {
      const fp = async (sql: string) => {
        const r = attempt(sql)
        return isErr(r) ? 'error' : await resultHash(r, true)
      }
      const right = await fp(q.sqls[q.right])
      expect(right, q.key).not.toBe('error')
      for (let i = 0; i < 4; i++) if (i !== q.right && !q.errs[i]) expect(await fp(q.sqls[i]), `${q.key} option ${'ABCD'[i]} gives the right result`).not.toBe(right)
    }
  }, 60_000)

  it('gap questions: every combination of the tap questions runs or fails as its explanation says (accepted ones give the right rows)', async () => {
    for (const q of BASICS.questions.filter((x): x is GapQuestion => x.kind === 'tap')) {
      const good = attempt(fill(q.tpl, q.accept.map((a) => a[0])))
      expect(isErr(good), q.key).toBe(false)
      const goodHash = await resultHash(good as Res, true)
      for (const a of q.groups![0]) for (const b of q.groups![1]) {
        const e = q.explain([a, b])
        const r = attempt(fill(q.tpl, [a, b]))
        const accepted = q.accept[0].includes(a) && q.accept[1].includes(b)
        if (accepted) expect(isErr(r) ? r.error : 'ok', `${q.key} ${a} ${b}`).toBe('ok')
        else if (!e.err && !isErr(r)) expect(await resultHash(r, true), `${q.key} ${a} ${b} gives the right rows but is not accepted`).not.toBe(goodHash)
      }
    }
  }, 60_000)

  it('type questions: the accepted words give the right rows, the wrong function words do not', async () => {
    const q4 = BASICS.questions[3] as GapQuestion
    const q10 = BASICS.questions[9] as GapQuestion
    const base4 = await resultHash(run(fill(q4.tpl, ['INNER', 'ON'])), true)
    for (const j of q4.accept[0]) expect(await resultHash(run(fill(q4.tpl, [j, 'ON'])), true), j).toBe(base4) // LEFT, RIGHT, FULL give the same 1,500 rows here
    expect(run(fill(q4.tpl, ['INNER', 'ON'])).rows).toHaveLength(1500)
    const base10 = await resultHash(run(fill(q10.tpl, ['>', 'AVG'])), true)
    expect(await resultHash(run(fill(q10.tpl, ['>=', 'AVG'])), true)).toBe(base10)
    for (const [o, f] of [['>', 'MAX'], ['<', 'AVG'], ['>', 'SUM'], ['=', 'MIN'], ['>', 'COUNT']]) {
      const r = attempt(fill(q10.tpl, [o, f]))
      if (!isErr(r)) expect(await resultHash(r, true), `${o} ${f}`).not.toBe(base10)
    }
  }, 60_000)

  it('the answer key builds from the real reference queries', async () => {
    const { key, scored } = await buildAnswerKey(BASICS, async (q) => resultHash(run(q.reference), q.ordered))
    expect(scored).toHaveLength(10)
    for (const k of ['q5', 'q6', 'q11', 'q12']) expect((key[k] as { hash: string }).hash).toMatch(/^[0-9a-f]{64}$/)
    expect(new Set(['q5', 'q6', 'q11', 'q12'].map((k) => (key[k] as { hash: string }).hash)).size).toBe(4)
  }, 60_000)
})
