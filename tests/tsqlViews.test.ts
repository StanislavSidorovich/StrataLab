// Lesson 13 engine gaps (src/core/tsqlRun.ts, src/core/tsqlViews.ts): DML through views, INSTEAD OF triggers on views,
// recursive triggers, case-insensitive text. Real translator (Pyodide + sqlglot) and DuckDB-WASM, as the T-SQL tab runs
// them. Every expected value was read from SQL Server 2025 on the same script (database lab_check_views), on tables made
// up for this test.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { loadPyodide, type PyodideInterface } from 'pyodide'
import { SQLGLOT_VERSION, type TranslatedStatement } from '../src/dialects/tsql'
import { foldKeys } from '../src/core/pdScript'
import { FK_COMMENTS_SQL, FK_CONSTRAINTS_SQL, fkContext, type CommentRow, type ConstraintRow } from '../src/core/fkActions'
import { dmlNeedsInterpreter, runTsqlScript, type QueryResult, type TsqlEngine, type TsqlRunResult } from '../src/core/tsqlRun'

const require = createRequire(import.meta.url)
let py: PyodideInterface
type Arrow = { numRows: number; schema: { fields: { name: string }[] }; getChildAt: (i: number) => { get: (r: number) => unknown } | null; toArray: () => { toJSON: () => object }[] }
let duck: { query: (sql: string) => Arrow }

const num = (v: unknown) => (typeof v === 'bigint' ? Number(v) : v)
let context: object | null = null
let ci = false
const engine: TsqlEngine = {
  async translate(sql, vars) {
    context ??= {
      ints: true,
      columns: columns(),
      ...fkContext(duck.query(FK_CONSTRAINTS_SQL).toArray().map((r) => r.toJSON()) as ConstraintRow[], duck.query(FK_COMMENTS_SQL).toArray().map((r) => r.toJSON()) as CommentRow[]),
      inTransaction: false,
      ...(ci ? { ci: true } : {}),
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
const ok = async (script: string) => {
  const r = await run(script)
  expect(r.errors, texts(r).join('\n')).toBe(0)
  return r
}


const TABLES = ['emp', 'dept', 'log', 't', 'a', 'b', 'c', 'person', 'tag']
const values = (sql: string) => {
  const t = duck.query(sql)
  return Array.from({ length: t.numRows }, (_, r) => t.schema.fields.map((_, c) => num(t.getChildAt(c)?.get(r))))
}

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

const reset = () => {
  for (const v of duck.query("SELECT view_name FROM duckdb_views() WHERE NOT internal AND NOT temporary").toArray()) duck.query(`DROP VIEW IF EXISTS "${(v.toJSON() as { view_name: string }).view_name}"`)
  for (const t of TABLES) duck.query(`DROP TABLE IF EXISTS ${t}`)
  duck.query('DROP TABLE IF EXISTS lab_sys.routines')
}
beforeEach(reset)

const EMP = `
CREATE TABLE emp(id int PRIMARY KEY, name varchar(20) NOT NULL, dept varchar(10), salary int);
CREATE TABLE dept(code varchar(10) PRIMARY KEY, title varchar(30));
INSERT emp VALUES (1,'Ana','IT',100),(2,'Bob','HR',90),(3,'Cy','IT',80);
INSERT dept VALUES ('IT','Information'),('HR','People');
CREATE VIEW v_it AS SELECT id, name, salary FROM emp WHERE dept='IT';
CREATE VIEW v_all AS SELECT id AS emp_id, name AS emp_name, dept, salary FROM emp;
CREATE VIEW v_calc AS SELECT id, name, salary*2 AS dbl, 'x' AS k FROM emp;
CREATE VIEW v_grp AS SELECT dept, COUNT(*) AS n FROM emp GROUP BY dept;
CREATE VIEW v_dist AS SELECT DISTINCT dept FROM emp;
CREATE VIEW v_agg AS SELECT COUNT(*) AS n FROM emp;
CREATE VIEW v_join AS SELECT e.id, e.name, d.title FROM emp e JOIN dept d ON d.code=e.dept;
CREATE VIEW v_it2 AS SELECT id, name FROM v_it;
`

/** The text of the error a statement ends with ('Msg 4406, Level 16, State 1, Line 1\n…'), '' when none. */
const failure = async (sql: string) => {
  const r = await run(sql)
  return r.messages.find((m) => m.kind === 'error')?.text ?? ''
}
const msg = (n: number) => new RegExp(`^Msg ${n}, `)
const emp = () => values('SELECT id, name, dept, salary FROM emp ORDER BY id')

describe('DML through a view (lesson 13: updatable views)', () => {
  beforeEach(async () => {
    await ok(EMP)
  })
  it('INSERT acts on the base table, columns the view hides stay NULL; the row need not show in the view (no WITH CHECK OPTION)', async () => {
    await ok("INSERT v_it(id, name, salary) VALUES (4, 'Di', 70)")
    expect(emp()).toEqual([[1, 'Ana', 'IT', 100], [2, 'Bob', 'HR', 90], [3, 'Cy', 'IT', 80], [4, 'Di', null, 70]])
    expect(values('SELECT id FROM v_it ORDER BY id')).toEqual([[1], [3]])
  })
  it('UPDATE changes only the rows the view shows, with the view\'s WHERE ANDed to the statement\'s', async () => {
    const r = await ok('UPDATE v_it SET salary = salary + 1 WHERE id IN (1, 2)')
    expect(texts(r)).toEqual(['(1 row affected)'])
    expect(emp()).toEqual([[1, 'Ana', 'IT', 101], [2, 'Bob', 'HR', 90], [3, 'Cy', 'IT', 80]])
  })
  it('DELETE through the view, with a WHERE that matches nothing (0 rows, no error), and a row the view does not show (0 rows)', async () => {
    expect(texts(await ok('DELETE v_it WHERE id = 999'))).toEqual(['(0 rows affected)'])
    expect(texts(await ok('DELETE v_it WHERE id = 2'))).toEqual(['(0 rows affected)'])
    expect(texts(await ok('DELETE v_it WHERE id = 3'))).toEqual(['(1 row affected)'])
    expect(emp().map((r) => r[0])).toEqual([1, 2])
  })
  it('renamed columns: the statement speaks the view\'s names', async () => {
    await ok("UPDATE v_all SET emp_name = 'Anna' WHERE emp_id = 1")
    await ok("INSERT v_all(emp_id, emp_name, dept, salary) VALUES (5, 'Ed', 'HR', 10)")
    expect(emp()).toEqual([[1, 'Anna', 'IT', 100], [2, 'Bob', 'HR', 90], [3, 'Cy', 'IT', 80], [5, 'Ed', 'HR', 10]])
    await ok('DELETE v_all WHERE emp_id = 5')
    expect(emp().length).toBe(3)
  })
  it('a derived column cannot be set (Msg 4406); the others can, and DELETE is allowed', async () => {
    expect(await failure('UPDATE v_calc SET dbl = 5 WHERE id = 1')).toMatch(msg(4406))
    expect(await failure('UPDATE v_calc SET dbl = 5 WHERE id = 1')).toContain("Update or insert of view or function 'v_calc' failed because it contains a derived or constant field.")
    expect(await failure("INSERT v_calc(id, name, dbl) VALUES (7, 'Gy', 1)")).toMatch(msg(4406))
    await ok("UPDATE v_calc SET name = 'Q' WHERE id = 2")
    await ok("INSERT v_calc(id, name) VALUES (6, 'Fy')")
    expect(emp()).toEqual([[1, 'Ana', 'IT', 100], [2, 'Q', 'HR', 90], [3, 'Cy', 'IT', 80], [6, 'Fy', null, null]])
    await ok('DELETE v_calc WHERE id = 6')
    expect(emp().length).toBe(3)
  })
  it('a name typed with its schema is quoted as typed', async () => {
    expect(await failure('UPDATE dbo.v_calc SET dbl = 5')).toContain("view or function 'dbo.v_calc' failed")
  })
  it('aggregates, DISTINCT, GROUP BY: Msg 4403, or 4406 first when a derived column is named (SQL Server\'s order of checks)', async () => {
    const four03 = "Cannot update the view or function '"
    expect(await failure("INSERT v_grp(dept, n) VALUES ('X', 1)")).toMatch(msg(4406))
    expect(await failure("UPDATE v_grp SET dept = 'X'")).toMatch(msg(4403))
    expect(await failure('DELETE v_grp')).toContain(`${four03}v_grp' because it contains aggregates, or a DISTINCT or GROUP BY clause, or PIVOT or UNPIVOT operator.`)
    expect(await failure("INSERT v_dist(dept) VALUES ('Z')")).toMatch(msg(4403))
    expect(await failure("UPDATE v_dist SET dept = 'Z'")).toMatch(msg(4403))
    expect(await failure('DELETE v_dist')).toMatch(msg(4403))
    expect(await failure('UPDATE v_agg SET n = 1')).toMatch(msg(4406))
    expect(await failure('DELETE v_agg')).toMatch(msg(4403))
    expect(emp().length).toBe(3)
  })
  it('a view over a join: INSERT and DELETE say Msg 4405', async () => {
    expect(await failure("INSERT v_join(id, name, title) VALUES (9, 'Zed', 'T')")).toContain("View or function 'v_join' is not updatable because the modification affects multiple base tables.")
    expect(await failure('DELETE v_join WHERE id = 1')).toMatch(msg(4405))
    expect(emp().length).toBe(3)
  })
  it('a view over a join: UPDATE of columns that belong to one table works (Class 14, v_lineup); columns of two tables say Msg 4405', async () => {
    // (SQL Server: an UPDATE through a join view is allowed while it changes one base table; to be checked there)
    await ok("UPDATE v_join SET name = 'Zed' WHERE id = 1")
    expect(emp()).toEqual([[1, 'Zed', 'IT', 100], [2, 'Bob', 'HR', 90], [3, 'Cy', 'IT', 80]])
    expect((await ok("UPDATE v_join SET title = title + '!' WHERE id = 1; SELECT title FROM dept ORDER BY code")).results[0].get(0, 0)).toBe('People')
    expect(values('SELECT code, title FROM dept ORDER BY code')).toEqual([['HR', 'People'], ['IT', 'Information!']])
    expect(await failure("UPDATE v_join SET name = 'Q', title = 'T' WHERE id = 1")).toContain("View or function 'v_join' is not updatable because the modification affects multiple base tables.")
    expect(emp()[0]).toEqual([1, 'Zed', 'IT', 100])
  })
  it('a join view with its own WHERE, written with commas or JOIN: several rows at once, no row outside the view', async () => {
    await ok('CREATE VIEW v_comma AS SELECT e.id, e.name AS who, d.title FROM emp e, dept d WHERE d.code = e.dept AND d.code = \'IT\'')
    const r = await ok("UPDATE v_comma SET who = who + '!' WHERE title <> 'x'")
    expect(r.messages.map((m) => m.text)).toContain('(2 rows affected)')
    expect(emp()).toEqual([[1, 'Ana!', 'IT', 100], [2, 'Bob', 'HR', 90], [3, 'Cy!', 'IT', 80]])
    expect(await failure('DELETE v_comma WHERE id = 1')).toMatch(msg(4405))
    expect(await failure("UPDATE v_comma SET nope = 1")).toMatch(msg(207))
  })
  it('a view over a view works through both', async () => {
    expect(texts(await ok("UPDATE v_it2 SET name = 'Cyy' WHERE id = 3"))).toEqual(['(1 row affected)'])
    expect(texts(await ok("UPDATE v_it2 SET name = 'nope' WHERE id = 2"))).toEqual(['(0 rows affected)'])
    await ok("INSERT v_it2(id, name) VALUES (8, 'Hy')")
    await ok('DELETE v_it2 WHERE id = 1')
    expect(emp()).toEqual([[2, 'Bob', 'HR', 90], [3, 'Cyy', 'IT', 80], [8, 'Hy', null, null]])
  })
  it('errors of the base table keep their numbers: NOT NULL omitted (515), an unknown column (207), no column list', async () => {
    expect(await failure('INSERT v_it(id, salary) VALUES (41, 1)')).toMatch(msg(515))
    expect(await failure('UPDATE v_it SET nosuch = 1')).toContain("Invalid column name 'nosuch'.")
    await ok("INSERT v_it VALUES (40, 'Lm', 1)")
    expect(emp().at(-1)).toEqual([40, 'Lm', null, 1])
  })
  it('INSERT … SELECT through a view, and an UPDATE with a subquery in its WHERE', async () => {
    await ok("INSERT v_it(id, name) SELECT id + 500, name FROM emp WHERE id <= 2")
    expect(values('SELECT id FROM emp ORDER BY id')).toEqual([[1], [2], [3], [501], [502]])
    await ok("UPDATE v_it SET salary = 0 WHERE id IN (SELECT id FROM emp WHERE name = 'Cy')")
    expect(values('SELECT salary FROM emp WHERE id = 3')).toEqual([[0]])
  })
  it('the base table\'s AFTER trigger fires for a change through the view, once, with the base rows (also for 0 rows)', async () => {
    await ok("CREATE TABLE log(n int IDENTITY(1,1), what varchar(100))")
    await ok("CREATE TRIGGER t_emp ON emp AFTER INSERT, UPDATE, DELETE AS INSERT log(what) VALUES ('after ' + CAST((SELECT COUNT(*) FROM inserted) AS varchar) + '/' + CAST((SELECT COUNT(*) FROM deleted) AS varchar))")
    await ok('UPDATE v_it SET salary = salary + 1')
    await ok('DELETE v_it WHERE id = 3')
    await ok("INSERT v_it(id, name, salary) VALUES (9, 'Zy', 1), (10, 'Xy', 2)")
    await ok('DELETE v_it WHERE id = 999')
    expect(values('SELECT what FROM log ORDER BY n')).toEqual([['after 2/2'], ['after 0/1'], ['after 2/0'], ['after 0/0']])
  })
  it('a view in the database sends a script with DML to the interpreter; a table does not', async () => {
    const count = async (q: string) => Number(values(q)[0][0])
    expect(await dmlNeedsInterpreter('UPDATE v_it SET salary = 1', count)).toBe(true)
    expect(await dmlNeedsInterpreter('delete from dbo.v_all where 1 = 0', count)).toBe(true)
    expect(await dmlNeedsInterpreter('UPDATE emp SET salary = 1', count)).toBe(false)
    expect(await dmlNeedsInterpreter('SELECT * FROM v_it', count)).toBe(false)
  })
})

const EMP2 = `
CREATE TABLE emp(id int PRIMARY KEY, name varchar(20) NOT NULL, dept varchar(10), salary int DEFAULT 5);
CREATE TABLE log(n int IDENTITY(1,1), what varchar(100));
INSERT emp VALUES (1,'Ana','IT',100),(2,'Bob','HR',90),(3,'Cy','IT',80);
CREATE VIEW v_it AS SELECT id, name, salary FROM emp WHERE dept='IT';
CREATE VIEW v_all AS SELECT id AS emp_id, name, dept FROM emp;
CREATE VIEW v_j AS SELECT e.id, e.name FROM emp e JOIN emp f ON f.id = e.id;
`
const log = () => values('SELECT what FROM log ORDER BY n').map((r) => r[0])

describe('INSTEAD OF triggers on views (lesson 13: when the view says no)', () => {
  beforeEach(async () => {
    await ok(EMP2)
  })
  it('INSERT: the trigger runs in the statement\'s place; inserted holds the columns the view lists, NULL for the rest (not the base default)', async () => {
    await ok("CREATE TRIGGER t_ins ON v_it INSTEAD OF INSERT AS BEGIN DECLARE @n int = (SELECT COUNT(*) FROM inserted); PRINT 'instead insert ' + CAST(@n AS varchar); INSERT log(what) SELECT 'ins ' + name + ' ' + ISNULL(CAST(salary AS varchar), 'NULL') FROM inserted; END")
    const a = await ok("INSERT v_it(id, name, salary) VALUES (4, 'Di', 70), (5, 'Ed', 60)")
    expect(texts(a)[0]).toBe('instead insert 2')
    await ok("INSERT v_it(id, name) VALUES (6, 'Fy')")
    await ok('INSERT v_it(id, name) SELECT id + 100, name FROM emp WHERE id <= 2')
    expect(values('SELECT id FROM emp ORDER BY id')).toEqual([[1], [2], [3]])
    expect(log()).toEqual(['ins Di 70', 'ins Ed 60', 'ins Fy NULL', 'ins Ana NULL', 'ins Bob NULL'])
  })
  it('UPDATE: deleted holds the old rows, inserted the new ones; nothing changes unless the trigger does it; UPDATE(col) and @@ROWCOUNT work', async () => {
    await ok("CREATE TRIGGER t_upd ON v_all INSTEAD OF UPDATE AS BEGIN INSERT log(what) SELECT 'upd ' + CAST(d.emp_id AS varchar) + ' ' + d.name + '->' + i.name FROM deleted d JOIN inserted i ON i.emp_id = d.emp_id; IF UPDATE(name) PRINT 'name touched'; END")
    const r = await ok("UPDATE v_all SET name = name + '!' WHERE dept = 'IT'")
    expect(texts(r)).toContain('name touched')
    expect(log()).toEqual(['upd 1 Ana->Ana!', 'upd 3 Cy->Cy!'])
    expect(values('SELECT name FROM emp ORDER BY id')).toEqual([['Ana'], ['Bob'], ['Cy']])
    await ok('UPDATE v_all SET emp_id = emp_id + 10 WHERE emp_id = 1')
    expect(log().length).toBe(2)
    const c = await ok("DECLARE @r int; UPDATE v_all SET name = 'q' WHERE emp_id = 1; SET @r = @@ROWCOUNT; PRINT @r")
    expect(texts(c).at(-1)).toBe('1')
    // a view the trigger is not on still changes the table
    await ok('UPDATE v_it SET salary = 1 WHERE id = 1')
    expect(values('SELECT salary FROM emp WHERE id = 1')).toEqual([[1]])
  })
  it('DELETE: the manual way to make a view updatable; a statement that matches nothing still fires the trigger', async () => {
    await ok("CREATE TRIGGER t_del ON v_it INSTEAD OF DELETE AS BEGIN INSERT log(what) SELECT 'del ' + name + ' ' + CAST(salary AS varchar) FROM deleted; DELETE emp WHERE id IN (SELECT id FROM deleted); END")
    await ok('DELETE v_it WHERE salary < 100')
    expect(values('SELECT id FROM emp ORDER BY id')).toEqual([[1], [2]])
    await ok('DELETE v_it WHERE id = 99')
    expect(log()).toEqual(['del Cy 80'])
  })
  it('the trigger\'s own statement on the view is the plain one (no second firing), and the base table\'s AFTER trigger fires only for what reaches the table', async () => {
    await ok("CREATE TRIGGER t_emp ON emp AFTER INSERT, UPDATE, DELETE AS INSERT log(what) VALUES ('emp after ' + CAST((SELECT COUNT(*) FROM inserted) AS varchar) + '/' + CAST((SELECT COUNT(*) FROM deleted) AS varchar))")
    await ok("CREATE TRIGGER t_ins ON v_it INSTEAD OF INSERT AS BEGIN INSERT v_it(id, name, salary) SELECT id, name, salary FROM inserted; INSERT log(what) VALUES ('instead done'); END")
    await ok("INSERT v_it(id, name, salary) VALUES (4, 'Di', 70)")
    expect(log()).toEqual(['emp after 1/0', 'instead done'])
    expect(values('SELECT id FROM emp WHERE id = 4')).toEqual([[4]])
    // INSTEAD OF on the view, nothing written: the base table's trigger stays quiet
    await ok("CREATE OR ALTER TRIGGER t_ins ON v_it INSTEAD OF INSERT AS PRINT 'swallowed'")
    await ok("INSERT v_it(id, name, salary) VALUES (5, 'Ed', 60)")
    expect(log()).toEqual(['emp after 1/0', 'instead done'])
  })
  it('only INSTEAD OF on a view (AFTER / FOR: Msg 8197); a second one for an event: Msg 2111; works on a join view too', async () => {
    expect(await failure("CREATE TRIGGER t_in2 ON v_it FOR INSERT AS PRINT 'x'")).toContain("The object 'v_it' does not exist or is invalid for this operation.")
    expect(await failure("CREATE TRIGGER t_in3 ON v_it AFTER UPDATE AS PRINT 'x'")).toMatch(msg(8197))
    await ok("CREATE TRIGGER t_j ON v_j INSTEAD OF DELETE AS PRINT 'bad'")
    expect(texts(await ok('DELETE v_j WHERE id = 1'))).toContain('bad')
    await ok("CREATE TRIGGER t_j1 ON v_j INSTEAD OF INSERT AS PRINT 'ins j'")
    const r = await failure("CREATE TRIGGER t_j2 ON v_j INSTEAD OF INSERT AS PRINT 'again'")
    expect(r).toMatch(msg(2111))
    expect(r).toContain("on view 'v_j'")
    expect(values('SELECT count(*) FROM emp')).toEqual([[3]])
  })
  it('DISABLE TRIGGER lets the statement through to the table; DROP VIEW takes its triggers along; DROP TABLE leaves the view\'s', async () => {
    await ok("CREATE TRIGGER t_ins ON v_it INSTEAD OF INSERT AS PRINT 'x'")
    await ok('DISABLE TRIGGER t_ins ON v_it')
    await ok("INSERT v_it(id, name, salary) VALUES (7, 'Gy', 7)")
    expect(values('SELECT id FROM emp WHERE id = 7')).toEqual([[7]])
    await ok('ENABLE TRIGGER t_ins ON v_it')
    expect(texts(await ok("INSERT v_it(id, name, salary) VALUES (8, 'Hy', 8)"))).toContain('x')
    await ok('DROP TABLE emp')
    expect(values("SELECT key FROM lab_sys.routines WHERE kind = 'trigger'")).toEqual([['t_ins']])
    await ok('DROP VIEW v_it')
    expect(values("SELECT key FROM lab_sys.routines WHERE kind = 'trigger'")).toEqual([])
  })
})

const REC = `
CREATE TABLE t(id int PRIMARY KEY, n int, hits int DEFAULT 0);
CREATE TABLE a(id int, n int);
CREATE TABLE b(id int, n int);
CREATE TABLE log(n int IDENTITY(1,1), what varchar(100));
INSERT t(id, n) VALUES (1, 0), (2, 0);
INSERT a VALUES (1, 0); INSERT b VALUES (1, 0);
`
const COUNTER = "CREATE TRIGGER trg_t ON t AFTER UPDATE AS BEGIN INSERT log(what) VALUES ('trg_t level ' + CAST(TRIGGER_NESTLEVEL() AS varchar) + ' rows ' + CAST((SELECT COUNT(*) FROM inserted) AS varchar)); IF NOT EXISTS (SELECT 1 FROM inserted) RETURN; UPDATE t SET n = n + 1 WHERE n < 3 AND id IN (SELECT id FROM inserted); END"
const TOO_DEEP = 'Maximum stored procedure, function, trigger, or view nesting level exceeded (limit 32).'

describe('nested and recursive triggers (lesson 13)', () => {
  beforeEach(async () => {
    await ok(REC)
  })
  it('RECURSIVE_TRIGGERS is OFF by default: a trigger that updates its own table is not fired by that update', async () => {
    await ok(COUNTER)
    await ok('UPDATE t SET n = 0, hits = 0')
    await ok('UPDATE t SET hits = hits + 1 WHERE id = 1')
    expect(values('SELECT id, n, hits FROM t ORDER BY id')).toEqual([[1, 2, 1], [2, 1, 0]])
    expect(log()).toEqual(['trg_t level 1 rows 2', 'trg_t level 1 rows 1'])
  })
  it('ALTER DATABASE … SET RECURSIVE_TRIGGERS ON: the trigger fires itself, TRIGGER_NESTLEVEL() counts 1, 2, 3 … (also with 0 rows)', async () => {
    await ok(COUNTER)
    await ok('ALTER DATABASE CURRENT SET RECURSIVE_TRIGGERS ON')
    await ok('UPDATE t SET hits = hits + 1 WHERE id = 1')
    expect(values('SELECT id, n, hits FROM t ORDER BY id')).toEqual([[1, 3, 1], [2, 0, 0]])
    expect(log()).toEqual(['trg_t level 1 rows 1', 'trg_t level 2 rows 1', 'trg_t level 3 rows 1', 'trg_t level 4 rows 1', 'trg_t level 5 rows 0'])
  })
  it('OFF first, ALTER DATABASE … ON in the same script: the next statement recurses (the option is not read once and kept)', async () => {
    await ok(COUNTER)
    await ok('UPDATE t SET hits = hits + 1 WHERE id = 1; ALTER DATABASE CURRENT SET RECURSIVE_TRIGGERS ON; UPDATE t SET hits = hits + 1 WHERE id = 1')
    expect(log()).toEqual(['trg_t level 1 rows 1', 'trg_t level 1 rows 1', 'trg_t level 2 rows 1', 'trg_t level 3 rows 1', 'trg_t level 4 rows 0'])
    expect(values('SELECT n FROM t WHERE id = 1')).toEqual([[3]])
  })
  it('the name a lesson script gives the database shows in sys.databases with the option', async () => {
    await ok('ALTER DATABASE lab_course_db SET RECURSIVE_TRIGGERS ON')
    const row = async () => {
      const r = (await ok("SELECT name, is_recursive_triggers_on FROM sys.databases WHERE name = 'lab_course_db'")).results[0]
      return r.rowCount ? [r.get(0, 0), r.get(0, 1)] : []
    }
    expect(await row()).toEqual(['lab_course_db', 1])
    await ok('ALTER DATABASE lab_course_db SET RECURSIVE_TRIGGERS OFF')
    expect(await row()).toEqual(['lab_course_db', 0])
  })
  it('the option stays in the database between runs and goes back with OFF; sys.databases shows it', async () => {
    const flag = async () => (await ok("SELECT is_recursive_triggers_on FROM sys.databases WHERE name = 'master'")).results[0].get(0, 0)
    expect(await flag()).toBe(0)
    await ok('ALTER DATABASE lab_check_views SET RECURSIVE_TRIGGERS ON')
    expect(await flag()).toBe(1)
    await ok('ALTER DATABASE CURRENT SET RECURSIVE_TRIGGERS OFF')
    expect(await flag()).toBe(0)
    const all = (await ok('SELECT name, database_id FROM sys.databases ORDER BY database_id')).results[0]
    expect([0, 1, 2, 3].map((i) => all.get(i, 0))).toEqual(['master', 'tempdb', 'model', 'msdb'])
  })
  it('a trigger that never stops: Msg 217 at 32 levels, and the statement is undone', async () => {
    await ok('CREATE TRIGGER trg_t ON t AFTER UPDATE AS UPDATE t SET n = n + 1')
    await ok('ALTER DATABASE CURRENT SET RECURSIVE_TRIGGERS ON')
    const e = await failure('UPDATE t SET hits = 99 WHERE id = 1')
    expect(e).toMatch(msg(217))
    expect(e).toContain(TOO_DEEP)
    expect(values('SELECT id, n, hits FROM t ORDER BY id')).toEqual([[1, 0, 0], [2, 0, 0]])
  })
  it('indirect recursion (A updates B, B updates A) runs whatever the option says, and stops at 32 with everything undone', async () => {
    await ok("CREATE TRIGGER trg_a ON a AFTER UPDATE AS BEGIN INSERT log(what) VALUES ('a ' + CAST(TRIGGER_NESTLEVEL() AS varchar)); UPDATE b SET n = n + 1; END")
    await ok("CREATE TRIGGER trg_b ON b AFTER UPDATE AS BEGIN INSERT log(what) VALUES ('b ' + CAST(TRIGGER_NESTLEVEL() AS varchar)); UPDATE a SET n = n + 1 WHERE n < 2; END")
    expect(await failure('UPDATE a SET n = 1')).toContain(TOO_DEEP)
    expect(values('SELECT n FROM a')).toEqual([[0]])
    expect(values('SELECT n FROM b')).toEqual([[0]])
    expect(log()).toEqual([])
  })
  it('nested triggers fire in a chain (A to B to C) with TRIGGER_NESTLEVEL 1, 2, 3; 0 in the batch itself', async () => {
    await ok('CREATE TABLE c(n int)')
    await ok("CREATE TRIGGER trg_a ON a AFTER INSERT AS BEGIN INSERT log(what) VALUES ('a ' + CAST(TRIGGER_NESTLEVEL() AS varchar)); INSERT b VALUES (2, 2); END")
    await ok("CREATE TRIGGER trg_b ON b AFTER INSERT AS BEGIN INSERT log(what) VALUES ('b ' + CAST(TRIGGER_NESTLEVEL() AS varchar)); INSERT c VALUES (3); END")
    await ok("CREATE TRIGGER trg_c ON c AFTER INSERT AS INSERT log(what) VALUES ('c ' + CAST(TRIGGER_NESTLEVEL() AS varchar))")
    expect((await ok('SELECT TRIGGER_NESTLEVEL()')).results[0].get(0, 0)).toBe(0)
    await ok('INSERT a VALUES (9, 9)')
    expect(log()).toEqual(['a 1', 'b 2', 'c 3'])
  })
  it('ALTER DATABASE: in master an unknown name is taken for the one database (with a note); other options only a note', async () => {
    const m = await ok('ALTER DATABASE LessonDb SET RECURSIVE_TRIGGERS ON')
    expect(texts(m).join(' ')).toContain('Lab has one database')
    const o = await ok('ALTER DATABASE CURRENT SET ANSI_NULLS OFF')
    expect(texts(o).join(' ')).toContain('did nothing')
  })
})

describe('case-insensitive text, as SQL Server\'s default collation (T-SQL tab only)', () => {
  beforeEach(async () => {
    ci = true
    duck.query("SET default_collation = 'NOCASE'")
    await ok(`CREATE TABLE person(id int IDENTITY PRIMARY KEY, name varchar(20) UNIQUE, city varchar(20), code char(3));
CREATE TABLE tag(n varchar(20));
INSERT person(name, city, code) VALUES ('Ana','Lisbon','AAA'),('bob','porto','bbb'),('Cy','LISBON','ccc');
INSERT tag VALUES ('ana'),('BOB'),('zed');`)
  })
  afterEach(() => {
    ci = false
    duck.query('RESET default_collation')
    for (const t of ['person', 'tag']) duck.query(`DROP TABLE IF EXISTS ${t}`)
  })
  const col = async (sql: string, c = 0) => {
    const r = (await ok(sql)).results[0]
    return Array.from({ length: r.rowCount }, (_, i) => r.get(i, c))
  }
  it('=, <>, IN, JOIN, BETWEEN, EXISTS, IN (subquery), CASE, NULL: case does not matter', async () => {
    expect(await col("SELECT id FROM person WHERE name = 'ANA'")).toEqual([1])
    expect(await col("SELECT id FROM person WHERE name <> 'ANA' ORDER BY id")).toEqual([2, 3])
    expect(await col("SELECT id FROM person WHERE name IN ('BOB', 'cy') ORDER BY id")).toEqual([2, 3])
    expect(await col('SELECT p.id FROM person p JOIN tag t ON t.n = p.name ORDER BY p.id')).toEqual([1, 2])
    expect(await col("SELECT id FROM person WHERE name BETWEEN 'a' AND 'B' ORDER BY id")).toEqual([1])
    expect(await col('SELECT id FROM person WHERE name IN (SELECT n FROM tag) ORDER BY id')).toEqual([1, 2])
    expect(await col('SELECT id FROM person WHERE EXISTS (SELECT 1 FROM tag WHERE tag.n = person.name) ORDER BY id')).toEqual([1, 2])
    expect(await col("SELECT CASE WHEN 'a' = 'A' THEN 'eq' ELSE 'ne' END")).toEqual(['eq'])
    expect(await col("SELECT CASE WHEN 'a' < 'B' THEN 'lt' ELSE 'ge' END")).toEqual(['lt'])
    expect(await col("SELECT id FROM person WHERE code = 'aaa'")).toEqual([1])
    expect(await col('SELECT id FROM person WHERE name = NULL')).toEqual([])
  })
  it('GROUP BY, DISTINCT, ORDER BY, UNION, window PARTITION BY, MAX / MIN', async () => {
    expect(await col('SELECT COUNT(*) FROM (SELECT city FROM person GROUP BY city) x')).toEqual([2])
    expect(await col('SELECT COUNT(*) FROM (SELECT DISTINCT city FROM person) x')).toEqual([2])
    expect(await col('SELECT name FROM person ORDER BY name')).toEqual(['Ana', 'bob', 'Cy'])
    expect(await col('SELECT name FROM person ORDER BY name DESC')).toEqual(['Cy', 'bob', 'Ana'])
    expect(await col('SELECT n FROM tag UNION SELECT name FROM person ORDER BY 1')).toHaveLength(4)
    expect(await col('SELECT ROW_NUMBER() OVER (PARTITION BY city ORDER BY id) FROM person ORDER BY id')).toEqual([1, 1, 2])
    const r = (await ok('SELECT MAX(name), MIN(name) FROM person')).results[0]
    expect([r.get(0, 0), r.get(0, 1)]).toEqual(['Cy', 'Ana'])
    expect(await col('SELECT COUNT(*) FROM (SELECT n FROM (SELECT \'x\' n UNION ALL SELECT \'X\') t GROUP BY n) g')).toEqual([1])
  })
  it('LIKE and NOT LIKE ignore case too', async () => {
    expect(await col("SELECT id FROM person WHERE name LIKE 'an%'")).toEqual([1])
    expect(await col("SELECT id FROM person WHERE name NOT LIKE 'AN%' ORDER BY id")).toEqual([2, 3])
  })
  it('UNIQUE and PRIMARY KEY on text: the second spelling is a duplicate (Msg 2627), on INSERT and on UPDATE; NULLs unaffected', async () => {
    const insert = await run("INSERT person(name, city) VALUES ('ANA', 'x')")
    expect(insert.messages.find((m) => m.kind === 'error')?.text).toMatch(/^Msg 2627, /)
    expect(await col('SELECT COUNT(*) FROM person')).toEqual([3])
    const same = await run("INSERT person(name, city) VALUES ('Dee', 'x'), ('DEE', 'y')")
    expect(same.errors).toBe(1)
    expect(await col('SELECT COUNT(*) FROM person')).toEqual([3])
    const update = await run("UPDATE person SET name = 'CY' WHERE id = 1")
    expect(update.errors).toBe(1)
    expect(await col('SELECT name FROM person ORDER BY id')).toEqual(['Ana', 'bob', 'Cy'])
    // the same row may change its own key's case; a different key stays free
    await ok("UPDATE person SET name = 'cY' WHERE id = 3")
    await ok("INSERT person(name, city) VALUES ('Dee', 'x')")
    expect(await col('SELECT name FROM person ORDER BY id')).toEqual(['Ana', 'bob', 'cY', 'Dee'])
    await ok('CREATE TABLE pk(a nvarchar(5), b varchar(5), PRIMARY KEY (a, b))')
    await ok("INSERT pk VALUES ('x', 'Y')")
    expect((await run("INSERT pk VALUES ('X', 'y')")).errors).toBe(1)
    await ok("INSERT pk VALUES ('X', 'z')")
    duck.query('DROP TABLE pk')
  })
  it('CREATE UNIQUE INDEX over text is case-insensitive as well', async () => {
    await ok('CREATE TABLE ix(code varchar(5), n int)')
    await ok('CREATE UNIQUE INDEX ux ON ix(code)')
    await ok("INSERT ix VALUES ('ab', 1)")
    expect((await run("INSERT ix VALUES ('AB', 2)")).errors).toBe(1)
    duck.query('DROP TABLE ix')
  })
  it('CHARINDEX ignores case', async () => {
    expect(await col("SELECT CHARINDEX('NA', 'Ana')")).toEqual([2])
  })
})

describe('view options (Class 14)', () => {
  it('WITH SCHEMABINDING, ENCRYPTION, VIEW_METADATA are read and left out: the view is made, with or without OR ALTER', async () => {
    await ok(EMP)
    await ok('CREATE VIEW v_sb WITH SCHEMABINDING AS SELECT id, name FROM dbo.emp')
    await ok('CREATE OR ALTER VIEW v_enc WITH ENCRYPTION, VIEW_METADATA AS SELECT id FROM emp')
    expect(values('SELECT COUNT(*) FROM v_sb')).toEqual([[3]])
    expect(values('SELECT id FROM v_enc ORDER BY id')).toEqual([[1], [2], [3]])
  })
  it('a CTE after WITH is still a CTE', async () => {
    const r = await ok('WITH x AS (SELECT 1 AS a) SELECT a FROM x')
    expect(r.results[0].get(0, 0)).toBe(1)
  })
})

describe('trigger trace on views', () => {
  it('an INSTEAD OF trigger on a view is listed with the view as its target and the rows the statement would have changed', async () => {
    await ok(EMP2)
    await ok("CREATE TRIGGER t_trace ON v_it INSTEAD OF INSERT AS INSERT log(what) SELECT 'ins ' + name FROM inserted")
    const r = await ok("INSERT v_it(id, name, salary) VALUES (4, 'Di', 70), (5, 'Ed', 60)")
    expect(r.trace!.firings.map((f) => [f.trigger, f.timing, f.event, f.target, f.level, f.inserted.total, f.deleted.total])).toEqual([['t_trace', 'INSTEAD OF', 'INSERT', 'v_it', 1, 2, 0]])
    expect(r.trace!.firings[0].inserted.rows.map((x) => x[1])).toEqual(['Di', 'Ed'])
  })
})
