// T-SQL of the DBMS course (SQL Server, classes 9-12) that used to fail or give a different answer in Lab:
// TOP … WITH TIES / PERCENT, SCOPE_IDENTITY / @@IDENTITY / IDENT_CURRENT, DELETE and UPDATE with a join,
// SQL Server's integer arithmetic (T-SQL tab only), and procedural T-SQL (a note on where to practise it,
// a MACRO for a one-expression function). Festival-shaped tables made up for this test. Each script goes
// through the real translator and foldKeys, then runs in DuckDB-WASM the way the T-SQL tab runs it.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { loadPyodide, type PyodideInterface } from 'pyodide'
import { SQLGLOT_VERSION, type TranslateContext, type TranslatedStatement } from '../src/dialects/tsql'
import { foldKeys, runOrder } from '../src/core/pdScript'

const require = createRequire(import.meta.url)
let py: PyodideInterface
type Duck = { query: (sql: string) => { toArray: () => { toJSON: () => Record<string, unknown> }[] } }
let duck: Duck

/** The T-SQL tab's context: column types of the tables loaded now (as tsql.ts reads them), SQL Server's integers on. */
function tabContext(): TranslateContext {
  const columns: TranslateContext['columns'] = {}
  for (const r of rows('SELECT schema_name, table_name, column_name, data_type FROM duckdb_columns() WHERE NOT internal')) {
    ;(columns[`${r.schema_name}.${r.table_name}`.toLowerCase()] ??= {})[String(r.column_name).toLowerCase()] = String(r.data_type)
  }
  return { ints: true, columns }
}

function translate(script: string, context: TranslateContext | null = null): TranslatedStatement[] {
  py.globals.set('_script', script)
  py.globals.set('_context', JSON.stringify(context))
  return foldKeys(JSON.parse(py.runPython('import json\njson.dumps(translate(_script, context=json.loads(_context)))')))
}
const rows = (sql: string) => duck.query(sql).toArray().map((r) => r.toJSON())
const values = (sql: string) => rows(sql).map((r) => Object.values(r).map((v) => (typeof v === 'bigint' ? Number(v) : v)))
const allNotes = (st: TranslatedStatement[]) => st.flatMap((s) => s.notes).join('\n')

/** Runs a script as the T-SQL tab does; the rows of the last statement that returned some. */
function run(script: string, context: TranslateContext | null = null): { statements: TranslatedStatement[]; last: unknown[][] } {
  const statements = translate(script, context)
  expect(statements.filter((s) => s.error).map((s) => s.error)).toEqual([])
  let last: unknown[][] = []
  for (const sql of runOrder(statements)) {
    const r = duck.query(sql).toArray().map((x) => Object.values(x.toJSON()).map((v) => (typeof v === 'bigint' ? Number(v) : v)))
    if (r.length && !/^(insert|update|delete|create|drop|begin|commit|rollback)/i.test(sql.trim())) last = r
  }
  return { statements, last }
}
const crlf = (lines: string[]) => lines.join('\r\n')

const FESTIVALS = `
CREATE TABLE ARTISTS (IDARTIST int IDENTITY(1,1) PRIMARY KEY, NAME nvarchar(50) NOT NULL, MUSICIANS int);
CREATE TABLE STAGES (IDSTAGE int IDENTITY(1,1) PRIMARY KEY, STAGE nvarchar(30));
CREATE TABLE CONCERTS (IDCONCERT int IDENTITY(1,1) PRIMARY KEY, IDARTIST int NOT NULL REFERENCES ARTISTS (IDARTIST), IDSTAGE int REFERENCES STAGES (IDSTAGE), DURATION int, PRICE money, PEOPLE int);
INSERT INTO ARTISTS (NAME, MUSICIANS) VALUES ('Ana Lua', 1), ('Bons', 4), ('Clã', 5), ('Dino', 2);
INSERT INTO STAGES (STAGE) VALUES ('Main'), ('Tent'), ('Unused');
INSERT INTO CONCERTS (IDARTIST, IDSTAGE, DURATION, PRICE, PEOPLE) VALUES (1, 1, 70, 10, 2), (1, 2, 73, 12, 5), (2, 1, 78, 9, 4), (3, 2, 60, 9, 1), (3, 1, 61, 9, 7);`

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

beforeEach(() => {
  for (const t of ['CONCERTS', 'STAGES', 'ARTISTS']) duck.query(`DROP TABLE IF EXISTS ${t}`)
  run(FESTIVALS)
})

describe('TOP n WITH TIES and TOP n PERCENT', () => {
  it('the most popular artist with ties: ORDER BY an aggregate alias, GROUP BY, brackets', () => {
    const { statements, last } = run(`SELECT TOP 1 WITH TIES a.[NAME], COUNT(*) AS [N]
FROM ARTISTS a JOIN CONCERTS c ON c.IDARTIST = a.IDARTIST
GROUP BY a.[NAME]
ORDER BY [N] DESC`)
    expect(statements[0].target).toMatch(/QUALIFY\s+RANK\(\) OVER \(ORDER BY COUNT\(\*\) DESC\) <= 1/)
    expect(statements[0].target).not.toMatch(/LIMIT/)
    expect(last.sort()).toEqual([['Ana Lua', 2], ['Clã', 2]])
    expect(allNotes(statements)).toMatch(/^TOP 1 WITH TIES becomes QUALIFY RANK\(\)/)
  })
  it('ORDER BY a column number, in a subquery, and the plain TOP stays LIMIT', () => {
    expect(run('SELECT TOP 2 WITH TIES PRICE FROM CONCERTS ORDER BY 1').last).toHaveLength(3) // 9, 9, 9 tie for the first place
    expect(run('SELECT COUNT(*) FROM (SELECT TOP (1) WITH TIES IDARTIST FROM CONCERTS ORDER BY PRICE DESC) t').last).toEqual([[1]])
    expect(translate('SELECT TOP 1 NAME FROM ARTISTS ORDER BY NAME')[0].target).toBe('SELECT NAME FROM ARTISTS ORDER BY NAME NULLS FIRST LIMIT 1')
  })
  it('WITH TIES without ORDER BY: refused, as SQL Server refuses it', () => {
    expect(translate('SELECT TOP 1 WITH TIES NAME FROM ARTISTS')[0]).toMatchObject({ target: null, error: expect.stringMatching(/^TOP … WITH TIES needs an ORDER BY/) })
    expect(translate('SELECT DISTINCT TOP 1 WITH TIES NAME FROM ARTISTS ORDER BY NAME')[0].error).toMatch(/^SELECT DISTINCT TOP … WITH TIES/)
  })
  it('TOP (n) PERCENT rounds the rows up, as SQL Server does (DuckDB\'s LIMIT % rounds down)', () => {
    const { statements, last } = run('SELECT TOP (30) PERCENT IDCONCERT FROM CONCERTS ORDER BY IDCONCERT')
    expect(last).toEqual([[1], [2]]) // 5 rows × 30% = 1.5 → 2
    expect(allNotes(statements)).toMatch(/rounds the number of rows up/)
  })
})

describe('SCOPE_IDENTITY(), @@IDENTITY, IDENT_CURRENT()', () => {
  it('the id of the INSERT before it, in the same batch; no hardcoded id in the next INSERT', () => {
    const { last } = run(`INSERT INTO ARTISTS (NAME) VALUES ('Zeca');
INSERT INTO CONCERTS (IDARTIST, DURATION) VALUES (SCOPE_IDENTITY(), 45);
SELECT a.NAME, c.DURATION FROM CONCERTS c JOIN ARTISTS a ON a.IDARTIST = c.IDARTIST WHERE c.IDCONCERT = SCOPE_IDENTITY()`)
    expect(last).toEqual([['Zeca', 45]])
  })
  it('a table made in the same script uses currval of its own sequence', () => {
    const st = translate('CREATE TABLE T (ID int IDENTITY(1,1) PRIMARY KEY, X int); INSERT INTO T (X) VALUES (1); SELECT SCOPE_IDENTITY()')
    expect(st[2].target).toBe("SELECT CURRVAL('T_ID_seq')")
  })
  it('across GO: SCOPE_IDENTITY is NULL (a new batch is a new scope), @@IDENTITY keeps the last id; CRLF lines', () => {
    const { statements, last } = run(crlf(['INSERT INTO STAGES (STAGE) VALUES (N\'Palco\')', 'GO', 'SELECT SCOPE_IDENTITY() AS s, @@IDENTITY AS i']))
    expect(last).toEqual([[null, 4]])
    expect(allNotes(statements)).toMatch(/SCOPE_IDENTITY\(\) is NULL here, as in SQL Server.*GO started a new batch/)
  })
  it('with no INSERT before it: NULL and a note (a separate Run is a batch of its own)', () => {
    const { statements, last } = run('SELECT SCOPE_IDENTITY()')
    expect(last).toEqual([[null]])
    expect(allNotes(statements)).toMatch(/each Run is a batch of its own/)
  })
  it('a table in a schema of its own: the sequence lives next to it, and SCOPE_IDENTITY / IDENT_CURRENT find it', () => {
    run('CREATE SCHEMA shop')
    const { statements, last } = run(`CREATE TABLE shop.items (id int IDENTITY(1,1) PRIMARY KEY, name varchar(20));
INSERT INTO shop.items (name) VALUES ('a'), ('b');
SELECT SCOPE_IDENTITY() AS s, IDENT_CURRENT('shop.items') AS c`)
    expect(statements[0].identity).toEqual([{ sequence: 'shop.items_id_seq', table: 'shop.items', column: 'id' }])
    expect(last).toEqual([[2, 2]])
    expect(values("SELECT schema_name FROM duckdb_sequences() WHERE sequence_name = 'items_id_seq'")).toEqual([['shop']])
    // a later Run (the table is not in the script): found through duckdb_columns, in the table's schema
    expect(run("INSERT INTO shop.items (name) VALUES ('c'); SELECT SCOPE_IDENTITY()").last).toEqual([[3]])
    run('DROP SCHEMA shop CASCADE')
    expect(values("SELECT count(*) FROM duckdb_sequences() WHERE sequence_name = 'items_id_seq'")).toEqual([[0]])
  })
  it('IDENT_CURRENT(\'t\'), also dbo.t and [t]', () => {
    expect(run("SELECT IDENT_CURRENT('ARTISTS'), IDENT_CURRENT('dbo.CONCERTS'), IDENT_CURRENT('[STAGES]')").last).toEqual([[4, 5, 3]])
  })
})

describe('DELETE and UPDATE with a join', () => {
  it('DELETE alias FROM t alias JOIN u: concerts of an artist with more than 3 people', () => {
    const { statements } = run(`DELETE [C] FROM [CONCERTS] [C] JOIN ARTISTS a ON a.IDARTIST = C.IDARTIST WHERE a.NAME = 'Ana Lua' AND C.PEOPLE > 3`)
    expect(statements[0].target).toBe(`DELETE FROM "CONCERTS" AS "C" USING ARTISTS AS a WHERE a.IDARTIST = C.IDARTIST AND (a.NAME = 'Ana Lua' AND C.PEOPLE > 3)`)
    expect(values('SELECT IDCONCERT FROM CONCERTS ORDER BY 1')).toEqual([[1], [3], [4], [5]])
  })
  it('DELETE t FROM u WHERE … (the target not in FROM), DELETE FROM t FROM …, and several joins', () => {
    run(`DELETE CONCERTS FROM ARTISTS a WHERE a.IDARTIST = CONCERTS.IDARTIST AND a.NAME = 'Bons'`)
    expect(values('SELECT COUNT(*) FROM CONCERTS')).toEqual([[4]])
    run(`DELETE FROM c FROM CONCERTS c JOIN ARTISTS a ON a.IDARTIST = c.IDARTIST JOIN STAGES s ON s.IDSTAGE = c.IDSTAGE WHERE a.NAME = 'Clã' AND s.STAGE = 'Tent'`)
    expect(values('SELECT IDCONCERT FROM CONCERTS ORDER BY 1')).toEqual([[1], [2], [5]])
  })
  it('DELETE with a LEFT JOIN: WHERE rowid IN (the join), unused stages', () => {
    const { statements } = run('DELETE s FROM STAGES s LEFT JOIN CONCERTS c ON c.IDSTAGE = s.IDSTAGE WHERE c.IDCONCERT IS NULL')
    expect(statements[0].target).toMatch(/^DELETE FROM STAGES WHERE rowid IN \(SELECT s\.rowid FROM STAGES AS s LEFT JOIN/)
    expect(values('SELECT STAGE FROM STAGES ORDER BY 1')).toEqual([['Main'], ['Tent']])
  })
  it('a nested subquery in the WHERE of a DELETE with a join', () => {
    run('DELETE c FROM CONCERTS c JOIN ARTISTS a ON a.IDARTIST = c.IDARTIST WHERE a.MUSICIANS = (SELECT MAX(MUSICIANS) FROM ARTISTS WHERE IDARTIST IN (SELECT IDARTIST FROM CONCERTS))')
    expect(values('SELECT COUNT(*) FROM CONCERTS')).toEqual([[3]])
  })
  it('UPDATE alias SET alias.col … FROM t alias JOIN u: +1 musician for two artists', () => {
    const { statements } = run(`UPDATE a SET a.MUSICIANS = a.MUSICIANS + 1 FROM ARTISTS a JOIN CONCERTS c ON c.IDARTIST = a.IDARTIST WHERE c.IDSTAGE = 2`)
    expect(statements[0].target).toBe('UPDATE ARTISTS AS a SET MUSICIANS = a.MUSICIANS + 1 FROM CONCERTS AS c WHERE c.IDARTIST = a.IDARTIST AND c.IDSTAGE = 2')
    expect(values('SELECT MUSICIANS FROM ARTISTS ORDER BY IDARTIST')).toEqual([[2], [4], [6], [2]])
  })
  it('UPDATE t SET … FROM t JOIN u (the target repeated by name), and a plain UPDATE t SET t.col', () => {
    run(`UPDATE CONCERTS SET DURATION = DURATION + 10 FROM CONCERTS JOIN STAGES ON STAGES.IDSTAGE = CONCERTS.IDSTAGE WHERE STAGES.STAGE = 'Main'`)
    expect(values('SELECT DURATION FROM CONCERTS ORDER BY 1')).toEqual([[60], [71], [73], [80], [88]])
    run('UPDATE ARTISTS SET ARTISTS.MUSICIANS = 0 WHERE IDARTIST = 4')
    expect(values('SELECT MUSICIANS FROM ARTISTS WHERE IDARTIST = 4')).toEqual([[0]])
  })
  it('DELETE TOP (n): refused with the way round it', () => {
    expect(translate('DELETE TOP (1) FROM CONCERTS')[0].error).toMatch(/^DELETE TOP \(n\) is not translated/)
  })
})

describe('SQL Server integer arithmetic (the T-SQL tab passes the column types)', () => {
  it('AVG of an int column is an integer cut toward zero; int / int divides whole; literals too', () => {
    const { statements, last } = run('SELECT AVG(DURATION) AS a, AVG(DURATION * 1.0) AS d, 195 / 60 AS h, 195 / 60.0 AS h2, SUM(DURATION) / COUNT(*) AS s, CAST(CAST(195 / 60 AS decimal(2, 1)) AS varchar(5)) AS c FROM CONCERTS', tabContext())
    expect(last[0][0]).toBe(68) // 342 / 5 = 68.4
    expect(Number(last[0][1])).toBeCloseTo(68.4)
    expect(last[0].slice(2, 5).map(Number)).toEqual([3, 3.25, 68])
    expect(last[0][5]).toBe('3.0') // the slide's CAST(195 / 60 AS decimal(2,1)): 3.0 in SQL Server
    expect(allNotes(statements)).toMatch(/AVG\(DURATION\) of an integer column: SQL Server returns an integer/)
    expect(allNotes(statements)).toMatch(/both sides are integers, so SQL Server divides whole numbers/)
  })
  it('a money or decimal column keeps its decimals; a derived table and a CTE carry the type', () => {
    expect(translate('SELECT AVG(PRICE), PRICE / 2 FROM CONCERTS GROUP BY PRICE', tabContext())[0].target).toBe('SELECT AVG(PRICE), PRICE / 2 FROM CONCERTS GROUP BY PRICE')
    expect(translate('SELECT x.d / 60 FROM (SELECT DURATION AS d FROM CONCERTS) x', tabContext())[0].target).toBe('SELECT x.d // 60 FROM (SELECT DURATION AS d FROM CONCERTS) AS x')
    expect(translate('WITH t AS (SELECT IDARTIST, COUNT(*) AS n FROM CONCERTS GROUP BY IDARTIST) SELECT n / 2 FROM t', tabContext())[0].target).toMatch(/SELECT n \/\/ 2 FROM t$/)
  })
  it('the WHILE quiz shape: AVG over a GROUP BY and in a correlated subquery', () => {
    const { last } = run('SELECT IDARTIST, AVG(DURATION) FROM CONCERTS c WHERE DURATION > (SELECT AVG(DURATION) FROM CONCERTS WHERE IDARTIST = c.IDARTIST) - 5 GROUP BY IDARTIST ORDER BY 1', tabContext())
    expect(last).toEqual([[1, 71], [2, 78], [3, 60]])
  })
  it('a column of unknown type: decimal, with a note; practice and lesson pages (no context) are untouched', () => {
    expect(allNotes(translate('SELECT a / b FROM nowhere', tabContext()))).toMatch(/Lab could not tell their types here/)
    const plain = translate('SELECT AVG(DURATION), 7 / 2 FROM CONCERTS')[0]
    expect(plain.target).toBe('SELECT AVG(DURATION), 7 / 2 FROM CONCERTS')
    expect(plain.notes).toEqual([expect.stringMatching(/^AVG\(DURATION\): if DURATION is an integer column/)])
  })
  it('a table made earlier in the same script gives its types without the catalog', () => {
    expect(translate('CREATE TABLE R (A int, B decimal(5,2)); SELECT A / 2, B / 2 FROM R', { ints: true, columns: {} })[1].target).toBe('SELECT A // 2, B / 2 FROM R')
  })
})

describe('procedural T-SQL: a note on where to practise, not a syntax error', () => {
  const NOTE = /cannot run here: Lab runs on DuckDB, which has no stored procedures, triggers or variables\. Practise this part in SQL Server: SQL Server Express or Developer edition \(both free\), SQL Server in Docker, or the Azure SQL free tier\./
  it('one note per kind: variables, IF / WHILE, procedure, EXEC, trigger, THROW, @@ROWCOUNT', () => {
    const cases: [string, RegExp][] = [
      ['DECLARE @n int = 1', /^DECLARE \(T-SQL variables/],
      ['SET @n = (SELECT COUNT(*) FROM ARTISTS)', /^SET \(T-SQL variables/],
      ['SELECT @n = COUNT(*) FROM ARTISTS', /^SELECT \(T-SQL variables/],
      ['WHILE (SELECT AVG(DURATION) FROM CONCERTS) < 90\nBEGIN\n  UPDATE CONCERTS SET DURATION = DURATION + 10;\n  IF (SELECT MAX(DURATION) FROM CONCERTS) > 100 BREAK;\nEND', /^WHILE \(T-SQL variables/],
      ["CREATE OR ALTER PROCEDURE sp_book_residency @IdArtist int, @IdStage int = 1 AS\nBEGIN\n  SET NOCOUNT ON;\n  INSERT INTO CONCERTS (IDARTIST, IDSTAGE) VALUES (@IdArtist, @IdStage);\nEND", /^A stored procedure \(CREATE PROCEDURE\)/],
      ["EXEC sp_book_residency @IdArtist = 1, @IdStage = N'2'", /^EXEC \(it runs a stored procedure\)/],
      ['CREATE TRIGGER trg ON CONCERTS AFTER INSERT AS BEGIN SELECT * FROM inserted; END', /^A trigger \(CREATE TRIGGER/],
      ['DISABLE TRIGGER trg ON CONCERTS', /^A trigger/],
      ["THROW 50000, 'No', 1", /^THROW \/ RAISERROR/],
      ["RAISERROR('No', 16, 1)", /^THROW \/ RAISERROR/],
      ['SELECT @@ROWCOUNT', /^@@ROWCOUNT cannot run here/],
      ['SELECT * FROM ARTISTS WHERE IDARTIST = @id', /^@id is a T-SQL variable/],
    ]
    for (const [sql, kind] of cases) {
      const st = translate(sql)
      expect(st, sql).toHaveLength(1)
      expect(st[0].target, sql).toBeNull()
      expect(st[0].error, sql).toMatch(kind)
      expect(st[0].error, sql).toMatch(/cannot run here:.*Lab runs on DuckDB/)
      expect(st[0].refused, sql).toBe(true) // the tab says "statement n: …", not "could not be read as T-SQL"
    }
    expect(translate('SELECT FROM WHERE')[0].refused).toBeUndefined()
    expect(translate('DECLARE @n int = 1')[0].error).toMatch(NOTE)
  })
  it('a procedure body with semicolons stays one statement up to GO; the statements around it are kept apart', () => {
    const st = translate('CREATE TABLE X (a int);\nGO\nCREATE PROCEDURE p AS BEGIN INSERT INTO X VALUES (1); SELECT * FROM X; END\nGO\nSELECT COUNT(*) FROM X')
    expect(st.map((s) => [s.target === null, s.source.split('\n')[0]])).toEqual([
      [false, 'CREATE TABLE X (a int)'],
      [true, 'CREATE PROCEDURE p AS BEGIN INSERT INTO X VALUES (1); SELECT * FROM X; END'],
      [false, 'SELECT COUNT(*) FROM X'],
    ])
  })
  it('IF … BEGIN … END ELSE …: one statement, and a CASE … ELSE … END on its own lines is not taken for it', () => {
    const st = translate("CREATE TABLE Y (a int);\nIF 1 = 1 BEGIN INSERT INTO Y VALUES (1); END ELSE PRINT 'no';")
    expect(st).toHaveLength(2)
    expect(st[1].error).toMatch(/^IF \(T-SQL variables/)
    expect(translate("SELECT CASE WHEN 1 = 1 THEN 'a'\nELSE 'b'\nEND AS x")[0].error).toBeNull()
  })
  it('a script without semicolons: the plain part before DECLARE stays a statement of its own', () => {
    const st = translate('SELECT 1 AS one\nDECLARE @x int\nSET @x = 1')
    expect(st.map((s) => [s.target, s.error !== null])).toEqual([['SELECT 1 AS one', false], [null, true]])
  })
  it('SET NOCOUNT ON and PRINT \'text\' are left out with a note; PRINT @x is procedural', () => {
    const { statements, last } = run("SET NOCOUNT ON;\nPRINT 'Done';\nSELECT COUNT(*) FROM ARTISTS")
    expect(last).toEqual([[4]])
    expect(allNotes(statements)).toMatch(/SET NOCOUNT left out/)
    expect(allNotes(statements)).toMatch(/PRINT left out/)
    expect(translate('PRINT @x')[0].error).toMatch(/^PRINT \(T-SQL variables/)
  })
  it('BEGIN TRAN … ROLLBACK on lines of their own, without semicolons, still splits', () => {
    const st = translate('BEGIN TRANSACTION\nDELETE FROM CONCERTS WHERE IDCONCERT = 1\nROLLBACK')
    expect(st.map((s) => s.target)).toEqual(['BEGIN', 'DELETE FROM CONCERTS WHERE IDCONCERT = 1', 'ROLLBACK'])
  })
})

describe('CREATE FUNCTION with one RETURN → CREATE MACRO', () => {
  it('MinutesOnStage: a scalar subquery, dbo. calls, ORDER BY the function; an artist with no concerts gets 0', () => {
    const { statements, last } = run(`CREATE OR ALTER FUNCTION dbo.MinutesOnStage (@IdArtist int)
RETURNS int
AS
BEGIN
  RETURN (SELECT ISNULL(SUM(DURATION), 0) FROM CONCERTS WHERE IDARTIST = @IdArtist);
END
GO
SELECT NAME, dbo.MinutesOnStage(IDARTIST) AS minutes FROM ARTISTS ORDER BY dbo.MinutesOnStage(IDARTIST) DESC, NAME`)
    expect(statements[0].target).toBe('CREATE OR REPLACE MACRO MinutesOnStage("@IdArtist") AS CAST(((SELECT COALESCE(SUM(DURATION), 0) FROM CONCERTS WHERE IDARTIST = "@IdArtist")) AS INT)')
    expect(statements[0].notes[0]).toMatch(/^CREATE FUNCTION becomes CREATE MACRO/)
    expect(last).toEqual([['Ana Lua', 143], ['Clã', 121], ['Bons', 78], ['Dino', 0]])
    duck.query('DROP MACRO MinutesOnStage')
  })
  it('the result is cast to the RETURNS type, an int parameter divides whole in the tab, a default, DROP FUNCTION', () => {
    const { last } = run('CREATE FUNCTION dbo.Half (@x int, @by int = 2) RETURNS decimal(5,1) AS BEGIN RETURN @x / @by END\nGO\nSELECT CAST(dbo.Half(7, 2) AS varchar(9)), CAST(Half(9) AS varchar(9))\nGO\nDROP FUNCTION dbo.Half', { ints: true, columns: {} })
    expect(last).toEqual([['3.0', '4.0']])
  })
  it('RETURNS TABLE AS RETURN (SELECT …) becomes a table MACRO', () => {
    const { last } = run('CREATE FUNCTION LongConcerts (@m int) RETURNS TABLE AS RETURN (SELECT IDCONCERT FROM CONCERTS WHERE DURATION > @m)\nGO\nSELECT COUNT(*) FROM dbo.LongConcerts(65)\nGO\nDROP FUNCTION LongConcerts')
    expect(last).toEqual([[3]])
  })
  it('a function with more than one RETURN expression: the note, with what Lab can make a MACRO of', () => {
    const st = translate('CREATE FUNCTION dbo.F (@x int) RETURNS int AS BEGIN DECLARE @y int = @x * 2; RETURN @y; END')
    expect(st).toHaveLength(1)
    expect(st[0].error).toMatch(/^This function cannot run here.*a DuckDB MACRO only of a function whose body is one RETURN/)
  })
})
