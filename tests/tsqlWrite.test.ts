// T-SQL write probe (2026-11-27): which course-style data-changing constructs a T-SQL tab runs.
//
// Each construct goes through the path runSql takes in a T-SQL tab: sqlglot translates the script (translate.py), the
// statements come out in runOrder, DuckDB runs them one at a time on one connection, the first error stops the script
// (the ones before it stay done), and the IDENTITY sequences are synced after a script that got to the end.
// The tables are small ones made here (customers 1:n orders, PK and FK, IDENTITY keys, the shape of the demo shop).
//
// The tests state what Lab does today, not what SQL Server does: a test that goes red here means the behaviour
// moved, and docs/dbms-lessons-9-11-digest.md section 6 (the table of results) needs a look. Where the result
// differs from SQL Server a comment says how ("SQL Server:").
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loadPyodide, type PyodideInterface } from 'pyodide'
import type { ResultData } from '../src/core/check'
import { identitySyncSql } from '../src/core/identitySync'
import { foldKeys, runOrder } from '../src/core/pdScript'
import { settleTransaction } from '../src/core/transaction'
import { resultRows } from '../src/db/export'
import { SQLGLOT_VERSION, type TranslatedStatement } from '../src/dialects/tsql'

const require = createRequire(import.meta.url)

interface Outcome {
  /** sqlglot could not read a statement: nothing ran */
  translateError?: string
  /** DuckDB's error for the statement that stopped the script */
  error?: string
  /** statements that ran / statements in the script */
  done: number
  of: number
  /** the last result that had columns (a SELECT, or the "Count" of an INSERT / UPDATE / DELETE) */
  last: ResultData | null
  /** what DuckDB was given */
  sql: string[]
  /** the line Messages gets about a transaction (rolled back / left open), null for none */
  note?: string | null
  /** a transaction is open at the end: runSql skips its CHECKPOINT */
  open?: boolean
}

let duck: { query: (sql: string) => Parameters<typeof resultRows>[0] }
let py: PyodideInterface

/** The connection's transaction, asked of DuckDB the way engine.ts does. */
const io = {
  inTransaction: async () => {
    try {
      const id = () => resultRows(duck.query('SELECT txid_current() AS t')).rows[0][0]
      return id() === id()
    } catch {
      return true
    }
  },
  rollback: async () => void duck.query('ROLLBACK'),
}
/** An earlier Run left a transaction open (the store's `transactionLeftOpen`). */
let leftOpen = false

/** A script as a T-SQL tab runs it, with the transaction rule of src/core/transaction.ts applied as the store does. */
async function run(script: string): Promise<Outcome> {
  const o = runStatements(script)
  const failedAt = o.error ? (o.of > 1 ? o.done + 1 : 'unknown') : null
  const settled = o.translateError ? { note: null, open: leftOpen } : await settleTransaction(script, failedAt, leftOpen, io)
  leftOpen = settled.open
  return { ...o, note: settled.note, open: settled.open }
}

function runStatements(script: string): Outcome {
  py.globals.set('_script', script)
  const translated = foldKeys(JSON.parse(py.runPython('import json\njson.dumps(translate(_script))')) as TranslatedStatement[])
  const bad = translated.find((s) => s.error)
  if (bad) return { translateError: bad.error!, done: 0, of: 0, last: null, sql: [] }
  const sql = runOrder(translated)
  let done = 0
  let last: ResultData | null = null
  try {
    for (const s of sql) {
      const r = resultRows(duck.query(s))
      if (r.header.length > 0) last = r
      done++
    }
    for (const s of identitySyncSql(translated)) {
      try {
        duck.query(s)
      } catch {
        /* as runSql: a sequence that is not where it was expected stays as it is */
      }
    }
  } catch (e) {
    return { error: String(e instanceof Error ? e.message : e).split('\n')[0], done, of: sql.length, last, sql }
  }
  return { done, of: sql.length, last, sql }
}

/** Rows of a query, or the error text (a query after a failed statement in a transaction fails too). */
function rows(sql: string): unknown[][] | string {
  try {
    return resultRows(duck.query(sql)).rows
  } catch (e) {
    return String(e instanceof Error ? e.message : e).split('\n')[0]
  }
}

/** The cell of a one-row, one-column result: the rows an INSERT / UPDATE / DELETE touched (its "Count"). */
const count = (o: Outcome) => o.last?.rows[0][0]

/** Customers 1:n orders. `fk` is what follows REFERENCES in orders (` ` makes the FK column nullable). */
const SETUP = (fk = '') => `
CREATE TABLE shop_customers (customer_id INT IDENTITY(1,1) PRIMARY KEY, name NVARCHAR(50) NOT NULL, city NVARCHAR(30) DEFAULT 'Lisbon', credit INT NOT NULL DEFAULT 0);
CREATE TABLE shop_orders (order_id INT IDENTITY(1,1) PRIMARY KEY, customer_id INT ${fk ? 'NULL' : 'NOT NULL'} REFERENCES shop_customers(customer_id) ${fk}, status NVARCHAR(20) NOT NULL DEFAULT 'new', amount DECIMAL(10,2) NOT NULL, placed DATE NOT NULL);
INSERT INTO shop_customers (name, city, credit) VALUES ('Ana', 'Porto', 10), ('Bruno', 'Lisbon', 0), ('Carla', 'Faro', 5);
INSERT INTO shop_orders (customer_id, status, amount, placed) VALUES (1, 'new', 20.5, '2026-01-10'), (1, 'paid', 30, '2026-01-12'), (2, 'new', 15, '2026-02-01');`

/** Drops what a test made, then makes the tables afresh (orders first: it points at customers). */
async function fresh(fk = ''): Promise<Outcome> {
  leftOpen = false
  try {
    duck.query('ROLLBACK') // a test may leave a transaction open
  } catch {
    /* none open */
  }
  for (const t of ['shop_orders', 'shop_customers', 'shop_copy']) duck.query(`DROP TABLE IF EXISTS ${t}`)
  for (const s of ['shop_orders_order_id_seq', 'shop_customers_customer_id_seq']) duck.query(`DROP SEQUENCE IF EXISTS ${s}`)
  return await run(SETUP(fk))
}

const CUSTOMERS = 'SELECT customer_id, name, city, credit FROM shop_customers ORDER BY 1'
const ORDERS = 'SELECT order_id, customer_id, status, placed FROM shop_orders ORDER BY 1'
const SEED_CUSTOMERS = [
  [1, 'Ana', 'Porto', 10],
  [2, 'Bruno', 'Lisbon', 0],
  [3, 'Carla', 'Faro', 5],
]
const SEED_ORDERS = [
  [1, 1, 'new', '2026-01-10'],
  [2, 1, 'paid', '2026-01-12'],
  [3, 2, 'new', '2026-02-01'],
]

beforeAll(async () => {
  const duckdb = require('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs')
  const dist = resolve('node_modules/@duckdb/duckdb-wasm/dist')
  const db = await duckdb.createDuckDB({ mvp: { mainModule: `${dist}/duckdb-mvp.wasm`, mainWorker: '' }, eh: { mainModule: `${dist}/duckdb-eh.wasm`, mainWorker: '' } }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME)
  await db.instantiate()
  duck = db.connect()
  py = await loadPyodide()
  py.unpackArchive(new Uint8Array(readFileSync(`public/sqlglot/sqlglot-${SQLGLOT_VERSION}-py3-none-any.whl`)), 'wheel')
  py.runPython(readFileSync('src/dialects/translate.py', 'utf8'))
}, 180_000)

beforeEach(async () => {
  const o = await fresh()
  expect(o.error ?? o.translateError).toBeUndefined()
  expect(rows(CUSTOMERS)).toEqual(SEED_CUSTOMERS)
  expect(rows(ORDERS)).toEqual(SEED_ORDERS)
})

describe('INSERT', () => {
  it('explicit columns: runs; the columns left out take their DEFAULT and the IDENTITY', async () => {
    const o = await run(`INSERT INTO shop_customers (name, city) VALUES ('Dina', 'Braga')`)
    expect(o.error).toBeUndefined()
    expect(count(o)).toBe(1)
    expect(rows('SELECT customer_id, name, city, credit FROM shop_customers WHERE name = \'Dina\'')).toEqual([[4, 'Dina', 'Braga', 0]])
  })
  it('several rows in one VALUES: runs', async () => {
    const o = await run(`INSERT INTO shop_customers (name) VALUES ('E'), ('F'), ('G')`)
    expect(count(o)).toBe(3)
    expect(rows('SELECT count(*) FROM shop_customers')).toEqual([[6]])
  })
  it('INSERT ... SELECT: runs', async () => {
    const o = await run(`INSERT INTO shop_orders (customer_id, amount, placed) SELECT customer_id, 1, '2026-03-01' FROM shop_customers WHERE city = 'Faro'`)
    expect(count(o)).toBe(1)
    expect(rows('SELECT customer_id, status FROM shop_orders WHERE order_id = 4')).toEqual([[3, 'new']])
  })
  it('the DEFAULT keyword in VALUES: runs', async () => {
    const o = await run(`INSERT INTO shop_customers (name, city, credit) VALUES ('H', DEFAULT, DEFAULT)`)
    expect(count(o)).toBe(1)
    expect(rows(`SELECT city, credit FROM shop_customers WHERE name = 'H'`)).toEqual([['Lisbon', 0]])
  })
  it('a text longer than its NVARCHAR(50): runs and keeps all of it (SQL Server: "String or binary data would be truncated")', async () => {
    const o = await run(`INSERT INTO shop_customers (name) VALUES ('${'x'.repeat(60)}')`)
    expect(o.error).toBeUndefined()
    expect(rows(`SELECT length(name) FROM shop_customers WHERE customer_id = 4`)).toEqual([[60]])
  })
  it('OUTPUT inserted.col: does not run (translated to RETURNING inserted.col)', async () => {
    const o = await run(`INSERT INTO shop_customers (name) OUTPUT inserted.customer_id VALUES ('Z')`)
    expect(o.error).toMatch(/Referenced table "inserted" not found/)
    expect(o.sql[0]).toContain('RETURNING inserted.customer_id')
    expect(rows('SELECT count(*) FROM shop_customers')).toEqual([[3]])
  })
})

describe('IDENTITY', () => {
  it('ids come from a sequence: 1, 2, 3 in the seed, then 4', async () => {
    await run(`INSERT INTO shop_customers (name) VALUES ('Dina')`)
    expect(rows(`SELECT customer_id FROM shop_customers WHERE name = 'Dina'`)).toEqual([[4]])
  })
  it('an explicit id in an IDENTITY column: accepted (SQL Server: error unless SET IDENTITY_INSERT is ON), and the sequence does not follow it', async () => {
    const o = await run(`INSERT INTO shop_customers (customer_id, name) VALUES (50, 'Big'); INSERT INTO shop_customers (name) VALUES ('Next')`)
    expect(o.error).toBeUndefined()
    // the sequence has not moved: 'Next' takes 4, and so does the next INSERT in another Run
    // (identitySyncSql only follows the CREATE TABLEs of the same script, so an INSERT into an existing table is not synced;
    // the ids walk up to 50 and then collide with the row 'Big')
    expect(rows(`SELECT customer_id FROM shop_customers WHERE name = 'Next'`)).toEqual([[4]])
    await run(`INSERT INTO shop_customers (name) VALUES ('After')`)
    expect(rows(`SELECT customer_id FROM shop_customers WHERE name = 'After'`)).toEqual([[5]])
  })
  it('SCOPE_IDENTITY() after an INSERT of the same script: the id it was given (v0.87.1)', async () => {
    const o = await run(`INSERT INTO shop_customers (name) VALUES ('Zed'); SELECT SCOPE_IDENTITY() AS id`)
    expect(o.error).toBeUndefined()
    expect(o.last?.rows).toEqual([[4]])
  })
  it('SCOPE_IDENTITY() into a variable: refused before anything runs, with a note on where to practise (DECLARE @x is not DuckDB)', async () => {
    const o = await run(`DECLARE @id INT; INSERT INTO shop_customers (name) VALUES ('Zed'); SET @id = SCOPE_IDENTITY(); INSERT INTO shop_orders (customer_id, amount, placed) VALUES (@id, 5, '2026-03-03')`)
    expect(o.translateError).toMatch(/^DECLARE .*cannot run here: Lab runs on DuckDB, which has no stored procedures, triggers or variables\. Practise this part in SQL Server/)
    expect(o.done).toBe(0)
    expect(rows('SELECT count(*) FROM shop_customers')).toEqual([[3]])
  })
  it('@@IDENTITY and IDENT_CURRENT(): the last value of the IDENTITY sequence (v0.87.1)', async () => {
    const a = await run(`INSERT INTO shop_customers (name) VALUES ('Y'); SELECT @@IDENTITY AS id`)
    expect(a.last?.rows).toEqual([[4]])
    expect((await run(`SELECT IDENT_CURRENT('shop_customers') AS id, IDENT_CURRENT('dbo.shop_orders') AS o`)).last?.rows).toEqual([[4, 3]])
  })
  it('the way round it: currval of the table\'s sequence (named <table>_<column>_seq) after the INSERT, same connection', async () => {
    const o = await run(`INSERT INTO shop_customers (name) VALUES ('Z'); SELECT currval('shop_customers_customer_id_seq') AS id`)
    expect(o.error).toBeUndefined()
    expect(o.last?.rows).toEqual([[4]])
  })
})

describe('SELECT INTO', () => {
  it('a new table: runs (CREATE TABLE AS); it has no key and no IDENTITY, as in SQL Server', async () => {
    const o = await run(`SELECT customer_id, name INTO shop_copy FROM shop_customers WHERE credit > 0`)
    expect(o.error).toBeUndefined()
    expect(o.sql[0]).toMatch(/^CREATE TABLE shop_copy AS SELECT/)
    expect(rows('SELECT * FROM shop_copy ORDER BY 1')).toEqual([[1, 'Ana'], [3, 'Carla']])
  })
  it('a #temp table: runs as a TEMPORARY table', async () => {
    const o = await run(`SELECT name INTO #t FROM shop_customers; SELECT * FROM #t`)
    expect(o.error).toBeUndefined()
    expect(o.sql[0]).toMatch(/^CREATE TEMPORARY TABLE t AS/)
    expect(o.last?.rows).toHaveLength(3)
  })
  it('into a table that exists: error, like SQL Server', async () => {
    const o = await run(`SELECT name INTO shop_customers FROM shop_customers`)
    expect(o.error).toMatch(/already exists/)
  })
})

describe('UPDATE', () => {
  it('with CASE: runs', async () => {
    const o = await run(`UPDATE shop_orders SET status = CASE WHEN amount >= 20 THEN 'big' ELSE 'small' END`)
    expect(count(o)).toBe(3)
    expect(rows('SELECT status FROM shop_orders ORDER BY order_id')).toEqual([['big'], ['big'], ['small']])
  })
  it('with a subquery in SET (correlated): runs', async () => {
    await run(`UPDATE shop_customers SET credit = (SELECT COUNT(*) FROM shop_orders o WHERE o.customer_id = shop_customers.customer_id)`)
    expect(rows('SELECT credit FROM shop_customers ORDER BY customer_id')).toEqual([[2], [1], [0]])
  })
  it('with a subquery in WHERE: runs', async () => {
    const o = await run(`UPDATE shop_orders SET status = 'vip' WHERE customer_id IN (SELECT customer_id FROM shop_customers WHERE city = 'Porto')`)
    expect(count(o)).toBe(2)
  })
  it('several columns: runs', async () => {
    await run(`UPDATE shop_customers SET city = 'Braga', credit = credit * 2 WHERE name = 'Ana'`)
    expect(rows(`SELECT city, credit FROM shop_customers WHERE name = 'Ana'`)).toEqual([['Braga', 20]])
  })
  it('DATEADD (day, month): runs, as + INTERVAL', async () => {
    const o = await run(`UPDATE shop_orders SET placed = DATEADD(day, 7, placed)`)
    expect(o.sql[0]).toContain('INTERVAL 7 DAY')
    expect(rows('SELECT placed FROM shop_orders ORDER BY order_id')).toEqual([['2026-01-17'], ['2026-01-19'], ['2026-02-08']])
    await run(`UPDATE shop_orders SET placed = DATEADD(month, 1, placed) WHERE order_id = 1`)
    expect(rows('SELECT placed FROM shop_orders WHERE order_id = 1')).toEqual([['2026-02-17']])
  })
  it('UPDATE c SET c.col = ... FROM t c JOIN u ON ...: runs as UPDATE t AS c SET col = ... FROM u WHERE ... (v0.87.1)', async () => {
    const o = await run(`UPDATE c SET c.credit = c.credit + o.amount FROM shop_customers c JOIN shop_orders o ON o.customer_id = c.customer_id WHERE o.status = 'paid'`)
    expect(o.error).toBeUndefined()
    expect(o.sql[0]).toBe("UPDATE shop_customers AS c SET credit = c.credit + o.amount FROM shop_orders AS o WHERE o.customer_id = c.customer_id AND o.status = 'paid'")
    expect(rows(`SELECT credit FROM shop_customers WHERE name = 'Ana'`)).toEqual([[40]])
  })
  it('UPDATE t SET col = ... FROM t JOIN u ON ... (the table repeated): runs, t is not repeated (v0.87.1)', async () => {
    const o = await run(`UPDATE shop_customers SET credit = credit + 1 FROM shop_customers JOIN shop_orders ON shop_orders.customer_id = shop_customers.customer_id`)
    expect(o.error).toBeUndefined()
    // SQL Server, like DuckDB, changes each customer once however many orders match
    expect(rows(CUSTOMERS)).toEqual([[1, 'Ana', 'Porto', 11], [2, 'Bruno', 'Lisbon', 1], SEED_CUSTOMERS[2]])
  })
  it('the way round it: DuckDB\'s own form, UPDATE t SET col = ... FROM u WHERE u.k = t.k (no repeat of t, no alias on SET)', async () => {
    const o = await run(`UPDATE shop_customers SET credit = credit + o.amount FROM shop_orders o WHERE o.customer_id = shop_customers.customer_id AND o.status = 'paid'`)
    expect(o.error).toBeUndefined()
    expect(count(o)).toBe(1)
    expect(rows(`SELECT credit FROM shop_customers WHERE name = 'Ana'`)).toEqual([[40]])
  })
  it('the key of a row an order points at: blocked by the FK; a key nobody points at: changes', async () => {
    expect((await run(`UPDATE shop_customers SET customer_id = 10 WHERE customer_id = 1`)).error).toMatch(/Violates foreign key constraint because key "customer_id: 1" is still referenced/)
    expect(rows(CUSTOMERS)).toEqual(SEED_CUSTOMERS)
    expect(count(await run(`UPDATE shop_customers SET customer_id = 10 WHERE customer_id = 3`))).toBe(1)
    expect(rows(CUSTOMERS)).toEqual([SEED_CUSTOMERS[0], SEED_CUSTOMERS[1], [10, 'Carla', 'Faro', 5]])
  })
  it('moving the orders first, then the key: runs (two statements, in this order)', async () => {
    const o = await run(`UPDATE shop_orders SET customer_id = 3 WHERE customer_id = 1; UPDATE shop_customers SET customer_id = 11 WHERE customer_id = 1`)
    expect(o.error).toBeUndefined()
    expect(rows(CUSTOMERS)).toEqual([SEED_CUSTOMERS[1], SEED_CUSTOMERS[2], [11, 'Ana', 'Porto', 10]])
  })
})

describe('DELETE and TRUNCATE', () => {
  it('with a subquery (IN, EXISTS): runs', async () => {
    expect(count(await run(`DELETE FROM shop_orders WHERE customer_id IN (SELECT customer_id FROM shop_customers WHERE city = 'Porto')`))).toBe(2)
    await fresh()
    const o = await run(`DELETE FROM shop_orders WHERE EXISTS (SELECT 1 FROM shop_customers c WHERE c.customer_id = shop_orders.customer_id AND c.city = 'Porto')`)
    expect(count(o)).toBe(2)
    expect(rows(ORDERS)).toEqual([SEED_ORDERS[2]])
  })
  it('DELETE t FROM t JOIN u ON ... (alias or table name): runs as DELETE FROM t USING u WHERE ... (v0.87.1)', async () => {
    const a = await run(`DELETE o FROM shop_orders o JOIN shop_customers c ON c.customer_id = o.customer_id WHERE c.city = 'Porto'`)
    expect(a.error).toBeUndefined()
    expect(count(a)).toBe(2)
    expect(rows(ORDERS)).toEqual([SEED_ORDERS[2]])
    await fresh()
    const b = await run(`DELETE shop_orders FROM shop_orders JOIN shop_customers ON shop_customers.customer_id = shop_orders.customer_id WHERE city = 'Porto'`)
    expect(count(b)).toBe(2)
    expect(rows(ORDERS)).toEqual([SEED_ORDERS[2]])
  })
  it('the way round it: DELETE FROM t USING u WHERE ... (DuckDB), or a subquery', async () => {
    const o = await run(`DELETE FROM shop_orders USING shop_customers c WHERE c.customer_id = shop_orders.customer_id AND c.city = 'Porto'`)
    expect(o.error).toBeUndefined()
    expect(count(o)).toBe(2)
    expect(rows(ORDERS)).toEqual([SEED_ORDERS[2]])
  })
  it('DELETE TOP (n): does not run', async () => {
    const o = await run(`DELETE TOP (1) FROM shop_orders`)
    expect(o.translateError).toMatch(/^DELETE TOP \(n\) is not translated/)
    expect(rows(ORDERS)).toEqual(SEED_ORDERS)
  })
  it('a parent row with orders: blocked by the FK, with DuckDB\'s wording', async () => {
    const o = await run(`DELETE FROM shop_customers WHERE customer_id = 1`)
    expect(o.error).toMatch(/^Constraint Error: Violates foreign key constraint because key "customer_id: 1" is still referenced by a foreign key in a different table/)
    expect(rows(CUSTOMERS)).toEqual(SEED_CUSTOMERS)
  })
  it('the orders first, then the parent: runs', async () => {
    const o = await run(`DELETE FROM shop_orders WHERE customer_id = 1; DELETE FROM shop_customers WHERE customer_id = 1`)
    expect(o.error).toBeUndefined()
    expect(rows(CUSTOMERS)).toEqual([SEED_CUSTOMERS[1], SEED_CUSTOMERS[2]])
  })
  it('ON DELETE CASCADE / SET NULL / SET DEFAULT and ON UPDATE CASCADE in CREATE TABLE: the action is left out (a note), the key stays and blocks', async () => {
    // DuckDB does not read these actions; they used to stop the script at the child's CREATE TABLE.
    for (const action of ['ON DELETE CASCADE', 'ON DELETE SET NULL', 'ON DELETE SET DEFAULT', 'ON UPDATE CASCADE']) {
      const o = await fresh(action)
      expect(o.error, action).toBeUndefined()
      expect(rows('SELECT count(*) FROM shop_customers'), action).toEqual([[3]])
      expect((await run(`DELETE FROM shop_customers WHERE customer_id = 1`)).error, action).toMatch(/Violates foreign key constraint/)
    }
  })
  it('ON DELETE NO ACTION (the default, written out): runs, and blocks like the default', async () => {
    const o = await fresh('ON DELETE NO ACTION')
    expect(o.error).toBeUndefined()
    expect((await run(`DELETE FROM shop_customers WHERE customer_id = 1`)).error).toMatch(/Violates foreign key constraint/)
  })
  it('TRUNCATE TABLE on a table nobody points at: runs, and does NOT reset the IDENTITY (SQL Server: the next id is 1)', async () => {
    const o = await run(`TRUNCATE TABLE shop_orders; INSERT INTO shop_orders (customer_id, amount, placed) VALUES (1, 1, '2026-01-01')`)
    expect(o.error).toBeUndefined()
    expect(rows('SELECT order_id FROM shop_orders')).toEqual([[4]])
  })
  it('TRUNCATE TABLE on a table an order points at: blocked (as in SQL Server); DELETE without WHERE keeps the IDENTITY in both', async () => {
    expect((await run(`TRUNCATE TABLE shop_customers`)).error).toMatch(/Violates foreign key constraint/)
    expect(rows(CUSTOMERS)).toEqual(SEED_CUSTOMERS)
    await run(`DELETE FROM shop_orders; INSERT INTO shop_orders (customer_id, amount, placed) VALUES (1, 1, '2026-01-01')`)
    expect(rows('SELECT order_id FROM shop_orders')).toEqual([[4]])
  })
  it('NOT IN (subquery that holds a NULL): deletes nothing, like SQL Server; without the NULL it deletes the rows', async () => {
    const f = await fresh(' ') // the FK column may hold NULL
    expect(f.error).toBeUndefined()
    const o = await run(`INSERT INTO shop_orders (customer_id, amount, placed) VALUES (NULL, 1, '2026-01-01'); DELETE FROM shop_customers WHERE customer_id NOT IN (SELECT customer_id FROM shop_orders)`)
    expect(o.error).toBeUndefined()
    expect(count(o)).toBe(0)
    expect(rows(CUSTOMERS)).toEqual(SEED_CUSTOMERS)
    const p = await run(`DELETE FROM shop_customers WHERE customer_id NOT IN (SELECT customer_id FROM shop_orders WHERE customer_id IS NOT NULL)`)
    expect(count(p)).toBe(1)
    expect(rows(CUSTOMERS)).toEqual([SEED_CUSTOMERS[0], SEED_CUSTOMERS[1]])
  })
})

describe('transactions and a failing script', () => {
  it('BEGIN TRANSACTION ... ROLLBACK: the changes go; BEGIN TRAN / ROLLBACK TRAN too', async () => {
    const o = await run(`BEGIN TRANSACTION; DELETE FROM shop_orders; ROLLBACK`)
    expect(o.error).toBeUndefined()
    expect(o.sql).toEqual(['BEGIN', 'DELETE FROM shop_orders', 'ROLLBACK'])
    expect(rows(ORDERS)).toEqual(SEED_ORDERS)
    expect((await run(`BEGIN TRAN; DELETE FROM shop_orders; ROLLBACK TRAN`)).error).toBeUndefined()
    expect(rows(ORDERS)).toEqual(SEED_ORDERS)
  })
  it('BEGIN TRANSACTION ... COMMIT: the changes stay', async () => {
    const o = await run(`BEGIN TRANSACTION; DELETE FROM shop_orders WHERE order_id = 1; COMMIT`)
    expect(o.error).toBeUndefined()
    expect(rows(ORDERS)).toEqual([SEED_ORDERS[1], SEED_ORDERS[2]])
  })
  it('a statement fails inside BEGIN ... COMMIT: Lab rolls the transaction back at once, the next Run works (SQL Server: COMMIT would keep the others)', async () => {
    const o = await run(`BEGIN TRANSACTION; DELETE FROM shop_orders WHERE order_id = 1; INSERT INTO shop_orders (customer_id, amount, placed) VALUES (999, 1, '2026-01-01'); COMMIT`)
    expect(o.error).toMatch(/does not exist in the referenced table/)
    expect(o.done).toBe(2) // BEGIN and the DELETE ran; the INSERT (statement 3) failed; COMMIT never ran
    expect(o.note).toBe('Statement 3 failed inside a transaction; Lab rolled it back, nothing from BEGIN onwards was kept.')
    expect(o.open).toBe(false)
    expect(rows(ORDERS)).toEqual(SEED_ORDERS) // the DELETE went with it
    expect((await run('SELECT 1')).error).toBeUndefined() // not "Current transaction is aborted"
  })
  it('the first statement after BEGIN fails: rolled back too, statement 2 named', async () => {
    const o = await run(`BEGIN TRANSACTION; INSERT INTO shop_orders (customer_id, amount, placed) VALUES (999, 1, '2026-01-01'); COMMIT`)
    expect(o.note).toMatch(/^Statement 2 failed inside a transaction; Lab rolled it back/)
    expect((await run('SELECT 1')).error).toBeUndefined()
  })
  it('a nested BEGIN: DuckDB\'s error, then the rollback', async () => {
    const o = await run(`BEGIN TRANSACTION; DELETE FROM shop_orders WHERE order_id = 1; BEGIN TRANSACTION; COMMIT`)
    expect(o.error).toMatch(/cannot start a transaction within a transaction/)
    expect(o.note).toMatch(/^Statement 3 failed inside a transaction; Lab rolled it back/)
    expect(rows(ORDERS)).toEqual(SEED_ORDERS)
    expect((await run('SELECT 1')).error).toBeUndefined()
  })
  it('a failure outside any transaction: no ROLLBACK, no note, nothing changes (as before)', async () => {
    const o = await run(`DELETE FROM shop_orders WHERE order_id = 1; INSERT INTO shop_orders (customer_id, amount, placed) VALUES (999, 1, '2026-01-01')`)
    expect(o.error).toBeDefined()
    expect(o.note).toBeNull()
    expect(o.open).toBe(false)
    expect(rows(ORDERS)).toEqual([SEED_ORDERS[1], SEED_ORDERS[2]]) // the DELETE stays done
  })
  it('BEGIN left open: it stays open for the next Run with a note, CHECKPOINT waits, a second Run sees the changes and ROLLBACK ends it', async () => {
    const o = await run(`BEGIN TRANSACTION; DELETE FROM shop_orders`)
    expect(o.error).toBeUndefined()
    expect(o.open).toBe(true) // runSql skips CHECKPOINT (engine.ts) while this holds
    expect(o.note).toBe('Transaction open: run COMMIT or ROLLBACK. Nothing is saved to this browser until then.')
    // the next Run: the course exercise looks at the table, still inside the transaction
    const look = await run('SELECT count(*) AS n FROM shop_orders')
    expect(look.last?.rows).toEqual([[0]])
    expect(look.open).toBe(true)
    // what a CHECKPOINT would do here (the reason for the rule): it fails and aborts the transaction
    expect(() => duck.query('CHECKPOINT')).toThrow(/Cannot CHECKPOINT: the current transaction has transaction local changes/)
    // ... so after it the connection is aborted; the end of the story is the same ROLLBACK
    const end = await run('ROLLBACK')
    expect(end.error).toBeUndefined()
    expect(end.open).toBe(false)
    expect(rows(ORDERS)).toEqual(SEED_ORDERS)
  })
  it('BEGIN left open, then COMMIT in the next Run: the changes stay and the note goes', async () => {
    expect((await run(`BEGIN TRANSACTION; DELETE FROM shop_orders WHERE order_id = 1`)).open).toBe(true)
    const end = await run('COMMIT')
    expect(end.open).toBe(false)
    expect(end.note).toBeNull()
    expect(rows(ORDERS)).toEqual([SEED_ORDERS[1], SEED_ORDERS[2]])
  })
  it('BEGIN left open, then a failing statement in the next Run: rolled back, even though that script has no BEGIN', async () => {
    await run(`BEGIN TRANSACTION; DELETE FROM shop_orders WHERE order_id = 1`)
    const o = await run(`INSERT INTO shop_orders (customer_id, amount, placed) VALUES (999, 1, '2026-01-01')`)
    expect(o.error).toBeDefined()
    expect(o.note).toMatch(/^A statement failed inside a transaction|^Statement 1 failed inside a transaction/)
    expect(o.open).toBe(false)
    expect(rows(ORDERS)).toEqual(SEED_ORDERS)
  })
  it('a plain script is not asked about transactions at all', async () => {
    const o = await run(`UPDATE shop_customers SET credit = 1`)
    expect(o.note).toBeNull()
    expect(o.open).toBe(false)
  })
  it('statement 3 of 4 fails: 1 and 2 stay done, 4 never runs (SQL Server: 4 would run, an FK error ends only its own statement)', async () => {
    const o = await run(`INSERT INTO shop_customers (name) VALUES ('P1'); UPDATE shop_customers SET credit = 1 WHERE name = 'P1'; INSERT INTO shop_orders (customer_id, amount, placed) VALUES (999, 1, '2026-01-01'); UPDATE shop_customers SET credit = 99 WHERE name = 'Carla'`)
    expect(o.error).toMatch(/Violates foreign key constraint because key "customer_id: 999" does not exist/)
    expect(o.done).toBe(2)
    expect(o.of).toBe(4)
    expect(rows(CUSTOMERS)).toEqual([...SEED_CUSTOMERS, [4, 'P1', 'Lisbon', 1]]) // Carla still 5
  })
  it('a translation error in any statement: nothing of the script runs', async () => {
    const before = rows(CUSTOMERS)
    const o = await run(`INSERT INTO shop_customers (name) VALUES ('Q'); UPDATE shop_customers SET FROM WHERE`)
    expect(o.translateError).toBeDefined()
    expect(o.done).toBe(0)
    expect(rows(CUSTOMERS)).toEqual(before)
  })
})

describe('runs, but not the way SQL Server does', () => {
  it('= on text is case-sensitive: WHERE name = \'ana\' touches 0 rows (SQL Server\'s default collation: 1)', async () => {
    const o = await run(`UPDATE shop_customers SET credit = 99 WHERE name = 'ana'`)
    expect(o.error).toBeUndefined()
    expect(count(o)).toBe(0)
    expect(rows(CUSTOMERS)).toEqual(SEED_CUSTOMERS)
  })
  it('the integer in an expression: credit / 2 is a true division (7 / 2 = 3.5), rounded when it goes back into an INT column (SQL Server: 3)', async () => {
    await run(`UPDATE shop_customers SET credit = (credit + 2) / 2`) // 10, 0, 5 -> 12/2, 2/2, 7/2
    expect(rows('SELECT credit FROM shop_customers ORDER BY customer_id')).toEqual([[6], [1], [4]]) // SQL Server: 6, 1, 3
  })
  it('the result of INSERT / UPDATE / DELETE is a one-cell "Count" table (SQL Server: the message "(3 rows affected)")', async () => {
    const o = await run(`UPDATE shop_orders SET status = 'x'`)
    expect(o.last?.header).toEqual(['Count'])
    expect(count(o)).toBe(3)
  })
})
