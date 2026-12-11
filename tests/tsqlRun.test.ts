// The T-SQL interpreter (stages B2-B5, src/core/tsqlRun.ts) on the real translator (Pyodide + sqlglot) and
// DuckDB-WASM, as the T-SQL tab runs it. Course-shaped patterns on tables made up for this test
// (a small festival schema and a shop), never the lecturer's scripts or data.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { loadPyodide, type PyodideInterface } from 'pyodide'
import { SQLGLOT_VERSION, type TranslatedStatement } from '../src/dialects/tsql'
import { foldKeys } from '../src/core/pdScript'
import { runTsqlScript, WHILE_LIMIT, type QueryResult, type TsqlEngine, type TsqlRunResult } from '../src/core/tsqlRun'

const require = createRequire(import.meta.url)
let py: PyodideInterface
type Arrow = { numRows: number; schema: { fields: { name: string }[] }; getChildAt: (i: number) => { get: (r: number) => unknown } | null }
let duck: { query: (sql: string) => Arrow }

let stop = false
let translations = 0
const engine: TsqlEngine = {
  async translate(sql, vars) {
    translations++
    py.globals.set('_script', sql)
    py.globals.set('_context', JSON.stringify({ ints: true, columns: columns(), vars }))
    return foldKeys(JSON.parse(py.runPython('import json\njson.dumps(translate(_script, context=json.loads(_context)))'))) as TranslatedStatement[]
  },
  async query(sql): Promise<QueryResult> {
    const t = duck.query(sql)
    return { columns: t.schema.fields.map((f) => f.name), rowCount: t.numRows, get: (r, c) => num(t.getChildAt(c)?.get(r)), table: t }
  },
  stopped: () => stop,
  async inTransaction() {
    try {
      duck.query('BEGIN TRANSACTION')
    } catch {
      return true
    }
    duck.query('ROLLBACK')
    return false
  },
}
const num = (v: unknown) => (typeof v === 'bigint' ? Number(v) : v)

function columns() {
  const out: Record<string, Record<string, string>> = {}
  const t = duck.query('SELECT schema_name, table_name, column_name, data_type FROM duckdb_columns() WHERE NOT internal')
  for (let r = 0; r < t.numRows; r++) {
    const [s, tb, c, d] = [0, 1, 2, 3].map((i) => String(t.getChildAt(i)?.get(r)))
    ;(out[`${s}.${tb}`.toLowerCase()] ??= {})[c.toLowerCase()] = d
  }
  return out
}

const run = (script: string) => runTsqlScript(script, engine)
const texts = (r: TsqlRunResult) => r.messages.map((m) => m.text)
/** The last result set as rows of values. */
const last = (r: TsqlRunResult) => {
  const res = r.results[r.results.length - 1]
  if (!res) return []
  return Array.from({ length: res.rowCount }, (_, i) => res.columns.map((_, c) => res.get(i, c)))
}
const values = (sql: string) => {
  const t = duck.query(sql)
  return Array.from({ length: t.numRows }, (_, r) => t.schema.fields.map((_, c) => num(t.getChildAt(c)?.get(r))))
}

const FESTIVAL = `
CREATE TABLE ARTISTS (IDARTIST int IDENTITY(1,1) PRIMARY KEY, NAME nvarchar(50) NOT NULL, MUSICIANS int);
CREATE TABLE CONCERTS (IDCONCERT int IDENTITY(1,1) PRIMARY KEY, IDARTIST int NOT NULL REFERENCES ARTISTS (IDARTIST), DURATION int, PRICE money);
CREATE TABLE REPETITIONS (IDREP int IDENTITY(1,1) PRIMARY KEY, IDCONCERT int, N int);
INSERT INTO ARTISTS (NAME, MUSICIANS) VALUES ('Ana Lua', 1), ('Bons', 4), (N'O''Brien', 5);
INSERT INTO CONCERTS (IDARTIST, DURATION, PRICE) VALUES (1, 70, 10), (1, 73, 12), (2, 78, 9), (3, 60, 9);`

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
  stop = false
  for (const t of ['REPETITIONS', 'CONCERTS', 'ARTISTS']) duck.query(`DROP TABLE IF EXISTS ${t}`)
  for (const s of ['ARTISTS_IDARTIST_seq', 'CONCERTS_IDCONCERT_seq', 'REPETITIONS_IDREP_seq']) duck.query(`DROP SEQUENCE IF EXISTS "${s}"`)
  const r = await run(FESTIVAL)
  expect(r.errors, texts(r).join('\n')).toBe(0)
})

describe('B2 variables', () => {
  it('DECLARE with values, SET, SET +=, and a variable never SET is NULL', async () => {
    const r = await run(`DECLARE @a int = 5, @b int, @name nvarchar(50) = N'O''Brien'
SET @a += 2
SET @b = @a * 2
SELECT @a AS a, @b AS b, @name AS name, @b / 4 AS q
DECLARE @never int
SELECT @never AS never`)
    expect(r.errors, texts(r).join('\n')).toBe(0)
    expect(r.results.length).toBe(2)
    const first = r.results[0]
    expect([0, 1, 2, 3].map((c) => first.get(0, c))).toEqual([7, 14, "O'Brien", 3])
    expect(last(r)).toEqual([[null]])
  })
  it('an @ inside a string is text; names are case-insensitive', async () => {
    const r = await run(`DECLARE @X int = 1, @s nvarchar(10) = N'b'; SELECT '@x is ' + CAST(@x AS varchar(5)) AS t, N'a' + @s + @s AS u`)
    expect(last(r)).toEqual([['@x is 1', 'abb']])
  })
  it('SELECT @x = col FROM …: the last row wins; no row leaves the value as it was', async () => {
    const r = await run(`DECLARE @n nvarchar(50) = 'none', @m int
SELECT @n = NAME, @m = MUSICIANS FROM ARTISTS ORDER BY IDARTIST
PRINT @n + ' ' + CAST(@m AS varchar(3))
SELECT @n = NAME FROM ARTISTS WHERE 1 = 0
PRINT @n`)
    expect(texts(r)).toEqual(["O'Brien 5", "O'Brien"])
  })
  it('SET @x = (SELECT …) and a variable in WHERE, INSERT and UPDATE', async () => {
    const r = await run(`DECLARE @artist int = (SELECT IDARTIST FROM ARTISTS WHERE NAME = 'Bons')
DECLARE @total money
SET @total = (SELECT SUM(PRICE) FROM CONCERTS WHERE IDARTIST = @artist)
INSERT INTO CONCERTS (IDARTIST, DURATION, PRICE) VALUES (@artist, 50, @total)
UPDATE ARTISTS SET MUSICIANS = MUSICIANS + 1 WHERE IDARTIST = @artist`)
    expect(r.errors, texts(r).join('\n')).toBe(0)
    expect(texts(r)).toEqual(['(1 row affected)', '(1 row affected)'])
    expect(values('SELECT CAST(PRICE AS DOUBLE) FROM CONCERTS WHERE DURATION = 50')).toEqual([[9]])
  })
  it('a variable used before DECLARE, or declared twice: SQL Server refuses the batch', async () => {
    let r = await run('SET @x = 1')
    expect(texts(r)[0]).toMatch(/^Msg 137, .*\nMust declare the scalar variable "@x"/)
    r = await run('DECLARE @x int\nDECLARE @x int\nPRINT 1')
    expect(texts(r)[0]).toMatch(/^Msg 134, .*Line 2\nThe variable name '@x' has already been declared/)
  })
  it('variables die at GO', async () => {
    const r = await run('DECLARE @x int = 1\nGO\nPRINT @x')
    expect(texts(r)[0]).toMatch(/Must declare the scalar variable "@x"/)
  })
})

describe('B3 statements', () => {
  it('PRINT, IF / ELSE, and "(n rows affected)" as in SSMS Messages; SET NOCOUNT ON hides them', async () => {
    let r = await run(`DECLARE @n int = (SELECT COUNT(*) FROM ARTISTS)
IF @n > 2 PRINT 'many: ' + CAST(@n AS varchar(10)) ELSE PRINT 'few'
SELECT NAME FROM ARTISTS WHERE MUSICIANS > 3`)
    expect(texts(r)).toEqual(['many: 3', '(2 rows affected)'])
    r = await run(`SET NOCOUNT ON\nSELECT NAME FROM ARTISTS\nPRINT 'done'`)
    expect(texts(r)).toEqual(['done'])
    expect(last(r).length).toBe(3)
  })
  it('WHILE with BREAK and CONTINUE, nested IF in BEGIN … END', async () => {
    const r = await run(`SET NOCOUNT ON
DECLARE @i int = 0
WHILE @i < 10
BEGIN
  SET @i = @i + 1
  IF @i % 2 = 0 CONTINUE
  IF @i > 7 BREAK
  INSERT INTO REPETITIONS (IDCONCERT, N) VALUES (1, @i)
END
SELECT N FROM REPETITIONS ORDER BY N`)
    expect(r.errors, texts(r).join('\n')).toBe(0)
    expect(last(r)).toEqual([[1], [3], [5], [7]])
  })
  it('@@ROWCOUNT after UPDATE and SELECT; @@ERROR after a failed statement', async () => {
    const r = await run(`UPDATE CONCERTS SET PRICE = PRICE + 1 WHERE IDARTIST = 1
PRINT 'updated ' + CAST(@@ROWCOUNT AS varchar(5))
INSERT INTO CONCERTS (IDARTIST) VALUES (99)
PRINT 'error ' + CAST(@@ERROR AS varchar(5))
PRINT 'error now ' + CAST(@@ERROR AS varchar(5))`)
    expect(texts(r)[0]).toBe('(2 rows affected)')
    expect(texts(r)[1]).toBe('updated 2')
    expect(texts(r)[2]).toMatch(/^Msg 547, Level 16, State 1, Line 3\nThe INSERT statement conflicted with the FOREIGN KEY constraint/)
    expect(texts(r).slice(3)).toEqual(['error 547', 'error now 0'])
  })
  it('division by zero is Msg 8134 and ends only its statement; the batch goes on', async () => {
    const r = await run(`DECLARE @z int = 0
SELECT 10 / @z
PRINT 'after'`)
    expect(texts(r)).toEqual(['Msg 8134, Level 16, State 1, Line 2\nDivide by zero error encountered.', 'after'])
    expect(r.errors).toBe(1)
  })
  it(`WHILE stops after ${WHILE_LIMIT} rounds with a clear message`, async () => {
    const r = await run(`DECLARE @i int = 0\nWHILE 1 = 1 SET @i += 1\nPRINT 'never'`)
    expect(r.stoppedBy).toMatch(/WHILE loop of line 2 after 10,000 rounds/)
    expect(texts(r)).not.toContain('never')
  }, 60_000)
  it('Stop between statements', async () => {
    stop = true
    const r = await run(`PRINT 1`)
    expect(r.stoppedBy).toMatch(/^Stopped/)
  })
  it('a syntax error runs nothing; GO lower case and with a comment; GO 2 runs the batch twice', async () => {
    let r = await run('PRINT 1\nBEGIN\nPRINT 2')
    expect(texts(r)).toEqual([expect.stringMatching(/^Msg 102, Level 15.*\nIncorrect syntax: BEGIN has no END/)])
    r = await run(`PRINT N'a'\ngo -- first\nINSERT INTO REPETITIONS (N) VALUES (1)\nGO 2\nPRINT 'b'`)
    expect(texts(r)).toEqual(['a', '(1 row affected)', '(1 row affected)', 'b'])
  })
  it('an empty script, and one that only makes a table: "Commands completed successfully."', async () => {
    expect(texts(await run('-- nothing'))).toEqual(['Commands completed successfully.'])
    expect(texts(await run('CREATE TABLE T1 (a int)\nDROP TABLE T1'))).toEqual(['Commands completed successfully.'])
  })
  it('F5 twice: the same script gives the same answer (no state left from the last Run)', async () => {
    const script = `DECLARE @c int\nSELECT @c = COUNT(*) FROM ARTISTS\nPRINT @c`
    expect(texts(await run(script))).toEqual(['3'])
    expect(texts(await run(script))).toEqual(['3'])
  })
  it('cursors and table variables are refused with a reason', async () => {
    const r = await run('DECLARE @t TABLE (a int)')
    expect(texts(r)[0]).toMatch(/table variables.*CREATE TABLE #t/s)
  })
})

describe('B4 procedures and functions', () => {
  beforeEach(() => {
    duck.query('DROP TABLE IF EXISTS lab_sys.routines')
    for (const m of ['minutesonstage', 'price_with_tax', 'concerts_of']) {
      duck.query(`DROP MACRO IF EXISTS ${m}`)
      duck.query(`DROP MACRO TABLE IF EXISTS ${m}`)
    }
  })
  it('a procedure with a default and OUTPUT; EXEC positional and named; the row is kept in lab_sys.routines', async () => {
    let r = await run(`CREATE PROCEDURE sp_add_repetitions @concert int, @times int = 2, @made int OUTPUT
AS
BEGIN
  SET NOCOUNT ON
  DECLARE @i int = 0
  WHILE @i < @times
  BEGIN
    INSERT INTO REPETITIONS (IDCONCERT, N) VALUES (@concert, @i + 1)
    SET @i += 1
  END
  SET @made = @i
  PRINT 'made ' + CAST(@i AS varchar(5))
END`)
    expect(r.errors, texts(r).join('\n')).toBe(0)
    expect(texts(r)).toEqual(['Commands completed successfully.'])
    expect(values('SELECT key, kind FROM lab_sys.routines')).toEqual([['sp_add_repetitions', 'procedure']])
    r = await run(`DECLARE @n int
EXEC sp_add_repetitions 1, @made = @n OUTPUT
PRINT 'got ' + CAST(@n AS varchar(5))
EXEC dbo.sp_add_repetitions @times = 3, @concert = 2, @made = @n OUT
PRINT 'got ' + CAST(@n AS varchar(5))`)
    expect(texts(r)).toEqual(['made 2', 'got 2', 'made 3', 'got 3'])
    // SET NOCOUNT ON inside the procedure ended with it
    expect(texts(await run('EXEC sp_add_repetitions 3, 1, @made = NULL\nSELECT 1'))).toEqual(['made 1', '(1 row affected)'])
    expect(values('SELECT IDCONCERT, count(*) FROM REPETITIONS GROUP BY 1 ORDER BY 1')).toEqual([[1, 2], [2, 3], [3, 1]])
  })
  it('CREATE twice is Msg 2714; CREATE OR ALTER and ALTER replace it; DROP; EXEC of a missing one is Msg 2812', async () => {
    await run(`CREATE PROCEDURE p AS PRINT 'one'`)
    let r = await run(`CREATE PROCEDURE p AS PRINT 'two'`)
    expect(texts(r)[0]).toMatch(/^Msg 2714, .*\nThere is already an object named 'p' in the database\./)
    await run(`CREATE OR ALTER PROCEDURE p AS PRINT 'three'`)
    expect(texts(await run('EXEC p'))).toEqual(['three'])
    await run(`ALTER PROCEDURE dbo.p AS PRINT 'four'`)
    expect(texts(await run('EXEC p'))).toEqual(['four'])
    r = await run('DROP PROCEDURE p\nGO\nEXEC p\nDROP PROCEDURE IF EXISTS p\nDROP PROCEDURE p')
    expect(texts(r)[0]).toMatch(/^Msg 2812, .*\nCould not find stored procedure 'p'\./)
    expect(texts(r)[1]).toMatch(/^Msg 3701, /)
  })
  it('a missing parameter is Msg 201; RETURN value into EXEC @rc =; IF OBJECT_ID(…) IS NOT NULL DROP', async () => {
    await run(`CREATE PROCEDURE sp_book @artist int, @days int AS
IF @days > 3 RETURN 1
UPDATE ARTISTS SET MUSICIANS = MUSICIANS + @days WHERE IDARTIST = @artist
RETURN 0`)
    let r = await run('EXEC sp_book 1')
    expect(texts(r)[0]).toMatch(/^Msg 201, .*Procedure or function 'sp_book' expects parameter '@days', which was not supplied\./s)
    r = await run(`DECLARE @rc int\nEXEC @rc = sp_book 1, 5\nPRINT @rc\nEXEC @rc = sp_book 1, 2\nPRINT @rc`)
    expect(texts(r)).toEqual(['1', '(1 row affected)', '0'])
    r = await run(`IF OBJECT_ID('dbo.sp_book', 'P') IS NOT NULL DROP PROCEDURE sp_book\nIF OBJECT_ID('sp_book') IS NULL PRINT 'gone'\nIF OBJECT_ID('ARTISTS') IS NOT NULL PRINT 'table'`)
    expect(texts(r)).toEqual(['gone', 'table'])
  })
  it('procedures call procedures; more than 32 levels is Msg 217', async () => {
    await run(`CREATE PROCEDURE inner_p @x int AS PRINT 'inner ' + CAST(@x AS varchar(5))\nGO\nCREATE PROCEDURE outer_p @x int AS BEGIN DECLARE @y int = @x * 10; EXEC inner_p @y; PRINT 'outer ' + CAST(@x AS varchar(5)) END`)
    expect(texts(await run('EXEC outer_p 2'))).toEqual(['inner 20', 'outer 2'])
    await run(`CREATE PROCEDURE deep @n int AS BEGIN SET @n += 1; EXEC deep @n END`)
    const r = await run('EXEC deep 0')
    expect(texts(r)[0]).toMatch(/^Msg 217, .*nesting level exceeded \(limit 32\)/s)
  })
  it('a function of one SELECT becomes a MACRO and works per row; a longer one runs when called on its own and is refused per row', async () => {
    let r = await run(`CREATE FUNCTION dbo.MinutesOnStage (@artist int) RETURNS int AS
BEGIN
  DECLARE @m int
  SELECT @m = SUM(DURATION) FROM CONCERTS WHERE IDARTIST = @artist
  RETURN @m
END`)
    expect(r.errors, texts(r).join('\n')).toBe(0)
    r = await run('SELECT NAME, dbo.MinutesOnStage(IDARTIST) AS m FROM ARTISTS ORDER BY IDARTIST')
    expect(r.errors, texts(r).join('\n')).toBe(0)
    expect(last(r)).toEqual([['Ana Lua', 143], ['Bons', 78], ["O'Brien", 60]])
    await run(`CREATE FUNCTION grade (@n int) RETURNS varchar(10) AS
BEGIN
  IF @n IS NULL RETURN 'none'
  IF @n > 100 RETURN 'long'
  RETURN 'short'
END`)
    r = await run(`DECLARE @g varchar(10) = dbo.grade(dbo.MinutesOnStage(1))\nPRINT @g\nPRINT dbo.grade(NULL) + '/' + dbo.grade(5)`)
    expect(texts(r)).toEqual(['long', 'none/short'])
    r = await run('SELECT dbo.grade(IDARTIST) FROM ARTISTS')
    expect(texts(r)[0]).toMatch(/grade is a function Lab runs step by step/)
  })
  it('an inline table function is a table MACRO; DROP FUNCTION drops it', async () => {
    let r = await run(`CREATE FUNCTION concerts_of (@artist int) RETURNS TABLE AS RETURN (SELECT IDCONCERT, DURATION FROM CONCERTS WHERE IDARTIST = @artist)`)
    expect(r.errors, texts(r).join('\n')).toBe(0)
    r = await run('DECLARE @a int = 1\nSELECT COUNT(*) FROM concerts_of(@a)')
    expect(last(r)).toEqual([[2]])
    r = await run('DROP FUNCTION concerts_of\nGO\nSELECT * FROM concerts_of(1)')
    expect(r.errors).toBe(1)
  })
})

describe('B5 errors: TRY / CATCH, THROW, RAISERROR', () => {
  it('CATCH gets ERROR_NUMBER, ERROR_MESSAGE, ERROR_LINE; nothing reaches Messages', async () => {
    const r = await run(`BEGIN TRY
  PRINT 'before'
  INSERT INTO CONCERTS (IDARTIST) VALUES (99)
  PRINT 'not here'
END TRY
BEGIN CATCH
  PRINT 'caught ' + CAST(ERROR_NUMBER() AS varchar(10)) + ' at line ' + CAST(ERROR_LINE() AS varchar(5))
  PRINT ERROR_MESSAGE()
END CATCH
PRINT ISNULL(ERROR_MESSAGE(), 'no error outside CATCH')`)
    expect(r.errors).toBe(0)
    expect(texts(r)[0]).toBe('before')
    expect(texts(r)[1]).toBe('caught 547 at line 3')
    expect(texts(r)[2]).toMatch(/^The INSERT statement conflicted with the FOREIGN KEY constraint/)
    expect(texts(r)[3]).toBe('no error outside CATCH')
  })
  it('divide by zero inside a procedure, caught by the caller: ERROR_PROCEDURE', async () => {
    duck.query('DROP TABLE IF EXISTS lab_sys.routines')
    await run(`CREATE PROCEDURE ratio @a int, @b int AS SELECT @a / @b`)
    const r = await run(`BEGIN TRY EXEC ratio 1, 0 END TRY
BEGIN CATCH SELECT ERROR_NUMBER() AS n, ERROR_PROCEDURE() AS p, ERROR_MESSAGE() AS m END CATCH`)
    expect(last(r)).toEqual([[8134, 'ratio', 'Divide by zero error encountered.']])
  })
  it('THROW with a number ends the batch (the next batch runs); THROW alone in CATCH raises it again', async () => {
    let r = await run(`THROW 50001, N'Too many tickets', 1\nPRINT 'not here'\nGO\nPRINT 'next batch'`)
    expect(texts(r)).toEqual(['Msg 50001, Level 16, State 1, Line 1\nToo many tickets', 'next batch'])
    r = await run(`BEGIN TRY
  DECLARE @n int = 5
  IF @n > 3 THROW 50002, 'Only 3 allowed', 2
END TRY
BEGIN CATCH
  PRINT 'logging: ' + ERROR_MESSAGE()
  THROW
END CATCH
PRINT 'not here'`)
    expect(texts(r)).toEqual(['logging: Only 3 allowed', 'Msg 50002, Level 16, State 2, Line 3\nOnly 3 allowed'])
  })
  it('RAISERROR: %d and %s filled in; severity 10 is a message, 16 an error CATCH gets', async () => {
    const r = await run(`RAISERROR('Just so you know: %d rows', 10, 1, 3)
BEGIN TRY
  RAISERROR(N'Artist %s has %d concerts', 16, 1, 'Bons', 2)
END TRY
BEGIN CATCH
  PRINT CAST(ERROR_NUMBER() AS varchar(10)) + ' / ' + CAST(ERROR_SEVERITY() AS varchar(5)) + ': ' + ERROR_MESSAGE()
END CATCH
RAISERROR('100%% wrong', 16, 1)
PRINT 'goes on'`)
    expect(texts(r)).toEqual(['Just so you know: 3 rows', '50000 / 16: Artist Bons has 2 concerts', 'Msg 50000, Level 16, State 1, Line 8\n100% wrong', 'goes on'])
  })
  it('inside a transaction: CATCH runs, a note says DuckDB aborted it, XACT_STATE() is -1 and ROLLBACK works', async () => {
    const r = await run(`BEGIN TRY
  BEGIN TRAN
  UPDATE ARTISTS SET MUSICIANS = 0 WHERE IDARTIST = 1
  INSERT INTO CONCERTS (IDARTIST) VALUES (99)
  COMMIT
END TRY
BEGIN CATCH
  PRINT 'state ' + CAST(XACT_STATE() AS varchar(3)) + ', trancount ' + CAST(@@TRANCOUNT AS varchar(3))
  IF @@TRANCOUNT > 0 ROLLBACK
END CATCH
SELECT MUSICIANS FROM ARTISTS WHERE IDARTIST = 1`)
    expect(texts(r)[1]).toMatch(/^Note: the error came inside a transaction/)
    expect(texts(r)[2]).toBe('state -1, trancount 1')
    expect(last(r)).toEqual([[1]])
    expect(await engine.inTransaction()).toBe(false)
  })
  it('an uncaught error inside a transaction stops the script, as the plain T-SQL tab does', async () => {
    const r = await run(`BEGIN TRAN\nINSERT INTO CONCERTS (IDARTIST) VALUES (99)\nPRINT 'not here'`)
    expect(texts(r)[0]).toMatch(/^Msg 547/)
    expect(r.stoppedBy).toMatch(/DuckDB aborts a transaction/)
    duck.query('ROLLBACK')
  })
})

// PowerDesigner's guarded drops (`if exists (select 1 from sysobjects | sysindexes | sys.sysreferences …) drop …`)
// sent a whole course script to the interpreter, which asked DuckDB for SQL Server's catalog: one error per guard
// (owner, 2026-12-09). Now the translator's PowerDesigner rules take them, on a fresh database and on a second Run.
describe('PowerDesigner script in the interpreter', () => {
  const PD = readFileSync('tests/fixtures/powerdesigner-sqlserver.sql', 'utf8').replace(/\r\n/g, '\n')
  const clean = () => {
    for (const t of ['ORDER_LINE', 'ORDERS', 'PRODUCT', 'CUSTOMER']) duck.query(`DROP TABLE IF EXISTS ${t}`)
  }
  it('runs on a fresh database and again over its own tables, with no catalog errors', async () => {
    clean()
    const first = await run(PD)
    expect(texts(first).filter((t) => /sys|does not exist/i.test(t)), texts(first).join('\n')).toEqual([])
    expect(first.errors, texts(first).join('\n')).toBe(0)
    expect(values("SELECT count(*) FROM duckdb_tables() WHERE table_name IN ('CUSTOMER', 'ORDERS', 'ORDER_LINE', 'PRODUCT')")).toEqual([[4]])
    duck.query("INSERT INTO CUSTOMER (FULL_NAME, JOINED_ON) VALUES ('x', DATE '2026-01-01')")
    const second = await run(PD)
    expect(second.errors, texts(second).join('\n')).toBe(0)
    expect(values('SELECT count(*) FROM CUSTOMER')).toEqual([[0]])
    clean()
  })
})
