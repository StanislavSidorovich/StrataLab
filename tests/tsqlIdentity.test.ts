// INSERT without a column list into a table with an IDENTITY, DB_ID, and DBCC CHECKIDENT, on the real translator
// (Pyodide + sqlglot) and DuckDB-WASM. The expected rows and messages are SQL Server 2025's. Tables made up for this
// test (a gym's bookings), never the lecturer's scripts.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { loadPyodide, type PyodideInterface } from 'pyodide'
import { SQLGLOT_VERSION, type TranslatedStatement } from '../src/dialects/tsql'
import { foldKeys } from '../src/core/pdScript'
import { IDENTITY_COLUMNS_SQL, identitySequence, identityTables, type ColumnRow } from '../src/core/identityColumns'
import { readCheckident, runTsqlScript, splitStatements, type QueryResult, type TsqlEngine, type TsqlRunResult } from '../src/core/tsqlRun'
import { needsInterpreter } from '../src/core/tsqlScript'

const require = createRequire(import.meta.url)
let py: PyodideInterface
type Arrow = { numRows: number; schema: { fields: { name: string }[] }; getChildAt: (i: number) => { get: (r: number) => unknown } | null; toArray: () => { toJSON: () => object }[] }
let db: { connect: () => { query: (sql: string) => Arrow } }
let duck: { query: (sql: string) => Arrow }

const num = (v: unknown) => (typeof v === 'bigint' ? Number(v) : v)
const rows = () => duck.query(IDENTITY_COLUMNS_SQL).toArray().map((r) => r.toJSON() as ColumnRow & { data_type: string })
function context(vars: object = {}) {
  const columns: Record<string, Record<string, string>> = {}
  const all = rows()
  for (const r of all) (columns[`${r.schema_name}.${r.table_name}`.toLowerCase()] ??= {})[r.column_name.toLowerCase()] = r.data_type
  return { ints: true, columns, identity: identityTables(all), vars }
}
function translate(sql: string, ctx: object): TranslatedStatement[] {
  py.globals.set('_script', sql)
  py.globals.set('_context', JSON.stringify(ctx))
  return foldKeys(JSON.parse(py.runPython('import json\njson.dumps(translate(_script, context=json.loads(_context)))'))) as TranslatedStatement[]
}

const engine: TsqlEngine = {
  async translate(sql, vars) {
    return translate(sql, context(vars))
  },
  async query(sql): Promise<QueryResult> {
    const t = duck.query(sql)
    return { columns: t.schema.fields.map((f) => f.name), rowCount: t.numRows, get: (r, c) => num(t.getChildAt(c)?.get(r)), table: t }
  },
  stopped: () => false,
  async inTransaction() {
    try {
      const txid = () => num(duck.query('SELECT txid_current()').getChildAt(0)?.get(0))
      return txid() === txid()
    } catch {
      return true
    }
  },
}

const run = (script: string) => runTsqlScript(script, engine)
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
/** As a script without variables or IF runs: translated in one piece, then statement by statement. */
const plain = (script: string) => {
  expect(needsInterpreter(script)).toBe(false)
  for (const st of translate(script, context())) {
    expect(st.error).toBeNull()
    for (const sql of splitStatements(st.target ?? '')) duck.query(sql)
  }
}
const DONE = 'DBCC execution completed. If DBCC printed error messages, contact your system administrator.'

beforeAll(async () => {
  py = await loadPyodide()
  py.unpackArchive(new Uint8Array(readFileSync(`public/sqlglot/sqlglot-${SQLGLOT_VERSION}-py3-none-any.whl`)), 'wheel')
  py.runPython(readFileSync('src/dialects/translate.py', 'utf8'))
  const duckdb = require('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs')
  const dist = resolve('node_modules/@duckdb/duckdb-wasm/dist')
  db = await duckdb.createDuckDB({ mvp: { mainModule: `${dist}/duckdb-mvp.wasm`, mainWorker: '' }, eh: { mainModule: `${dist}/duckdb-eh.wasm`, mainWorker: '' } }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME)
  await (db as unknown as { instantiate: () => Promise<void> }).instantiate()
  // The first translation loads sqlglot: slow when every test file runs at once, so not on a test's clock.
  translate('SELECT 1', {})
}, 120_000)

beforeEach(() => {
  ;(db as unknown as { reset: () => void }).reset()
  duck = db.connect()
})

const BOOKINGS = `CREATE TABLE Bookings (
  ID_BOOKING integer identity primary key,
  FIRST_DAY datetime not null,
  LAST_DAY datetime null,
  EVERY varchar(20) null constraint CK_EVERY check (EVERY is null or (EVERY in ('Daily','Weekly','Monthly'))))`

describe('INSERT without a column list fills every column but the IDENTITY', () => {
  it('after a CREATE TABLE of an earlier Run, one row and several', async () => {
    await ok(BOOKINGS)
    plain("insert into bookings values('2021-01-01', '2021-03-31','Monthly');")
    plain("INSERT Bookings VALUES ('2021-05-01', NULL, NULL), ('2021-06-01', '2021-06-03', 'Daily')")
    expect(values('SELECT ID_BOOKING, EVERY FROM Bookings ORDER BY 1')).toEqual([[1, 'Monthly'], [2, null], [3, 'Daily']])
  })

  it('in the same script as the CREATE TABLE', () => {
    plain(`${BOOKINGS};\nInsert Into dbo.Bookings Values ('2021-01-01', NULL, 'Weekly');`)
    expect(values('SELECT ID_BOOKING, EVERY FROM Bookings')).toEqual([[1, 'Weekly']])
  })

  it('with the IDENTITY column in the middle, from VALUES and from SELECT', async () => {
    await ok(`CREATE TABLE Coaches (Name varchar(20), ID int IDENTITY(1,1), [Order] int DEFAULT 5)`)
    await ok("insert into Coaches values ('Ana', 1), ('Rui', DEFAULT)")
    await ok("insert into Coaches select 'Eva', 2")
    await ok("insert into Coaches select Name, 3 from Coaches where ID = 1 union all select 'Ivo', 4")
    expect(values('SELECT Name, ID, "Order" FROM Coaches ORDER BY ID')).toEqual([['Ana', 1, 1], ['Rui', 2, 5], ['Eva', 3, 2], ['Ana', 4, 3], ['Ivo', 5, 4]])
  })

  it('with variables, inside a procedure', async () => {
    await ok(BOOKINGS)
    await ok(`CREATE PROCEDURE book @d datetime AS INSERT INTO Bookings VALUES (@d, NULL, NULL)`)
    await ok("EXEC book '2021-02-02'\nEXEC book '2021-02-03'")
    expect(values('SELECT ID_BOOKING FROM Bookings ORDER BY 1')).toEqual([[1], [2]])
  })

  it('with only the IDENTITY and defaults', async () => {
    await ok('CREATE TABLE Tickets (ID int identity, N int default 3);\nCREATE TABLE Bare (ID int identity)')
    await ok('INSERT INTO Tickets VALUES (DEFAULT);\nINSERT INTO Tickets DEFAULT VALUES;\nINSERT INTO Bare DEFAULT VALUES')
    expect(values('SELECT ID, N FROM Tickets ORDER BY ID')).toEqual([[1, 3], [2, 3]])
    expect(values('SELECT ID FROM Bare')).toEqual([[1]])
  })

  it('sees a column added later in the script', () => {
    plain('CREATE TABLE Rooms (ID int identity, Name varchar(10));\nALTER TABLE Rooms ADD Size int;\nINSERT INTO Rooms VALUES (\'A\', 20);')
    expect(values('SELECT ID, Name, Size FROM Rooms')).toEqual([[1, 'A', 20]])
  })

  it("gives SQL Server's errors for a value for the IDENTITY and for too few values", async () => {
    await ok('CREATE TABLE Rooms (ID int identity, Name varchar(10), Size int)')
    const r = await run("INSERT INTO Rooms VALUES (7, 'A', 20)")
    expect(texts(r)[0]).toMatch(/^Msg 8101[\s\S]*identity column in table 'Rooms'/)
    expect(texts(await run("INSERT INTO Rooms VALUES ('A')"))[0]).toMatch(/^Msg 213/)
    expect(values('SELECT count(*) FROM Rooms')).toEqual([[0]])
  })

  it('keeps a value written with a column list, and leaves tables without an IDENTITY alone', async () => {
    await ok("CREATE TABLE Rooms (ID int identity, Name varchar(10));\nCREATE TABLE Plain (ID int, Name varchar(10));\nSET IDENTITY_INSERT Rooms ON;\nINSERT INTO Rooms (ID, Name) VALUES (40, 'A');\nSET IDENTITY_INSERT Rooms OFF;\nINSERT INTO Plain VALUES (9, 'B')")
    expect(values('SELECT ID, Name FROM Rooms')).toEqual([[40, 'A']])
    expect(values('SELECT ID, Name FROM Plain')).toEqual([[9, 'B']])
  })

  it('knows an IDENTITY by the name of its sequence', () => {
    expect(identitySequence('ID', "nextval('Rooms_ID_seq')")).toBe('Rooms_ID_seq')
    expect(identitySequence('loan_id', "nextval('exam.loans_loan_id_seq')")).toBe('exam.loans_loan_id_seq')
    expect(identitySequence('ID', "nextval('my_numbers')")).toBeNull()
    expect(identitySequence('ID', '0')).toBeNull()
  })
})

describe('DB_ID', () => {
  it('is NULL, so a drop-the-database guard is skipped without an error', async () => {
    const r = await ok("use master\ngo\nif DB_ID('Gym') is not null\n\tdrop database Gym\n\tgo\ncreate database Gym\ngo\nuse Gym\ngo")
    expect(r.errors).toBe(0)
  })

  it('is NULL inside other expressions too', async () => {
    const r = await ok("IF Db_Id(N'Gym') IS NULL PRINT 'not there'\nSELECT ISNULL(db_id('Gym'), -1) AS n, CASE WHEN DB_ID('x') > 0 THEN 1 ELSE 0 END AS m")
    expect(texts(r)[0]).toBe('not there')
    const t = r.results[0]
    expect([t.get(0, 0), t.get(0, 1)]).toEqual([-1, 0])
  })
})

describe('DBCC CHECKIDENT', () => {
  const ids = () => values('SELECT ID FROM Rooms ORDER BY ID').flat()

  it('RESEED 0 after a DELETE: the next row gets 1, also with a foreign key on the table', async () => {
    await ok('CREATE TABLE Rooms (ID int identity primary key, Name varchar(10));\nCREATE TABLE Visits (Room int references Rooms(ID))')
    await ok("INSERT INTO Rooms VALUES ('A'), ('B')")
    await ok('DELETE FROM Rooms')
    const r = await ok("Dbcc CheckIdent ('Rooms', Reseed, 0);")
    expect(texts(r)).toEqual(["Checking identity information: current identity value '2'.", DONE])
    await ok("DBCC CHECKIDENT ('dbo.Rooms', RESEED, 0)")
    await ok("INSERT INTO Rooms VALUES ('C'), ('D')")
    expect(ids()).toEqual([1, 2])
    await ok('INSERT INTO Visits VALUES (2)')
  })

  it('RESEED n on a table that never had a row: the next row gets n', async () => {
    await ok('CREATE TABLE Rooms (ID int identity, Name varchar(10))')
    const r = await ok("DBCC CHECKIDENT ('Rooms', RESEED, 10)")
    expect(texts(r)[0]).toBe("Checking identity information: current identity value 'NULL'.")
    await ok("INSERT INTO Rooms VALUES ('A')")
    expect(ids()).toEqual([10])
  })

  it('RESEED n higher up, with rows in the table, more than once in a script without semicolons', async () => {
    await ok("CREATE TABLE Rooms (ID int identity, Name varchar(10))\nINSERT INTO Rooms VALUES ('A')\nDBCC CHECKIDENT ('Rooms', RESEED, 100)\nINSERT INTO Rooms VALUES ('B')\nDBCC CHECKIDENT (Rooms, RESEED, 500) WITH NO_INFOMSGS\nINSERT INTO Rooms VALUES ('C')")
    expect(ids()).toEqual([1, 101, 501])
    const r = await ok('SELECT IDENT_CURRENT(\'Rooms\') AS n')
    expect(r.results[0].get(0, 0)).toBe(501)
  })

  it('alone only reports', async () => {
    await ok("CREATE TABLE Rooms (ID int identity, Name varchar(10));\nINSERT INTO Rooms VALUES ('A'), ('B')")
    const r = await ok("DBCC CHECKIDENT ('Rooms')")
    expect(texts(r)).toEqual(["Checking identity information: current identity value '2', current column value '2'.", DONE])
    await ok("INSERT INTO Rooms VALUES ('C')")
    expect(ids()).toEqual([1, 2, 3])
  })

  it('in a schema of its own', async () => {
    duck.query('CREATE SCHEMA gym')
    await ok("CREATE TABLE gym.Rooms (ID int identity, Name varchar(10));\nINSERT INTO gym.Rooms VALUES ('A');\nDELETE FROM gym.Rooms;\nDBCC CHECKIDENT ('gym.Rooms', RESEED, 0);\nINSERT INTO gym.Rooms VALUES ('B')")
    expect(values('SELECT ID FROM gym.Rooms')).toEqual([[1]])
  })

  it("gives SQL Server's errors, and says other DBCC commands are not in Lab without stopping the script", async () => {
    await ok('CREATE TABLE Plain (A int)')
    expect(texts(await run("DBCC CHECKIDENT ('Nothing')"))[0]).toMatch(/^Msg 2501/)
    expect(texts(await run("DBCC CHECKIDENT ('Plain', RESEED, 0)"))[0]).toMatch(/^Msg 7997/)
    const r = await run("DBCC FREEPROCCACHE;\nPRINT 'on'")
    expect(texts(r)[0]).toMatch(/DBCC FREEPROCCACHE is not in Lab/)
    expect(texts(r)[1]).toBe('on')
    expect(() => readCheckident('DBCC CHECKIDENT')).toThrow(/Incorrect syntax/)
  })
})

describe('a trigger that calls a procedure for each new row', () => {
  it('fills the repetitions, and again after DELETE and RESEED', async () => {
    await ok(`${BOOKINGS}
CREATE TABLE Visits (ID_BOOKING int not null references Bookings (ID_BOOKING), N int not null, DAY_ datetime not null, primary key (ID_BOOKING, N))
GO
CREATE OR ALTER PROCEDURE add_visits(@id int) AS
BEGIN
  declare @d datetime; declare @i int; set @i = 1;
  declare @from datetime, @to datetime, @every varchar(20)
  select @from = FIRST_DAY, @to = LAST_DAY, @every = EVERY from bookings where ID_BOOKING = @id
  set @d = @from
  if (@every is null) insert into Visits select @id, @i, @d
  else begin
    while @d <= @to
    begin
      insert into Visits select @id, @i, @d
      if @every = 'Daily' set @d = DATEADD(dd,1,@d)
      else if @every = 'Weekly' set @d = DATEADD(ww,1,@d)
      else if @every = 'Monthly' set @d = DATEADD(mm,1,@d)
      set @i +=1
    end
  end
END
GO
CREATE OR ALTER TRIGGER tr_visits ON Bookings AFTER INSERT AS
BEGIN
  DECLARE @id int = (SELECT MIN(ID_BOOKING) FROM inserted);
  WHILE @id IS NOT NULL
  BEGIN
    EXEC add_visits @id;
    SET @id = (SELECT MIN(ID_BOOKING) FROM inserted WHERE ID_BOOKING > @id);
  END
END
GO`)
    const insert = "insert into Bookings values('2021-01-31', '2021-04-30','Monthly');\ninsert into Bookings values('2021-10-12', '2021-10-14','Daily'), ('2021-11-01', NULL, NULL);"
    const visits = () => values("SELECT ID_BOOKING, N, strftime(DAY_, '%m-%d') FROM Visits ORDER BY 1, 2")
    const want = [[1, 1, '01-31'], [1, 2, '02-28'], [1, 3, '03-28'], [1, 4, '04-28'], [2, 1, '10-12'], [2, 2, '10-13'], [2, 3, '10-14'], [3, 1, '11-01']]
    await ok(insert)
    expect(visits()).toEqual(want)
    await ok("delete from Visits;\ndelete from Bookings;\nDBCC CHECKIDENT ('Bookings', RESEED, 0);")
    await ok(insert)
    expect(visits()).toEqual(want)
    expect(values('SELECT ID_BOOKING FROM Bookings ORDER BY 1')).toEqual([[1], [2], [3]])
  })
})
