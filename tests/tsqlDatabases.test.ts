// T-SQL databases (src/core/databases.ts): CREATE DATABASE / USE / DROP DATABASE / DB_ID as the T-SQL tab runs them,
// on the real translator (Pyodide + sqlglot) and DuckDB-WASM. Scripts made up for this test, shaped like the
// course's: drop the database if it is there, make it again, fill it, add triggers and procedures.
import { beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { loadPyodide, type PyodideInterface } from 'pyodide'
import { SQLGLOT_VERSION, type TranslatedStatement } from '../src/dialects/tsql'
import { foldKeys } from '../src/core/pdScript'
import { IDENTITY_COLUMNS_SQL, identityTables, type ColumnRow } from '../src/core/identityColumns'
import { listDatabases, parseDatabaseOp, searchPathSql, type DbSession } from '../src/core/databases'
import { runTsqlScript, type QueryResult, type TsqlEngine, type TsqlRunResult } from '../src/core/tsqlRun'
import { needsInterpreter, routineKey } from '../src/core/tsqlScript'
import { tableKey } from '../src/core/tsqlTriggers'

const require = createRequire(import.meta.url)
let py: PyodideInterface
type Arrow = { numRows: number; schema: { fields: { name: string }[] }; getChildAt: (i: number) => { get: (r: number) => unknown } | null }
let duck: { query: (sql: string) => Arrow }
const num = (v: unknown) => (typeof v === 'bigint' ? Number(v) : v)
const values = (sql: string) => {
  const t = duck.query(sql)
  return Array.from({ length: t.numRows }, (_, r) => t.schema.fields.map((_, c) => num(t.getChildAt(c)?.get(r))))
}

/** The tab's database, kept from one Run to the next as the store does. */
const session: DbSession = { current: null }

function columns() {
  const out: Record<string, Record<string, string>> = {}
  for (const [s, tb, c, d] of values('SELECT schema_name, table_name, column_name, data_type FROM duckdb_columns() WHERE NOT internal'))
    (out[`${s}.${tb}`.toLowerCase()] ??= {})[String(c).toLowerCase()] = String(d)
  return out
}

const rows = async (sql: string) => values(sql)

function identity() {
  const names = duck.query(IDENTITY_COLUMNS_SQL).schema.fields.map((f) => f.name)
  return identityTables(values(IDENTITY_COLUMNS_SQL).map((r) => Object.fromEntries(names.map((n, i) => [n, r[i]])) as unknown as ColumnRow))
}

const engine: TsqlEngine = {
  database: session,
  async translate(sql, vars) {
    const databases = (await listDatabases({ rows })).map((d) => d.name)
    py.globals.set('_script', sql)
    py.globals.set('_context', JSON.stringify({ ints: true, columns: columns(), identity: identity(), vars, databases, ...(session.current ? { database: session.current } : {}) }))
    return foldKeys(JSON.parse(py.runPython('import json\njson.dumps(translate(_script, context=json.loads(_context)))'))) as TranslatedStatement[]
  },
  async query(sql): Promise<QueryResult> {
    const t = duck.query(sql)
    return { columns: t.schema.fields.map((f) => f.name), rowCount: t.numRows, get: (r, c) => num(t.getChildAt(c)?.get(r)), table: t }
  },
  stopped: () => false,
  // as the app asks (src/db/engine.ts): a BEGIN inside a transaction would abort it
  async inTransaction() {
    try {
      const txid = () => values('SELECT txid_current()')[0][0]
      return txid() === txid()
    } catch {
      return true
    }
  },
}

async function run(script: string): Promise<TsqlRunResult> {
  const r = await runTsqlScript(script, engine)
  duck.query(searchPathSql(null)) // what the store does after a Run
  return r
}
const texts = (r: TsqlRunResult) => r.messages.map((m) => m.text)
const errors = (r: TsqlRunResult) => r.messages.filter((m) => m.kind === 'error').map((m) => m.text)
const results = (r: TsqlRunResult) => r.results.map((res) => Array.from({ length: res.rowCount }, (_, i) => res.columns.map((_, c) => res.get(i, c))))
const ok = async (script: string) => {
  const r = await run(script)
  expect(errors(r)).toEqual([])
  return r
}

const GARAGE = `use master
go
if DB_ID('Garage') is not null
  drop database Garage
  go
create database Garage
go
use Garage
go
create table cars(Plate varchar(20) primary key, Color varchar(10))
create table owns(Plate varchar(20) references cars(Plate), Owner varchar(20), constraint PK_OWNS primary key (Plate, Owner))
create table fines(ID int identity(1,1) primary key, Plate varchar(20) references cars(Plate), Amount int)
go
create or alter trigger tr_cars on cars instead of delete as
  delete owns from deleted d where owns.Plate = d.Plate;
  delete fines from deleted d where fines.Plate = d.Plate;
  delete cars from deleted d where cars.Plate = d.Plate;
go
create or alter procedure sp_fine(@plate varchar(20), @amount int) as
  insert into fines values (@plate, @amount)
go
create or alter function dbo.fn_fines(@plate varchar(20)) returns int as
begin
  return (select count(*) from fines where Plate = @plate)
end
go
insert into cars values ('AA', 'Red'), ('BB', 'Blue')
insert into owns values ('AA', 'Ana'), ('BB', 'Bo')
exec sp_fine 'AA', 10
exec dbo.sp_fine 'BB', 20
delete from cars where Plate = 'AA'
select * from cars
select ID, Plate, Amount from dbo.fines
select dbo.fn_fines('BB') as n
go`

beforeAll(async () => {
  py = await loadPyodide()
  py.unpackArchive(new Uint8Array(readFileSync(`public/sqlglot/sqlglot-${SQLGLOT_VERSION}-py3-none-any.whl`)), 'wheel')
  py.runPython(readFileSync('src/dialects/translate.py', 'utf8'))
  const duckdb = require('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs')
  const dist = resolve('node_modules/@duckdb/duckdb-wasm/dist')
  const db = await duckdb.createDuckDB({ mvp: { mainModule: `${dist}/duckdb-mvp.wasm`, mainWorker: '' }, eh: { mainModule: `${dist}/duckdb-eh.wasm`, mainWorker: '' } }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME)
  await db.instantiate()
  duck = db.connect()
  duck.query('CREATE SCHEMA demo')
  duck.query('CREATE SCHEMA exam')
  duck.query(searchPathSql(null))
}, 120_000)

describe('names in a database', () => {
  it('keys a name without a schema, or with dbo, by the database in use', () => {
    expect(routineKey('p')).toBe('p')
    expect(routineKey('dbo.P', 'Shop')).toBe('shop.p')
    expect(routineKey('Shop.dbo.P')).toBe('shop.p')
    expect(routineKey('sales.p', 'Shop')).toBe('sales.p')
    expect(tableKey('dbo.Orders', 'Shop')).toBe('shop.orders')
    expect(tableKey('main.Orders', 'Shop')).toBe('orders')
    expect(tableKey('Shop.dbo.Orders')).toBe('shop.orders')
  })
  it('reads the operation the translator writes, and sends DB_ID to the interpreter', () => {
    expect(parseDatabaseOp("LAB_DATABASE('drop', 'It''s', 'if exists')")).toEqual({ op: 'drop', name: "It's", ifExists: true })
    expect(parseDatabaseOp('SELECT 1')).toBeNull()
    expect(needsInterpreter("SELECT DB_ID('x')")).toBe(true)
    expect(needsInterpreter('USE x\nSELECT 1')).toBe(false)
  })
})

describe('a course script, run again and again', () => {
  it('starts on a clean slate every time, with the same results', async () => {
    const first = await ok(GARAGE)
    expect(results(first)).toEqual([[['BB', 'Blue']], [[2, 'BB', 20]], [[1]]])
    const second = await ok(GARAGE)
    expect(results(second)).toEqual(results(first))
    expect(texts(second)).toEqual(texts(first))
    expect(values("SELECT schema_name FROM duckdb_tables() WHERE lower(table_name) = 'cars'")).toEqual([['Garage']])
    expect(session.current).toBe('Garage')
  }, 60_000)
  it('keeps the database for the next Run of the tab', async () => {
    const r = await ok("exec sp_fine 'BB', 5\nselect count(*) from fines\nselect DB_NAME()")
    expect(results(r)).toEqual([[[2]], [['Garage']]])
  })
})

describe('two databases', () => {
  it('keeps tables, procedures and triggers of the same name apart', async () => {
    await ok(`create database Second
go
use Second
go
create table cars(Plate varchar(20) primary key, Note varchar(10))
go
create procedure sp_fine as select 'second' as who
go
insert into cars values ('ZZ', 'own')
delete from cars where Plate = 'nothing'`)
    expect(results(await ok('exec sp_fine'))).toEqual([[['second']]])
    expect(results(await ok('select Plate from Garage.dbo.cars\nselect Plate from cars\nselect Plate from Second.dbo.cars'))).toEqual([[['BB']], [['ZZ']], [['ZZ']]])
    expect(results(await ok('use garage\ngo\nselect Plate from cars'))).toEqual([[['BB']]])
    expect(session.current).toBe('Garage')
  })
  it('runs a procedure of another database in that database', async () => {
    await ok('use Second')
    await ok("exec Garage.dbo.sp_fine 'BB', 7")
    expect(values('SELECT count(*) FROM Garage.fines')).toEqual([[3]])
    expect(session.current).toBe('Second')
  })
  it('fires a trigger for a DELETE that names the other database', async () => {
    await ok("delete from Garage.dbo.cars where Plate = 'BB'")
    expect(values('SELECT count(*) FROM Garage.cars')).toEqual([[0]])
    expect(values('SELECT count(*) FROM Garage.owns')).toEqual([[0]])
  })
})

describe('ALTER DATABASE … SET RECURSIVE_TRIGGERS and sys.databases', () => {
  it('is kept per database; an unknown name is Msg 5011 (SQL Server 2025 says so, then Msg 5069)', async () => {
    await ok('use Second')
    expect(errors(await run('alter database nosuchdb set recursive_triggers on'))[0]).toMatch(/^Msg 5011, Level 14, .*\nUser does not have permission to alter database 'nosuchdb', the database does not exist/)
    await ok('alter database Garage set recursive_triggers on')
    const r = await ok("select name, is_recursive_triggers_on from sys.databases where name in ('Garage', 'Second', 'master') order by database_id")
    expect(results(r)).toEqual([[['master', 0], ['Garage', 1], ['Second', 0]]])
    await ok('alter database Garage set recursive_triggers off')
  })
})

describe('DB_ID and OBJECT_ID', () => {
  it('knows databases made here, not datasets or Lab’s own schemas', async () => {
    const r = await ok("select DB_ID('garage') as g, DB_ID('demo') as d, DB_ID('nope') as n, DB_ID('master') as m")
    expect(results(r)).toEqual([[[5, null, null, 1]]])
  })
  it('looks for an object in the database in use only', async () => {
    const script = "if object_id('fines') is not null print 'yes' else print 'no'"
    expect(texts(await ok(`use Garage\ngo\n${script}`))).toEqual(['yes'])
    expect(texts(await ok(`use Second\ngo\n${script}`))).toEqual(['no'])
    expect(texts(await ok(`use master\ngo\n${script}`))).toEqual(['no'])
  })
})

describe('errors, as SQL Server gives them', () => {
  it('Msg 1801 for a database that exists, in any case', async () => {
    expect(errors(await run('create database GARAGE'))[0]).toMatch(/^Msg 1801, .*\nDatabase 'GARAGE' already exists/)
  })
  it('Msg 911 for USE of a missing database, ending its batch only', async () => {
    const r = await run('use Nowhere\nselect 1 as skipped\ngo\nselect 2 as ran')
    expect(errors(r)[0]).toMatch(/^Msg 911, .*\nDatabase 'Nowhere' does not exist/)
    expect(results(r)).toEqual([[[2]]])
    expect(session.current).toBeNull()
  })
  it('Msg 3701 for DROP DATABASE of a missing one, silent with IF EXISTS', async () => {
    expect(errors(await run('drop database Nowhere'))[0]).toMatch(/^Msg 3701/)
    await ok('drop database if exists Nowhere')
  })
  it('Msg 208 for a three-part name of an unknown database', async () => {
    expect(errors(await run('select * from Nowhere.dbo.cars'))[0]).toMatch(/Invalid object name 'Nowhere.dbo.cars'/)
  })
  it('Msg 226 inside a transaction, which stays usable', async () => {
    const r = await run('begin tran\nbegin try\n  drop database Second\nend try\nbegin catch\n  print error_number()\nend catch\nrollback')
    expect(texts(r).join('\n')).toMatch(/226/)
    expect(values("SELECT count(*) FROM duckdb_schemas() WHERE schema_name = 'Second'")).toEqual([[1]])
  })
})

describe('DROP DATABASE', () => {
  it('takes its tables, procedures, functions and triggers, and leaves the current database', async () => {
    await ok('use Garage')
    const r = await ok('drop database Garage')
    expect(texts(r).join('\n')).toMatch(/back in master/)
    expect(session.current).toBeNull()
    expect(values("SELECT count(*) FROM duckdb_schemas() WHERE schema_name = 'Garage'")).toEqual([[0]])
    expect(values("SELECT count(*) FROM lab_sys.routines WHERE starts_with(key, 'garage.')")).toEqual([[0]])
    expect(values("SELECT count(*) FROM lab_sys.routines WHERE key = 'second.sp_fine'")).toEqual([[1]])
  })
  it('never drops a main table of the same name', async () => {
    await ok('use master\ngo\ncreate table keepme(a int)')
    await ok('use Second\ngo\ndrop table if exists keepme\ngo\nuse master')
    expect(values("SELECT count(*) FROM duckdb_tables() WHERE table_name = 'keepme'")).toEqual([[1]])
  })
})

describe('without USE', () => {
  it('works in main as before', async () => {
    await ok(`create table plain(id int identity primary key, n int)
go
create or alter procedure add_plain(@n int) as insert into plain values (@n)
go
exec add_plain 3`)
    expect(values('SELECT id, n FROM main.plain')).toEqual([[1, 3]])
    expect(values("SELECT key FROM lab_sys.routines WHERE name = 'add_plain'")).toEqual([['add_plain']])
  })
})
