// Stage C of the T-SQL interpreter: triggers and cursors (src/core/tsqlRun.ts, src/core/tsqlTriggers.ts) on the real
// translator (Pyodide + sqlglot) and DuckDB-WASM, as the T-SQL tab runs them. The DBMS course's patterns (class 12) on
// small schemas made up for this test (a shop, a garage with fines, a climbing gym), never the lecturer's scripts or data.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { loadPyodide, type PyodideInterface } from 'pyodide'
import { SQLGLOT_VERSION, type TranslatedStatement } from '../src/dialects/tsql'
import { foldKeys } from '../src/core/pdScript'
import { FK_COMMENTS_SQL, FK_CONSTRAINTS_SQL, fkContext, type CommentRow, type ConstraintRow } from '../src/core/fkActions'
import { byStatement, cutLine, firingLine, TRACE_FIRINGS, TRACE_ROWS } from '../src/core/triggerTrace'
import { runTsqlScript, type QueryResult, type TsqlEngine, type TsqlRunResult } from '../src/core/tsqlRun'

const require = createRequire(import.meta.url)
let py: PyodideInterface
type Arrow = { numRows: number; schema: { fields: { name: string }[] }; getChildAt: (i: number) => { get: (r: number) => unknown } | null; toArray: () => { toJSON: () => object }[] }
let duck: { query: (sql: string) => Arrow }

const num = (v: unknown) => (typeof v === 'bigint' ? Number(v) : v)
let context: object | null = null
const engine: TsqlEngine = {
  async translate(sql, vars) {
    context ??= {
      ints: true,
      columns: columns(),
      ...fkContext(duck.query(FK_CONSTRAINTS_SQL).toArray().map((r) => r.toJSON()) as ConstraintRow[], duck.query(FK_COMMENTS_SQL).toArray().map((r) => r.toJSON()) as CommentRow[]),
      inTransaction: false,
    }
    py.globals.set('_script', sql)
    py.globals.set('_context', JSON.stringify({ ...context, vars }))
    return foldKeys(JSON.parse(py.runPython('import json\njson.dumps(translate(_script, context=json.loads(_context)))'))) as TranslatedStatement[]
  },
  async query(sql): Promise<QueryResult> {
    const t = duck.query(sql)
    return { columns: t.schema.fields.map((f) => f.name), rowCount: t.numRows, get: (r, c) => num(t.getChildAt(c)?.get(r)), table: t }
  },
  stopped: () => false,
  async inTransaction() {
    // as the app asks (src/db/engine.ts): a BEGIN inside a transaction would abort it
    try {
      const txid = () => num(duck.query('SELECT txid_current()').getChildAt(0)?.get(0))
      return txid() === txid()
    } catch {
      return true
    }
  },
  schemaChanged() {
    context = null
  },
}

function columns() {
  const out: Record<string, Record<string, string>> = {}
  const t = duck.query('SELECT schema_name, table_name, column_name, data_type FROM duckdb_columns() WHERE NOT internal')
  for (let r = 0; r < t.numRows; r++) {
    const [s, tb, c, d] = [0, 1, 2, 3].map((i) => String(t.getChildAt(i)?.get(r)))
    ;(out[`${s}.${tb}`.toLowerCase()] ??= {})[c.toLowerCase()] = d
  }
  return out
}

const run = (script: string) => {
  context = null
  return runTsqlScript(script, engine)
}
const texts = (r: TsqlRunResult) => r.messages.map((m) => m.text)
const values = (sql: string) => {
  const t = duck.query(sql)
  return Array.from({ length: t.numRows }, (_, r) => t.schema.fields.map((_, c) => num(t.getChildAt(c)?.get(r))))
}
const ok = async (script: string) => {
  const r = await run(script)
  expect(r.errors, texts(r).join('\n')).toBe(0)
  return r
}

const SHOP = `
CREATE TABLE PRODUCTS (ID int IDENTITY(1,1) PRIMARY KEY, NAME nvarchar(40) NOT NULL, PRICE decimal(8,2) NOT NULL CHECK (PRICE > 0), STOCK int NOT NULL DEFAULT 0);
CREATE TABLE PRICE_LOG (LOG_ID int IDENTITY(1,1) PRIMARY KEY, PRODUCT_ID int, OLD_PRICE decimal(8,2), NEW_PRICE decimal(8,2));
CREATE TABLE AUDIT (N int IDENTITY(1,1) PRIMARY KEY, WHAT nvarchar(200));
INSERT INTO PRODUCTS (NAME, PRICE, STOCK) VALUES ('Tea', 3.50, 10), ('Coffee', 7.20, 5), ('Cocoa', 4.10, 0);`

const GARAGE = `
CREATE TABLE OWNERS (OWNER_ID int PRIMARY KEY, NAME nvarchar(40));
CREATE TABLE CARS (PLATE char(6) PRIMARY KEY, OWNER_ID int NOT NULL REFERENCES OWNERS (OWNER_ID));
CREATE TABLE FINES (FINE_ID int PRIMARY KEY, PLATE char(6) NOT NULL REFERENCES CARS (PLATE), AMOUNT int);
INSERT INTO OWNERS VALUES (1, 'Rita'), (2, 'Joao'), (3, 'Mei');
INSERT INTO CARS VALUES ('AA11BB', 1), ('CC22DD', 1), ('EE33FF', 2);
INSERT INTO FINES VALUES (1, 'AA11BB', 60), (2, 'AA11BB', 120), (3, 'EE33FF', 30);`

const TABLES = ['FINES', 'CARS', 'OWNERS', 'PRICE_LOG', 'AUDIT', 'PRODUCTS', 'ROUTES', 'CLIMBS', 'TOTALS', 'A1', 'B1', 'KIDS', 'PARENTS', 'BIG', 'BIG_LOG', 'NUMS']

beforeAll(async () => {
  py = await loadPyodide()
  py.unpackArchive(new Uint8Array(readFileSync(`public/sqlglot/sqlglot-${SQLGLOT_VERSION}-py3-none-any.whl`)), 'wheel')
  py.runPython(readFileSync('src/dialects/translate.py', 'utf8'))
  const duckdb = require('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs')
  const dist = resolve('node_modules/@duckdb/duckdb-wasm/dist')
  const db = await duckdb.createDuckDB({ mvp: { mainModule: `${dist}/duckdb-mvp.wasm`, mainWorker: '' }, eh: { mainModule: `${dist}/duckdb-eh.wasm`, mainWorker: '' } }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME)
  await db.instantiate()
  duck = db.connect()
}, 120_000)

beforeEach(async () => {
  for (const t of TABLES) duck.query(`DROP TABLE IF EXISTS ${t}`)
  for (const s of duck.query("SELECT sequence_name FROM duckdb_sequences() WHERE NOT temporary").toArray()) duck.query(`DROP SEQUENCE IF EXISTS "${(s.toJSON() as { sequence_name: string }).sequence_name}"`)
  duck.query('DROP TABLE IF EXISTS lab_sys.routines')
  await ok(SHOP)
})

describe('AFTER triggers', () => {
  it('fire once per statement: a 3-row INSERT gives one call with 3 rows in inserted (set-based, never one row assumed)', async () => {
    await ok(`CREATE TRIGGER trg_products_added ON dbo.PRODUCTS AFTER INSERT AS
BEGIN
  INSERT INTO AUDIT (WHAT) SELECT 'added ' + NAME FROM inserted;
  DECLARE @n int = (SELECT COUNT(*) FROM inserted)
  PRINT 'trigger saw ' + CAST(@n AS varchar(5)) + ' rows'
END`)
    const r = await ok("INSERT INTO PRODUCTS (NAME, PRICE) VALUES ('Mate', 5), ('Chai', 4.5), ('Rooibos', 3.9)")
    expect(texts(r)).toEqual(['(3 rows affected)', 'trigger saw 3 rows', '(3 rows affected)'])
    expect(values('SELECT WHAT FROM AUDIT ORDER BY N')).toEqual([['added Mate'], ['added Chai'], ['added Rooibos']])
    // inserted held the identity values DuckDB gave
    await ok(`CREATE OR ALTER TRIGGER trg_products_added ON PRODUCTS AFTER INSERT AS SELECT ID, NAME FROM inserted ORDER BY ID`)
    const s = await ok("INSERT INTO PRODUCTS (NAME, PRICE) VALUES ('Yerba', 6)")
    expect(s.results[0].get(0, 0)).toBe(7)
  })
  it('a statement that touches no row still fires, with @@ROWCOUNT 0 and empty inserted / deleted', async () => {
    await ok(`CREATE TRIGGER trg_d ON PRODUCTS AFTER DELETE AS
IF @@ROWCOUNT = 0 BEGIN PRINT 'nothing deleted'; RETURN END
PRINT 'deleted something'`)
    const r = await ok('DELETE FROM PRODUCTS WHERE PRICE > 1000')
    expect(texts(r)).toEqual(['nothing deleted', '(0 rows affected)'])
  })
  it('AFTER UPDATE: deleted and inserted joined on the key; UPDATE(col) and IF NOT UPDATE(col) RETURN', async () => {
    await ok(`CREATE TRIGGER trg_price ON PRODUCTS AFTER UPDATE AS
BEGIN
  SET NOCOUNT ON
  IF NOT UPDATE(PRICE) RETURN
  INSERT INTO PRICE_LOG (PRODUCT_ID, OLD_PRICE, NEW_PRICE)
  SELECT d.ID, d.PRICE, i.PRICE FROM deleted d JOIN inserted i ON i.ID = d.ID WHERE d.PRICE <> i.PRICE
END`)
    let r = await ok('UPDATE PRODUCTS SET STOCK = STOCK + 1')
    expect(texts(r)).toEqual(['(3 rows affected)'])
    expect(values('SELECT count(*) FROM PRICE_LOG')).toEqual([[0]])
    r = await ok("UPDATE PRODUCTS SET PRICE = PRICE * 2 WHERE NAME <> 'Cocoa'")
    expect(texts(r)).toEqual(['(2 rows affected)'])
    expect(values('SELECT PRODUCT_ID, CAST(OLD_PRICE AS DOUBLE), CAST(NEW_PRICE AS DOUBLE) FROM PRICE_LOG ORDER BY PRODUCT_ID')).toEqual([
      [1, 3.5, 7],
      [2, 7.2, 14.4],
    ])
  })
  it('an UPDATE of the primary key: deleted has the old key, inserted the new one', async () => {
    await ok(`CREATE TRIGGER trg_key ON PRODUCTS AFTER UPDATE AS
INSERT INTO AUDIT (WHAT) SELECT CAST(d.ID AS varchar(5)) + '->' + CAST(i.ID AS varchar(5)) FROM deleted d, inserted i WHERE d.NAME = i.NAME`)
    await ok('UPDATE PRODUCTS SET ID = ID + 100 WHERE ID IN (1, 3)')
    expect(values('SELECT WHAT FROM AUDIT ORDER BY WHAT')).toEqual([['1->101'], ['3->103']])
    expect(values('SELECT ID FROM PRODUCTS ORDER BY ID')).toEqual([[2], [101], [103]])
  })
  it('RAISERROR then ROLLBACK in the trigger: the statement is undone, Msg 3609 ends the batch, the next batch runs', async () => {
    await ok(`CREATE TRIGGER trg_no_free ON PRODUCTS AFTER INSERT, UPDATE AS
IF EXISTS (SELECT 1 FROM inserted WHERE STOCK < 0)
BEGIN
  RAISERROR('Stock cannot go below zero.', 16, 1)
  ROLLBACK TRANSACTION
END`)
    const r = await run(`UPDATE PRODUCTS SET STOCK = STOCK - 6
PRINT 'not reached'
GO
PRINT 'next batch'`)
    expect(texts(r)).toEqual([
      'Msg 50000, Level 16, State 1, Procedure trg_no_free, Line 4\nStock cannot go below zero.',
      'Msg 3609, Level 16, State 1, Line 1\nThe transaction ended in the trigger. The batch has been aborted.',
      'next batch',
    ])
    expect(values('SELECT STOCK FROM PRODUCTS ORDER BY ID')).toEqual([[10], [5], [0]])
  })
  it('ROLLBACK in the trigger, outside a transaction: only the statement that fired it is undone, the earlier autocommitted INSERT stays (SQL Server 2025, ex7-fix-no-rollback)', async () => {
    await ok(`CREATE TRIGGER trg_limit ON PRODUCTS AFTER INSERT AS
IF EXISTS (SELECT 1 FROM PRODUCTS WHERE STOCK > 100)
BEGIN
  ROLLBACK TRANSACTION
  RAISERROR('Too much stock.', 16, 1)
END`)
    const r = await run(`INSERT INTO PRODUCTS (NAME, PRICE, STOCK) VALUES ('Mate', 5, 20)
INSERT INTO PRODUCTS (NAME, PRICE, STOCK) VALUES ('Chai', 4, 500)
PRINT 'after the insert'`)
    expect(texts(r)).toEqual([
      '(1 row affected)',
      'Msg 50000, Level 16, State 1, Procedure trg_limit, Line 5\nToo much stock.',
      'Msg 3609, Level 16, State 1, Line 2\nThe transaction ended in the trigger. The batch has been aborted.',
    ])
    expect(values('SELECT NAME FROM PRODUCTS ORDER BY ID')).toEqual([['Tea'], ['Coffee'], ['Cocoa'], ['Mate']])
  })
  it('THROW in the trigger: the statement is undone; inside TRY the caller CATCHes it', async () => {
    await ok(`CREATE TRIGGER trg_guard ON PRODUCTS AFTER DELETE AS
IF EXISTS (SELECT 1 FROM deleted WHERE STOCK > 0) THROW 50010, 'Products in stock cannot be deleted.', 1`)
    let r = await run('DELETE FROM PRODUCTS')
    expect(texts(r)[0]).toMatch(/^Msg 50010, Level 16, State 1, Procedure trg_guard, Line 2\nProducts in stock cannot be deleted\.$/)
    expect(values('SELECT count(*) FROM PRODUCTS')).toEqual([[3]])
    r = await ok(`BEGIN TRY
  DELETE FROM PRODUCTS WHERE STOCK > 0
END TRY
BEGIN CATCH
  PRINT 'caught ' + CAST(ERROR_NUMBER() AS varchar(10)) + ' from ' + ERROR_PROCEDURE() + ', XACT_STATE ' + CAST(XACT_STATE() AS varchar(2))
END CATCH
DELETE FROM PRODUCTS WHERE STOCK = 0`)
    expect(texts(r)).toEqual(['caught 50010 from trg_guard, XACT_STATE 0', '(1 row affected)'])
    expect(values('SELECT NAME FROM PRODUCTS ORDER BY ID')).toEqual([['Tea'], ['Coffee']])
  })
  it("a trigger's DML fires other triggers; a trigger does not fire itself (RECURSIVE_TRIGGERS OFF)", async () => {
    await ok(`CREATE TRIGGER trg_p ON PRODUCTS AFTER UPDATE AS
BEGIN
  UPDATE PRODUCTS SET STOCK = STOCK + 1000 WHERE ID IN (SELECT ID FROM inserted)
  INSERT INTO PRICE_LOG (PRODUCT_ID) SELECT ID FROM inserted
END
GO
CREATE TRIGGER trg_log ON PRICE_LOG AFTER INSERT AS INSERT INTO AUDIT (WHAT) SELECT 'log ' + CAST(PRODUCT_ID AS varchar(5)) FROM inserted`)
    await ok('UPDATE PRODUCTS SET STOCK = 1 WHERE ID = 2')
    expect(values('SELECT STOCK FROM PRODUCTS WHERE ID = 2')).toEqual([[1001]])
    expect(values('SELECT WHAT FROM AUDIT')).toEqual([['log 2']])
  })
  it('triggers that fire each other without end stop at 32 levels (Msg 217) and undo everything', async () => {
    await ok(`CREATE TABLE A1 (X int); CREATE TABLE B1 (X int)
GO
CREATE TRIGGER trg_a ON A1 AFTER INSERT AS INSERT INTO B1 SELECT X + 1 FROM inserted
GO
CREATE TRIGGER trg_b ON B1 AFTER INSERT AS INSERT INTO A1 SELECT X + 1 FROM inserted`)
    const r = await run('INSERT INTO A1 VALUES (1)')
    expect(texts(r).join('\n')).toMatch(/Msg 217, Level 16, State 1, .*\nMaximum stored procedure, function, trigger, or view nesting level exceeded \(limit 32\)\./)
    expect(values('SELECT (SELECT count(*) FROM A1), (SELECT count(*) FROM B1)')).toEqual([[0, 0]])
  })
  it('DISABLE stops a trigger, ENABLE (or ALTER TABLE … ENABLE TRIGGER ALL) brings it back', async () => {
    await ok("CREATE TRIGGER trg_i ON PRODUCTS AFTER INSERT AS INSERT INTO AUDIT (WHAT) VALUES ('fired')")
    await ok("DISABLE TRIGGER trg_i ON PRODUCTS\nINSERT INTO PRODUCTS (NAME, PRICE) VALUES ('x', 1)")
    expect(values('SELECT count(*) FROM AUDIT')).toEqual([[0]])
    await ok("ALTER TABLE PRODUCTS ENABLE TRIGGER ALL\nINSERT INTO PRODUCTS (NAME, PRICE) VALUES ('y', 1)")
    expect(values('SELECT count(*) FROM AUDIT')).toEqual([[1]])
    const r = await run('DISABLE TRIGGER nope ON PRODUCTS')
    expect(texts(r)[0]).toMatch(/Msg 1088,.*\nCannot find the object "nope"/)
  })
  it('CREATE TRIGGER twice is Msg 2714, OR ALTER replaces; DROP TRIGGER; DROP TABLE drops its triggers', async () => {
    const t = "CREATE TRIGGER trg_x ON PRODUCTS AFTER INSERT AS PRINT 'one'"
    await ok(t)
    let r = await run(t)
    expect(texts(r)[0]).toMatch(/^Msg 2714, .*\nThere is already an object named 'trg_x' in the database\./)
    await ok("CREATE OR ALTER TRIGGER trg_x ON PRODUCTS AFTER INSERT AS PRINT 'two'")
    r = await ok("INSERT INTO PRODUCTS (NAME, PRICE) VALUES ('z', 1)")
    expect(texts(r)).toEqual(['two', '(1 row affected)'])
    await ok('DROP TRIGGER trg_x')
    r = await run('DROP TRIGGER trg_x')
    expect(texts(r)[0]).toMatch(/^Msg 3701,/)
    await ok("CREATE TRIGGER trg_y ON AUDIT AFTER INSERT AS PRINT 'audit'\nGO\nDROP TABLE AUDIT\nGO\nCREATE TABLE AUDIT (N int, WHAT nvarchar(200))")
    r = await ok("INSERT INTO AUDIT VALUES (1, 'a')")
    expect(texts(r)).toEqual(['(1 row affected)'])
    expect(values("SELECT count(*) FROM lab_sys.routines WHERE kind = 'trigger'")).toEqual([[0]])
  })
  it('a trigger on a missing table is Msg 8197; a second INSTEAD OF for the same event is Msg 2111', async () => {
    let r = await run('CREATE TRIGGER trg_m ON NOPE AFTER INSERT AS PRINT 1')
    expect(texts(r)[0]).toMatch(/^Msg 8197, .*\nThe object 'NOPE' does not exist/)
    await ok('CREATE TRIGGER trg_i1 ON PRODUCTS INSTEAD OF DELETE AS PRINT 1')
    r = await run('CREATE TRIGGER trg_i2 ON PRODUCTS INSTEAD OF DELETE AS PRINT 2')
    expect(texts(r)[0]).toMatch(/^Msg 2111, [\s\S]*an INSTEAD OF DELETE trigger already exists/)
  })
  it('an error in the statement itself (CHECK) fires nothing', async () => {
    await ok("CREATE TRIGGER trg_u ON PRODUCTS AFTER UPDATE AS PRINT 'fired'")
    const r = await run('UPDATE PRODUCTS SET PRICE = -1')
    expect(texts(r).some((t) => t === 'fired')).toBe(false)
    expect(r.errors).toBe(1)
  })
})

describe('INSTEAD OF triggers (course exercises 1 and 2)', () => {
  beforeEach(async () => {
    await ok(GARAGE)
  })
  it("exercise 1 in spirit: INSTEAD OF DELETE on the parent deletes the children first, then the parent", async () => {
    await ok(`CREATE TRIGGER trg_owner_delete ON OWNERS INSTEAD OF DELETE AS
BEGIN
  SET NOCOUNT ON
  DELETE FROM FINES WHERE PLATE IN (SELECT PLATE FROM CARS WHERE OWNER_ID IN (SELECT OWNER_ID FROM deleted))
  DELETE FROM CARS WHERE OWNER_ID IN (SELECT OWNER_ID FROM deleted)
  DELETE FROM OWNERS WHERE OWNER_ID IN (SELECT OWNER_ID FROM deleted)
END`)
    const r = await ok('DELETE FROM OWNERS WHERE OWNER_ID IN (1, 3)')
    expect(texts(r).pop()).toBe('(2 rows affected)')
    expect(values('SELECT OWNER_ID FROM OWNERS')).toEqual([[2]])
    expect(values('SELECT PLATE FROM CARS')).toEqual([['EE33FF']])
    expect(values('SELECT FINE_ID FROM FINES')).toEqual([[3]])
  })
  it('INSTEAD OF DELETE that does nothing keeps every row', async () => {
    await ok("CREATE TRIGGER trg_keep ON CARS INSTEAD OF DELETE AS PRINT 'cars are never deleted'")
    const r = await ok('DELETE FROM CARS')
    expect(texts(r)).toEqual(['cars are never deleted', '(3 rows affected)'])
    expect(values('SELECT count(*) FROM CARS')).toEqual([[3]])
  })
  it('exercise 2 in spirit: INSTEAD OF INSERT keeps the valid rows of a batch and PRINTs the rejected ones (a cursor)', async () => {
    await ok(`CREATE TRIGGER trg_fines_valid ON FINES INSTEAD OF INSERT AS
BEGIN
  SET NOCOUNT ON
  INSERT INTO FINES (FINE_ID, PLATE, AMOUNT)
  SELECT FINE_ID, PLATE, AMOUNT FROM inserted WHERE AMOUNT > 0 AND PLATE IN (SELECT PLATE FROM CARS)
  DECLARE bad CURSOR LOCAL FAST_FORWARD FOR
    SELECT FINE_ID, PLATE FROM inserted WHERE NOT (AMOUNT > 0 AND PLATE IN (SELECT PLATE FROM CARS)) ORDER BY FINE_ID
  DECLARE @id int, @plate char(6)
  OPEN bad
  FETCH NEXT FROM bad INTO @id, @plate
  WHILE @@FETCH_STATUS = 0
  BEGIN
    PRINT 'Rejected fine ' + CAST(@id AS varchar(10)) + ' for ' + @plate
    FETCH NEXT FROM bad INTO @id, @plate
  END
  CLOSE bad
  DEALLOCATE bad
END`)
    const r = await ok("INSERT INTO FINES VALUES (10, 'CC22DD', 50), (11, 'ZZ99ZZ', 40), (12, 'EE33FF', -5), (13, 'EE33FF', 25)")
    expect(texts(r)).toEqual(['Rejected fine 11 for ZZ99ZZ', 'Rejected fine 12 for EE33FF', '(4 rows affected)'])
    expect(values('SELECT FINE_ID FROM FINES WHERE FINE_ID >= 10 ORDER BY FINE_ID')).toEqual([[10], [13]])
  })
  it('INSTEAD OF UPDATE: the statement does not run; the body decides', async () => {
    await ok(`CREATE TRIGGER trg_cap ON FINES INSTEAD OF UPDATE AS
UPDATE FINES SET AMOUNT = CASE WHEN i.AMOUNT > 100 THEN 100 ELSE i.AMOUNT END FROM inserted i WHERE FINES.FINE_ID = i.FINE_ID`)
    await ok('UPDATE FINES SET AMOUNT = AMOUNT * 3')
    expect(values('SELECT AMOUNT FROM FINES ORDER BY FINE_ID')).toEqual([[100], [100], [90]])
  })
})

describe('cascade and triggers', () => {
  it('a DELETE that cascades: the child table’s trigger fires first, then the parent’s (SQL Server: opposite to the cascade)', async () => {
    await ok(`CREATE TABLE PARENTS (ID int PRIMARY KEY);
CREATE TABLE KIDS (ID int PRIMARY KEY, PARENT_ID int REFERENCES PARENTS (ID) ON DELETE CASCADE);
INSERT INTO PARENTS VALUES (1), (2); INSERT INTO KIDS VALUES (10, 1), (11, 1), (20, 2)
GO
CREATE TRIGGER trg_kids ON KIDS AFTER DELETE AS INSERT INTO AUDIT (WHAT) SELECT 'kids ' + CAST(COUNT(*) AS varchar(5)) FROM deleted
GO
CREATE TRIGGER trg_parents ON PARENTS AFTER DELETE AS INSERT INTO AUDIT (WHAT) SELECT 'parents ' + CAST(COUNT(*) AS varchar(5)) FROM deleted`)
    await ok('DELETE FROM PARENTS WHERE ID = 1')
    expect(values('SELECT WHAT FROM AUDIT ORDER BY N')).toEqual([['kids 2'], ['parents 1']])
    expect(values('SELECT ID FROM KIDS')).toEqual([[20]])
  })
})

describe('cursors', () => {
  it('exercise 4 in spirit: an AFTER INSERT trigger calls a procedure once per inserted row', async () => {
    await ok(`CREATE TABLE ROUTES (ROUTE_ID int PRIMARY KEY, GRADE nvarchar(4));
CREATE TABLE CLIMBS (CLIMB_ID int IDENTITY(1,1) PRIMARY KEY, CLIMBER nvarchar(20), ROUTE_ID int, TRIES int);
CREATE TABLE TOTALS (CLIMBER nvarchar(20) PRIMARY KEY, SENDS int, TRIES int)
GO
CREATE PROCEDURE add_send @climber nvarchar(20), @tries int AS
BEGIN
  SET NOCOUNT ON
  IF EXISTS (SELECT 1 FROM TOTALS WHERE CLIMBER = @climber)
    UPDATE TOTALS SET SENDS = SENDS + 1, TRIES = TRIES + @tries WHERE CLIMBER = @climber
  ELSE
    INSERT INTO TOTALS VALUES (@climber, 1, @tries)
END
GO
CREATE TRIGGER trg_climbs ON CLIMBS AFTER INSERT AS
BEGIN
  SET NOCOUNT ON
  DECLARE @c nvarchar(20), @t int
  DECLARE each_climb CURSOR LOCAL FAST_FORWARD FOR SELECT CLIMBER, TRIES FROM inserted ORDER BY CLIMB_ID
  OPEN each_climb
  FETCH NEXT FROM each_climb INTO @c, @t
  WHILE @@FETCH_STATUS = 0
  BEGIN
    EXEC add_send @c, @t
    FETCH NEXT FROM each_climb INTO @c, @t
  END
  CLOSE each_climb
  DEALLOCATE each_climb
END`)
    await ok("INSERT INTO CLIMBS (CLIMBER, ROUTE_ID, TRIES) VALUES ('ana', 1, 3), ('bo', 1, 1), ('ana', 2, 5)")
    expect(values('SELECT CLIMBER, SENDS, TRIES FROM TOTALS ORDER BY CLIMBER')).toEqual([
      ['ana', 2, 8],
      ['bo', 1, 1],
    ])
  })
  it('a cursor over 0 rows: @@FETCH_STATUS is -1 at once and the loop does not run', async () => {
    const r = await ok(`DECLARE c CURSOR FOR SELECT NAME FROM PRODUCTS WHERE PRICE > 1000
DECLARE @n nvarchar(40) = 'unchanged'
OPEN c
FETCH NEXT FROM c INTO @n
WHILE @@FETCH_STATUS = 0
BEGIN
  PRINT 'row ' + @n
  FETCH NEXT FROM c INTO @n
END
PRINT CAST(@@FETCH_STATUS AS varchar(3)) + ' ' + @n
CLOSE c
DEALLOCATE c`)
    expect(texts(r)).toEqual(['-1 unchanged'])
  })
  it('rows come in the ORDER BY of the cursor; FETCH without INTO gives a result set', async () => {
    const r = await ok(`DECLARE c CURSOR FOR SELECT NAME, PRICE FROM PRODUCTS ORDER BY PRICE DESC
DECLARE @n nvarchar(40), @p decimal(8,2), @all nvarchar(200) = ''
OPEN c
FETCH NEXT FROM c INTO @n, @p
WHILE @@FETCH_STATUS = 0
BEGIN
  SET @all = @all + @n + ' '
  FETCH NEXT FROM c INTO @n, @p
END
CLOSE c
OPEN c
FETCH NEXT FROM c
CLOSE c
DEALLOCATE c
PRINT @all`)
    expect(texts(r)).toEqual(['(1 row affected)', 'Coffee Cocoa Tea '])
    expect(r.results[0].get(0, 0)).toBe('Coffee')
  })
  it('a cursor never DEALLOCATEd, the script run twice (F5 twice): no state left from the last Run', async () => {
    const script = `DECLARE c CURSOR FOR SELECT ID FROM PRODUCTS ORDER BY ID
DECLARE @id int
OPEN c
FETCH NEXT FROM c INTO @id
PRINT @id`
    expect(texts(await ok(script))).toEqual(['1'])
    expect(texts(await ok(script))).toEqual(['1'])
    expect(values("SELECT count(*) FROM duckdb_tables() WHERE table_name LIKE '__lab_cursor%' OR table_name LIKE '__lab_trg%'")).toEqual([[0]])
  })
  it('cursor errors: not open, already exists, wrong number of variables; updatable and scroll are refused', async () => {
    let r = await run('DECLARE c CURSOR FOR SELECT ID FROM PRODUCTS\nDECLARE @a int\nFETCH NEXT FROM c INTO @a')
    expect(texts(r)[0]).toMatch(/^Msg 16917,.*\nCursor is not open\./)
    r = await run('DECLARE c CURSOR FOR SELECT ID FROM PRODUCTS\nDECLARE c CURSOR FOR SELECT ID FROM PRODUCTS')
    expect(texts(r)[0]).toMatch(/^Msg 16915,[\s\S]*already exists/)
    r = await run('DECLARE c CURSOR FOR SELECT ID, NAME FROM PRODUCTS\nDECLARE @a int\nOPEN c\nFETCH NEXT FROM c INTO @a')
    expect(texts(r)[0]).toMatch(/^Msg 16924,/)
    r = await run('DECLARE c CURSOR FOR SELECT ID FROM PRODUCTS FOR UPDATE')
    expect(texts(r)[0]).toMatch(/read-only/)
    r = await run('DECLARE c CURSOR FOR SELECT ID FROM PRODUCTS\nOPEN c\nFETCH LAST FROM c')
    expect(texts(r).join('\n')).toMatch(/only go forward/)
  })
})

describe('size', () => {
  it('a 10,000-row INSERT through an AFTER trigger takes about 2 s or less', async () => {
    await ok(`CREATE TABLE BIG (ID int PRIMARY KEY, V int); CREATE TABLE BIG_LOG (ID int, V2 int)
GO
CREATE TRIGGER trg_big ON BIG AFTER INSERT AS INSERT INTO BIG_LOG SELECT ID, V * 2 FROM inserted`)
    const t0 = performance.now()
    const r = await ok('INSERT INTO BIG SELECT i, i % 7 FROM range(10000) t(i)')
    const ms = performance.now() - t0
    expect(texts(r)).toEqual(['(10000 rows affected)', '(10000 rows affected)'])
    expect(values('SELECT count(*), sum(V2) FROM BIG_LOG')).toEqual([[10000, values('SELECT sum(V) * 2 FROM BIG')[0][0]]])
    expect(ms).toBeLessThan(2500)
  })
})

// Differences found by running the exam prep page's section 7 in SQL Server 2025 (scripts/mssql-compare.ps1), fixed in v0.91.0.
describe('as SQL Server 2025 does it', () => {
  it('SCOPE_IDENTITY() after an INSERT in a procedure; @@IDENTITY sees the INSERT a trigger made', async () => {
    await ok(`CREATE PROCEDURE add_product @name nvarchar(40), @id int OUTPUT AS
BEGIN
  INSERT INTO PRODUCTS (NAME, PRICE) VALUES (@name, 1.00);
  SET @id = SCOPE_IDENTITY();
END
GO
CREATE TRIGGER trg_audit ON PRODUCTS AFTER INSERT AS INSERT INTO AUDIT (WHAT) VALUES ('a'), ('b'), ('c'), ('d'), ('e')`)
    const r = await ok(`DECLARE @id int
EXEC add_product @name = N'Mate', @id = @id OUTPUT
PRINT CONCAT('id ', @id)
INSERT INTO PRODUCTS (NAME, PRICE) VALUES ('Chai', 2.00)
SELECT SCOPE_IDENTITY() AS s, @@IDENTITY AS i`)
    expect(texts(r)).toContain('id 4')
    expect(r.results.at(-1)!.get(0, 0)).toBe(5)
    expect(r.results.at(-1)!.get(0, 1)).toBe(10)
  })
  it('SELECT @x = … says no "(n rows affected)" but sets @@ROWCOUNT', async () => {
    const r = await ok('DECLARE @n int\nSELECT @n = ID FROM PRODUCTS ORDER BY ID\nPRINT CONCAT(@@ROWCOUNT, \' \', @n)')
    expect(texts(r)).toEqual(['3 3'])
  })
  it('PRINT with a subquery: Msg 1046 and nothing of the batch runs; the next batch does', async () => {
    const r = await run("PRINT 'first'\nPRINT (SELECT COUNT(*) FROM PRODUCTS)\nGO\nPRINT 'next'")
    expect(texts(r)).toEqual(['Msg 1046, Level 15, State 1, Line 2\nSubqueries are not allowed in this context. Only scalar expressions are allowed.', 'next'])
    const t = await run("CREATE TRIGGER trg_p ON PRODUCTS AFTER UPDATE AS PRINT CONCAT('n ', (SELECT COUNT(*) FROM inserted))")
    expect(texts(t)[0]).toMatch(/^Msg 1046, Level 15, State 1, Procedure trg_p/)
    expect(texts(await ok("UPDATE PRODUCTS SET STOCK = 1 WHERE ID = 1"))).toEqual(['(1 row affected)'])
  })
  it('a variable set from a subquery of several rows in a trigger: Msg 512, the INSERT undone', async () => {
    await ok('CREATE TRIGGER trg_one ON PRODUCTS AFTER INSERT AS\nBEGIN\n  DECLARE @n nvarchar(40) = (SELECT NAME FROM inserted);\nEND')
    const r = await run("INSERT INTO PRODUCTS (NAME, PRICE) VALUES ('A', 1), ('B', 2)")
    expect(texts(r)[0]).toMatch(/^Msg 512, Level 16, State 1, Procedure trg_one, Line \d+\nSubquery returned more than 1 value\./)
    expect(values('SELECT count(*) FROM PRODUCTS')).toEqual([[3]])
  })
  it('CREATE PROCEDURE twice: Msg 2714 names the object without its schema', async () => {
    await ok('CREATE SCHEMA shop')
    await ok("CREATE PROCEDURE shop.p AS PRINT 'first'")
    const r = await run("CREATE PROCEDURE shop.p AS PRINT 'second'\nGO\nEXEC shop.p")
    expect(texts(r)).toEqual(["Msg 2714, Level 16, State 3, Line 1\nThere is already an object named 'p' in the database.", 'first'])
    await ok('DROP PROCEDURE shop.p')
    duck.query('DROP SCHEMA shop CASCADE')
  })
})

describe('trigger trace (src/core/triggerTrace.ts)', () => {
  const lines = (r: TsqlRunResult) => (r.trace?.firings ?? []).map(firingLine)
  it('no trigger fired: no trace at all', async () => {
    const r = await ok("INSERT INTO PRODUCTS (NAME, PRICE) VALUES ('Mate', 5)")
    expect(r.trace).toBeUndefined()
  })
  it('names, event, target, counts and the rows of inserted and deleted; one line per statement, not per row', async () => {
    await ok("CREATE TRIGGER trg_products_added ON dbo.PRODUCTS AFTER INSERT AS INSERT INTO AUDIT (WHAT) SELECT NAME FROM inserted")
    const r = await ok("INSERT INTO PRODUCTS (NAME, PRICE) VALUES ('Mate', 5), ('Chai', 4.5)")
    expect(lines(r)).toEqual(['trg_products_added fired · AFTER INSERT on products · inserted 2 rows · deleted 0 rows · level 1'])
    const f = r.trace!.firings[0]
    expect(f.statement).toBe(1)
    expect(f.inserted.columns.map((c) => c.toLowerCase())).toEqual(['id', 'name', 'price', 'stock'])
    expect(f.inserted.rows.map((x) => x[1])).toEqual(['Mate', 'Chai'])
    expect(f.deleted.rows).toEqual([])
    expect(f.deleted.columns.length).toBe(f.inserted.columns.length)
  })
  it('UPDATE shows the old rows in deleted and the new ones in inserted; a 0-row statement still fires', async () => {
    await ok('CREATE TRIGGER trg_u ON PRODUCTS AFTER UPDATE AS PRINT 1')
    const r = await ok("UPDATE PRODUCTS SET STOCK = 99 WHERE NAME = 'Tea'\nUPDATE PRODUCTS SET STOCK = 1 WHERE ID = 777")
    const [a, b] = r.trace!.firings
    expect(a.deleted.rows[0][3]).toBe('10')
    expect(a.inserted.rows[0][3]).toBe('99')
    expect([a.statement, b.statement]).toEqual([1, 2])
    expect(lines(r)[1]).toBe('trg_u fired · AFTER UPDATE on products · inserted 0 rows · deleted 0 rows · level 1')
    expect(b.inserted.columns.length).toBeGreaterThan(0)
  })
  it('a disabled trigger is not listed', async () => {
    await ok('CREATE TRIGGER trg_off ON PRODUCTS AFTER DELETE AS PRINT 1')
    await ok('DISABLE TRIGGER trg_off ON PRODUCTS')
    expect((await ok("DELETE FROM PRODUCTS WHERE ID = 3")).trace).toBeUndefined()
  })
  it('nested firings come after their parent, one level deeper', async () => {
    await ok(`CREATE TRIGGER trg_outer ON PRODUCTS AFTER INSERT AS INSERT INTO PRICE_LOG (PRODUCT_ID, NEW_PRICE) SELECT ID, PRICE FROM inserted;
GO
CREATE TRIGGER trg_inner ON PRICE_LOG AFTER INSERT AS INSERT INTO AUDIT (WHAT) SELECT 'logged ' + CAST(PRODUCT_ID AS varchar) FROM inserted`)
    const r = await ok("INSERT INTO PRODUCTS (NAME, PRICE) VALUES ('Mate', 5), ('Chai', 4.5)")
    expect(lines(r)).toEqual([
      'trg_outer fired · AFTER INSERT on products · inserted 2 rows · deleted 0 rows · level 1',
      'trg_inner fired · AFTER INSERT on price_log · inserted 2 rows · deleted 0 rows · level 2',
    ])
    expect(r.trace!.firings.map((f) => f.statement)).toEqual([1, 1])
  })
  it('ROLLBACK in the trigger is marked, and the trigger above it failed', async () => {
    await ok(`CREATE TRIGGER trg_no_free ON PRODUCTS AFTER UPDATE AS
IF EXISTS (SELECT 1 FROM inserted WHERE STOCK < 0) BEGIN RAISERROR('no', 16, 1); ROLLBACK TRANSACTION END`)
    const r = await run('UPDATE PRODUCTS SET STOCK = STOCK - 6')
    expect(lines(r)).toEqual(['trg_no_free fired · AFTER UPDATE on products · inserted 3 rows · deleted 3 rows · level 1 · rolled back'])
    expect(r.trace!.firings[0].rolledBack).toBe(true)
  })
  it('an error in the trigger is marked failed', async () => {
    await ok("CREATE TRIGGER trg_bad ON PRODUCTS AFTER DELETE AS THROW 50010, 'no', 1")
    const r = await run('DELETE FROM PRODUCTS WHERE ID = 1')
    expect(lines(r)[0]).toMatch(/level 1 · failed, statement undone$/)
  })
  it('a whole script groups firings by its top-level statement number (GO does not restart the count)', async () => {
    await ok('CREATE TRIGGER trg_d ON PRODUCTS AFTER DELETE AS PRINT 1')
    const r = await ok("PRINT 'a'\nDELETE FROM PRODUCTS WHERE ID = 1\nGO\nDELETE FROM PRODUCTS WHERE ID = 2")
    expect(r.trace!.firings.map((f) => f.statement)).toEqual([2, 3])
    expect(byStatement(r.trace!).map((g) => g.statement)).toEqual([2, 3])
  })
  it('RECURSIVE_TRIGGERS ON without a guard: Msg 217 ends it, the trace stops at the limit and the last firing failed', async () => {
    await ok('ALTER DATABASE CURRENT SET RECURSIVE_TRIGGERS ON')
    await ok('CREATE TRIGGER trg_loop ON PRODUCTS AFTER UPDATE AS UPDATE PRODUCTS SET STOCK = STOCK + 1 WHERE ID = 1')
    const r = await run('UPDATE PRODUCTS SET STOCK = 1 WHERE ID = 1')
    expect(texts(r).join('\n')).toMatch(/Msg 217/)
    const fs = r.trace!.firings
    expect(fs.length).toBeGreaterThan(5)
    expect(fs.map((f) => f.level)).toEqual(fs.map((_, i) => i + 1))
    expect(fs.every((f) => f.failed)).toBe(true)
    await ok('ALTER DATABASE CURRENT SET RECURSIVE_TRIGGERS OFF')
  })
  it('more than TRACE_FIRINGS firings: the first ones are kept, the count is real, cut is set', async () => {
    await ok('CREATE TRIGGER trg_n ON PRODUCTS AFTER DELETE AS PRINT 1')
    const script = Array.from({ length: TRACE_FIRINGS + 5 }, () => 'DELETE FROM PRODUCTS WHERE ID = 999').join('\n')
    const r = await ok(script)
    expect(r.trace!.firings.length).toBe(TRACE_FIRINGS)
    expect(r.trace!.total).toBe(TRACE_FIRINGS + 5)
    expect(r.trace!.cut).toBe(true)
    expect(cutLine(r.trace!)).toBe('trace cut at 100 firings (105 happened)')
  })
  it('a table of more than TRACE_ROWS rows keeps TRACE_ROWS rows and the true total', async () => {
    await ok('CREATE TABLE BIG (N int)')
    await ok('CREATE TRIGGER trg_big ON BIG AFTER INSERT AS PRINT 1')
    const r = await ok('INSERT INTO BIG SELECT i FROM generate_series(1, 120) t(i)')
    const f = r.trace!.firings[0]
    expect(f.inserted.total).toBe(120)
    expect(f.inserted.rows.length).toBe(TRACE_ROWS)
  })
})

describe('trigger trace, triggers made in the same script', () => {
  it('both triggers created and fired in one run are listed', async () => {
    const r = await ok(`CREATE TRIGGER trg_outer ON PRODUCTS AFTER INSERT AS INSERT INTO PRICE_LOG (PRODUCT_ID, NEW_PRICE) SELECT ID, PRICE FROM inserted;
GO
CREATE TRIGGER trg_inner ON PRICE_LOG AFTER INSERT AS PRINT 'inner'
GO
INSERT INTO PRODUCTS (NAME, PRICE) VALUES ('Mate', 5), ('Chai', 4.5)`)
    expect(r.trace!.firings.map((f) => [f.trigger, f.level])).toEqual([['trg_outer', 1], ['trg_inner', 2]])
  })
})
